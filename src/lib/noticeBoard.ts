/**
 * 📢 선오공 공지 — 화면·푸시에서 쓰는 순수 함수들 (2026-12-09).
 *
 *  원장님이 /admin 에서 공지를 쓰면
 *   · 지금 접속 중인 폰 : 앱 안 팝업 + 「📢 공지」 목록에서 바로 본다 (권한 필요 없음)
 *   · 알림을 켠 폰     : 웹 푸시로 앱을 닫아 둔 동안에도 알림이 온다
 *   · 나머지 폰        : 다음에 접속할 때 팝업·목록에서 본다
 *
 *  브라우저·서버 없이 검증할 수 있게 규칙(글자 수·본문 다듬기·「본 공지」 저장·푸시 문구)을
 *  여기에 모아 둔다 (`tools/lib-test.ts`).
 */
import { kstDateString, kstTimeString } from './time'

/** 공지 한 건 (public.notices 한 줄) */
export interface Notice {
  id: string
  title: string
  body: string
  active: boolean
  created_at: string
  created_by?: string | null
}

/** 제목·본문 글자 수 (DB check 와 같다) */
export const NOTICE_TITLE_MAX = 80
export const NOTICE_BODY_MAX = 2000

/** 학생 화면이 읽는 공지 수 */
export const NOTICE_LIST_LIMIT = 20

/** 기기별로 기억하는 「본 공지」 id 수 — 이보다 오래된 id 는 잊어도 된다 */
export const NOTICE_SEEN_LIMIT = 100

/** 푸시 알림 제목·본문·누를 때 열 화면 (api/notify-notice.ts 와 같은 값) */
export const NOTICE_PUSH_TITLE = '선오공 공지'
export const NOTICE_PUSH_URL = '/'
export const NOTICE_PUSH_TAG_PREFIX = 'sunogong-notice-'

/** 「본 공지」 를 기기에 남기는 열쇠 — 학생마다 따로 */
export const NOTICE_SEEN_PREFIX = 'sunogong:notice:seen:'

/* 화면 문구 */
export const NOTICE_HOME_BUTTON = '📢 공지'
export const NOTICE_BOARD_TITLE = '📢 선오공 공지'
export const NOTICE_BOARD_SUBTITLE = '선생님이 보낸 소식'
export const NOTICE_EMPTY_TITLE = '아직 공지가 없어요.'
export const NOTICE_EMPTY_HINT = '선생님이 새 소식을 보내면 여기에 보여요.'
export const NOTICE_POPUP_ACK = '확인'
export const NOTICE_POPUP_MORE = '안 본 공지가 하나 더 있어요'
export const NOTICE_SEEN_BADGE = '봄'
export const NOTICE_PUSH_TOGGLE = '🔔 새 공지 알림 받기'
export const NOTICE_PUSH_ON = '공지 알림 켜짐'
export const NOTICE_PUSH_HINT =
  '켜 두면 앱을 닫아 둔 동안에도 새 공지 알림이 와요. (브라우저 알림 · 추가 요금 없음)'
export const NOTICE_ADMIN_TITLE_MAX_HINT = `제목은 ${NOTICE_TITLE_MAX}자까지`
export const NOTICE_ADMIN_BODY_MAX_HINT = `본문은 ${NOTICE_BODY_MAX}자까지`

/** 제목 다듬기 — 줄바꿈·연속 공백을 한 칸으로, 앞뒤 공백 제거 */
export function normalizeNoticeTitle(value: string | null | undefined): string {
  return (value ?? '').replace(/\s+/g, ' ').trim()
}

/** 본문 다듬기 — 줄바꿈은 살리고 앞뒤 공백만 지운다 */
export function normalizeNoticeBody(value: string | null | undefined): string {
  return (value ?? '').replace(/\r\n?/g, '\n').trim()
}

/** 보내기 전 검사 — 문제가 있으면 그대로 보여 줄 말, 없으면 null */
export function noticeFormError(title: string | null | undefined, body: string | null | undefined): string | null {
  const t = normalizeNoticeTitle(title)
  const b = normalizeNoticeBody(body)
  if (!t) return '공지 제목을 적어 주세요.'
  if (t.length > NOTICE_TITLE_MAX) return `공지 제목은 ${NOTICE_TITLE_MAX}자까지 쓸 수 있어요.`
  if (!b) return '공지 내용을 적어 주세요.'
  if (b.length > NOTICE_BODY_MAX) return `공지 내용은 ${NOTICE_BODY_MAX}자까지 쓸 수 있어요.`
  return null
}

/** 보낼 수 있는 상태인지 */
export function canSendNotice(title: string | null | undefined, body: string | null | undefined): boolean {
  return noticeFormError(title, body) === null
}

/** 이 기기에서 본 공지를 남기는 열쇠 */
export function noticeSeenKey(studentId: string | null | undefined): string {
  return `${NOTICE_SEEN_PREFIX}${(studentId ?? '').trim()}`
}

/** localStorage 에 저장된 값 → 본 공지 id 목록 (깨진 값이면 빈 배열) */
export function parseSeenIds(raw: string | null | undefined, limit = NOTICE_SEEN_LIMIT): string[] {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    const ids = parsed.filter((item): item is string => typeof item === 'string' && item.trim() !== '')
    return ids.slice(-limit)
  } catch {
    return []
  }
}

/** 본 공지 목록에 새로 본 id 를 더한다 — 중복 없이, 오래된 것부터 잊는다 */
export function mergeSeenIds(
  previous: string[] | null | undefined,
  added: string[] | null | undefined,
  limit = NOTICE_SEEN_LIMIT,
): string[] {
  const out: string[] = []
  for (const id of [...(previous ?? []), ...(added ?? [])]) {
    const value = (id ?? '').trim()
    if (!value) continue
    const at = out.indexOf(value)
    if (at >= 0) out.splice(at, 1)
    out.push(value)
  }
  return out.slice(-limit)
}

/** 최신 공지가 위로 오도록 (같은 시각이면 제목 순) */
export function sortNotices(list: Notice[] | null | undefined): Notice[] {
  return [...(list ?? [])].sort((a, b) => {
    const diff = Date.parse(b.created_at ?? '') - Date.parse(a.created_at ?? '')
    if (Number.isFinite(diff) && diff !== 0) return diff
    return (a.title ?? '').localeCompare(b.title ?? '')
  })
}

/** 켜진 공지 중 아직 안 본 것만 — 최신순 */
export function unseenNotices(list: Notice[] | null | undefined, seenIds: string[] | null | undefined): Notice[] {
  const seen = new Set(seenIds ?? [])
  return sortNotices(list).filter((notice) => notice.active !== false && !seen.has(notice.id))
}

/** 팝업으로 띄울 공지 — 안 본 것 중 가장 최근 */
export function newestUnseen(list: Notice[] | null | undefined, seenIds: string[] | null | undefined): Notice | null {
  return unseenNotices(list, seenIds)[0] ?? null
}

/** 안 본 공지 수 (홈 「📢 공지」 배지) */
export function countUnseenNotices(list: Notice[] | null | undefined, seenIds: string[] | null | undefined): number {
  return unseenNotices(list, seenIds).length
}

/** 팝업에 함께 보여 줄 「안 본 공지가 하나 더 있어요」 같은 안내 (없으면 '') */
export function noticeMoreText(total: number): string {
  const rest = Math.max(0, Math.floor(Number.isFinite(total) ? total : 0) - 1)
  if (rest <= 0) return ''
  return rest === 1 ? NOTICE_POPUP_MORE : `안 본 공지가 ${rest}개 더 있어요`
}

/** 「📢 공지」 배지 글자 — 99개를 넘으면 99+ */
export function noticeUnreadText(count: number): string {
  const n = Math.max(0, Math.floor(Number.isFinite(count) ? count : 0))
  return n > 99 ? '99+' : String(n)
}

/** '12월 9일 (수) 20:04' — 한국 시간 */
export function noticeDateText(iso: string | null | undefined): string {
  const ms = iso ? Date.parse(iso) : Number.NaN
  if (!Number.isFinite(ms)) return ''
  const [, month, day] = kstDateString(ms).split('-')
  const weekday = ['일', '월', '화', '수', '목', '금', '토'][new Date(ms + 9 * 3600_000).getUTCDay()]
  return `${Number(month)}월 ${Number(day)}일 (${weekday}) ${kstTimeString(ms)}`
}

/** 목록 한 줄의 '12월 9일' */
export function noticeDayText(iso: string | null | undefined): string {
  const ms = iso ? Date.parse(iso) : Number.NaN
  if (!Number.isFinite(ms)) return ''
  const [, month, day] = kstDateString(ms).split('-')
  return `${Number(month)}월 ${Number(day)}일`
}

/** 푸시 묶음 태그 — 같은 공지는 한 번만 보이게 */
export function noticePushTag(noticeId: string): string {
  return `${NOTICE_PUSH_TAG_PREFIX}${(noticeId ?? '').trim()}`
}

/** 푸시 본문 — 공지 제목 (길면 줄인다) */
export function noticePushBody(title: string, max = 80): string {
  const text = normalizeNoticeTitle(title)
  if (!text) return '새 공지가 올라왔어요.'
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

export interface NoticePushResult {
  sent?: number
  removed?: number
  failed?: number
  devices?: number
}

/** 공지 발송 결과를 관리자에게 보여 줄 한 줄 */
export function noticePushSummary(result: NoticePushResult): string {
  const sent = result.sent ?? 0
  const devices = result.devices ?? sent
  const removed = result.removed ?? 0
  const failed = result.failed ?? 0
  if (devices === 0) {
    return '공지를 올렸어요. 알림을 켠 학생 기기는 아직 없어서, 앱에 들어오면 팝업·공지함에서 바로 보여요.'
  }
  if (sent === 0) {
    return '공지를 올렸어요. 이번에는 알림을 보내지 못했지만, 앱에 들어오면 팝업·공지함에서 보여요.'
  }
  const parts = [`공지를 올리고 알림을 ${sent}대에 보냈어요.`]
  if (removed > 0) parts.push(`(만료된 기기 ${removed}대는 정리했어요)`)
  if (failed > 0) parts.push(`(${failed}대는 잠시 뒤 다시 시도해 주세요)`)
  return parts.join(' ')
}

/** 보낸 뒤 화면에 남는 안내 — 푸시가 안 되어도 앱 안에서는 다 보인다는 말을 함께 */
export const NOTICE_IN_APP_ALWAYS = '알림을 꺼 둔 폰도 앱에 들어오면 팝업·공지함에서 이 공지를 볼 수 있어요.'
