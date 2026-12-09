/**
 * api/ask-ai.ts 의 「중2-2 이하 — 이차방정식·근호(√) 금지」를 가짜 응답으로 확인하는 개발용 점검 (2026-12-09)
 *   · 중2-2 질문에 보내는 system 에 새 절([과정 — 이차방정식·근호])과 금지 문장 5개가 실리는지
 *   · [절대 쓰면 안 되는 것] 에 「제곱근·무리수·근호(√)(중3-1)」이 들어가는지
 *   · 중3-1 질문에는 그 절을 넣지 않는지(이미 배운 과정을 막지 않게)
 *
 * 실행 (앞에 `export PATH=/workspace/work/.tools/node-v20.18.0-linux-x64/bin:$PATH`):
 *   node node_modules/.bin/vite build --ssr api/ask-ai.ts --outDir .tmp/api && node tools/check-ai-no-quadratic.mjs
 */
import handler from '../.tmp/api/ask-ai.js'

process.env.VITE_SUPABASE_URL = 'https://test.supabase.co'
process.env.VITE_SUPABASE_ANON_KEY = 'test-key'
process.env.ANTHROPIC_API_KEY = 'test-anthropic'

const QUESTION = {
  id: '11111111-2222-3333-4444-555555555555',
  student_id: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
  memo: '닮음 도형 문제',
  image_path: 'student/1.jpg',
  curriculum: '중2-2',
  ai_answer: null,
  ai_answered_at: null,
  ai_started_at: null,
  answered_at: null,
  room_title: null,
}

/** 중2-2 정석 풀이 — 근호·이차방정식 없이 닮음비와 일차방정식만 쓴 글 */
const CLEAN_ANSWER =
  '제목: 닮음비\n\n' +
  '1단계: □ABCD ∽ □AEFB에서 y : 3 = 6 : y니까 y² = 18이야. y는 그대로 두고 쓸게.\n' +
  '2단계: △DIG ∽ △FGP(AA 닮음)라서 ID : GP = IG : PF = DG : FG = y : 3이야.\n' +
  '3(6 − x) = y(y − h)에서 3x = yh, 3h = y(3 − x)니까 h를 없애면 9x = y²(3 − x) = 18(3 − x), 27x = 54야.\n' +
  '답: AI = 2 cm\n' +
  '스스로 확인: x = 2를 3x = yh에 넣으면 yh = 6이라 ①식 (6 − 2)² + h² = 4² + h² = 18이 맞아.'

let question = { ...QUESTION }
let saved = null
let calls = []

const jsonResponse = (body, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  text: async () => JSON.stringify(body),
  json: async () => body,
  arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer,
})

globalThis.fetch = async (url, init = {}) => {
  const u = String(url)
  calls.push({ url: u, body: init.body })
  if (u.includes('/rest/v1/study_questions') && (init.method ?? 'GET') === 'GET') return jsonResponse([question])
  if (u.includes('/rest/v1/students')) return jsonResponse([])
  if (u.includes('/rest/v1/study_questions') && init.method === 'PATCH') {
    const body = JSON.parse(init.body)
    if (body.ai_answer) saved = body
    return jsonResponse([{ ...question, ...body }])
  }
  if (u.includes('/storage/v1/object/sign/')) return jsonResponse({ signedURL: '/object/sign/x?token=1' })
  if (u.includes('/storage/v1/object/sign') || u.includes('/storage/v1/object/')) return jsonResponse({})
  if (u.startsWith('https://test.supabase.co/storage/v1/')) return jsonResponse({})
  if (u === 'https://api.anthropic.com/v1/messages') {
    return jsonResponse({ content: [{ type: 'text', text: CLEAN_ANSWER }], stop_reason: 'end_turn' })
  }
  throw new Error(`unexpected fetch ${u}`)
}

const results = []
const expect = (name, ok, detail = '') => {
  results.push(ok)
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`)
}

async function run(questionPatch) {
  question = { ...QUESTION, ...questionPatch }
  saved = null
  calls = []
  let payload = null
  const res = {
    status() {
      return this
    },
    json(body) {
      payload = body
    },
  }
  await handler({ method: 'POST', headers: {}, body: { questionId: question.id } }, res)
  const anthropicCall = calls.find((call) => call.url === 'https://api.anthropic.com/v1/messages')
  const system = anthropicCall ? String(JSON.parse(anthropicCall.body).system ?? '') : ''
  return { payload, saved, system }
}

/* 1) 중2-2 — 금지 절이 실리고, 풀이는 그대로 저장 */
{
  const out = await run({ curriculum: '중2-2' })
  expect('중2-2: 응답 성공', out.payload?.ok === true, JSON.stringify(out.payload?.error))
  expect('중2-2: 금지 절이 있다', out.system.includes('[과정 — 이차방정식·근호]'))
  expect('중2-2: x² 이차방정식 금지', out.system.includes('x²이 들어간 이차방정식(x² − 8x + 12 = 0 같은 식)을 세우거나 풀지 않는다'))
  expect('중2-2: 인수분해·근의 공식도 금지', out.system.includes('인수분해·근의 공식으로 이차방정식을 푸는 것도 쓰지 않는다'))
  expect('중2-2: 제곱근 기호(√) 금지', out.system.includes('제곱근 기호(√)도 쓰지 않는다'))
  expect('중2-2: y² = 18 을 3√2 로 바꾸지 않기', out.system.includes('y = 3√2로 바꾸지 말고 y² = 18 그대로'))
  expect('중2-2: y² 그대로 일차방정식 예시', out.system.includes('9x = y²(3 − x) = 18(3 − x), 27x = 54, x = 2'))
  expect('중2-2: 답 내기 전 √·이차방정식 확인', out.system.includes('√ 기호나 이차방정식(x² + … = 0)이 들어갔는지 확인'))
  expect('중2-2: 안 되는 것에 제곱근·근호', out.system.includes('제곱근·무리수·근호(√)(중3-1)'))
  expect('중2-2: 배운 범위에 닮음이 있다', out.system.includes('도형의 닮음'))
  expect('중2-2: 풀이는 그대로 저장', out.saved?.ai_answer === CLEAN_ANSWER.replace('제목: 닮음비\n\n', ''), (out.saved?.ai_answer ?? '').slice(0, 30))
  expect('중2-2: 저장된 글에 √·이차방정식 없음', !out.saved.ai_answer.includes('√') && !/x²\s*[+−-].*=/.test(out.saved.ai_answer))
  expect('중2-2: 제목은 room_title 로', out.saved?.room_title === '닮음비', String(out.saved?.room_title))
}

/* 2) 중1-2 — 중2-2 보다 아래도 같은 금지 */
{
  const out = await run({ curriculum: '중1-2' })
  expect('중1-2: 응답 성공', out.payload?.ok === true, JSON.stringify(out.payload?.error))
  expect('중1-2: 금지 절이 있다', out.system.includes('[과정 — 이차방정식·근호]'))
  expect('중1-2: 안 되는 것에 제곱근·근호', out.system.includes('제곱근·무리수·근호(√)(중3-1)'))
}

/* 3) 중3-1 — 이미 배운 과정이라 금지 절을 넣지 않는다 */
{
  const out = await run({ curriculum: '중3-1' })
  expect('중3-1: 응답 성공', out.payload?.ok === true, JSON.stringify(out.payload?.error))
  expect('중3-1: 금지 절이 없다', !out.system.includes('[과정 — 이차방정식·근호]'))
  expect('중3-1: 안 되는 것에 근호가 없다', !out.system.includes('제곱근·무리수·근호(√)(중3-1)'))
  expect('중3-1: 배운 범위에 제곱근이 있다', out.system.includes('제곱근과 실수'))
}

/* 4) 과정을 고르지 않은 중2-2 질문 — 저장된 과정으로 판정 */
{
  const out = await run({ curriculum: null })
  expect('과정 없음: 응답 성공', out.payload?.ok === true, JSON.stringify(out.payload?.error))
  expect('과정 없음: 저장된 중2-2 로 금지 절이 있다', out.system.includes('[과정 — 이차방정식·근호]'))
}

console.log(results.every(Boolean) ? 'ALL AI NO-QUADRATIC CHECKS PASSED' : `${results.filter((ok) => !ok).length} FAILED`)
if (!results.every(Boolean)) process.exitCode = 1
