import { useEffect, useRef, useState } from 'react'
import { Spinner } from '../components/Keypad'
import { AI_DISCLAIMER } from '../lib/curriculum'
import * as questionsApi from '../lib/questions'
import {
  AI_FEEDBACK_CONFUSED_LABEL,
  AI_FEEDBACK_CONFUSED_NOTICE,
  AI_FEEDBACK_SWITCH_TO_CONFUSED,
  AI_FEEDBACK_SWITCH_TO_UNDERSTOOD,
  AI_FEEDBACK_UNDERSTOOD_LABEL,
  AI_FEEDBACK_UNDERSTOOD_NOTICE,
  aiFeedbackOf,
  canRequestAiAnswer,
  formatQuestionTime,
  isAnswered,
  type AiFeedback,
} from '../lib/questionBoard'
import type { StudyQuestion } from '../lib/types'

interface AiAnswerBlockProps {
  question: StudyQuestion
  /** 질문에 저장된 과정이 없을 때 함께 보낼 과정 (학생이 고른 것) */
  course?: string | null
  /** AI 풀이를 받으면 목록의 그 질문을 갱신한다 (AI 가 붙인 질문방 제목도 함께 온다) */
  onSaved?: (questionId: string, answer: string, answeredAt: string | null, roomTitle?: string | null) => void
  /** 풀이를 만드는 동안 부모가 다른 창을 닫지 않게 알려 준다 */
  onBusyChange?: (busy: boolean) => void
  /** 학생이 이해 여부를 고르면 목록의 그 질문을 갱신한다 (2026-12-08) */
  onFeedbackChange?: (questionId: string, feedback: AiFeedback, at: string | null) => void
  compact?: boolean
}

/**
 * 🤖 AI 선오공이의 풀이 — 「AI에게 물어보기」 버튼과 받은 풀이를 함께 보여 준다.
 *
 * · 풀이는 서버(api/ask-ai.ts)가 Claude Haiku 5.5 로 만들고 DB 에 저장한다.
 *   이미 저장된 풀이가 있으면 다시 부르지 않고 그대로 보여 준다 (중복 과금 방지).
 * · AI 답변은 틀릴 수 있으니 항상 안내 문구를 함께 보여 준다.
 * · 선생님(선오공이) 답변과는 다른 칸으로 두어, 선생님 답변이 먼저 잘 보이게 한다.
 * · **선생님이 이미 답변을 단 질문에는 「AI에게 물어보기」 버튼을 보여 주지 않는다** — 이미 받아 둔 AI 풀이는
 *   그대로 보여 준다 (2026-12-09 원장님: "선생님답변을 먼저 받은건 ai답변을 못받게 막아").
 */
export function AiAnswerBlock({
  question,
  course,
  onSaved,
  onBusyChange,
  onFeedbackChange,
  compact = false,
}: AiAnswerBlockProps): JSX.Element | null {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [answer, setAnswer] = useState((question.ai_answer ?? '').trim())
  const [answeredAt, setAnsweredAt] = useState<string | null>(question.ai_answered_at ?? null)
  /* 학생이 고른 반응 — 😊 understood / 🤔 still_confused (2026-12-08) */
  const [feedback, setFeedback] = useState<AiFeedback | null>(aiFeedbackOf(question))
  const [feedbackBusy, setFeedbackBusy] = useState(false)
  const [feedbackError, setFeedbackError] = useState<string | null>(null)
  const aliveRef = useRef(true)

  useEffect(() => {
    aliveRef.current = true
    return () => {
      aliveRef.current = false
    }
  }, [])

  /* 다른 곳(관리자 화면·다른 기기)에서 풀이가 저장돼 목록이 새로 와도 따라간다 */
  useEffect(() => {
    if (question.ai_answer && question.ai_answer.trim() && question.ai_answer.trim() !== answer) {
      setAnswer(question.ai_answer.trim())
      setAnsweredAt(question.ai_answered_at ?? null)
    }
  }, [question.ai_answer, question.ai_answered_at, answer])

  /* 목록이 새로 와서 저장된 반응이 다르면 따라간다 */
  useEffect(() => {
    setFeedback(aiFeedbackOf(question))
  }, [question.id, question.ai_feedback])

  useEffect(() => {
    onBusyChange?.(busy)
  }, [busy, onBusyChange])

  const pickFeedback = async (next: AiFeedback) => {
    if (feedbackBusy || next === feedback) return
    setFeedbackBusy(true)
    setFeedbackError(null)
    const res = await questionsApi.setQuestionAiFeedback(question.id, question.student_id, next)
    if (!aliveRef.current) return
    setFeedbackBusy(false)
    if (!res.ok) {
      setFeedbackError(res.error)
      return
    }
    setFeedback(next)
    onFeedbackChange?.(question.id, next, res.data.ai_feedback_at ?? null)
  }

  const ask = async () => {
    if (busy) return
    setBusy(true)
    setError(null)
    const res = await questionsApi.askAi(question.id, course ?? question.curriculum ?? null)
    if (!aliveRef.current) return
    setBusy(false)
    if (!res.ok) {
      setError(res.error)
      return
    }
    setAnswer(res.data.answer)
    setAnsweredAt(res.data.answeredAt)
    onSaved?.(question.id, res.data.answer, res.data.answeredAt, res.data.roomTitle ?? null)
  }

  /* 선생님이 「AI 답변으로 완료」한 질문 — 선생님 답변 칸에 같은 글이 이미 보이므로 두 번 보여 주지 않는다 */
  const teacherAnswer = (question.answer ?? '').trim()
  if (answer && teacherAnswer && teacherAnswer === answer) {
    return (
      <div
        data-ai-answer-adopted={question.id}
        className="mx-3 mb-3 rounded-2xl border border-[#1D4A9B]/10 bg-[#F7FAFF] px-3 py-2 text-[10.5px] font-semibold leading-snug text-[#1D4A9B]/70"
      >
        🤖 이 풀이는 AI가 쓰고 선생님이 확인해서 답변으로 보냈어요. ⚠️ {AI_DISCLAIMER}
      </div>
    )
  }

  if (answer) {
    /* 선생님 답변이 아직 없을 때만 학생이 이해 여부를 고를 수 있다 */
    const canFeedback = !isAnswered(question)
    return (
      <div
        data-ai-answer={question.id}
        className={`mx-3 mb-3 rounded-2xl border border-[#1D4A9B]/10 bg-[#EEF4FF] ${compact ? 'p-3' : 'p-3.5'}`}
      >
        <div className="flex items-center gap-1.5">
          <span className="text-[14px] leading-none" aria-hidden="true">
            🤖
          </span>
          <p className="text-[12px] font-bold text-[#1D4A9B]">AI 선오공이의 풀이</p>
          <span className="ml-auto text-[10px] font-semibold text-[#1D4A9B]/50">
            {formatQuestionTime(answeredAt)}
          </span>
        </div>
        <p className="mt-1.5 whitespace-pre-wrap text-[13.5px] leading-relaxed text-navy">{answer}</p>
        <p className="mt-2 rounded-xl bg-white/80 px-2.5 py-1.5 text-[10.5px] font-semibold leading-snug text-[#1D4A9B]/70">
          ⚠️ {AI_DISCLAIMER}
        </p>

        {canFeedback ? (
          <div
            data-ai-feedback={feedback ?? 'none'}
            className={`mt-2 rounded-xl border p-2.5 ${
              feedback === 'still_confused'
                ? 'border-[#E0453E]/25 bg-[#FFF6F5]'
                : feedback === 'understood'
                  ? 'border-[#1F9D55]/25 bg-[#F4FBF6]'
                  : 'border-[#1D4A9B]/12 bg-white/85'
            }`}
          >
            {feedback ? (
              <>
                <p
                  data-ai-feedback-notice={feedback}
                  className={`break-keep text-[11.5px] font-bold leading-snug ${
                    feedback === 'still_confused' ? 'text-[#B23A34]' : 'text-[#17804A]'
                  }`}
                >
                  {feedback === 'still_confused' ? AI_FEEDBACK_CONFUSED_NOTICE : AI_FEEDBACK_UNDERSTOOD_NOTICE}
                </p>
                <button
                  type="button"
                  data-ai-feedback-switch={feedback === 'still_confused' ? 'understood' : 'still_confused'}
                  onClick={() => void pickFeedback(feedback === 'still_confused' ? 'understood' : 'still_confused')}
                  disabled={feedbackBusy}
                  className="mt-1.5 inline-flex items-center gap-1 text-[10.5px] font-bold text-[#1D4A9B]/60 underline decoration-[#1D4A9B]/25 underline-offset-2 disabled:opacity-50"
                >
                  {feedbackBusy ? '저장 중…' : feedback === 'still_confused' ? AI_FEEDBACK_SWITCH_TO_UNDERSTOOD : AI_FEEDBACK_SWITCH_TO_CONFUSED}
                </button>
              </>
            ) : (
              <>
                <p className="break-keep text-[11px] font-bold leading-snug text-[#1D4A9B]/70">
                  이 풀이를 보고 이해가 됐나요?
                </p>
                <div className="mt-1.5 flex gap-1.5">
                  <button
                    type="button"
                    data-ai-feedback-option="understood"
                    onClick={() => void pickFeedback('understood')}
                    disabled={feedbackBusy}
                    className="h-9 flex-1 rounded-lg border border-[#1F9D55]/30 bg-white text-[11.5px] font-bold text-[#17804A] shadow-sm transition active:scale-[0.99] disabled:opacity-50"
                  >
                    {AI_FEEDBACK_UNDERSTOOD_LABEL}
                  </button>
                  <button
                    type="button"
                    data-ai-feedback-option="still_confused"
                    onClick={() => void pickFeedback('still_confused')}
                    disabled={feedbackBusy}
                    className="h-9 flex-1 rounded-lg border border-[#E0453E]/30 bg-white text-[11.5px] font-bold text-[#B23A34] shadow-sm transition active:scale-[0.99] disabled:opacity-50"
                  >
                    {AI_FEEDBACK_CONFUSED_LABEL}
                  </button>
                </div>
              </>
            )}
            {feedbackError ? (
              <p className="mt-1.5 rounded-lg bg-red-50 px-2 py-1 text-[10.5px] font-semibold leading-snug text-red-500">
                {feedbackError}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    )
  }

  /* 선생님이 이미 답변을 단 질문 — AI 풀이를 새로 받는 버튼을 렌더하지 않는다.
   * 이미 받아 둔 AI 풀이는 위에서 그대로 보여 준 뒤 여기로 내려온다. */
  if (!canRequestAiAnswer(question)) return null

  return (
    <div className="mx-3 mb-3 rounded-2xl border border-[#1D4A9B]/10 bg-[#F7FAFF] p-3">
      <button
        type="button"
        data-ai-ask={question.id}
        onClick={() => void ask()}
        disabled={busy}
        className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-[#1D4A9B] text-[13.5px] font-bold text-white shadow-sm transition active:scale-[0.99] disabled:opacity-60"
      >
        {busy ? (
          <>
            <Spinner className="h-4 w-4 border-white/40 border-t-white" />
            풀이를 쓰고 있어요…
          </>
        ) : (
          <>🤖 AI에게 물어보기</>
        )}
      </button>
      {busy ? (
        <p className="mt-1.5 text-[10.5px] font-semibold text-[#1D4A9B]/60">
          {questionsApi.AI_THINKING_MESSAGE} (10~20초 정도 걸려요)
        </p>
      ) : (
        <p className="mt-1.5 text-[10.5px] font-semibold leading-snug text-[#1D4A9B]/60">
          {course ? `${course} 과정 안에서 풀어 드려요. ` : ''}
          {AI_DISCLAIMER}
        </p>
      )}
      {error ? (
        <p className="mt-1.5 rounded-xl bg-red-50 px-2.5 py-1.5 text-[11px] font-semibold leading-snug text-red-500">
          {error}
        </p>
      ) : null}
    </div>
  )
}
