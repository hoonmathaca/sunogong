/**
 * 「훈수학개념보기」 — 학년·학기별 개념 프리뷰 영상 목록.
 *
 * 영상 목록은 `src/data/conceptVideos.json` 한 파일에서만 고친다.
 *   { "grade": "초5", "semester": 1, "unit": 1, "title": "자연수의 혼합 계산",
 *     "videoUrl": "https://<R2 공개 주소>/5-1-unit1.mp4", "ready": true }
 *
 * · videoUrl : Cloudflare R2 에 올린 MP4 의 공개 주소(유튜브 링크 아님)
 * · ready    : 영상이 다 올라가 학생에게 보여 줄 수 있을 때만 true
 *
 * 나중에 R2 주소가 정해지면
 *   (1) JSON 의 videoUrl 을 채우거나,
 *   (2) 환경변수 VITE_CONCEPT_VIDEO_BASE_URL=https://<R2 공개 주소>/<폴더> 만 넣으면
 *       파일명 규칙({학년번호}-{학기}-unit{단원번호}.mp4, 예: 5-1-unit1.mp4)으로 주소를 만든다.
 * 화면 코드는 고칠 필요 없다.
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

export interface ConceptVideo {
  grade: ConceptGrade
  semester: ConceptSemester
  unit: number
  title: string
  videoUrl: string
  ready: boolean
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

/** JSON 배열을 화면이 믿고 쓸 수 있는 모양으로 다듬는다 (빠진 칸·잘못된 값은 조용히 거른다) */
function readVideos(source: unknown): ConceptVideo[] {
  if (!Array.isArray(source)) return []
  const list: ConceptVideo[] = []
  for (const row of source) {
    if (!row || typeof row !== 'object') continue
    const item = row as Record<string, unknown>
    if (!isConceptGrade(item.grade)) continue
    const unit = Number(item.unit)
    const title = typeof item.title === 'string' ? item.title.trim() : ''
    if (!Number.isFinite(unit) || unit <= 0 || !title) continue
    list.push({
      grade: item.grade,
      semester: item.semester === 2 ? 2 : 1,
      unit,
      title,
      videoUrl: typeof item.videoUrl === 'string' ? item.videoUrl : '',
      ready: item.ready === true,
    })
  }
  list.sort(
    (a, b) =>
      CONCEPT_GRADES.indexOf(a.grade) - CONCEPT_GRADES.indexOf(b.grade) ||
      a.semester - b.semester ||
      a.unit - b.unit,
  )
  return list
}

const ALL_CONCEPT_VIDEOS: ConceptVideo[] = readVideos(rawVideos)

/** 한 학년·학기의 단원 목록 (단원 번호 순) */
export function listConceptVideos(grade: ConceptGrade, semester: ConceptSemester): ConceptVideo[] {
  return ALL_CONCEPT_VIDEOS.filter((video) => video.grade === grade && video.semester === semester)
}
