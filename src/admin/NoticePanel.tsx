import { useCallback, useEffect, useState } from 'react'
import { Spinner } from '../components/Keypad'
import type { Notice } from '../lib/noticeBoard'
import {
  NOTICE_ADMIN_BODY_MAX_HINT,
  NOTICE_ADMIN_TITLE_MAX_HINT,
  NOTICE_BODY_MAX,
  NOTICE_HOME_BUTTON,
  NOTICE_IN_APP_ALWAYS,
  NOTICE_TITLE_MAX,
  noticeDayText,
  noticeFormError,
} from '../lib/noticeBoard'
import * as noticesApi from '../lib/notices'
import { countPushDevices } from '../lib/push'
import { AdminSection, EmptyBlock, ErrorBlock, LoadingBlock } from './ui'

type Note = { tone: 'ok' | 'error' | 'info'; text: string }

const NOTE_STYLE: Record<Note['tone'], string> = {
  ok: 'bg-[#E9F7EE] text-[#1F7A45]',
  error: 'bg-red-50 text-red-500',
  info: 'bg-blue-soft/70 text-navy/60',
}

/**
 * 관리자 「📢 공지」 탭 (2026-12-09)
 *
 *  공지를 쓰고 보내면
 *   · 앱에 들어온 학생 폰 : 바로 팝업 · 「📢 공지」 목록에서 본다 (권한 필요 없음)
 *   · 알림을 켠 학생 폰   : 웹 푸시로 앱을 닫아 둔 동안에도 알림이 간다
 *   · 알림을 꺼 둔 폰     : 다음에 들어올 때 팝업에서 본다
 *
 *  그래서 푸시가 실패해도 공지 글은 그대로 남는다(지우지 않는다).
 */
export function NoticePanel(): JSX.Element {
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [notices, setNotices] = useState<Notice[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [devices, setDevices] = useState<number | null>(null)
  const [busy, setBusy] = useState<'send' | string | null>(null)
  const [note, setNote] = useState<Note | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    const [list, count] = await Promise.all([noticesApi.listAllNotices(), countPushDevices('student')])
    if (list.ok) {
      setNotices(list.data ?? [])
      setError(null)
    } else {
      setError(list.error)
    }
    setDevices(count.ok ? count.data : null)
    setLoading(false)
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const formError = title || body ? noticeFormError(title, body) : null
  const canSend = !formError && busy === null

  const send = async () => {
    if (busy) return
    const invalid = noticeFormError(title, body)
    if (invalid) {
      setNote({ tone: 'error', text: invalid })
      return
    }
    setBusy('send')
    setNote(null)
    const created = await noticesApi.createNotice({ title, body })
    if (!created.ok) {
      setBusy(null)
      setNote({ tone: 'error', text: created.error })
      return
    }
    /* 공지 글은 이미 올라갔다 — 푸시는 실패해도 앱 안 팝업·공지함으로 보인다 */
    const pushed = await noticesApi.notifyNotice(created.data.id)
    setBusy(null)
    setTitle('')
    setBody('')
    setNote({
      tone: pushed.ok ? 'ok' : 'info',
      text: pushed.ok ? pushed.data.message : `${pushed.error} ${NOTICE_IN_APP_ALWAYS}`,
    })
    void load()
  }

  const toggleActive = async (notice: Notice) => {
    if (busy) return
    setBusy(notice.id)
    setNote(null)
    const res = await noticesApi.setNoticeActive(notice.id, !notice.active)
    setBusy(null)
    if (!res.ok) {
      setNote({ tone: 'error', text: res.error })
      return
    }
    setNotices((prev) => prev.map((item) => (item.id === notice.id ? res.data : item)))
    setNote({
      tone: 'ok',
      text: res.data.active ? '이 공지를 다시 학생 화면에 보여요.' : '이 공지를 학생 화면에서 숨겼어요.',
    })
  }

  const remove = async (notice: Notice) => {
    if (busy) return
    if (!window.confirm(`「${notice.title}」 공지를 지울까요?\n지우면 학생 화면에서도 사라져요.`)) return
    setBusy(notice.id)
    setNote(null)
    const res = await noticesApi.deleteNotice(notice.id)
    setBusy(null)
    if (!res.ok) {
      setNote({ tone: 'error', text: res.error })
      return
    }
    setNotices((prev) => prev.filter((item) => item.id !== notice.id))
    setNote({ tone: 'ok', text: '공지를 지웠어요.' })
  }

  return (
    <div className="space-y-3">
      <AdminSection
        title="📢 새 공지 보내기"
        description="학생 화면에 팝업으로 뜨고, 알림을 켠 폰에는 푸시 알림이 가요. 알림을 꺼 둔 폰도 앱에 들어오면 팝업에서 봐요."
        actions={
          devices !== null ? (
            <span className="rounded-full bg-blue-soft px-2.5 py-1 text-[11px] font-bold text-navy/55 tabular">
              공지 알림 켠 학생 기기 {devices}대
            </span>
          ) : null
        }
      >
        <label className="block">
          <span className="text-[12px] font-bold text-navy/60">제목</span>
          <input
            type="text"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={NOTICE_TITLE_MAX}
            placeholder="예) 12월 20일 학원 휴무 안내"
            className="mt-1 w-full rounded-xl border border-blue-line bg-white px-3 py-2.5 text-[14px] font-semibold text-navy placeholder:font-normal placeholder:text-navy/30 focus:outline-none focus:ring-2 focus:ring-blue-brand/30"
          />
          <span className="mt-1 block text-right text-[10px] font-semibold text-navy/35 tabular">
            {title.length}/{NOTICE_TITLE_MAX} · {NOTICE_ADMIN_TITLE_MAX_HINT}
          </span>
        </label>

        <label className="mt-2 block">
          <span className="text-[12px] font-bold text-navy/60">내용</span>
          <textarea
            value={body}
            onChange={(event) => setBody(event.target.value)}
            maxLength={NOTICE_BODY_MAX}
            rows={5}
            placeholder={'학부모님께 알리는 내용을 적어 주세요.\n줄을 바꿔도 그대로 보여요.'}
            className="mt-1 w-full resize-y rounded-xl border border-blue-line bg-white px-3 py-2.5 text-[13.5px] leading-relaxed text-navy placeholder:text-navy/30 focus:outline-none focus:ring-2 focus:ring-blue-brand/30"
          />
          <span className="mt-1 block text-right text-[10px] font-semibold text-navy/35 tabular">
            {body.length}/{NOTICE_BODY_MAX} · {NOTICE_ADMIN_BODY_MAX_HINT}
          </span>
        </label>

        {formError && (title || body) ? (
          <p className="mt-1 rounded-xl bg-amber-50 px-3 py-2 text-[11.5px] font-semibold text-amber-800">{formError}</p>
        ) : null}

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void send()}
            disabled={!canSend}
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-navy px-5 text-[14px] font-bold text-white shadow-soft transition active:scale-[0.99] disabled:opacity-40"
          >
            {busy === 'send' ? <Spinner className="h-4 w-4 border-white/40 border-t-white" /> : null}
            {busy === 'send' ? '보내는 중…' : '공지 보내기'}
          </button>
          <span className="text-[11px] font-semibold text-navy/40">보내면 학생 화면 팝업과 알림이 함께 나가요</span>
        </div>

        <div className="mt-3 rounded-xl bg-blue-soft/50 px-3 py-2 text-[11px] leading-relaxed text-navy/55">
          학생 화면 홈 위쪽 <strong className="font-bold text-navy/70">{NOTICE_HOME_BUTTON}</strong> 을 누르면 지난 공지도
          모두 볼 수 있어요. 숨긴 공지는 목록에서 빠지고, 지운 공지는 완전히 사라져요.
        </div>

        {note ? (
          <p className={`mt-2 rounded-xl px-3 py-2 text-[11.5px] font-semibold leading-relaxed ${NOTE_STYLE[note.tone]}`}>
            {note.text}
          </p>
        ) : null}
      </AdminSection>

      <AdminSection title="지난 공지" description="최근 공지부터 보여요. 숨기면 학생 화면에서만 빠지고 글은 남아요.">
        {loading ? (
          <LoadingBlock label="공지를 불러오는 중…" />
        ) : error ? (
          <ErrorBlock message={error} onRetry={() => void load()} />
        ) : notices.length === 0 ? (
          <EmptyBlock message="아직 보낸 공지가 없어요." />
        ) : (
          <ul className="space-y-2">
            {notices.map((notice) => (
              <li key={notice.id} className="rounded-2xl border border-blue-line bg-white px-3.5 py-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="break-keep text-[13.5px] font-bold leading-snug text-navy">{notice.title}</p>
                    <p className="mt-0.5 text-[10.5px] font-semibold text-navy/40 tabular">
                      {noticeDayText(notice.created_at)}
                      {notice.created_by ? ` · ${notice.created_by}` : ''}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      notice.active ? 'bg-[#E9F7EE] text-[#1F7A45]' : 'bg-[#EEF1F7] text-navy/45'
                    }`}
                  >
                    {notice.active ? '보이는 중' : '숨김'}
                  </span>
                </div>
                <p className="mt-1.5 line-clamp-3 whitespace-pre-wrap break-keep text-[12px] leading-relaxed text-navy/60">
                  {notice.body}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => void toggleActive(notice)}
                    disabled={busy !== null}
                    className="rounded-full border border-blue-line bg-white px-3 py-1 text-[11px] font-bold text-navy/65 transition hover:bg-blue-soft disabled:opacity-40"
                  >
                    {busy === notice.id ? '바꾸는 중…' : notice.active ? '숨기기' : '다시 보이기'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void remove(notice)}
                    disabled={busy !== null}
                    className="rounded-full border border-red-200 bg-white px-3 py-1 text-[11px] font-bold text-red-500 transition hover:bg-red-50 disabled:opacity-40"
                  >
                    지우기
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </AdminSection>
    </div>
  )
}
