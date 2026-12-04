import { useCallback, useState } from 'react'
import {
  grantedStars,
  panelSentText,
  sendStudentDragonballs,
  type PanelSendNote,
} from '../lib/dragonballSend'
import { DRAGONBALL_MAX_AMOUNT, normalizeGrantAmount } from '../lib/kintounBoard'

/**
 * 숙제관리·질문함의 「바로 드래곤볼 쏘기」 (2026-12-04, 훈출 화면 맞춤).
 *
 * · 목록 위 노란 줄에서 1인당 개수를 정하고(1~99), 카드의 🐉 버튼을 누르면 그 학생에게 바로 쏜다.
 * · 지급은 기존 공용 RPC grant_dragonballs(p_mode 'single')를 그대로 쓴다 —
 *   메모(note)에 어느 화면에서 쐈는지('숙제관리' / '질문함')를 남긴다.
 * · 요청이 끝나기 전에는 모든 버튼을 잠가 연타로 두 번 쏘지 않게 한다.
 */
export interface PanelSendResult {
  ok: boolean
  /** 화면에 띄울 한 줄 (성공: '○○에게 드래곤볼 2개를 쐈어요 (3성구 · 5성구)') */
  message: string
}

export interface DragonballSendState {
  amount: number
  setAmount: (next: number) => void
  /** 지금 쏘는 중인 학생 id (없으면 null) */
  sendingId: string | null
  /** 아무 버튼이나 눌러 요청이 도는 중 */
  sending: boolean
  /** 한 학생에게 바로 쏘기 — 결과 문구를 돌려준다 (화면은 토스트로 띄운다) */
  send: (studentId: string, studentName: string) => Promise<PanelSendResult | null>
}

/** 숙제관리·질문함 한 화면의 쏘기 상태 (개수·요청 중·결과 문구) */
export function useDragonballSend(note: PanelSendNote): DragonballSendState {
  const [amount, setAmountState] = useState(1)
  const [sendingId, setSendingId] = useState<string | null>(null)

  const setAmount = useCallback((next: number) => {
    setAmountState(normalizeGrantAmount(next))
  }, [])

  const send = useCallback(
    async (studentId: string, studentName: string) => {
      if (!studentId || sendingId) return null
      setSendingId(studentId)
      const res = await sendStudentDragonballs(studentId, amount, note)
      setSendingId(null)
      if (!res.ok) return { ok: false, message: res.error }
      return {
        ok: true,
        message: panelSentText(studentName, res.data.amount ?? amount, grantedStars(res.data, studentId)),
      }
    },
    [amount, note, sendingId],
  )

  return { amount, setAmount, sendingId, sending: sendingId !== null, send }
}

/** − 개수 + — 노란 줄과 답변 창 안에서 함께 쓴다 */
export function DragonballAmountControl({
  amount,
  onChange,
  disabled = false,
}: {
  amount: number
  onChange: (next: number) => void
  disabled?: boolean
}): JSX.Element {
  return (
    <span className="inline-flex items-center gap-1 align-middle" data-dragonball-amount="true">
      <button
        type="button"
        aria-label="1개 줄이기"
        disabled={disabled}
        onClick={() => onChange(normalizeGrantAmount(amount) - 1)}
        className="flex h-6 w-6 items-center justify-center rounded-full border border-[#E8C57E] bg-white text-[13px] font-extrabold leading-none text-[#7A4A00] transition active:scale-95 disabled:opacity-40"
      >
        −
      </button>
      <input
        type="number"
        min={1}
        max={DRAGONBALL_MAX_AMOUNT}
        value={amount}
        aria-label="쏠 드래곤볼 개수"
        disabled={disabled}
        onChange={(event) => onChange(normalizeGrantAmount(event.target.value))}
        className="w-10 rounded-full border border-[#E8C57E] bg-white px-1 py-0.5 text-center text-[12.5px] font-extrabold text-[#7A4A00] tabular focus:outline-none focus:ring-2 focus:ring-[#F7A93B]/40 disabled:opacity-60"
      />
      <button
        type="button"
        aria-label="1개 늘리기"
        disabled={disabled}
        onClick={() => onChange(normalizeGrantAmount(amount) + 1)}
        className="flex h-6 w-6 items-center justify-center rounded-full border border-[#E8C57E] bg-white text-[13px] font-extrabold leading-none text-[#7A4A00] transition active:scale-95 disabled:opacity-40"
      >
        +
      </button>
    </span>
  )
}

/** 목록 위 노란 줄 — 「🐉 드래곤볼 쏘기 · 1인당 − 1 + 개 · 안내」 */
export function DragonballSendBar({
  amount,
  onAmountChange,
  hint,
  disabled = false,
}: {
  amount: number
  onAmountChange: (next: number) => void
  /** 이 화면에서 어디를 누르면 쏘는지 */
  hint: string
  disabled?: boolean
}): JSX.Element {
  return (
    <div
      data-dragonball-bar="true"
      className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-2xl border border-[#F3C978] bg-gradient-to-r from-[#FFF9EC] to-[#FFEDC9] px-3 py-2"
    >
      <span className="shrink-0 text-[12px] font-extrabold text-[#7A4A00]">
        <span aria-hidden="true">🐉</span> 드래곤볼 쏘기
      </span>
      <span className="shrink-0 text-[11.5px] font-bold text-[#8A6A00]">1인당</span>
      <DragonballAmountControl amount={amount} onChange={onAmountChange} disabled={disabled} />
      <span className="shrink-0 text-[11.5px] font-bold text-[#8A6A00]">개</span>
      <span className="min-w-0 basis-full text-[10.5px] font-semibold leading-snug text-[#A97516] lg:basis-auto">
        {hint}
      </span>
    </div>
  )
}

/** 숙제 카드 오른쪽의 세로 버튼 — 🐉 · N개 쏘기 */
export function DragonballCardSendButton({
  amount,
  studentName,
  sending = false,
  disabled = false,
  onSend,
}: {
  amount: number
  studentName: string
  sending?: boolean
  disabled?: boolean
  onSend: () => void
}): JSX.Element {
  return (
    <button
      type="button"
      data-dragonball-send="card"
      aria-label={`${studentName}에게 드래곤볼 ${amount}개 쏘기`}
      disabled={disabled || sending}
      onClick={(event) => {
        /* 카드 본문(검토 창)으로 번지지 않게 */
        event.stopPropagation()
        onSend()
      }}
      className="flex w-[58px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-2xl border border-[#F3C978] bg-[#FFF8E8] px-1 py-1.5 text-[#B07A00] transition active:scale-[0.97] hover:bg-[#FFF1D6] disabled:opacity-45"
    >
      <span className="text-[14px] leading-none" aria-hidden="true">
        🐉
      </span>
      <span className="break-keep text-center text-[10px] font-extrabold leading-[1.15]">
        {sending ? '쏘는 중' : `${amount}개 쏘기`}
      </span>
    </button>
  )
}

/** 질문 카드 하단의 알약 버튼 — 🐉 드래곤볼 N개 쏘기 */
export function DragonballPillButton({
  amount,
  studentName,
  sending = false,
  disabled = false,
  onSend,
}: {
  amount: number
  studentName: string
  sending?: boolean
  disabled?: boolean
  onSend: () => void
}): JSX.Element {
  return (
    <button
      type="button"
      data-dragonball-send="pill"
      aria-label={`${studentName}에게 드래곤볼 ${amount}개 쏘기`}
      disabled={disabled || sending}
      onClick={(event) => {
        event.stopPropagation()
        onSend()
      }}
      className="inline-flex items-center gap-1 rounded-full border border-[#F3C978] bg-[#FFF8E8] px-2.5 py-1 text-[11px] font-extrabold text-[#B07A00] transition active:scale-[0.97] hover:bg-[#FFF1D6] disabled:opacity-45"
    >
      <span aria-hidden="true">🐉</span>
      {sending ? '쏘는 중…' : `드래곤볼 ${amount}개 쏘기`}
    </button>
  )
}

/** 답변 달기 창 안의 줄 — 「🐉 이 학생에게 드래곤볼 · 개수 − 1 + 개 · 쏘기」 */
export function DragonballAskRow({
  amount,
  onAmountChange,
  studentName,
  sending = false,
  disabled = false,
  onSend,
}: {
  amount: number
  onAmountChange: (next: number) => void
  studentName: string
  sending?: boolean
  disabled?: boolean
  onSend: () => void
}): JSX.Element {
  return (
    <div
      data-dragonball-send="ask"
      className="flex flex-wrap items-center gap-x-2 gap-y-1.5 rounded-2xl border border-[#F3C978] bg-[#FFF8E8] px-3 py-2"
    >
      <span className="shrink-0 text-[12px] font-extrabold text-[#7A4A00]">
        <span aria-hidden="true">🐉</span> 이 학생에게 드래곤볼
      </span>
      <span className="shrink-0 text-[11px] font-bold text-[#8A6A00]">개수</span>
      <DragonballAmountControl amount={amount} onChange={onAmountChange} disabled={disabled} />
      <span className="shrink-0 text-[11px] font-bold text-[#8A6A00]">개</span>
      <button
        type="button"
        aria-label={`${studentName}에게 드래곤볼 ${amount}개 쏘기`}
        disabled={disabled || sending}
        onClick={(event) => {
          event.stopPropagation()
          onSend()
        }}
        className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-full bg-[#F08C00] px-3.5 py-1.5 text-[11.5px] font-extrabold text-white shadow-soft transition active:scale-[0.97] disabled:opacity-50"
      >
        <span aria-hidden="true">🐉</span>
        {sending ? '쏘는 중…' : '쏘기'}
      </button>
    </div>
  )
}
