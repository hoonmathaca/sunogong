/**
 * 검은용이 실제로 나온 순간의 등장 창.
 *
 * · 일반용 뽑기·무지개용 합성에서 검은용이 함께 나오면(`bonus_black`) 이 창이 뜬다.
 * · 홈의 `???` 칸에는 물음표만 있고, 전설 세 줄은 이 창에서 처음 보여 준다.
 * · 검은용 1마리 = 시크릿쿠폰 1장이라는 안내와 '좋아!' 버튼만 둔다.
 */
import { Modal } from '../components/Modal'
import { BLACK_DRAGON, BLACK_DRAGON_LEGEND_DISPLAY_LINES } from '../lib/kintounBoard'

interface BlackDragonRevealModalProps {
  open: boolean
  onClose: () => void
}

export function BlackDragonRevealModal({ open, onClose }: BlackDragonRevealModalProps): JSX.Element {
  return (
    <Modal
      open={open}
      title="???"
      onClose={onClose}
      footer={
        <button type="button" className="btn-navy px-5" onClick={onClose}>
          좋아!
        </button>
      }
    >
      <div className="relative flex flex-col items-center pb-1 pt-2">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-8 h-40 w-40 rounded-full bg-[#252A38]/20 blur-2xl"
        />
        <img
          src={BLACK_DRAGON.icon}
          alt="검은용"
          className="shenron-summon relative h-48 w-48 drop-shadow-[0_10px_22px_rgba(20,22,30,0.45)]"
        />
        <p className="relative mt-2 text-center font-round text-[16px] font-extrabold text-[#252A38]">
          어둠 속에서 검은용이 나타났어요!
        </p>
        {/* 전설 다섯 줄 — 어절에서 끊어 360px 에서도 외톨이 줄이 없다 */}
        <div
          className="relative mt-2 w-full break-keep rounded-xl bg-[#252A38]/[0.04] px-2.5 py-2 text-center text-[11px] font-semibold leading-[1.6] text-[#252A38]/65"
          data-black-dragon-legend=""
        >
          {BLACK_DRAGON_LEGEND_DISPLAY_LINES.map((line) => (
            <span key={line} className="block">
              {line}
            </span>
          ))}
        </div>
        <p className="relative mt-2 text-center text-[12px] font-semibold text-navy/55">
          검은용 1마리를 시크릿쿠폰 1장으로 바꿀 수 있어요.
        </p>
      </div>
    </Modal>
  )
}
