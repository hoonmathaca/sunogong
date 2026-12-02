import { useEffect, useState } from 'react'
import { Keypad } from '../components/Keypad'
import { Modal } from '../components/Modal'
import {
  HOMEWORK_NO_PHOTO_CONFIRM,
  HOMEWORK_SUBMIT_GUIDE,
  formatSubmissionTime,
  homeworkSubmitProblem,
  needsNoPhotoConfirm,
  submissionLine,
} from '../lib/homeworkBoard'
import { problemsFromInput, pendingProblemSummary, appendProblemDigit, PROBLEMS_LIMIT_MESSAGE, problemsOverLimit } from '../lib/pauseWatch'
import { HomeworkPhotoPicker } from './HomeworkPhotoPicker'
import { useHomeworkPhotos } from './useHomeworkPhotos'
import type { PendingItem } from './usePendingProblems'

interface PendingProblemsModalProps {
  studentId: string
  item: PendingItem
  busy?: boolean
  error?: string | null
  onSubmit: (problems: number, photoPaths: string[]) => void
  onSkip: () => void
}

/**
 * 쉬는 시간이 60분을 넘어 자동으로 마무리된 지난 공부 — 다음 접속 때 한 번 물어본다.
 * · 숙제 공부: 공부한 페이지 사진과 문제 수를 함께 내서 선생님 확인(승인)을 받는다.
 *
 * ※ 2026-12-02 원장님 지시("학원공부는 푼문제수 입력 안함") 이후 학원 공부는 이 창으로 오지 않는다
 *   (usePendingProblems · mergePendingItems 가 학원 세션을 걸러 낸다).
 *   아래 학원 갈래는 옛 화면과의 호환을 위해 남겨 둔다.
 *
 * 숙제 사진은 고르는 즉시 1장씩 올리고 제출 줄에 저장한다 — 카메라 앱을 열다 탭이
 * 튕겨도 찍어 둔 사진이 남아 있어 다시 들어와 이어서 낼 수 있다.
 */
export function PendingProblemsModal({
  studentId,
  item,
  busy = false,
  error = null,
  onSubmit,
  onSkip,
}: PendingProblemsModalProps): JSX.Element {
  const isHomework = item.type === 'homework'
  const submission = item.type === 'homework' ? item.submission : null
  const [problems, setProblems] = useState('')
  /* 999를 넘기는 자리를 눌렀을 때 잠깐 보여 주는 안내 */
  const [limitNotice, setLimitNotice] = useState<string | null>(null)
  /* 사진 0장으로 제출을 눌렀을 때 한 번 더 묻는 창 */
  const [photoConfirmOpen, setPhotoConfirmOpen] = useState(false)

  const photoDraft = useHomeworkPhotos({
    studentId,
    submissionId: submission?.id ?? null,
    autoRestore: isHomework,
    initial: submission
      ? {
          photoPaths: submission.photo_paths,
          problems: submission.draft_problems ?? null,
          open: false,
        }
      : null,
  })

  /* 서버에 저장돼 있던 문제 수를 입력칸에 그대로 채운다 (탭이 튕겨 다시 들어온 경우) */
  useEffect(() => {
    if (!isHomework || !photoDraft.problems) return
    setProblems((prev) => prev || photoDraft.problems)
  }, [isHomework, photoDraft.problems])

  const pushDigit = (digit: string) => {
    const next = appendProblemDigit(problems, digit)
    if (next.blocked) {
      setLimitNotice(PROBLEMS_LIMIT_MESSAGE)
      return
    }
    setLimitNotice(null)
    setProblems(next.text)
    if (isHomework) photoDraft.setProblems(next.text)
  }
  const popDigit = () => {
    setLimitNotice(null)
    const next = problems.slice(0, -1)
    setProblems(next)
    if (isHomework) photoDraft.setProblems(next)
  }

  /** photoConfirmed — 사진 0장 확인 창에서 「그래도 제출」을 누른 경우 true */
  const save = async (photoConfirmed = false) => {
    const count = problemsFromInput(problems)
    if (problemsOverLimit(problems)) {
      setLimitNotice(PROBLEMS_LIMIT_MESSAGE)
      return
    }
    if (isHomework) {
      const invalid = homeworkSubmitProblem(count, photoDraft.items.length)
      if (invalid) return
      /* 사진이 0장이면 바로 내지 않고 한 번 더 묻는다 (취소하면 이 창으로 돌아온다) */
      if (needsNoPhotoConfirm(photoDraft.items.length, photoConfirmed)) {
        setPhotoConfirmOpen(true)
        return
      }
      const flushed = await photoDraft.flush()
      if (!flushed.ok) return
      onSubmit(count, flushed.paths)
      return
    }
    onSubmit(count, [])
  }

  return (
    <>
    <Modal
      open
      title={isHomework ? '지난 숙제 공부 제출' : '지난번 푼 문제 수'}
      description={
        isHomework
          ? HOMEWORK_SUBMIT_GUIDE
          : '자동으로 마무리된 공부예요. 푼 문제 수를 알려주면 통계와 랭킹에 바로 들어가요.'
      }
      onClose={() => {
        if (photoConfirmOpen) return
        onSkip()
      }}
      footer={
        <button type="button" className="btn-outline" onClick={onSkip} disabled={busy}>
          건너뛰기
        </button>
      }
    >
      <div className="rounded-2xl bg-blue-soft px-4 py-3 text-center text-[13px] font-semibold leading-snug text-navy/70">
        {isHomework && submission ? (
          <>
            {submissionLine(submission)}
            <br />
            <span className="text-[11.5px] font-semibold text-navy/50">
              낸 뒤 선생님이 확인하면 오늘 기록에 들어가요 · {formatSubmissionTime(submission.ended_at ?? submission.submitted_at)} 마무리
            </span>
          </>
        ) : item.type === 'academy' ? (
          pendingProblemSummary(item.session)
        ) : null}
      </div>

      {isHomework ? (
        <div className="mt-3 rounded-2xl bg-[#FFF1F0] px-3 py-2.5">
          <HomeworkPhotoPicker
            photos={photoDraft.items}
            onAdd={(files) => {
              void photoDraft.addFiles(files)
            }}
            onRemove={photoDraft.remove}
            disabled={busy}
          />
          {photoDraft.loading ? (
            <p className="mt-1.5 text-[10.5px] font-semibold text-navy/40">찍어 둔 사진을 불러오는 중이에요…</p>
          ) : null}
        </div>
      ) : null}

      <div className="mt-3 flex items-center justify-center rounded-2xl bg-white py-4 shadow-soft">
        <span className="text-[40px] font-extrabold leading-none text-navy tabular">
          {problems === '' ? '0' : problems}
        </span>
        <span className="ml-2 text-sm font-semibold text-navy/50">문제</span>
      </div>

      {limitNotice ? (
        <p className="mt-2 break-words rounded-2xl bg-[#FFF6DA] px-3 py-2 text-center text-[11.5px] font-semibold leading-snug text-[#7A5B00]">
          {limitNotice}
        </p>
      ) : null}

      <p className="mt-2 text-center text-[12px] font-semibold text-navy/45">
        {isHomework
          ? '세 문제가 안 됐으면 0을 누르고 사진 없이 저장해도 돼요.'
          : '세 문제가 안 됐으면 0을 누르고 저장해도 돼요.'}
      </p>

      {photoDraft.error ? (
        <p className="mt-2 break-words rounded-2xl bg-red-50 px-3 py-2 text-center text-[12px] text-red-500">{photoDraft.error}</p>
      ) : null}

      {error ? (
        <p className="mt-2 break-words rounded-2xl bg-red-50 px-3 py-2 text-center text-[12px] text-red-500">{error}</p>
      ) : null}

      <div className="mt-4">
        <Keypad
          onDigit={pushDigit}
          onBackspace={popDigit}
          onConfirm={() => void save()}
          confirmLabel={isHomework ? '제출' : '저장'}
          busy={busy || photoDraft.uploading}
        />
      </div>
    </Modal>

    {/* 사진 0장 확인 — 사진 없이 내면 반려될 수 있다고 한 번 더 묻는다 */}
    <Modal
      open={isHomework && photoConfirmOpen}
      title="사진 없이 제출할까요?"
      onClose={() => setPhotoConfirmOpen(false)}
      footer={
        <>
          <button type="button" className="btn-outline" onClick={() => setPhotoConfirmOpen(false)} disabled={busy || photoDraft.uploading}>
            취소
          </button>
          <button
            type="button"
            className="btn-navy"
            onClick={() => {
              setPhotoConfirmOpen(false)
              void save(true)
            }}
            disabled={busy || photoDraft.uploading}
          >
            그래도 제출
          </button>
        </>
      }
    >
      <p className="rounded-2xl bg-[#FFF6DA] px-4 py-3 text-center text-[13px] font-semibold leading-relaxed text-[#7A5B00]">
        {HOMEWORK_NO_PHOTO_CONFIRM}
      </p>
    </Modal>
    </>
  )
}
