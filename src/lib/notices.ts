/**
 * 📢 선오공 공지 — DB(public.notices)와 알림 서버(/api/notify-notice) 접근 (2026-12-09).
 *
 * · 관리자: 공지 쓰기 · 숨기기/다시 보이기 · 지우기 · 학생 기기로 푸시 보내기
 * · 학생: 켜진 공지 최신 20개 읽기 (팝업·「📢 공지」 목록)
 * · 표가 아직 없으면(마이그레이션 전) 화면이 죽지 않고 안내 문구만 보여 준다.
 */
import { friendlyError, NOT_CONFIGURED_MESSAGE, type ApiResult } from './api'
import {
  normalizeNoticeBody,
  normalizeNoticeTitle,
  noticeFormError,
  noticePushSummary,
  type Notice,
  type NoticePushResult,
  NOTICE_LIST_LIMIT,
} from './noticeBoard'
import { PUSH_ADMIN_HEADER } from './pushBoard'
import { ADMIN_PASSWORD, isSupabaseConfigured, supabase } from './supabase'

export const NOTICES_TABLE = 'notices'
export const NOTICE_PUSH_API_PATH = '/api/notify-notice'

/** 표가 아직 없을 때(마이그레이션 전) 보여 줄 말 */
export const NOTICE_NOT_READY =
  '공지 기능을 아직 준비 중이에요. Supabase SQL Editor 에서 supabase/migrate-2026-12-09-notices.sql 을 한 번 실행해 주세요.'

const fail = (error: string): ApiResult<never> => ({ ok: false, error })

function describeNoticeError(message: string): string {
  const lower = (message ?? '').toLowerCase()
  if (
    lower.includes('notices') ||
    (lower.includes('relation') && lower.includes('does not exist')) ||
    lower.includes('could not find the table')
  ) {
    return NOTICE_NOT_READY
  }
  if (lower.includes('notices_title_len')) return '공지 제목은 1~80자로 적어 주세요.'
  if (lower.includes('notices_body_len')) return '공지 내용은 1~2,000자로 적어 주세요.'
  return friendlyError(message)
}

/* ------------------------------------------------------------------ */
/* 읽기                                                               */
/* ------------------------------------------------------------------ */

/** 학생 화면 — 켜진 공지만, 최신 20개 */
export async function listActiveNotices(limit: number = NOTICE_LIST_LIMIT): Promise<ApiResult<Notice[]>> {
  if (!isSupabaseConfigured) return fail(NOT_CONFIGURED_MESSAGE)
  try {
    const { data, error } = await supabase
      .from(NOTICES_TABLE)
      .select('id,title,body,active,created_at,created_by')
      .eq('active', true)
      .order('created_at', { ascending: false })
      .limit(limit)
    if (error) return fail(describeNoticeError(error.message))
    return { ok: true, data: (data ?? []) as Notice[] }
  } catch (error) {
    return fail(describeNoticeError(error instanceof Error ? error.message : String(error)))
  }
}

/** 관리자 화면 — 숨긴 공지까지 최근 것부터 */
export async function listAllNotices(limit = 60): Promise<ApiResult<Notice[]>> {
  if (!isSupabaseConfigured) return fail(NOT_CONFIGURED_MESSAGE)
  try {
    const { data, error } = await supabase
      .from(NOTICES_TABLE)
      .select('id,title,body,active,created_at,created_by')
      .order('created_at', { ascending: false })
      .limit(limit)
    if (error) return fail(describeNoticeError(error.message))
    return { ok: true, data: (data ?? []) as Notice[] }
  } catch (error) {
    return fail(describeNoticeError(error instanceof Error ? error.message : String(error)))
  }
}

/** 최근 며칠 안에 올린 켜진 공지 수 (관리자 탭 배지) */
export async function countRecentNotices(days = 7): Promise<ApiResult<number>> {
  if (!isSupabaseConfigured) return fail(NOT_CONFIGURED_MESSAGE)
  const since = new Date(Date.now() - Math.max(0, days) * 24 * 3600_000).toISOString()
  try {
    const { count, error } = await supabase
      .from(NOTICES_TABLE)
      .select('id', { count: 'exact', head: true })
      .eq('active', true)
      .gte('created_at', since)
    if (error) return fail(describeNoticeError(error.message))
    return { ok: true, data: count ?? 0 }
  } catch (error) {
    return fail(describeNoticeError(error instanceof Error ? error.message : String(error)))
  }
}

/* ------------------------------------------------------------------ */
/* 관리자: 쓰기 · 숨기기 · 지우기                                      */
/* ------------------------------------------------------------------ */

export interface CreateNoticeInput {
  title: string
  body: string
  /** 쓴 사람 (기본 '원장님') */
  createdBy?: string | null
}

/** 공지 쓰기 — 저장하면 켜진 상태(active=true)로 올라간다 */
export async function createNotice(input: CreateNoticeInput): Promise<ApiResult<Notice>> {
  if (!isSupabaseConfigured) return fail(NOT_CONFIGURED_MESSAGE)
  const invalid = noticeFormError(input.title, input.body)
  if (invalid) return fail(invalid)
  try {
    const { data, error } = await supabase
      .from(NOTICES_TABLE)
      .insert({
        title: normalizeNoticeTitle(input.title),
        body: normalizeNoticeBody(input.body),
        active: true,
        created_by: (input.createdBy ?? '원장님').trim() || '원장님',
      })
      .select('id,title,body,active,created_at,created_by')
      .single()
    if (error) return fail(describeNoticeError(error.message))
    return { ok: true, data: data as Notice }
  } catch (error) {
    return fail(describeNoticeError(error instanceof Error ? error.message : String(error)))
  }
}

/** 공지 숨기기 / 다시 보이기 */
export async function setNoticeActive(noticeId: string, active: boolean): Promise<ApiResult<Notice>> {
  if (!isSupabaseConfigured) return fail(NOT_CONFIGURED_MESSAGE)
  if (!noticeId) return fail('공지를 찾지 못했어요. 새로고침한 뒤 다시 시도해 주세요.')
  try {
    const { data, error } = await supabase
      .from(NOTICES_TABLE)
      .update({ active })
      .eq('id', noticeId)
      .select('id,title,body,active,created_at,created_by')
      .single()
    if (error) return fail(describeNoticeError(error.message))
    return { ok: true, data: data as Notice }
  } catch (error) {
    return fail(describeNoticeError(error instanceof Error ? error.message : String(error)))
  }
}

/** 공지 지우기 (잘못 쓴 글) — 숨기기만 해도 학생 화면에서는 사라진다 */
export async function deleteNotice(noticeId: string): Promise<ApiResult<null>> {
  if (!isSupabaseConfigured) return fail(NOT_CONFIGURED_MESSAGE)
  if (!noticeId) return fail('공지를 찾지 못했어요. 새로고침한 뒤 다시 시도해 주세요.')
  try {
    const { error } = await supabase.from(NOTICES_TABLE).delete().eq('id', noticeId)
    if (error) return fail(describeNoticeError(error.message))
    return { ok: true, data: null }
  } catch (error) {
    return fail(describeNoticeError(error instanceof Error ? error.message : String(error)))
  }
}

/* ------------------------------------------------------------------ */
/* 학생 기기로 푸시 보내기                                             */
/* ------------------------------------------------------------------ */

interface NotifyResponse {
  ok?: boolean
  error?: string
  sent?: number
  removed?: number
  failed?: number
  devices?: number
}

function notifyErrorMessage(status: number, body: NotifyResponse): string {
  const code = String(body.error ?? '')
  if (status === 503 || code === 'push_not_configured') {
    return '알림 서버 키(VAPID_PRIVATE_KEY)가 아직 없어요. Vercel 환경변수에 넣고 다시 배포하면 푸시가 동작해요.'
  }
  if (status === 401 || code === 'unauthorized') return '관리자 확인에 실패했어요. 새로고침한 뒤 다시 시도해 주세요.'
  if (status === 404 || code === 'notice_not_found') return '공지를 찾지 못했어요.'
  if (status === 400 || code === 'invalid_notice') return '알림을 보낼 공지를 찾지 못했어요.'
  return '공지는 올렸지만 알림을 보내지 못했어요. 앱에 들어오면 팝업에서 보여요.'
}

/**
 * 올린 공지를 학생 기기(알림을 켠 폰)로 푸시한다.
 * 실패해도 공지 글은 이미 저장돼 있으므로, 앱 안 팝업·공지함으로는 그대로 보인다.
 */
export async function notifyNotice(
  noticeId: string,
): Promise<ApiResult<NoticePushResult & { message: string }>> {
  if (!noticeId) return fail('공지를 찾지 못했어요. 새로고침한 뒤 다시 시도해 주세요.')
  try {
    const response = await fetch(NOTICE_PUSH_API_PATH, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', [PUSH_ADMIN_HEADER]: ADMIN_PASSWORD },
      body: JSON.stringify({ noticeId }),
      cache: 'no-store',
    })
    const data = (await response.json().catch(() => ({}))) as NotifyResponse
    if (!response.ok) return fail(notifyErrorMessage(response.status, data))
    const result: NoticePushResult = {
      sent: data.sent ?? 0,
      removed: data.removed ?? 0,
      failed: data.failed ?? 0,
      devices: data.devices ?? 0,
    }
    return { ok: true, data: { ...result, message: noticePushSummary(result) } }
  } catch (error) {
    console.warn('[sunogong] 공지 알림 요청 실패:', error)
    return fail('공지는 올렸지만 알림 서버에 닿지 못했어요. 앱에 들어오면 팝업에서 보여요.')
  }
}
