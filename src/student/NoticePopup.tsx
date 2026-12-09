import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Spinner } from '../components/Keypad'
import { modalStack } from '../lib/modalStack'
import {
  countUnseenNotices,
  mergeSeenIds,
  NOTICE_BOARD_SUBTITLE,
  NOTICE_BOARD_TITLE,
  NOTICE_EMPTY_HINT,
  NOTICE_EMPTY_TITLE,
  NOTICE_POPUP_ACK,
  NOTICE_PUSH_HINT,
  NOTICE_PUSH_ON,
  NOTICE_PUSH_TOGGLE,
  noticeDateText,
  noticeDayText,
  noticeMoreText,
  noticeSeenKey,
  parseSeenIds,
  sortNotices,
  unseenNotices,
  type Notice,
} from '../lib/noticeBoard'
import * as noticesApi from '../lib/notices'
import { disablePush, enablePush, readPushStatus, registerServiceWorker, type PushDeviceStatus } from '../lib/push'
import {
  PUSH_DENIED_MESSAGE,
  PUSH_IOS_INSTALL_MESSAGE,
  PUSH_UNSUPPORTED_MESSAGE,
} from '../lib/pushBoard'
import type { Student } from '../lib/types'

/** 공지를 다시 확인하는 간격 — 접속 중 새 공지가 올라오면 1분 안에 팝업이 뜬다 */
export const NOTICE_POLL_MS = 60_000

/* ------------------------------------------------------------------ */
/* 읽기 — 공지 목록 + 이 기기에서 본 공지                               */
/* ------------------------------------------------------------------ */

export interface NoticeFeed {
  notices: Notice[]
  unseen: Notice[]
  unseenCount: number
  loading: boolean
  error: string | null
  reload: () => void
  /** 이 기기에서 본 공지로 남긴다 (localStorage — 계정이 아니라 기기 기준) */
  markSeen: (ids: string[]) => void
}

function readSeen(studentId: string | null): string[] {
  if (!studentId) return []
  try {
    return parseSeenIds(window.localStorage.getItem(noticeSeenKey(studentId)))
  } catch {
    return []
  }
}

/**
 * 학생 화면의 공지 읽기 (2026-12-09).
 *  · 학생이 정해지면 켜진 공지를 읽고, 60초마다 다시 읽는다 (접속 중 새 공지 → 팝업)
 *  · 화면이 다시 보일 때도 한 번 더 읽는다 (폰 잠금을 풀고 돌아온 경우)
 */
export function useNotices(studentId: string | null): NoticeFeed {
  const [notices, setNotices] = useState<Notice[]>([])
  const [seenIds, setSeenIds] = useState<string[]>(() => readSeen(studentId))
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const aliveRef = useRef(true)

  /* 학생이 바뀌면(다른 학생이 로그인) 그 학생의 본 공지 목록으로 */
  useEffect(() => {
    setSeenIds(readSeen(studentId))
  }, [studentId])

  const load = useCallback(async () => {
    if (!studentId) {
      setNotices([])
      setLoading(false)
      return
    }
    setLoading(true)
    const res = await noticesApi.listActiveNotices()
    if (!aliveRef.current) return
    if (res.ok) {
      setNotices(sortNotices(res.data ?? []))
      setError(null)
    } else {
      /* 공지 표가 아직 없어도(마이그레이션 전) 학생 화면은 그대로 동작한다 */
      console.warn('[sunogong] 공지 읽기 실패:', res.error)
      setError(res.error)
    }
    setLoading(false)
  }, [studentId])

  useEffect(() => {
    aliveRef.current = true
    void load()
    if (!studentId) return undefined
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load()
    }, NOTICE_POLL_MS)
    const onVisible = () => {
      if (document.visibilityState === 'visible') void load()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      aliveRef.current = false
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [load, studentId])

  const markSeen = useCallback(
    (ids: string[]) => {
      if (!studentId || ids.length === 0) return
      setSeenIds((prev) => {
        const next = mergeSeenIds(prev, ids)
        try {
          window.localStorage.setItem(noticeSeenKey(studentId), JSON.stringify(next))
        } catch {
          /* 저장 실패해도 이번 화면에서는 본 것으로 본다 */
        }
        return next
      })
    },
    [studentId],
  )

  const unseen = useMemo(() => unseenNotices(notices, seenIds), [notices, seenIds])

  return {
    notices,
    unseen,
    unseenCount: countUnseenNotices(notices, seenIds),
    loading,
    error,
    reload: () => void load(),
    markSeen,
  }
}

/* ------------------------------------------------------------------ */
/* 모달                                                               */
/* ------------------------------------------------------------------ */

export interface NoticeModalProps {
  student: Student | null
  notices: Notice[]
  unseen: Notice[]
  loading?: boolean
  error?: string | null
  /** 자동 팝업(가장 최근 안 본 공지) / 전체 목록(「📢 공지」 버튼) */
  variant: 'popup' | 'list'
  open: boolean
  onClose: () => void
  /** 확인을 눌렀을 때 — 안 본 공지를 이 기기에서 본 것으로 남긴다 */
  onSeen: (ids: string[]) => void
  onRetry?: () => void
}

/**
 * 공지 모달 — 팝업(variant='popup')과 공지함(variant='list')이 같은 모양을 쓴다.
 * 팝업은 「안 본 공지 중 가장 최근」 하나를 크게 보여 주고, 아래에 나머지 안 본 공지를 줄로 보여 준다.
 */
export function NoticeModal({
  student,
  notices,
  unseen,
  loading = false,
  error = null,
  variant,
  open,
  onClose,
  onSeen,
  onRetry,
}: NoticeModalProps): JSX.Element | null {
  const unseenIds = unseen.map((notice) => notice.id)

  /* 안드로이드 뒤로가기 — 앱을 끄지 않고 이 창부터 닫는다 */
  useEffect(() => {
    if (!open) return undefined
    return modalStack.push(onClose)
  }, [open, onClose])

  if (!open) return null
  if (variant === 'popup' && unseen.length === 0) return null

  const highlight = variant === 'popup' ? unseen[0] : null
  const rest = variant === 'popup' ? unseen.slice(1) : []
  const rows = variant === 'list' ? notices : []

  const isUnseen = (id: string) => unseenIds.includes(id)

  const ack = () => {
    onSeen(unseenIds)
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-navy/45 px-3 pb-3 pt-8 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="notice-modal-title"
      data-notice-modal={variant}
    >
      <div className="flex max-h-full w-full max-w-md flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
        <header className="flex items-start gap-2 border-b border-blue-line px-4 pb-3 pt-4">
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[#FFF6DA] text-[18px]" aria-hidden="true">
            📢
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="notice-modal-title" className="font-round text-[16px] font-extrabold leading-snug text-navy">
              {variant === 'popup' ? '선생님 공지' : NOTICE_BOARD_TITLE}
            </h2>
            <p className="mt-0.5 text-[11px] font-semibold text-navy/45">
              {variant === 'popup' ? NOTICE_BOARD_SUBTITLE : noticeDayText(new Date().toISOString())}
              {unseen.length > 0 ? ` · 안 본 공지 ${unseen.length}개` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={ack}
            aria-label="공지 닫기"
            className="shrink-0 rounded-full px-2.5 py-1 text-[12px] font-bold text-navy/40 hover:bg-blue-soft"
          >
            ✕
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
          {variant === 'popup' && highlight ? (
            <article data-notice-popup={highlight.id} className="rounded-2xl border border-[#E9A400]/30 bg-[#FFFBF0] px-3.5 py-3">
              <p className="text-[10.5px] font-bold text-[#8A6A00]/70 tabular">{noticeDateText(highlight.created_at)}</p>
              <h3 className="mt-1 break-keep text-[15.5px] font-extrabold leading-snug text-navy">{highlight.title}</h3>
              <p className="mt-2 whitespace-pre-wrap break-keep text-[13.5px] leading-relaxed text-navy/80">{highlight.body}</p>
            </article>
          ) : null}

          {variant === 'popup' && rest.length > 0 ? (
            <div className="mt-3 rounded-2xl bg-blue-soft/60 px-3 py-2">
              <p className="text-[11px] font-bold text-navy/55">{noticeMoreText(unseen.length)}</p>
              <ul className="mt-1 space-y-0.5">
                {rest.map((notice) => (
                  <li key={notice.id} className="truncate text-[11.5px] font-semibold text-navy/60">
                    · {notice.title}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {variant === 'list' ? (
            loading && notices.length === 0 ? (
              <div className="flex h-32 items-center justify-center">
                <Spinner className="h-6 w-6 border-navy/20 border-t-navy" />
              </div>
            ) : error && notices.length === 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-red-50 px-3 py-3 text-[12px] text-red-500">
                <span className="break-words">{error}</span>
                {onRetry ? (
                  <button type="button" className="shrink-0 font-bold underline" onClick={onRetry}>
                    다시
                  </button>
                ) : null}
              </div>
            ) : notices.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-blue-line px-4 py-10 text-center">
                <p className="text-[13px] font-bold text-navy/45">{NOTICE_EMPTY_TITLE}</p>
                <p className="mt-1 text-[12px] font-semibold text-navy/35">{NOTICE_EMPTY_HINT}</p>
              </div>
            ) : (
              <ul className="space-y-2.5">
                {rows.map((notice) => (
                  <li
                    key={notice.id}
                    data-notice-row={notice.id}
                    data-notice-unseen={isUnseen(notice.id) ? 'true' : undefined}
                    className={`rounded-2xl border px-3.5 py-3 ${
                      isUnseen(notice.id) ? 'border-[#E9A400]/40 bg-[#FFFBF0]' : 'border-blue-line bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="min-w-0 break-keep text-[14px] font-extrabold leading-snug text-navy">{notice.title}</h3>
                      {isUnseen(notice.id) ? (
                        <span className="shrink-0 rounded-full bg-[#E9A400] px-2 py-0.5 text-[10px] font-bold text-white">
                          새 공지
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-[10.5px] font-semibold text-navy/40 tabular">{noticeDateText(notice.created_at)}</p>
                    <p className="mt-1.5 whitespace-pre-wrap break-keep text-[13px] leading-relaxed text-navy/75">{notice.body}</p>
                  </li>
                ))}
              </ul>
            )
          ) : null}

          {student ? <NoticePushToggle /> : null}
        </div>

        <footer className="border-t border-blue-line px-4 py-3">
          <button
            type="button"
            onClick={ack}
            className="h-11 w-full rounded-2xl bg-navy text-[14.5px] font-bold text-white shadow-soft transition active:scale-[0.99]"
          >
            {NOTICE_POPUP_ACK}
          </button>
        </footer>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* 🔔 새 공지 알림 받기 (학생 기기)                                     */
/* ------------------------------------------------------------------ */

function noticePushHint(status: PushDeviceStatus | null): string {
  if (!status) return '알림 상태를 확인하고 있어요.'
  switch (status.state) {
    case 'on':
      return NOTICE_PUSH_ON
    case 'denied':
      return PUSH_DENIED_MESSAGE
    case 'needs-install':
      return PUSH_IOS_INSTALL_MESSAGE
    case 'unsupported':
      return PUSH_UNSUPPORTED_MESSAGE
    case 'checking':
      return '알림 상태를 확인하고 있어요.'
    default:
      return NOTICE_PUSH_HINT
  }
}

/** 공지 모달 아래의 알림 토글 — 학생 기기에서 직접 켜고 끈다 */
function NoticePushToggle(): JSX.Element | null {
  const [status, setStatus] = useState<PushDeviceStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)

  useEffect(() => {
    void readPushStatus().then(setStatus)
    void registerServiceWorker()
  }, [])

  const on = status?.state === 'on'
  const disabled = !status || busy || status.state === 'checking' || status.state === 'unsupported' || status.state === 'needs-install'

  const toggle = async () => {
    if (!status || busy) return
    setBusy(true)
    setNote(null)
    const res = on ? await disablePush() : await enablePush('student')
    setBusy(false)
    if (!res.ok) {
      setNote(res.error)
      void readPushStatus().then(setStatus)
      return
    }
    setStatus(res.data)
    setNote(on ? '공지 알림을 껐어요. 앱에 들어오면 팝업에서 볼 수 있어요.' : '공지 알림을 켰어요. 새 공지가 올라오면 알려 드릴게요.')
  }

  return (
    <div className="mt-3 rounded-2xl bg-blue-soft/60 px-3 py-2.5">
      <div className="flex items-center gap-2">
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label={NOTICE_PUSH_TOGGLE}
          onClick={() => void toggle()}
          disabled={disabled}
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11.5px] font-bold transition disabled:opacity-50 ${
            on ? 'border border-[#1D4A9B]/20 bg-white text-[#1D4A9B]' : 'bg-[#1D4A9B] text-white'
          }`}
        >
          {busy ? <Spinner className="h-3.5 w-3.5 border-white/40 border-t-white" /> : <span aria-hidden="true">{on ? '🔔' : '🔕'}</span>}
          {on ? '공지 알림 끄기' : NOTICE_PUSH_TOGGLE}
        </button>
        <span className="min-w-0 flex-1 text-[10.5px] font-semibold leading-snug text-navy/45">
          {note ?? noticePushHint(status)}
        </span>
      </div>
    </div>
  )
}
