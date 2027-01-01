/**
 * 「훈개」 — 학년·학기별 개념 프리뷰 영상 목록.
 *
 * 영상 목록의 원본은 Cloudflare R2 의 chapters.json 이다 (2027-01-01 자동 연동).
 *   https://pub-a876c4a3e999431b9093eb053deeeb11.r2.dev/chapters.json
 *   { "version": 3, "videos": { "1-1-unit1": { "course": "e1-1", "unit": 1, "title": "…",
 *     "videoUrl": "https://…mp4", "duration": 108.79, "chapters": [{ "title": "…", "start": 0 }] } } }
 *
 * · 학생 화면은 열릴 때 `/api/hungae-chapters`(Vercel 함수가 R2 를 대신 읽어 주는 주소)를 부른다.
 *   R2 버킷에 CORS 헤더가 없어 브라우저가 R2 를 직접 읽지 못하기 때문이다(api/hungae-chapters.ts).
 * · 그 호출이 실패하면(오프라인·배포 전·R2 장애) 번들된 `src/data/conceptVideos.json`(99개 전체 시드)을 쓴다.
 * · `src/data/conceptVideos.json` 도 R2 와 같은 99개(학년·학기·단원·제목·주소·길이·챕터)를 담고 있어서
 *   네트워크가 없어도 99개가 그대로 보인다.
 *
 * 항목 모양 (시드 JSON):
 *   { "grade": "초5", "semester": 1, "unit": 1, "title": "자연수의 혼합 계산",
 *     "videoUrl": "https://<R2 공개 주소>/…mp4", "ready": true,
 *     "duration": 119.3, "chapters": [{ "title": "개념", "start": 21.18 }] }
 *
 * · videoUrl : Cloudflare R2 에 올린 MP4 의 공개 주소(유튜브 링크 아님)
 * · ready    : 영상이 다 올라가 학생에게 보여 줄 수 있을 때만 true
 * · duration : 영상 길이(초) — 없어도 재생에 문제없다
 * · chapters : 장면(챕터) 목록 — 있으면 영상 아래 「장면 바로가기」 버튼을 보여 준다
 *
 * videoUrl 이 비어 있으면 환경변수 VITE_CONCEPT_VIDEO_BASE_URL 로 주소를 만들 수도 있다
 * (파일명 규칙 {학년번호}-{학기}-unit{단원번호}.mp4, 예: 5-1-unit1.mp4).
 */

import rawVideos from '../data/conceptVideos.json'

/** 화면에 보여 주는 학년 순서 (2022 개정: 초1~초6, 중1~중3) */
export const CONCEPT_GRADES = ['초1', '초2', '초3', '초4', '초5', '초6', '중1', '중2', '중3'] as const
export type ConceptGrade = (typeof CONCEPT_GRADES)[number]
export type ConceptSemester = 1 | 2

export const ELEMENTARY_GRADES: ConceptGrade[] = ['초1', '초2', '초3', '초4', '초5', '초6']
export const MIDDLE_GRADES: ConceptGrade[] = ['중1', '중2', '중3']

/** 처음 열 때 바로 단원 6개가 보이도록 초5 · 1학기를 기본으로 고른다 */
export const DEFAULT_CONCEPT_GRADE: ConceptGrade = '초5'
export const DEFAULT_CONCEPT_SEMESTER: ConceptSemester = 1

/** R2 chapters.json 을 대신 읽어 주는 같은 주소의 Vercel 함수 */
export const CONCEPT_CHAPTERS_ENDPOINT = '/api/hungae-chapters'

export interface ConceptChapter {
  title: string
  start: number
}

export interface ConceptVideo {
  grade: ConceptGrade
  semester: ConceptSemester
  unit: number
  title: string
  videoUrl: string
  ready: boolean
  /** 영상 길이(초) — 모르면 없음 */
  duration?: number
  /** 장면(챕터) — 없으면 빈 값/없음 */
  chapters?: ConceptChapter[]
}

/** R2 chapters.json 의 videos 한 칸 모양 (일부만 맞으면 그 항목은 조용히 건너뛴다) */
interface R2VideoRow {
  course?: unknown
  unit?: unknown
  title?: unknown
  videoUrl?: unknown
  duration?: unknown
  chapters?: unknown
}

/** R2 공개 주소의 기본 경로 (예: https://pub-xxxx.r2.dev/concepts). 없으면 빈 문자열 */
export const CONCEPT_VIDEO_BASE_URL = String(import.meta.env.VITE_CONCEPT_VIDEO_BASE_URL ?? '')
  .trim()
  .replace(/\/+$/, '')

/** 파일명 규칙: {학년번호}-{학기}-unit{단원번호}.mp4  (초5 1학기 1단원 → 5-1-unit1.mp4) */
export function conceptVideoFileName(grade: ConceptGrade, semester: ConceptSemester, unit: number): string {
  const gradeNo = grade.startsWith('초') ? grade.slice(1) : grade
  return `${gradeNo}-${semester}-unit${unit}.mp4`
}

/** 한 영상을 가리키는 열쇠 (같은 학년·학기·단원은 하나) */
export function conceptVideoKey(video: Pick<ConceptVideo, 'grade' | 'semester' | 'unit'>): string {
  return `${video.grade}-${video.semester}-${video.unit}`
}

/** 실제로 재생할 MP4 주소 — JSON 의 videoUrl 을 먼저 쓰고, 없으면 R2 기본 주소 + 파일명 규칙 */
export function resolveConceptVideoUrl(video: ConceptVideo): string {
  const direct = (video.videoUrl ?? '').trim()
  if (direct) return direct
  if (!CONCEPT_VIDEO_BASE_URL) return ''
  return `${CONCEPT_VIDEO_BASE_URL}/${conceptVideoFileName(video.grade, video.semester, video.unit)}`
}

/** 학생에게 재생해 줄 수 있는 영상인지 (ready 이고 주소가 있어야 한다) */
export function isConceptVideoPlayable(video: ConceptVideo): boolean {
  return video.ready === true && resolveConceptVideoUrl(video).length > 0
}

function isConceptGrade(value: unknown): value is ConceptGrade {
  return typeof value === 'string' && (CONCEPT_GRADES as readonly string[]).includes(value)
}

/**
 * R2 과정 코드(e1-1, m2-2 …)를 학년·학기로 바꾼다.
 * e = 초등, m = 중등, 첫 숫자 = 학년, 뒤 숫자 = 학기.  예) e5-1 → 초5·1학기
 */
function gradeSemesterFromCourse(course: string): { grade: ConceptGrade; semester: ConceptSemester } | null {
  const match = /^([em])([1-6])-([12])$/.exec(course.trim().toLowerCase())
  if (!match) return null
  const grade = `${match[1] === 'e' ? '초' : '중'}${match[2]}`
  if (!isConceptGrade(grade)) return null
  return { grade, semester: match[3] === '2' ? 2 : 1 }
}

/** 과정 코드가 없을 때 열쇠(1-1-unit1 / m1-1-unit1)에서 학년·학기·단원을 읽는다 */
function fromR2Key(key: string): { grade: ConceptGrade; semester: ConceptSemester; unit: number } | null {
  const match = /^(m?)([1-6])-([12])-unit(\d+)$/i.exec(key.trim())
  if (!match) return null
  const grade = `${match[1] ? '중' : '초'}${match[2]}`
  const unit = Number(match[4])
  if (!isConceptGrade(grade) || !Number.isFinite(unit) || unit <= 0) return null
  return { grade, semester: match[3] === '2' ? 2 : 1, unit }
}

/** 챕터 배열을 화면이 믿고 쓸 수 있는 모양으로 다듬는다 (제목이 비었거나 시작 시각이 이상한 칸은 거른다) */
function readChapters(source: unknown): ConceptChapter[] {
  if (!Array.isArray(source)) return []
  const list: ConceptChapter[] = []
  for (const row of source) {
    if (!row || typeof row !== 'object') continue
    const item = row as Record<string, unknown>
    const title = typeof item.title === 'string' ? item.title.trim() : ''
    const start = Number(item.start)
    if (!title || !Number.isFinite(start) || start < 0) continue
    list.push({ title, start })
  }
  list.sort((a, b) => a.start - b.start)
  return list
}

/** 한 항목(시드 JSON 한 줄 또는 R2 videos 의 한 값)을 ConceptVideo 로 다듬는다. 못 쓰면 null */
function readVideo(row: unknown, key?: string): ConceptVideo | null {
  if (!row || typeof row !== 'object') return null
  const item = row as Record<string, unknown>

  let grade: ConceptGrade | null = isConceptGrade(item.grade) ? item.grade : null
  let semester: ConceptSemester = item.semester === 2 ? 2 : 1
  let unit = Number(item.unit)

  /* 시드 JSON 모양(grade·semester)이 아니면 R2 모양(course 또는 열쇠)에서 읽는다 */
  if (grade === null) {
    const row2 = item as R2VideoRow
    const fromCourse = typeof row2.course === 'string' ? gradeSemesterFromCourse(row2.course) : null
    if (fromCourse) {
      grade = fromCourse.grade
      semester = fromCourse.semester
    } else {
      const fromKey = key ? fromR2Key(key) : null
      if (!fromKey) return null
      grade = fromKey.grade
      semester = fromKey.semester
      unit = Number.isFinite(unit) && unit > 0 ? unit : fromKey.unit
    }
  }
  if (!Number.isFinite(unit) || unit <= 0) return null

  const title = typeof item.title === 'string' ? item.title.trim() : ''
  if (!title) return null

  const videoUrl = typeof item.videoUrl === 'string' ? item.videoUrl.trim() : ''
  /* ready 가 적혀 있으면 그 값을, 없으면(R2 원본) 주소가 있으면 재생 가능으로 본다 */
  const ready = typeof item.ready === 'boolean' ? item.ready : videoUrl.length > 0

  const video: ConceptVideo = { grade, semester, unit, title, videoUrl, ready }

  const duration = Number(item.duration)
  if (Number.isFinite(duration) && duration > 0) video.duration = duration

  const chapters = readChapters(item.chapters)
  if (chapters.length > 0) video.chapters = chapters

  return video
}

function sortVideos(list: ConceptVideo[]): ConceptVideo[] {
  return list.sort(
    (a, b) =>
      CONCEPT_GRADES.indexOf(a.grade) - CONCEPT_GRADES.indexOf(b.grade) ||
      a.semester - b.semester ||
      a.unit - b.unit,
  )
}

/** 시드 JSON 배열(또는 같은 모양의 배열)을 화면이 믿고 쓸 수 있는 목록으로 다듬는다 */
function readVideos(source: unknown): ConceptVideo[] {
  if (!Array.isArray(source)) return []
  const byKey = new Map<string, ConceptVideo>()
  for (const row of source) {
    const video = readVideo(row)
    if (video) byKey.set(conceptVideoKey(video), video)
  }
  return sortVideos([...byKey.values()])
}

/**
 * R2 chapters.json 을 화면 목록으로 바꾼다.
 *   { version: 3, videos: { "1-1-unit1": { course:"e1-1", unit:1, title, videoUrl, duration, chapters } } }
 * 모양이 아니면 빈 배열.
 */
export function parseConceptChaptersPayload(source: unknown): ConceptVideo[] {
  if (!source || typeof source !== 'object') return []
  const videos = (source as { videos?: unknown }).videos
  if (!videos || typeof videos !== 'object' || Array.isArray(videos)) return []
  const byKey = new Map<string, ConceptVideo>()
  for (const [key, row] of Object.entries(videos as Record<string, unknown>)) {
    const video = readVideo(row, key)
    if (video) byKey.set(conceptVideoKey(video), video)
  }
  return sortVideos([...byKey.values()])
}

/** 번들된 시드 (src/data/conceptVideos.json) — 서버 목록을 못 받았을 때 그대로 쓴다 */
const BUNDLED_CONCEPT_VIDEOS: ConceptVideo[] = readVideos(rawVideos)

/** 서버 호출 전·실패 시 쓰는 기본 목록 (99개 전체 시드) */
export function bundledConceptVideos(): ConceptVideo[] {
  return BUNDLED_CONCEPT_VIDEOS
}

/** 목록에서 한 학년·학기의 단원만 (단원 번호 순) */
export function filterConceptVideos(
  videos: ConceptVideo[],
  grade: ConceptGrade,
  semester: ConceptSemester,
): ConceptVideo[] {
  return videos.filter((video) => video.grade === grade && video.semester === semester)
}

/** 한 학년·학기의 단원 목록 — 번들 시드 기준 (서버 목록은 filterConceptVideos 로) */
export function listConceptVideos(grade: ConceptGrade, semester: ConceptSemester): ConceptVideo[] {
  return filterConceptVideos(BUNDLED_CONCEPT_VIDEOS, grade, semester)
}

/**
 * 학생 화면이 열릴 때 부르는 자동 연동 — 같은 주소의 Vercel 함수가 R2 chapters.json 을 대신 읽는다.
 * 실패(오프라인·배포 전·R2 장애·엉뚱한 응답)하면 null → 화면은 번들 시드로 그대로 동작한다.
 */
export async function fetchConceptVideosFromServer(): Promise<ConceptVideo[] | null> {
  if (typeof fetch !== 'function') return null
  try {
    const response = await fetch(CONCEPT_CHAPTERS_ENDPOINT, { headers: { accept: 'application/json' } })
    if (!response.ok) return null
    const contentType = response.headers.get('content-type') ?? ''
    /* 모르는 /api 주소는 index.html 이 200 으로 올 수 있어 JSON 인지 먼저 본다 */
    if (!contentType.toLowerCase().includes('json')) return null
    const list = parseConceptChaptersPayload(await response.json())
    return list.length > 0 ? list : null
  } catch {
    return null
  }
}
