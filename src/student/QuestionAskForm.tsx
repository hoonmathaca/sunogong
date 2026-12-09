import { useCallback, useEffect, useRef, useState } from 'react'
import { useImeField } from '../components/ImeField'
import { Spinner } from '../components/Keypad'
import { PhotoCaptureButton } from '../components/PhotoCaptureButton'
import { PhotoInputButton } from '../components/PhotoInputButton'
import { AI_DISCLAIMER, courseForSave, defaultCourseFor, initialCourse, isCourse, lastCourseKey, parseLastCourse } from '../lib/curriculum'
import { prepareQuestionImage } from '../lib/imageCompress'
import * as questionsApi from '../lib/questions'
import { QUESTION_MEMO_MAX } from '../lib/questionBoard'
import { kstDateString } from '../lib/time'
import type { StudyQuestion } from '../lib/types'
import { AiAnswerBlock } from './AiAnswerBlock'
import { CoursePicker } from './CoursePicker'

interface QuestionAskFormProps {
  studentId: string
  /** 학생 학년 — 과정 기본값을 이 학년·지금 학기로 고른다 */
  grade?: string | null
  /** 질문이 올라갔을 때 */
  onSubmitted?: (question: StudyQuestion) => void
  /** 올린 자리에서 AI 풀이를 받았을 때 — 아래 질문 카드도 같이 갱신한다 (roomTitle 은 AI 가 붙인 질문방 제목) */
  onAiAnswered?: (questionId: string, answer: string, answeredAt: string | null, roomTitle?: string | null) => void
  /** 올린 자리에서 이해 여부를 골랐을 때 — 아래 질문 카드 배지도 같이 바꾼다 (2026-12-08) */
  onFeedbackChanged?: (questionId: string, feedback: 'understood' | 'still_confused', at: string | null) => void
  /** 올리는 중인지 (타이머 화면에서 창을 닫지 않게) */
  onBusyChange?: (busy: boolean) => void
  compact?: boolean
}

/** 한국 시간 기준 지금 몇 월인지 (학기 계산용) */
function kstMonthNow(): number {
  const month = Number(kstDateString().slice(5, 7))
  return Number.isFinite(month) && month >= 1 && month <= 12 ? month : new Date().getMonth() + 1
}

/** 이 기기에 남긴 마지막 과정 (없거나 잘못된 값이면 '') */
function readLastCourse(studentId: string): string {
  try {
    return parseLastCourse(window.localStorage.getItem(lastCourseKey(studentId)))
  } catch {
    return ''
  }
}

/** 마지막으로 고른 과정을 이 기기에 남긴다 — 다음 질문에 이어서 눌러 둔다 */
function rememberCourse(studentId: string, course: string): void {
  const value = (course ?? '').trim()
  if (!isCourse(value)) return
  try {
    window.localStorage.setItem(lastCourseKey(studentId), value)
  } catch {
    /* 저장 실패해도 이번 질문은 그대로 */
  }
}

/**
 * 문제 사진 + 한 줄 메모를 받아 질문을 올리는 폼.
 *
 * 사진은 고르는 그 자리에서 브라우저에서 줄여(JPEG) 들고 있는다 — 미리 보기도 원본(수 MB)이 아니라
 * 줄인 사진으로 그려서, 고화소 사진을 화면에 다시 열며 메모리가 늘어나는 일을 막는다.
 * 「📷 사진 찍기」는 앱 안 카메라로 열려 크롬을 벗어나지 않는다(메모리 부족으로 탭이 죽는 문제).
 */
export function QuestionAskForm({
  studentId,
  grade = null,
  onSubmitted,
  onAiAnswered,
  onFeedbackChanged,
  onBusyChange,
  compact = false,
}: QuestionAskFormProps): JSX.Element {
  const albumRef = useRef<HTMLInputElement | null>(null)
  const previewUrlRef = useRef<string | null>(null)
  const pickTokenRef = useRef(0)
  const [file, setFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [preparing, setPreparing] = useState(false)
  const [memo, setMemo] = useState('')
  /**
   * 어떤 과정 문제인지 — 2026-12-09 원장님 지시:
   *  · 이 기기에 남긴 마지막 과정 → 이 학생이 가장 최근에 올린 질문의 과정 → 없으면 '' (고르지 않음)
   *  · 고르지 않으면 「선택한 과정이 없습니다」로 올라가고(null 저장), AI 풀이는 학생 학년·학기 기본 과정으로 푼다.
   *  · 학년 과정을 미리 강제로 골라 두지 않는다(고르지 않은 질문이 모두 한 과정으로 잡히던 문제).
   */
  const [course, setCourse] = useState('')
  /** 학생이(또는 이어받은 값으로) 과정을 정했는지 — 늦게 온 최근 질문 값이 덮어쓰지 않게 */
  const courseDecided = useRef(false)
  /** 학년에 맞는 기본 과정 — 「자동 선택」 버튼에만 쓴다 (저절로 골라지지 않는다) */
  const autoCourse = defaultCourseFor(grade, kstMonthNow())

  /* 열 때 한 번만: 기기 저장값 → 최근 질문의 과정 */
  useEffect(() => {
    const saved = readLastCourse(studentId)
    if (saved) {
      courseDecided.current = true
      setCourse(saved)
      return undefined
    }
    let alive = true
    void questionsApi.latestQuestionCourse(studentId).then((res) => {
      if (!alive || courseDecided.current) return
      const next = initialCourse('', res.ok ? res.data : null)
      if (next) setCourse(next)
    })
    return () => {
      alive = false
    }
  }, [studentId])

  /** 과정 칩을 누르면 그 값을 기기에 남긴다 (한 번 더 누르면 선택을 풀 수 있다) */
  const pickCourse = (next: string) => {
    courseDecided.current = true
    setCourse(next)
    rememberCourse(studentId, next)
  }
  const [busy, setBusy] = useState(false)
  const [aiBusy, setAiBusy] = useState(false)
  const [stage, setStage] = useState<'idle' | 'preparing' | 'uploading'>('idle')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  /** 방금 올린 질문 — 그 자리에서 🤖 AI에게 물어볼 수 있게 들고 있는다 */
  const [posted, setPosted] = useState<StudyQuestion | null>(null)
  /* 한 줄 메모 — 한글 조합 중 타이머 리렌더링에 글자가 지워지지 않게 uncontrolled 로 둔다 */
  const memoField = useImeField<HTMLInputElement>({
    value: memo,
    onValueChange: setMemo,
    maxLength: QUESTION_MEMO_MAX,
  })

  useEffect(() => {
    onBusyChange?.(busy || preparing || aiBusy)
  }, [busy, preparing, aiBusy, onBusyChange])

  useEffect(
    () => () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current)
    },
    [],
  )

  /** 고른 사진을 화면 상태로 (지난 미리 보기 주소는 돌려준다) */
  const applyFile = (next: File | null) => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current)
      previewUrlRef.current = null
    }
    setFile(next)
    if (!next) {
      setPreviewUrl(null)
      return
    }
    const url = URL.createObjectURL(next)
    previewUrlRef.current = url
    setPreviewUrl(url)
  }

  const pickFile = useCallback((next: File | null) => {
    setError(null)
    setDone(false)
    setNotice(null)
    if (!next) return
    if (next.type && !next.type.startsWith('image/')) {
      setError('문제 사진을 골라 주세요.')
      return
    }
    const token = pickTokenRef.current + 1
    pickTokenRef.current = token
    setPreparing(true)
    void (async () => {
      let picked = next
      try {
        const prepared = await prepareQuestionImage(next)
        if (pickTokenRef.current !== token) return
        const base = (next.name || 'question').replace(/\.[^./\\]*$/, '') || 'question'
        picked = new File([prepared.blob], `${base}.jpg`, { type: prepared.type || 'image/jpeg' })
      } catch {
        /* 읽지 못하는 사진은 원본 그대로 — 올릴 때 다시 시도한다 */
      }
      if (pickTokenRef.current !== token) return
      setPreparing(false)
      applyFile(picked)
    })()
  }, [])

  const reset = () => {
    pickTokenRef.current += 1
    setPreparing(false)
    applyFile(null)
    setMemo('')
    setPosted(null)
    setError(null)
    setNotice(null)
    if (albumRef.current) albumRef.current.value = ''
  }

  const submit = async () => {
    if (busy || preparing) return
    if (!file) {
      // 방금 올린 뒤 '하나 더 질문하기'를 누른 경우 — 새 질문을 받을 준비만 한다
      if (done) {
        setDone(false)
        setPosted(null)
        return
      }
      setError('문제 사진을 먼저 골라 주세요.')
      return
    }
    setBusy(true)
    setStage('preparing')
    setError(null)
    setDone(false)
    // 사진 준비(줄이기)가 끝나면 올리는 중으로 바꿔 준다
    const stageTimer = window.setTimeout(() => setStage('uploading'), 1200)
    try {
      const res = await questionsApi.createQuestion({ studentId, memo, file, curriculum: courseForSave(course) })
      if (!res.ok) {
        setError(res.error)
        return
      }
      /* 올린 과정을 다음 질문에 이어 둔다 */
      rememberCourse(studentId, course)
      reset()
      setDone(true)
      setPosted(res.data)
      onSubmitted?.(res.data)
    } catch (submitError) {
      console.warn('[sunogong] 질문 올리기 실패:', submitError)
      setError('질문을 올리지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.')
    } finally {
      window.clearTimeout(stageTimer)
      setStage('idle')
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {file && previewUrl ? (
        <div className="relative overflow-hidden rounded-2xl border border-blue-line bg-blue-soft/40">
          <img src={previewUrl} alt="올릴 문제 사진" className={`w-full object-contain ${compact ? 'max-h-[180px]' : 'max-h-[240px]'}`} />
          <div className="absolute right-2 top-2 flex gap-1.5">
            <PhotoInputButton
              name="retake"
              label="다시 고르기"
              multiple
              disabled={busy}
              inputRef={albumRef}
              onFiles={(picked) => pickFile(picked[0] ?? null)}
              tone="plain"
              className="h-[30px] rounded-full bg-white/95 px-3 text-[11px] text-navy shadow-sm"
            />
            <button
              type="button"
              onClick={reset}
              disabled={busy}
              className="rounded-full bg-navy/80 px-3 py-1.5 text-[11px] font-bold text-white shadow-sm disabled:opacity-50"
            >
              빼기
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border-2 border-dashed border-[#6D3BD6]/25 bg-[#EDE4FF]/40 px-3 py-4 text-center">
          <p className="text-[13px] font-bold text-[#4A28A0]">문제 사진을 찍거나 골라 주세요</p>
          <p className="mt-1 text-[11px] font-semibold text-[#5B2FC0]/60">사진은 자동으로 줄여서 올라가요</p>
          <div className="mt-3 flex gap-2">
            <PhotoCaptureButton
              name="camera"
              label="📷 사진 찍기"
              tone="primary"
              disabled={busy}
              onFiles={(picked) => pickFile(picked[0] ?? null)}
              onNotice={setNotice}
              className="h-11 flex-1 rounded-xl text-[14px]"
            />
            <PhotoInputButton
              name="album"
              label="🖼️ 앨범에서"
              multiple
              tone="plain"
              disabled={busy}
              inputRef={albumRef}
              onFiles={(picked) => pickFile(picked[0] ?? null)}
              onPickClick={() => setNotice(null)}
              className="h-11 flex-1 rounded-xl border border-[#6D3BD6]/25 bg-white text-[14px] text-[#4A28A0]"
            />
          </div>
          {preparing ? (
            <p className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#5B2FC0]/70">
              <Spinner className="h-3.5 w-3.5 border-[#6D3BD6]/30 border-t-[#6D3BD6]" />
              사진 준비 중…
            </p>
          ) : notice ? (
            <p className="mt-2 text-[11px] font-semibold leading-snug text-navy/55">{notice}</p>
          ) : null}
        </div>
      )}

      <CoursePicker value={course} onChange={pickCourse} autoCourse={autoCourse} disabled={busy || preparing} />

      <label className="block">
        <span className="text-[12px] font-bold text-navy/60">한 줄 메모 (선택)</span>
        <input
          {...memoField}
          type="text"
          placeholder="예) 3번 문제에서 막혔어요"
          className="mt-1 w-full rounded-xl border border-blue-line bg-white px-3 py-2.5 text-[14px] text-navy placeholder:text-navy/30 focus:outline-none focus:ring-2 focus:ring-blue-brand/30"
        />
        <span className="mt-1 block text-right text-[10px] font-semibold text-navy/35">
          {memo.length}/{QUESTION_MEMO_MAX}
        </span>
      </label>

      {error ? (
        <div className="rounded-2xl bg-red-50 px-3 py-2 text-[12px] font-semibold text-red-500">{error}</div>
      ) : null}

      {done ? (
        <div className="rounded-2xl bg-[#EDE4FF] px-3 py-2.5 text-[12.5px] font-bold text-[#4A28A0]">
          ✅ 질문을 올렸어요! 선오공이가 확인하고 답을 달아줄게요.
        </div>
      ) : null}

      {/* 올린 그 자리에서 AI 풀이를 받아 본다 — 타이머 화면에서 올렸어도 바로 볼 수 있게 */}
      {done && posted ? (
        <div className="rounded-2xl border border-[#1D4A9B]/15 bg-white p-2">
          <AiAnswerBlock
            question={posted}
            course={posted.curriculum ?? course}
            compact
            onBusyChange={setAiBusy}
            onSaved={(questionId, answer, answeredAt, roomTitle) => {
              setPosted((prev) =>
                prev && prev.id === questionId
                  ? {
                      ...prev,
                      ai_answer: answer,
                      ai_answered_at: answeredAt,
                      ...(roomTitle ? { room_title: roomTitle } : {}),
                    }
                  : prev,
              )
              onAiAnswered?.(questionId, answer, answeredAt, roomTitle)
            }}
            onFeedbackChange={(questionId, feedback, at) => {
              setPosted((prev) =>
                prev && prev.id === questionId ? { ...prev, ai_feedback: feedback, ai_feedback_at: at } : prev,
              )
              onFeedbackChanged?.(questionId, feedback, at)
            }}
          />
          <p className="px-1 pb-0.5 text-[10.5px] font-semibold leading-snug text-navy/45">
            🤖 {AI_DISCLAIMER} 꼭 필요한 문제는 👨‍🏫 선생님께도 올려 보세요.
          </p>
        </div>
      ) : null}

      {!done ? (
        <p className="text-[10.5px] font-semibold leading-snug text-navy/40">
          🤖 올린 뒤 <strong className="text-navy/60">AI에게 물어보기</strong>를 누르면 {course.trim() || '학생 학년에 맞는 과정'} 안에서 단계별 풀이를 받을 수 있어요.
          <span className="mt-0.5 block">{AI_DISCLAIMER}</span>
        </p>
      ) : null}

      <button
        type="button"
        onClick={() => void submit()}
        disabled={busy || preparing || !file}
        className={`h-[50px] w-full rounded-2xl text-[16px] font-bold text-white shadow-soft transition active:scale-[0.99] disabled:opacity-50 ${
          done ? 'bg-[#4A28A0]' : 'bg-[#6D3BD6]'
        }`}
      >
        {busy ? (
          <span className="inline-flex items-center gap-2">
            <Spinner className="h-5 w-5 border-white/40 border-t-white" />
            {stage === 'preparing' ? '사진 준비 중…' : '올리는 중…'}
          </span>
        ) : done ? (
          '하나 더 질문하기'
        ) : (
          '질문 올리기'
        )}
      </button>
    </div>
  )
}
