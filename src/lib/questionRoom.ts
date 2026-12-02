/**
 * 「친구들의 질문방」에서 쓰는 순수 함수들 (2026-12-02).
 *
 * 선생님이 답변을 달 때 적은 「질문방 제목」과 「친구들에게 공개」로
 * 학생 화면 목록·검색·상세를 그린다. 화면 없이 테스트할 수 있게 모아 둔다.
 */
import type { StudyQuestion } from './types'
import { isAnswered, mediaKindFromPath, type MediaKind } from './questionBoard'
import { kstDateString, kstTimeString } from './time'

/** 질문방 제목 최대 글자 수 (DB check 와 같다) */
export const ROOM_TITLE_MAX = 40

export const ROOM_CARD_TITLE = '친구들의 질문방'
export const ROOM_CARD_DESCRIPTION = '친구가 물어본 문제 · 선생님 설명 영상'
export const ROOM_SCREEN_SUBTITLE = '선생님 설명이 붙은 질문'
export const ROOM_SEARCH_PLACEHOLDER = '제목으로 찾기 (예: 1-2 셤대비2 16번)'
export const ROOM_EMPTY_TITLE = '아직 공개된 질문이 없어요.'
export const ROOM_EMPTY_HINT = '선생님이 답변에 제목을 붙여 공개하면 여기에 올라와요.'
export const ROOM_SEARCH_EMPTY = '찾는 제목이 없어요.'
export const ROOM_SEARCH_EMPTY_HINT = '다른 말로 찾아보거나 검색어를 지워 보세요.'
export const ROOM_TITLE_FALLBACK_HINT = '비우면 질문 내용이나 날짜로 제목을 만들어요.'
export const ROOM_DETAIL_HINT =
  '같은 문제를 물어보기 전에 질문방에서 먼저 찾아보세요. 다른 친구가 물어본 문제는 선생님 설명이 이미 붙어 있어요.'

/** 제목 다듬기 — 줄바꿈·연속 공백을 한 칸으로, 앞뒤 공백 제거, 최대 40자 */
export function normalizeRoomTitle(value: string | null | undefined, max = ROOM_TITLE_MAX): string {
  const text = (value ?? '').replace(/\s+/g, ' ').trim()
  return text.length > max ? text.slice(0, max) : text
}

/** 제목을 비웠을 때 대신 쓸 말 — 질문 메모(요약) → 없으면 '12월 2일 질문' */
export function fallbackRoomTitle(
  question: Pick<StudyQuestion, 'memo' | 'created_at'>,
  max = ROOM_TITLE_MAX,
): string {
  const memo = normalizeRoomTitle(question.memo, max)
  if (memo) return memo
  const ms = Date.parse(question.created_at ?? '')
  if (!Number.isFinite(ms)) return '질문'
  const [, month, day] = kstDateString(ms).split('-')
  return `${Number(month)}월 ${Number(day)}일 질문`
}

/** 관리자 답변 창의 제목 칸 → 저장할 제목 (비었으면 폴백으로 채운다 — 오류 없이 저장) */
export function resolveRoomTitle(
  question: Pick<StudyQuestion, 'memo' | 'created_at'>,
  draftTitle: string | null | undefined,
  max = ROOM_TITLE_MAX,
): string {
  return normalizeRoomTitle(draftTitle, max) || fallbackRoomTitle(question, max)
}

/** 학생 화면에 실제로 올라가 있는 질문인지 (공개 켜짐 + 제목 있음) */
export function isRoomPublished(question: StudyQuestion): boolean {
  return Boolean(question.room_published) && normalizeRoomTitle(question.room_title).length > 0
}

/** 목록에 보여 줄 질문만 (공개된 것) */
export function publishedRoomQuestions(list: StudyQuestion[] | null | undefined): StudyQuestion[] {
  return (list ?? []).filter(isRoomPublished)
}

/** 공개된 질문 수 (홈 카드 배지) */
export function countPublishedRoom(list: StudyQuestion[] | null | undefined): number {
  return publishedRoomQuestions(list).length
}

function publishedMs(question: StudyQuestion): number {
  return (
    Date.parse(question.room_published_at ?? '') ||
    Date.parse(question.answered_at ?? '') ||
    Date.parse(question.updated_at ?? '') ||
    Date.parse(question.created_at ?? '') ||
    0
  )
}

/** 최근 공개한 것이 먼저 */
export function sortRoomQuestions(list: StudyQuestion[]): StudyQuestion[] {
  return [...list].sort((a, b) => publishedMs(b) - publishedMs(a))
}

/** 검색어 다듬기 — 대소문자·모든 공백을 무시한다 ('1-2셤대비216번' 도 찾는다) */
function searchKey(value: string | null | undefined): string {
  return (value ?? '').toLowerCase().replace(/\s+/g, '')
}

/** 제목이 검색어를 담고 있는지 (검색어가 비면 모두 통과) */
export function matchesRoomQuery(title: string | null | undefined, query: string | null | undefined): boolean {
  const key = searchKey(query)
  if (!key) return true
  return searchKey(title).includes(key)
}

/** 목록에 보여 줄 질문 — 공개된 것 + 검색어 → 최근 공개 순 */
export function filterRoomQuestions(list: StudyQuestion[] | null | undefined, query: string | null | undefined): StudyQuestion[] {
  return sortRoomQuestions(publishedRoomQuestions(list).filter((question) => matchesRoomQuery(question.room_title, query)))
}

/** 상세에서 보여 줄 설명 영상·사진 종류 (없으면 null) */
export function roomAnswerMediaKind(question: StudyQuestion): MediaKind | null {
  return mediaKindFromPath(question.answer_media_path)
}

/** 목록 한 줄의 '12월 1일' (한국 날짜, 요일 없이) */
export function formatRoomDate(iso: string | null | undefined): string {
  const ms = iso ? Date.parse(iso) : Number.NaN
  if (!Number.isFinite(ms)) return ''
  const [, month, day] = kstDateString(ms).split('-')
  return `${Number(month)}월 ${Number(day)}일`
}

/** 목록 한 줄의 '12월 1일 · 영상' — 설명이 영상인지 사진인지 한눈에 */
export function roomMetaLine(question: StudyQuestion): string {
  const kind = roomAnswerMediaKind(question)
  const kindText = kind === 'video' ? '영상' : kind === 'image' ? '사진' : '설명'
  const date = formatRoomDate(question.room_published_at ?? question.answered_at ?? question.created_at)
  return date ? `${date} · ${kindText}` : kindText
}

/** 홈 카드의 '12개' 같은 개수 표시 */
export function roomCountText(count: number): string {
  const total = Math.max(0, Math.floor(Number.isFinite(count) ? count : 0))
  return `${total}개`
}

/** 목록 머리말 '선생님 설명이 붙은 질문 12개' */
export function roomSubtitle(count: number): string {
  return `${ROOM_SCREEN_SUBTITLE} ${roomCountText(count)}`
}

/** 관리자 목록 배지 — '공개중 · 제목' / '공개 안 함' / 답변 전이면 null */
export function roomBadgeText(question: StudyQuestion): string | null {
  if (!isAnswered(question)) return null
  if (isRoomPublished(question)) {
    const title = normalizeRoomTitle(question.room_title)
    return title ? `공개중 · ${title}` : '공개중'
  }
  return '공개 안 함'
}

/** 상세 머리말의 '선생님 설명 · 12월 1일' */
export function roomDetailSubtitle(question: StudyQuestion): string {
  const date = formatRoomDate(question.answered_at ?? question.room_published_at ?? question.created_at)
  return date ? `선생님 설명 · ${date}` : '선생님 설명'
}

/** 상세 안의 '12월 1일 (월) 21:14' — 답변 단 시각 */
export function roomAnsweredAtText(question: StudyQuestion): string {
  const ms = question.answered_at ? Date.parse(question.answered_at) : Number.NaN
  if (!Number.isFinite(ms)) return ''
  const [, month, day] = kstDateString(ms).split('-')
  const weekday = ['일', '월', '화', '수', '목', '금', '토'][new Date(ms + 9 * 3600_000).getUTCDay()]
  return `${Number(month)}월 ${Number(day)}일 (${weekday}) ${kstTimeString(ms)}`
}
