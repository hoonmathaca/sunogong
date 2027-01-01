/**
 * 🎬 훈개 개념 영상 목록 — Vercel Serverless Function (GET /api/hungae-chapters)
 *
 *  · Cloudflare R2 의 chapters.json (개념 영상 99개 목록: 제목·주소·길이·챕터)을 서버에서 대신 읽어
 *    같은 주소(/api/hungae-chapters)로 넘겨준다.
 *  · 왜 프록시인가: R2 버킷에 CORS 헤더가 없어(2027-01-01 확인 — OPTIONS 403,
 *    GET 응답에 Access-Control-Allow-Origin 없음) 브라우저는 R2 를 직접 fetch 하지 못한다.
 *    서버(Vercel)는 CORS 와 무관하게 읽을 수 있어서, 학생 화면은 이 함수만 부르면 된다.
 *  · 자동 연동: R2 chapters.json 이 바뀌면(영상 추가·제목 수정) 따로 배포하지 않아도
 *    CDN 캐시(60초)가 지나면 다음 접속부터 새 목록이 보인다. 앱은 실패하면 번들 시드
 *    (src/data/conceptVideos.json)로 조용히 넘어간다.
 *
 *  응답 200  { version, videos }  — R2 chapters.json 의 version·videos 만 넘긴다
 *  응답 502  { ok: false, error: 'upstream_failed' } — R2 를 못 읽었을 때(앱은 시드로 폴백)
 *  응답 405  { ok: false, error: 'method_not_allowed' }
 *
 *  ⚠️ 이 파일은 다른 모듈을 import 하지 않는다 — Vercel 은 api/ 함수를 파일 단위로만 올린다.
 *  환경변수 필요 없음(공개 주소 하나뿐).
 */

const CHAPTERS_URL = 'https://pub-a876c4a3e999431b9093eb053deeeb11.r2.dev/chapters.json'

/* Vercel(Node) 런타임 최소 타입 — @types/node 없이도 빌드되도록 직접 적는다 */
declare const fetch: (
  input: string,
  init?: { headers?: Record<string, string> },
) => Promise<{ ok: boolean; status: number; text: () => Promise<string> }>

interface ApiRequest {
  method?: string
}

interface ApiResponse {
  status: (code: number) => ApiResponse
  setHeader: (name: string, value: string) => void
  json: (body: unknown) => void
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  const method = (req.method ?? 'GET').toUpperCase()
  if (method !== 'GET' && method !== 'HEAD') {
    res.setHeader('Cache-Control', 'no-store')
    res.status(405).json({ ok: false, error: 'method_not_allowed' })
    return
  }

  try {
    const upstream = await fetch(CHAPTERS_URL, { headers: { accept: 'application/json' } })
    if (!upstream.ok) throw new Error(`r2_status_${upstream.status}`)
    const data = JSON.parse(await upstream.text()) as { version?: unknown; videos?: unknown }
    if (!data || typeof data !== 'object' || !data.videos || typeof data.videos !== 'object') {
      throw new Error('r2_bad_shape')
    }
    /* CDN 이 60초 캐시하고, 그 뒤로는 새 목록을 받아 온다 (앱은 계속 최신을 확인) */
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60, stale-while-revalidate=600')
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.status(200).json({ version: data.version ?? null, videos: data.videos })
  } catch (error) {
    console.warn('[sunogong] hungae-chapters 실패:', error)
    res.setHeader('Cache-Control', 'no-store')
    res.status(502).json({ ok: false, error: 'upstream_failed' })
  }
}
