/**
 * 📢 공지 웹 푸시 알림 — Vercel Serverless Function (POST /api/notify-notice)
 *
 *  · 관리자 /admin 「📢 공지」 탭에서 공지를 올린 뒤  { noticeId }  를 받아
 *    push_subscriptions 의 **학생(audience='student') 기기**로 알림을 보낸다.
 *  · 관리자 확인: x-sunogong-admin 머리글(관리자 비밀번호) — api/notify-question.ts 와 같은 규칙.
 *  · 알림 제목 「선오공 공지」, 본문은 공지 제목, 누르면 학생 앱('/')이 열린다.
 *  · 만료된 구독(404/410)은 표에서 지운다.
 *  · 알림을 꺼 둔 폰은 다음에 앱에 들어올 때 팝업·공지함에서 이 공지를 본다 (이 함수와 무관).
 *
 *  필요한 Vercel 환경변수 (notify-question 과 같다)
 *    VAPID_PRIVATE_KEY  (필수, 비밀)
 *    VAPID_PUBLIC_KEY   (선택) — 비어 있으면 아래 DEFAULT_VAPID_PUBLIC_KEY
 *    VAPID_SUBJECT      (선택) — 기본 mailto:illkg1@gmail.com
 *    VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY — 앱과 같은 값
 *    VITE_ADMIN_PASSWORD (선택) — 기본 0801
 *
 *  추가 요금 없음: Vercel Hobby 무료 실행 한도 안에서 동작한다.
 */
import { sendNotification, setVapidDetails } from 'web-push'

/** src/lib/noticeBoard.ts 의 NOTICE_PUSH_* 와 같은 값이어야 한다 */
const DEFAULT_VAPID_PUBLIC_KEY =
  'BAHw0qEKNdHLWAV5wakdHeHQr3OsQY_bjpS4T1KC4HY2mbu2ELjJgMx4JZfGEsj9rYMT1zziJja-VFq_rqNJpZg'
const DEFAULT_VAPID_SUBJECT = 'mailto:illkg1@gmail.com'
const NOTICE_PUSH_TITLE = '선오공 공지'
const NOTICE_PUSH_URL = '/'
const NOTICE_PUSH_TAG_PREFIX = 'sunogong-notice-'
const ADMIN_HEADER = 'x-sunogong-admin'

/* Vercel(Node) 런타임 최소 타입 — @types/node 없이도 빌드되도록 직접 적는다 */
declare const process: { env: Record<string, string | undefined> }
declare const fetch: (
  input: string,
  init?: { method?: string; headers?: Record<string, string>; body?: string },
) => Promise<{ ok: boolean; status: number; text: () => Promise<string> }>

interface ApiRequest {
  method?: string
  headers: Record<string, string | string[] | undefined>
  body?: unknown
}

interface ApiResponse {
  status: (code: number) => ApiResponse
  json: (body: unknown) => void
}

interface PushSubscriptionRow {
  id: string
  endpoint: string
  p256dh: string
  auth: string
}

interface NoticeRow {
  id: string
  title: string
  body: string | null
  active: boolean | null
}

function env(name: string): string {
  return (process.env[name] ?? '').trim()
}

function supabaseConfig(): { url: string; key: string } {
  const url = (env('VITE_SUPABASE_URL') || env('SUPABASE_URL')).replace(/\/+$/, '')
  const key = env('VITE_SUPABASE_ANON_KEY') || env('SUPABASE_ANON_KEY')
  return { url, key }
}

function adminPassword(): string {
  return env('VITE_ADMIN_PASSWORD') || env('ADMIN_PASSWORD') || '0801'
}

function headerValue(req: ApiRequest, name: string): string {
  const raw = req.headers?.[name] ?? req.headers?.[name.toLowerCase()]
  if (Array.isArray(raw)) return (raw[0] ?? '').trim()
  return (raw ?? '').trim()
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
}

function readBody(req: ApiRequest): Record<string, unknown> {
  const body = req.body
  if (!body) return {}
  if (typeof body === 'string') {
    try {
      const parsed = JSON.parse(body)
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {}
    } catch {
      return {}
    }
  }
  if (typeof body === 'object') return body as Record<string, unknown>
  return {}
}

/** 알림 본문 — 공지 제목 (너무 길면 줄인다, src/lib/noticeBoard.ts 의 noticePushBody 와 같다) */
function noticeBody(title: string): string {
  const text = (title ?? '').replace(/\s+/g, ' ').trim()
  if (!text) return '새 공지가 올라왔어요.'
  return text.length > 80 ? `${text.slice(0, 79)}…` : text
}

async function restRequest(
  path: string,
  init: { method: string; body?: string; prefer?: string },
): Promise<{ ok: boolean; status: number; data: unknown }> {
  const { url, key } = supabaseConfig()
  const response = await fetch(`${url}/rest/v1/${path}`, {
    method: init.method,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      ...(init.prefer ? { Prefer: init.prefer } : {}),
    },
    body: init.body,
  })
  const text = await response.text()
  let data: unknown = null
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = text
    }
  }
  return { ok: response.ok, status: response.status, data }
}

/** 공지 알림은 학생 기기로만 (관리자 폰은 새 질문 알림을 받는다) */
async function listStudentSubscriptions(): Promise<PushSubscriptionRow[]> {
  const res = await restRequest('push_subscriptions?audience=eq.student&select=id,endpoint,p256dh,auth', {
    method: 'GET',
  })
  if (!res.ok) throw new Error(`subscriptions_read_failed_${res.status}`)
  return Array.isArray(res.data) ? (res.data as PushSubscriptionRow[]) : []
}

async function readNotice(noticeId: string): Promise<NoticeRow | null> {
  const res = await restRequest(
    `notices?id=eq.${encodeURIComponent(noticeId)}&select=id,title,body,active`,
    { method: 'GET' },
  )
  if (!res.ok) throw new Error(`notice_read_failed_${res.status}`)
  const rows = Array.isArray(res.data) ? (res.data as NoticeRow[]) : []
  return rows[0] ?? null
}

async function deleteSubscription(id: string): Promise<void> {
  const res = await restRequest(`push_subscriptions?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' })
  if (!res.ok) console.warn('[sunogong] 만료된 공지 구독 정리 실패:', res.status)
}

interface SendResult {
  sent: number
  removed: number
  failed: number
  devices: number
}

async function sendToAll(subscriptions: PushSubscriptionRow[], payload: Record<string, unknown>): Promise<SendResult> {
  const body = JSON.stringify(payload)
  let sent = 0
  let removed = 0
  let failed = 0

  await Promise.all(
    subscriptions.map(async (subscription) => {
      try {
        await sendNotification(
          { endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } },
          body,
          { TTL: 60 * 60 * 24, urgency: 'normal' },
        )
        sent += 1
      } catch (error) {
        const statusCode = (error as { statusCode?: number } | null)?.statusCode ?? null
        if (statusCode === 404 || statusCode === 410) {
          removed += 1
          await deleteSubscription(subscription.id)
          return
        }
        failed += 1
        console.warn('[sunogong] 공지 알림 보내기 실패:', statusCode, (error as { body?: string } | null)?.body ?? '')
      }
    }),
  )

  return { sent, removed, failed, devices: subscriptions.length }
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'method_not_allowed' })
    return
  }

  /* 관리자만 — 이 확인이 없으면 누구나 학생 폰에 알림을 보낼 수 있다 */
  if (headerValue(req, ADMIN_HEADER) !== adminPassword()) {
    res.status(401).json({ ok: false, error: 'unauthorized' })
    return
  }

  const { url, key } = supabaseConfig()
  if (!url || !key) {
    res.status(500).json({ ok: false, error: 'supabase_not_configured' })
    return
  }

  const vapidPrivateKey = env('VAPID_PRIVATE_KEY')
  if (!vapidPrivateKey) {
    res.status(503).json({ ok: false, error: 'push_not_configured' })
    return
  }

  try {
    setVapidDetails(
      env('VAPID_SUBJECT') || DEFAULT_VAPID_SUBJECT,
      env('VAPID_PUBLIC_KEY') || DEFAULT_VAPID_PUBLIC_KEY,
      vapidPrivateKey,
    )
  } catch (error) {
    console.warn('[sunogong] VAPID 설정 오류:', error)
    res.status(503).json({ ok: false, error: 'push_not_configured' })
    return
  }

  const noticeId = String(readBody(req).noticeId ?? '').trim()
  if (!isUuid(noticeId)) {
    res.status(400).json({ ok: false, error: 'invalid_notice' })
    return
  }

  try {
    const notice = await readNotice(noticeId)
    if (!notice) {
      res.status(404).json({ ok: false, error: 'notice_not_found' })
      return
    }

    const subscriptions = await listStudentSubscriptions()
    const result = await sendToAll(subscriptions, {
      title: NOTICE_PUSH_TITLE,
      body: noticeBody(notice.title),
      url: NOTICE_PUSH_URL,
      tag: `${NOTICE_PUSH_TAG_PREFIX}${noticeId}`,
    })
    res.status(200).json({ ok: true, noticeId, ...result })
  } catch (error) {
    console.warn('[sunogong] 공지 알림 실패:', error)
    res.status(500).json({ ok: false, error: 'push_failed' })
  }
}
