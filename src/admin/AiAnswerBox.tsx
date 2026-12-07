import { useState } from 'react'
import { formatQuestionTime } from '../lib/questionBoard'

interface AiAnswerBoxProps {
  /** AI 가 쓴 풀이 전문 */
  text: string
  /** AI 풀이를 만든 시각 */
  answeredAt: string | null
}

/**
 * 관리자 질문함의 「🤖 AI 선오공이 풀이」 칸.
 *
 * 예전에는 `line-clamp-4` 로 네 줄에서 잘려(...) 관리자가 풀이 뒷부분을 읽을 수 없었다(원장님 제보, 2026-12-07).
 * 지금은 **기본 펼침**이고, 길면 칸 안에서 스크롤해서 끝까지 읽는다. 「접기」로 카드를 짧게 볼 수도 있다.
 */
export function AiAnswerBox({ text, answeredAt }: AiAnswerBoxProps): JSX.Element {
  const [open, setOpen] = useState(true)
  const lines = text.split('\n').length
  const long = text.length > 240 || lines > 4

  return (
    <div
      data-ai-box="true"
      data-ai-expanded={open ? 'on' : 'off'}
      data-ai-chars={text.length}
      className="mx-3 mt-2 rounded-xl border border-[#1D4A9B]/10 bg-[#EEF4FF] p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-bold text-[#1D4A9B]">🤖 AI 선오공이 풀이 (학생이 참고했어요)</p>
        <p className="shrink-0 text-[10px] font-semibold text-[#1D4A9B]/45">{formatQuestionTime(answeredAt)}</p>
      </div>
      <p
        data-ai-text="true"
        className={`mt-1 whitespace-pre-wrap break-words text-[12px] leading-relaxed text-navy/75 ${
          open ? 'max-h-[420px] overflow-y-auto pr-1' : 'line-clamp-4 overflow-hidden'
        }`}
      >
        {text}
      </p>
      {long ? (
        <button
          type="button"
          data-ai-toggle={open ? 'collapse' : 'expand'}
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          className="mt-1.5 rounded-lg border border-[#1D4A9B]/15 bg-white px-2.5 py-1 text-[10.5px] font-bold text-[#1D4A9B] transition hover:bg-[#E3EDFF]"
        >
          {open ? '접기' : `전체 보기 (${text.length}자)`}
        </button>
      ) : null}
    </div>
  )
}
