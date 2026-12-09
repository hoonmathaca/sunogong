import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useImeField } from '../components/ImeField'
import { ImageViewer } from '../components/ImageViewer'
import { PhotoImage } from '../components/PhotoImage'
import { Spinner } from '../components/Keypad'
import { Modal } from '../components/Modal'
import * as questionsApi from '../lib/questions'
import { courseLabel, hasCourse } from '../lib/curriculum'
import {
  ANSWER_MEDIA_ACCEPT,
  answerStateLabel,
  canCompleteWithAi,
  countAiUnderstood,
  countNeedsTeacher,
  countUnanswered,
  filterQuestions,
  formatQuestionTime,
  isAiUnderstood,
  isAnswered,
  mediaKindFromPath,
  mediaKindOfFile,
  mergeQuestion,
  needsTeacherAnswer,
  normalizeAnswer,
  parseAutoCleanup,
  QUESTION_ANSWER_MAX,
  QUESTION_FILTER_LABEL,
  QUESTION_RETENTION_DAYS,
  questionStateOf,
  questionStudent,
  retentionLabel,
  sortQuestionsForAdmin,
  validateAnswerMedia,
  type MediaKind,
  type QuestionFilter,
  type QuestionState,
} from '../lib/questionBoard'
import {
  ROOM_TITLE_FALLBACK_HINT,
  ROOM_TITLE_MAX,
  aiAnswerText,
  isRoomPublished,
  normalizeRoomTitle,
  resolveRoomTitle,
  roomBadgeText,
} from '../lib/questionRoom'
import type { StudyQuestion } from '../lib/types'
import { AiAnswerBox } from './AiAnswerBox'
import { DragonballAskRow, DragonballPillButton, DragonballSendBar, useDragonballSend } from './DragonballSend'
import { PushNotifyPanel } from './PushNotifyPanel'
import { AdminSection, EmptyBlock, ErrorBlock, LoadingBlock } from './ui'

const STORAGE_KEY = 'sunogong.questions-auto-cleanup'
/** 자동 정리를 너무 자주 하지 않게 (같은 페이지에서 질문함을 오갈 때) */
const AUTO_CLEANUP_MIN_GAP_MS = 10 * 60 * 1000
let lastAutoCleanupMs = 0

/** 답변 대기 안에서 「🙋 선생님 확인」·「😊 AI 이해」만 골라 보는 칸 (2026-12-08) */
type WaitingScope = 'all' | 'needs' | 'understood'

/** 카드 위쪽 상태 배지 색 */
const QUESTION_STATE_BADGE: Record<QuestionState, string> = {
  answered: 'bg-[#EDE4FF] text-[#4A28A0]',
  needs_teacher: 'bg-[#E0453E] text-white',
  ai_understood: 'bg-[#E8F7ED] text-[#17804A]',
  waiting: 'bg-red-50 text-red-500',
}

/** 카드 상태 배지 글자 (관리자) */
const QUESTION_STATE_BADGE_LABEL: Record<QuestionState, string> = {
  answered: '답변 완료',
  needs_teacher: '🙋 선생님 확인 필요',
  ai_understood: '😊 AI 이해',
  waiting: '답변 대기',
}

function readAutoCleanup(): boolean {
  try {
    return parseAutoCleanup(localStorage.getItem(STORAGE_KEY))
  } catch {
    return true
  }
}

interface EditorState {
  question: StudyQuestion
  answer: string
  file: File | null
  fileKind: MediaKind | null
  removeMedia: boolean
  /** 친구들의 질문방 제목 (비우면 질문 내용·날짜로 채운다) */
  roomTitle: string
  /** 친구들에게 공개 (기본 ON, 이미 가려 둔 답변은 그대로 OFF) */
  roomPublish: boolean
}

interface QuestionsPanelProps {
  /** 답변 대기 수가 바뀌면 상단 탭 배지를 갱신한다 */
  onUnansweredChange?: (count: number) => void
}

/** 관리자 '질문함' — 학생 질문에 선오공이 답변(글 + 사진/동영상)을 달고, 오래된 질문을 정리한다 */
export function QuestionsPanel({ onUnansweredChange }: QuestionsPanelProps): JSX.Element {
  const [questions, setQuestions] = useState<StudyQuestion[]>([])
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState<QuestionFilter>('waiting')
  /** 답변 대기 안에서 🙋 선생님 확인 / 😊 AI 이해만 보기 (2026-12-08) */
  const [waitingScope, setWaitingScope] = useState<WaitingScope>('all')
  const [lightbox, setLightbox] = useState<{ src: string; alt: string } | null>(null)
  const [editor, setEditor] = useState<EditorState | null>(null)
  const [editorBusy, setEditorBusy] = useState(false)
  const [editorError, setEditorError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<StudyQuestion | null>(null)
  const [deleteBusy, setDeleteBusy] = useState(false)
  /* ✅ AI 답변으로 완료 — 확인 창을 거쳐 AI 풀이를 선생님 답변으로 옮긴다 (2026-12-07) */
  const [completing, setCompleting] = useState<StudyQuestion | null>(null)
  const [completeBusy, setCompleteBusy] = useState(false)
  const [completeError, setCompleteError] = useState<string | null>(null)
  /* 확인 창에서 바로 질문방에 올릴지 + 올릴 때 쓸 제목 (2026-12-07) */
  const [completeRoomPublish, setCompleteRoomPublish] = useState(false)
  const [completeRoomTitle, setCompleteRoomTitle] = useState('')
  const [cleanupCount, setCleanupCount] = useState<number | null>(null)
  const [cleanupOpen, setCleanupOpen] = useState(false)
  const [cleanupBusy, setCleanupBusy] = useState(false)
  const [autoCleanup, setAutoCleanup] = useState(readAutoCleanup)
  const [toast, setToast] = useState<string | null>(null)
  /* 카드·답변 창에서 그 질문을 쓴 학생에게 바로 드래곤볼 쏘기 (2026-12-04) */
  const ball = useDragonballSend('질문함')
  const previewUrlRef = useRef<string | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  /* 답변 글 — 한글 조합 중 화면이 다시 그려져도 조합 글자가 지워지지 않게 uncontrolled 로 둔다 */
  const answerField = useImeField<HTMLTextAreaElement>({
    value: editor?.answer ?? '',
    onValueChange: (answer) => setEditor((prev) => (prev ? { ...prev, answer } : prev)),
    maxLength: QUESTION_ANSWER_MAX,
  })
  /* 질문방 제목 — 답변 글과 같은 이유로 uncontrolled 로 둔다 (한글 조합 중 깜빡임 방지) */
  const roomTitleField = useImeField<HTMLInputElement>({
    value: editor?.roomTitle ?? '',
    onValueChange: (roomTitle) => setEditor((prev) => (prev ? { ...prev, roomTitle } : prev)),
    maxLength: ROOM_TITLE_MAX,
  })
  /* AI 답변으로 완료 확인 창의 질문방 제목 */
  const completeTitleField = useImeField<HTMLInputElement>({
    value: completeRoomTitle,
    onValueChange: setCompleteRoomTitle,
    maxLength: ROOM_TITLE_MAX,
  })

  const fileRef = useRef<HTMLInputElement | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    const res = await questionsApi.listAllQuestions()
    if (res.ok) {
      const list = sortQuestionsForAdmin(res.data ?? [])
      setQuestions(list)
      setError(null)
      onUnansweredChange?.(countUnanswered(list))
      void questionsApi.signQuestionImages(list).then(setUrls)
    } else {
      setError(res.error)
      setQuestions([])
    }
    setLoading(false)
  }, [onUnansweredChange])

  const refreshCleanupCount = useCallback(async () => {
    const res = await questionsApi.countQuestionsToCleanup(QUESTION_RETENTION_DAYS)
    setCleanupCount(res.ok ? res.data : null)
  }, [])

  useEffect(() => {
    void load()
    void refreshCleanupCount()
  }, [load, refreshCleanupCount])

  /* 새로 고른 파일 미리 보기 주소 */
  useEffect(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current)
      previewUrlRef.current = null
    }
    if (!editor?.file) {
      setPreviewUrl(null)
      return undefined
    }
    const url = URL.createObjectURL(editor.file)
    previewUrlRef.current = url
    setPreviewUrl(url)
    return () => {
      URL.revokeObjectURL(url)
      if (previewUrlRef.current === url) previewUrlRef.current = null
    }
  }, [editor?.file])

  const showToast = (message: string) => {
    setToast(message)
    window.setTimeout(() => setToast((current) => (current === message ? null : current)), 5000)
  }

  /** 질문을 쓴 학생에게 바로 쏘기 — 답변 창 안에서도 같은 곳으로 보낸다 */
  const sendBall = async (question: StudyQuestion) => {
    const result = await ball.send(question.student_id, questionStudent(question).name)
    if (result) showToast(result.message)
  }

  const openEditor = (question: StudyQuestion) => {
    setEditor({
      question,
      answer: question.answer ?? '',
      file: null,
      fileKind: null,
      removeMedia: false,
      /* 처음 답변을 달면 제목은 질문 메모로 채워 두고, 이미 가려 둔 답변은 가린 채로 연다.
       * (질문방 기능 전에 단 답변은 제목이 없으니 공개 기본 ON 으로 연다) */
      roomTitle: normalizeRoomTitle(question.room_title) || resolveRoomTitle(question, ''),
      roomPublish: isAnswered(question)
        ? isRoomPublished(question) || normalizeRoomTitle(question.room_title) === ''
        : true,
    })
    setEditorError(null)
    if (fileRef.current) fileRef.current.value = ''
  }

  const closeEditor = () => {
    if (editorBusy) return
    setEditor(null)
    setEditorError(null)
  }

  const saveAnswer = async () => {
    if (!editor || editorBusy) return
    const answer = normalizeAnswer(editor.answer)
    const aiText = aiAnswerText(editor.question)
    const keepsExistingMedia = Boolean(editor.question.answer_media_path) && !editor.removeMedia && !editor.file
    const hasAnswerBody = Boolean(answer) || Boolean(editor.file) || keepsExistingMedia
    /* 답변 글·사진 없이 AI 풀이만 질문방에 올리는 경우 (2026-12-07) */
    const publishOnly = !hasAnswerBody && editor.roomPublish && Boolean(aiText)
    if (!hasAnswerBody && !publishOnly) {
      setEditorError('답변 글을 쓰거나 해설지 사진·영상을 올려 주세요.')
      return
    }
    setEditorBusy(true)
    setEditorError(null)

    if (publishOnly) {
      const title = resolveRoomTitle(editor.question, editor.roomTitle)
      const room = await questionsApi.setQuestionRoom(editor.question.id, title, true)
      setEditorBusy(false)
      if (!room.ok) {
        setEditorError(room.error)
        return
      }
      const saved = { ...editor.question, ...room.data }
      setQuestions((prev) => sortQuestionsForAdmin(prev.map((item) => (item.id === saved.id ? mergeQuestion(item, saved) : item))))
      setEditor(null)
      showToast('AI 풀이를 친구들의 질문방에 올렸어요. 답변 완료는 아직이에요.')
      return
    }

    const res = await questionsApi.answerQuestion(editor.question.id, {
      answer,
      mediaFile: editor.file,
      currentMediaPath: editor.question.answer_media_path,
      removeMedia: editor.removeMedia,
    })
    if (!res.ok) {
      setEditorError(res.error)
      setEditorBusy(false)
      return
    }
    let saved = res.data

    /* 답변 저장 뒤 질문방 제목·공개를 함께 저장한다 (비운 제목은 질문 내용·날짜로 채움) */
    const roomTitle = resolveRoomTitle(saved, editor.roomTitle)
    const room = await questionsApi.setQuestionRoom(saved.id, roomTitle, editor.roomPublish)
    if (room.ok) saved = { ...saved, ...room.data }

    setQuestions((prev) => {
      const next = sortQuestionsForAdmin(prev.map((item) => (item.id === saved.id ? mergeQuestion(item, saved) : item)))
      onUnansweredChange?.(countUnanswered(next))
      return next
    })
    void questionsApi
      .signQuestionMedia([saved.answer_media_path])
      .then((signed) => setUrls((prev) => ({ ...prev, ...signed })))

    if (!room.ok) {
      /* 답변은 저장됐다 — 창을 열어 둔 채 질문방 설정만 다시 고치게 한다 */
      setEditor((prev) => (prev ? { ...prev, question: saved, roomTitle } : prev))
      setEditorError(`답변은 저장했어요. ${room.error}`)
      setEditorBusy(false)
      return
    }

    setEditorBusy(false)
    setEditor(null)
    showToast(
      isRoomPublished(saved)
        ? '답변을 저장했어요. 친구들의 질문방에 올렸어요.'
        : '답변을 저장했어요. 이 답변은 친구들에게 가렸어요.',
    )
  }

  const completeWithAi = async () => {
    if (!completing || completeBusy) return
    const aiAnswer = (completing.ai_answer ?? '').trim()
    if (!aiAnswer) {
      setCompleteError('AI 풀이가 비어 있어 답변으로 옮길 수 없어요.')
      return
    }
    setCompleteBusy(true)
    setCompleteError(null)
    const res = await questionsApi.completeWithAiAnswer(completing, aiAnswer, {
      publishToRoom: completeRoomPublish,
      roomTitle: completeRoomTitle,
    })
    setCompleteBusy(false)
    if (!res.ok) {
      setCompleteError(res.error)
      return
    }
    const saved = res.data
    setQuestions((prev) => {
      const next = sortQuestionsForAdmin(prev.map((item) => (item.id === saved.id ? mergeQuestion(item, saved) : item)))
      onUnansweredChange?.(countUnanswered(next))
      return next
    })
    setCompleting(null)
    if (res.roomError) {
      showToast(`AI 답변으로 완료했어요. 질문방 공개는 실패했어요 — ${res.roomError}`)
      return
    }
    showToast(
      completeRoomPublish
        ? 'AI 답변으로 완료하고 친구들의 질문방에 올렸어요.'
        : 'AI 답변으로 답변 완료했어요. 학생 화면에 선생님 답변으로 보여요.',
    )
  }

  const removeQuestion = async () => {
    if (!deleting || deleteBusy) return
    setDeleteBusy(true)
    const res = await questionsApi.deleteQuestion(deleting)
    setDeleteBusy(false)
    if (!res.ok) {
      showToast(res.error)
      return
    }
    setQuestions((prev) => {
      const next = prev.filter((item) => item.id !== deleting.id)
      onUnansweredChange?.(countUnanswered(next))
      return next
    })
    setDeleting(null)
    showToast('질문을 삭제했어요. 사진·영상도 함께 지웠어요.')
    void refreshCleanupCount()
  }

  const runCleanup = useCallback(
    async (silent: boolean) => {
      if (!silent) setCleanupBusy(true)
      const res = await questionsApi.cleanupOldQuestions(QUESTION_RETENTION_DAYS)
      if (!silent) setCleanupBusy(false)
      if (!res.ok) {
        if (!silent) showToast(res.error)
        return
      }
      const { questions: removedQuestions, files, failedFiles } = res.data
      if (removedQuestions > 0) {
        showToast(
          `오래된 질문 ${removedQuestions}개와 사진·영상 ${files}개를 정리했어요.${
            failedFiles > 0 ? ` (파일 ${failedFiles}개는 지우지 못했어요)` : ''
          }`,
        )
        void load()
        if (!silent) setCleanupOpen(false)
      } else if (!silent) {
        showToast('정리할 질문이 없어요.')
        setCleanupOpen(false)
      }
      void refreshCleanupCount()
    },
    [load, refreshCleanupCount],
  )

  /* 질문함을 열 때 오래된 질문을 조용히 자동 정리 (설정이 켜져 있을 때) */
  useEffect(() => {
    if (!autoCleanup) return
    if (Date.now() - lastAutoCleanupMs < AUTO_CLEANUP_MIN_GAP_MS) return
    lastAutoCleanupMs = Date.now()
    void runCleanup(true)
  }, [autoCleanup, runCleanup])

  const toggleAutoCleanup = () => {
    const next = !autoCleanup
    setAutoCleanup(next)
    try {
      localStorage.setItem(STORAGE_KEY, next ? 'on' : 'off')
    } catch {
      /* 저장 실패해도 이번 화면에서는 적용 */
    }
    if (next) {
      lastAutoCleanupMs = 0
      void runCleanup(true)
    }
  }

  const waiting = useMemo(() => questions.filter((question) => !isAnswered(question)).length, [questions])
  const answered = questions.length - waiting
  /* 🙋 선생님 확인이 필요한 질문 / 😊 AI 풀이로 이해됐다고 표시한 질문 (2026-12-08) */
  const needsTeacher = useMemo(() => countNeedsTeacher(questions), [questions])
  const aiUnderstood = useMemo(() => countAiUnderstood(questions), [questions])
  const visible = useMemo(() => {
    const base = filterQuestions(questions, filter)
    if (filter !== 'waiting' || waitingScope === 'all') return base
    return base.filter((question) => (waitingScope === 'needs' ? needsTeacherAnswer(question) : isAiUnderstood(question)))
  }, [questions, filter, waitingScope])

  const editorExistingMediaUrl = editor?.question.answer_media_path
    ? urls[editor.question.answer_media_path]
    : undefined
  const editorMediaKind: MediaKind | null = editor?.file
    ? editor.fileKind
    : editor && !editor.removeMedia
      ? mediaKindFromPath(editor.question.answer_media_path)
      : null
  const editorMediaUrl = editor?.file ? previewUrl : editor && !editor.removeMedia ? editorExistingMediaUrl : null
  /* 답변 글·사진 없이 AI 풀이만 질문방에 올리는 상태인지 (저장 버튼 글자를 바꿀 때) */
  const editorAnswer = normalizeAnswer(editor?.answer)
  const editorHasBody = Boolean(editorAnswer) || Boolean(editor?.file) || Boolean(editor?.question.answer_media_path && !editor?.removeMedia)
  const editorPublishOnly = Boolean(editor && !editorHasBody && editor.roomPublish && aiAnswerText(editor.question))

  return (
    <div className="space-y-3">
      <PushNotifyPanel />

      <AdminSection
        title="선오공에게 온 질문"
        description="학생이 올린 문제 사진에 선오공이(선생님)가 답합니다. 답변에는 해설지 사진이나 훈노트 영상(50MB 이하)을 붙일 수 있고, 「친구들의 질문방」 제목을 붙여 공개하면 다른 학생들도 제목으로 찾아볼 수 있어요. 학생이 AI 풀이를 보고 「🙋 그래도 모르겠어요」를 누른 질문은 카드 맨 위에 붉은 표시로 올라와요(선생님 확인 필요)."
        actions={
          <button type="button" className="btn-ghost border border-blue-line text-[12px]" onClick={() => void load()}>
            새로고침
          </button>
        }
      >
        <div className="rounded-2xl border border-blue-line bg-blue-soft/50 px-3.5 py-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[12.5px] font-bold text-navy">오래된 질문 자동 정리</p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-navy/50">
                {retentionLabel(QUESTION_RETENTION_DAYS)}. 질문방에 공개한 질문도 7일 뒤 함께 정리돼요. 질문함을 열 때
                자동으로 지워서 Supabase 무료 용량(1GB)을 넘지 않게 관리해요.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={autoCleanup}
              aria-label="오래된 질문 자동 정리"
              onClick={toggleAutoCleanup}
              className={`mt-0.5 flex h-7 w-12 shrink-0 items-center rounded-full px-1 transition ${
                autoCleanup ? 'bg-navy' : 'bg-navy/20'
              }`}
            >
              <span
                className={`block h-5 w-5 rounded-full bg-white shadow transition ${autoCleanup ? 'translate-x-5' : ''}`}
              />
            </button>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-navy/60 tabular">
              지금 정리할 질문 {cleanupCount === null ? '—' : `${cleanupCount}개`}
            </span>
            <button
              type="button"
              onClick={() => setCleanupOpen(true)}
              disabled={cleanupCount === null}
              className="rounded-full border border-navy/15 bg-white px-3 py-1 text-[11px] font-bold text-navy/70 transition hover:bg-blue-soft disabled:opacity-40"
            >
              지금 정리
            </button>
            <button
              type="button"
              onClick={() => {
                void refreshCleanupCount()
                void load()
              }}
              className="rounded-full px-2.5 py-1 text-[11px] font-semibold text-navy/45 hover:bg-white"
            >
              숫자 새로고침
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {(['waiting', 'answered', 'all'] as QuestionFilter[]).map((key) => {
            const count = key === 'waiting' ? waiting : key === 'answered' ? answered : questions.length
            return (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                aria-pressed={filter === key}
                className={`rounded-full px-3.5 py-1.5 text-[12px] font-bold transition ${
                  filter === key ? 'bg-navy text-white shadow-soft' : 'bg-blue-soft/70 text-navy/55 hover:bg-blue-soft'
                }`}
              >
                {QUESTION_FILTER_LABEL[key]} <span className="tabular">{count}</span>
                {key === 'waiting' && needsTeacher > 0 ? (
                  <span
                    data-admin-needs-teacher={needsTeacher}
                    className={`ml-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular ${
                      filter === 'waiting' ? 'bg-white/20 text-white' : 'bg-[#E0453E] text-white'
                    }`}
                  >
                    🙋 {needsTeacher}
                  </span>
                ) : null}
              </button>
            )
          })}
        </div>

        {/* 답변 대기 안에서 「🙋 선생님 확인」만 골라 보기 (2026-12-08) */}
        {filter === 'waiting' && (needsTeacher > 0 || aiUnderstood > 0) ? (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5" data-admin-waiting-scope="true">
            <span className="text-[10.5px] font-semibold text-navy/40">AI 이해 표시</span>
            {([
              ['all', `전체 ${waiting}`],
              ['needs', `🙋 선생님 확인 ${needsTeacher}`],
              ['understood', `😊 AI 이해 ${aiUnderstood}`],
            ] as [WaitingScope, string][]).map(([key, label]) => (
              <button
                key={key}
                type="button"
                data-admin-waiting-scope-chip={key}
                onClick={() => setWaitingScope(key)}
                aria-pressed={waitingScope === key}
                className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                  waitingScope === key
                    ? 'border border-navy/20 bg-white text-navy shadow-sm'
                    : 'bg-blue-soft/50 text-navy/50 hover:bg-blue-soft'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        ) : null}

        <div className="mt-2">
          <DragonballSendBar
            amount={ball.amount}
            onAmountChange={ball.setAmount}
            disabled={ball.sending}
            hint="카드의 «🐉 쏘기»나 답변 창 안의 버튼을 누르면 질문을 쓴 학생에게 바로 쏘아요"
          />
        </div>

        {error ? (
          <div className="mt-3">
            <ErrorBlock message={error} onRetry={() => void load()} />
            <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-800">
              질문 표가 아직 없으면 Supabase 대시보드 → SQL Editor 에서{' '}
              <code>supabase/migrate-2026-11-21-questions.sql</code> 을 한 번 실행해 주세요.
            </p>
          </div>
        ) : loading ? (
          <div className="mt-4">
            <LoadingBlock label="질문을 불러오는 중…" />
          </div>
        ) : visible.length === 0 ? (
          <div className="mt-3">
            <EmptyBlock
              message={
                filter === 'waiting'
                  ? waitingScope === 'needs'
                    ? '「그래도 모르겠어요」를 누른 질문이 없어요. AI 풀이로 다 이해됐나 봐요!'
                    : waitingScope === 'understood'
                      ? '「이해가 됐어요」를 표시한 질문이 없어요.'
                      : '답변을 기다리는 질문이 없어요.'
                  : filter === 'answered'
                    ? '답변한 질문이 없어요.'
                    : '아직 온 질문이 없어요.'
              }
            />
          </div>
        ) : (
          <ul className="mt-3 grid gap-3 lg:grid-cols-2">
            {visible.map((question) => {
              const student = questionStudent(question)
              const answeredNow = isAnswered(question)
              const state = questionStateOf(question)
              const photoUrl = urls[question.image_path]
              const answerMediaUrl = question.answer_media_path ? urls[question.answer_media_path] : undefined
              const answerMediaKind = mediaKindFromPath(question.answer_media_path)
              return (
                <li key={question.id} className="overflow-hidden rounded-2xl border border-blue-line bg-white shadow-card">
                  <div className="flex items-start justify-between gap-2 px-3.5 pt-3">
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-bold text-navy">
                        {student.name}
                        {student.grade ? <span className="ml-1 text-[11px] font-semibold text-navy/45">{student.grade}</span> : null}
                      </p>
                      <p className="mt-0.5 text-[10.5px] font-semibold text-navy/40">
                        {formatQuestionTime(question.created_at)}
                        {/* 과정을 고르지 않은 질문도 회색 칩으로 보여 준다 (2026-12-09) */}
                        <span
                          data-admin-question-course={question.curriculum ?? ''}
                          className={`ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                            hasCourse(question.curriculum)
                              ? 'bg-blue-soft text-navy/55'
                              : 'bg-[#F1F4F9] text-navy/40'
                          }`}
                        >
                          {courseLabel(question.curriculum)}
                        </span>
                      </p>
                    </div>
                    <span
                      data-admin-question-state={state}
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${QUESTION_STATE_BADGE[state]}`}
                    >
                      {answeredNow ? answerStateLabel(question) : QUESTION_STATE_BADGE_LABEL[state]}
                    </span>
                  </div>

                  {/* 학생이 「🙋 그래도 모르겠어요」를 눌렀거나 「😊 이해됐어요」를 눌렀을 때 — 카드 맨 위에 바로 보이게 */}
                  {state === 'needs_teacher' ? (
                    <div
                      data-admin-question-flag="needs-teacher"
                      className="mx-3.5 mt-2 flex items-center gap-1.5 rounded-xl bg-[#FFF1EF] px-2.5 py-1.5 text-[11px] font-bold leading-snug text-[#B23A34] ring-1 ring-[#E0453E]/20"
                    >
                      🙋 그래도 모르겠어요 · 선생님 확인 필요
                    </div>
                  ) : state === 'ai_understood' ? (
                    <div
                      data-admin-question-flag="ai-understood"
                      className="mx-3.5 mt-2 flex items-center gap-1.5 rounded-xl bg-[#F4FBF6] px-2.5 py-1.5 text-[11px] font-bold leading-snug text-[#17804A] ring-1 ring-[#1F9D55]/20"
                    >
                      😊 AI 풀이로 이해됨 · 답변을 기다리지 않아도 돼요
                    </div>
                  ) : null}
                  {roomBadgeText(question) ? (
                    <div className="mt-1 flex px-3.5">
                      <span
                        data-room-badge={question.room_published ? 'published' : 'hidden'}
                        title={roomBadgeText(question) ?? undefined}
                        className={`max-w-full truncate rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          question.room_published
                            ? 'bg-[#1D4A9B]/10 text-[#1D4A9B]'
                            : 'bg-[#EEF1F7] text-navy/45'
                        }`}
                      >
                        {roomBadgeText(question)}
                      </span>
                    </div>
                  ) : null}

                  <div className="mt-2 px-3.5">
                    <button
                      type="button"
                      onClick={() => photoUrl && setLightbox({ src: photoUrl, alt: `${student.name} 문제 사진` })}
                      disabled={!photoUrl}
                      className="block w-full"
                      aria-label="질문 사진 크게 보기"
                    >
                      {photoUrl ? (
                        <PhotoImage
                          src={photoUrl}
                          alt={`${student.name} 문제 사진`}
                          loading="lazy"
                          className="max-h-[220px] w-full rounded-xl bg-blue-soft object-contain"
                          fallback={
                            <span className="flex h-28 w-full items-center justify-center rounded-xl bg-blue-soft text-[11px] font-semibold text-navy/30">
                              사진 불러오는 중…
                            </span>
                          }
                        />
                      ) : (
                        <span className="flex h-28 w-full items-center justify-center rounded-xl bg-blue-soft text-[11px] font-semibold text-navy/30">
                          사진 불러오는 중…
                        </span>
                      )}
                    </button>
                  </div>

                  {question.memo ? (
                    <p className="mt-2 whitespace-pre-wrap px-3.5 text-[13px] font-semibold leading-snug text-navy">
                      {question.memo}
                    </p>
                  ) : null}

                  {answeredNow ? (
                    <div className="mx-3 mt-2 rounded-xl bg-[#F5F0FF] p-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11px] font-bold text-[#4A28A0]">{question.answered_by || '선오공이'} 답변</p>
                        <p className="text-[10px] font-semibold text-[#4A28A0]/45">
                          {formatQuestionTime(question.answered_at)}
                        </p>
                      </div>
                      {question.answer ? (
                        <p className="mt-1 whitespace-pre-wrap text-[13px] leading-relaxed text-navy">{question.answer}</p>
                      ) : (
                        <p className="mt-1 text-[12px] font-semibold text-[#4A28A0]/60">풀이 사진·영상만 보냈어요.</p>
                      )}
                      {question.answer_media_path ? (
                        answerMediaUrl ? (
                          answerMediaKind === 'video' ? (
                            <video
                              src={answerMediaUrl}
                              controls
                              playsInline
                              preload="metadata"
                              className="mt-2 max-h-[260px] w-full rounded-lg bg-black"
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                setLightbox({ src: answerMediaUrl, alt: `${student.name} 풀이 사진` })
                              }
                              className="mt-2 block w-full"
                            >
                              <PhotoImage
                                src={answerMediaUrl}
                                alt="풀이 사진"
                                loading="lazy"
                                className="max-h-[240px] w-full rounded-lg bg-white object-contain"
                                fallback={
                                  <span className="flex h-28 w-full items-center justify-center rounded-lg bg-white text-[11px] font-semibold text-navy/35">
                                    사진 불러오는 중…
                                  </span>
                                }
                              />
                            </button>
                          )
                        ) : (
                          <p className="mt-2 rounded-lg bg-white/70 px-3 py-2 text-[11px] font-semibold text-navy/35">
                            첨부 사진·영상을 불러오는 중…
                          </p>
                        )
                      ) : null}
                    </div>
                  ) : null}

                  {question.ai_answer ? (
                    <AiAnswerBox text={question.ai_answer} answeredAt={question.ai_answered_at ?? null} />
                  ) : null}

                  <div className="mt-2 flex flex-wrap items-center gap-1.5 px-3.5 pb-3">
                    <DragonballPillButton
                      amount={ball.amount}
                      studentName={student.name}
                      sending={ball.sendingId === question.student_id}
                      disabled={ball.sending}
                      onSend={() => void sendBall(question)}
                    />
                    <button
                      type="button"
                      onClick={() => openEditor(question)}
                      className={`rounded-xl px-3 py-1.5 text-[11.5px] font-bold transition ${
                        answeredNow ? 'border border-blue-line bg-white text-navy/70' : 'bg-navy text-white'
                      }`}
                    >
                      {answeredNow ? '답변 수정' : '답변 달기'}
                    </button>
                    {canCompleteWithAi(question) ? (
                      <button
                        type="button"
                        data-ai-complete={question.id}
                        onClick={() => {
                          setCompleteError(null)
                          setCompleteRoomPublish(false)
                          setCompleteRoomTitle(
                            normalizeRoomTitle(question.room_title) || resolveRoomTitle(question, ''),
                          )
                          setCompleting(question)
                        }}
                        className="rounded-xl bg-[#1D4A9B] px-3 py-1.5 text-[11.5px] font-bold text-white transition active:scale-[0.99]"
                      >
                        ✅ AI 답변으로 완료
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => setDeleting(question)}
                      className="rounded-xl px-2.5 py-1.5 text-[11.5px] font-bold text-red-500/80 hover:bg-red-50"
                    >
                      삭제
                    </button>
                    {question.answer_media_path ? (
                      <span className="ml-auto rounded-full bg-blue-soft px-2 py-0.5 text-[10px] font-bold text-navy/50">
                        {mediaKindFromPath(question.answer_media_path) === 'video' ? '🎬 동영상' : '🖼️ 사진'}
                      </span>
                    ) : null}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </AdminSection>

      {/* 답변 작성/수정 */}
      <Modal
        open={Boolean(editor)}
        title={editor && isAnswered(editor.question) ? '답변 수정' : '선오공이 답변 달기'}
        description={
          editor
            ? `${questionStudent(editor.question).name} 학생 · ${formatQuestionTime(editor.question.created_at)}`
            : undefined
        }
        onClose={closeEditor}
        wide
        footer={
          <>
            <button type="button" className="btn-outline" onClick={closeEditor} disabled={editorBusy}>
              취소
            </button>
            <button type="button" className="btn-navy" onClick={() => void saveAnswer()} disabled={editorBusy}>
              {editorBusy ? (
                <span className="inline-flex items-center gap-2">
                  <Spinner className="h-5 w-5 border-white/40 border-t-white" />
                  {editor?.file && mediaKindOfFile(editor.file) === 'video' ? '영상 올리는 중…' : '저장 중…'}
                </span>
              ) : (
                editorPublishOnly ? 'AI 풀이만 공개' : '답변 저장'
              )}
            </button>
          </>
        }
      >
        {editor ? (
          <div className="space-y-3">
            <div className="flex gap-3 rounded-2xl bg-blue-soft/60 p-2.5">
              {urls[editor.question.image_path] ? (
                <button
                  type="button"
                  onClick={() =>
                    setLightbox({
                      src: urls[editor.question.image_path],
                      alt: `${questionStudent(editor.question).name} 문제 사진`,
                    })
                  }
                  className="shrink-0"
                >
                  <PhotoImage
                    src={urls[editor.question.image_path]}
                    alt="질문 문제 사진"
                    className="h-20 w-20 rounded-xl bg-white object-cover"
                    fallback={<span className="block h-20 w-20 rounded-xl bg-white" />}
                  />
                </button>
              ) : (
                <div className="h-20 w-20 shrink-0 rounded-xl bg-white" />
              )}
              <div className="min-w-0 flex-1">
                <p className="text-[12px] font-bold text-navy">{questionStudent(editor.question).name} 학생의 질문</p>
                <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-[12px] font-semibold text-navy/65">
                  {editor.question.memo || '(메모 없이 사진만 올렸어요)'}
                </p>
              </div>
            </div>

            <DragonballAskRow
              amount={ball.amount}
              onAmountChange={ball.setAmount}
              studentName={questionStudent(editor.question).name}
              sending={ball.sendingId === editor.question.student_id}
              disabled={ball.sending}
              onSend={() => void sendBall(editor.question)}
            />

            <label className="block">
              <span className="text-[12px] font-bold text-navy/60">답변 글</span>
              <textarea
                {...answerField}
                rows={5}
                placeholder="예) 3번은 분모를 먼저 통분하면 돼요. 아래 풀이 사진을 봐요!"
                className="mt-1 w-full resize-y rounded-xl border border-blue-line bg-white px-3 py-2.5 text-[13.5px] leading-relaxed text-navy placeholder:text-navy/30 focus:outline-none focus:ring-2 focus:ring-blue-brand/30"
              />
              <span className="mt-1 block text-right text-[10px] font-semibold text-navy/35">
                {editor.answer.length}/{QUESTION_ANSWER_MAX}
              </span>
            </label>

            {editor && !editorAnswer && aiAnswerText(editor.question) ? (
              <div className="rounded-2xl border border-[#D9CDF7] bg-[#F5F0FF] px-3 py-2.5" data-ai-fill="true">
                <p className="text-[11.5px] font-semibold leading-relaxed text-[#4A28A0]/80">
                  🤖 AI 풀이가 있어요. 그대로 답변으로 넣고 질문방에 올리거나, 답변 글 없이 AI 풀이만 공개할 수도 있어요.
                </p>
                <button
                  type="button"
                  data-ai-fill-button="true"
                  onClick={() => setEditor((prev) => (prev ? { ...prev, answer: aiAnswerText(prev.question) } : prev))}
                  className="mt-1.5 rounded-lg bg-[#4A28A0] px-2.5 py-1 text-[11px] font-bold text-white"
                >
                  🤖 AI 풀이 넣기
                </button>
              </div>
            ) : null}

            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-bold text-navy/60">해설지 사진 · 훈노트 영상 (선택)</span>
                <span className="text-[10px] font-semibold text-navy/40">50MB 이하</span>
              </div>
              <input
                ref={fileRef}
                type="file"
                accept={ANSWER_MEDIA_ACCEPT}
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0] ?? null
                  if (!file) return
                  const invalid = validateAnswerMedia(file)
                  if (invalid) {
                    setEditorError(invalid)
                    if (fileRef.current) fileRef.current.value = ''
                    return
                  }
                  setEditorError(null)
                  setEditor((prev) =>
                    prev ? { ...prev, file, fileKind: mediaKindOfFile(file), removeMedia: false } : prev,
                  )
                }}
              />

              {editorMediaUrl ? (
                <div className="mt-1.5 rounded-2xl border border-blue-line bg-white p-2">
                  {editorMediaKind === 'video' ? (
                    <video src={editorMediaUrl} controls playsInline className="max-h-[240px] w-full rounded-lg bg-black" />
                  ) : (
                    <PhotoImage src={editorMediaUrl} alt="답변에 붙일 사진" className="max-h-[220px] w-full rounded-lg object-contain" />
                  )}
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <span className="text-[10.5px] font-semibold text-navy/45">
                      {editor.file
                        ? editor.file.name
                        : mediaKindFromPath(editor.question.answer_media_path) === 'video'
                          ? '지금 붙어 있는 동영상'
                          : '지금 붙어 있는 사진'}
                    </span>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => fileRef.current?.click()}
                        className="rounded-lg border border-blue-line px-2.5 py-1 text-[10.5px] font-bold text-navy/65"
                      >
                        바꾸기
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditor((prev) => (prev ? { ...prev, file: null, fileKind: null, removeMedia: true } : prev))
                          if (fileRef.current) fileRef.current.value = ''
                        }}
                        className="rounded-lg bg-navy/80 px-2.5 py-1 text-[10.5px] font-bold text-white"
                      >
                        빼기
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="mt-1.5 flex w-full flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-blue-line bg-blue-soft/40 px-3 py-4 text-[11.5px] font-bold text-navy/55 transition hover:bg-blue-soft"
                >
                  <span className="text-[18px]" aria-hidden="true">📷 🎬</span>
                  해설지 사진 찍기 · 훈노트 영상 올리기
                  <span className="text-[10px] font-semibold text-navy/35">사진(JPG·PNG) 또는 영상(MP4·WebM·MOV)</span>
                </button>
              )}
            </div>

            <div className="rounded-2xl border border-blue-line bg-gradient-to-b from-[#F7FAFF] to-white px-3.5 py-3.5" data-room-editor="true">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[13px] font-bold text-navy">🎬 친구들의 질문방</span>
                <span className="rounded-full bg-blue-soft px-2 py-0.5 text-[10px] font-bold text-blue-brand">
                  {editor.roomPublish ? '학생 화면에 올라가요' : '학생 화면에서 가려요'}
                </span>
              </div>
              <input
                {...roomTitleField}
                type="text"
                data-room-title-input="true"
                placeholder="예) 1-2 셤대비2 16번"
                aria-label="질문방 제목"
                className="mt-2 w-full rounded-xl border border-blue-line bg-white px-3 py-2.5 text-[13.5px] font-bold text-navy placeholder:font-semibold placeholder:text-navy/30 focus:outline-none focus:ring-2 focus:ring-blue-brand/30"
              />
              <div className="mt-1 flex items-center justify-between gap-2">
                <span className="text-[10px] font-semibold leading-snug text-navy/40">{ROOM_TITLE_FALLBACK_HINT}</span>
                <span className="shrink-0 text-[10px] font-semibold text-navy/35 tabular">
                  {normalizeRoomTitle(editor.roomTitle).length}/{ROOM_TITLE_MAX}자
                </span>
              </div>
              <div className="mt-2.5 flex items-center gap-2.5 border-t border-blue-line pt-2.5">
                <button
                  type="button"
                  role="switch"
                  aria-checked={editor.roomPublish}
                  aria-label="친구들에게 공개"
                  data-room-publish-switch={editor.roomPublish ? 'on' : 'off'}
                  onClick={() => setEditor((prev) => (prev ? { ...prev, roomPublish: !prev.roomPublish } : prev))}
                  className={`flex h-7 w-12 shrink-0 items-center rounded-full px-1 transition ${
                    editor.roomPublish ? 'bg-navy' : 'bg-navy/20'
                  }`}
                >
                  <span
                    className={`block h-5 w-5 rounded-full bg-white shadow transition ${
                      editor.roomPublish ? 'translate-x-5' : ''
                    }`}
                  />
                </button>
                <div className="min-w-0">
                  <p className="text-[12.5px] font-bold text-navy">친구들에게 공개</p>
                  <p className="text-[10.5px] font-semibold leading-snug text-navy/45">
                    끄면 「이 답변은 가리기」 — 질문방에서 내려가고 질문한 친구만 봐요
                  </p>
                </div>
              </div>
              {editorPublishOnly ? (
                <p className="mt-2 rounded-lg bg-[#F5F0FF] px-2.5 py-1.5 text-[10.5px] font-semibold leading-snug text-[#4A28A0]/80" data-room-publish-only="true">
                  답변 글이 비어 있어서 🤖 AI 풀이만 공개돼요. 선생님 답변으로 남기려면 「AI 풀이 넣기」를 누르고 저장해요.
                </p>
              ) : null}
            </div>

            {editorError ? (
              <div className="rounded-xl bg-red-50 px-3 py-2 text-[12px] font-semibold text-red-500">{editorError}</div>
            ) : null}

            <p className="rounded-xl bg-[#F5F0FF] px-3 py-2 text-[11px] leading-relaxed text-[#4A28A0]/80">
              저장하면 학생 홈의 <strong>선오공에게 질문하기</strong>에 <strong>새 답변</strong> 배지가 뜨고, 답변 완료
              7일 뒤에는 질문 사진·영상과 함께 자동으로 정리돼요(질문방에서도 내려가요).
            </p>
          </div>
        ) : null}
      </Modal>

      {/* ✅ AI 답변으로 완료 — 확인 창 */}
      <Modal
        open={Boolean(completing)}
        title="AI 답변으로 답변 완료할까요?"
        description={
          completing
            ? `${questionStudent(completing).name} 학생 · ${formatQuestionTime(completing.created_at)}`
            : undefined
        }
        onClose={() => (completeBusy ? undefined : setCompleting(null))}
        wide
        footer={
          <>
            <button type="button" className="btn-outline" onClick={() => setCompleting(null)} disabled={completeBusy}>
              취소
            </button>
            <button type="button" className="btn-navy" data-ai-complete-confirm="true" onClick={() => void completeWithAi()} disabled={completeBusy}>
              {completeBusy ? (
                <span className="inline-flex items-center gap-2">
                  <Spinner className="h-5 w-5 border-white/40 border-t-white" />
                  저장 중…
                </span>
              ) : completeRoomPublish ? (
                '답변 완료 · 질문방 공개'
              ) : (
                '답변 완료'
              )}
            </button>
          </>
        }
      >
        {completing ? (
          <div className="space-y-2.5">
            <p className="rounded-xl bg-blue-soft/60 px-3 py-2 text-[12.5px] leading-relaxed text-navy/70">
              아래 AI 풀이를 그대로 선생님 답변으로 보내고 <strong className="text-navy">답변 완료</strong>로 바꿔요.
              학생 화면에 선오공이 답변으로 보이고 「새 답변」 배지가 떠요.
            </p>
            <div className="max-h-64 overflow-y-auto whitespace-pre-wrap break-words rounded-xl border border-blue-line bg-white px-3 py-2.5 text-[12.5px] leading-relaxed text-navy/80">
              {(completing.ai_answer ?? '').trim()}
            </div>
            <p className="text-right text-[10.5px] font-semibold text-navy/40 tabular">
              AI 풀이 {(completing.ai_answer ?? '').trim().length}자
            </p>

            <div className="rounded-2xl border border-blue-line bg-gradient-to-b from-[#F7FAFF] to-white px-3.5 py-3" data-ai-room-block="true">
              <label className="flex items-start gap-2.5">
                <input
                  type="checkbox"
                  data-ai-room-publish={completeRoomPublish ? 'on' : 'off'}
                  checked={completeRoomPublish}
                  onChange={(event) => setCompleteRoomPublish(event.target.checked)}
                  disabled={completeBusy}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[#1D4A9B]"
                />
                <span className="min-w-0">
                  <span className="block text-[12.5px] font-bold text-navy">📢 친구들의 질문방에도 올리기</span>
                  <span className="mt-0.5 block text-[10.5px] font-semibold leading-snug text-navy/45">
                    제목을 붙여 다른 친구들도 찾아볼 수 있게 올려요. 끄면 질문한 학생에게만 보여요.
                  </span>
                </span>
              </label>
              {completeRoomPublish ? (
                <div className="mt-2 border-t border-blue-line pt-2">
                  <input
                    {...completeTitleField}
                    key={completing.id}
                    type="text"
                    data-ai-room-title="true"
                    placeholder="예) 2-2 셤대비 16번"
                    aria-label="질문방 제목"
                    disabled={completeBusy}
                    className="w-full rounded-xl border border-blue-line bg-white px-3 py-2 text-[13px] font-bold text-navy placeholder:font-semibold placeholder:text-navy/30 focus:outline-none focus:ring-2 focus:ring-blue-brand/30"
                  />
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold leading-snug text-navy/40">{ROOM_TITLE_FALLBACK_HINT}</span>
                    <span className="shrink-0 text-[10px] font-semibold text-navy/35 tabular">
                      {normalizeRoomTitle(completeRoomTitle).length}/{ROOM_TITLE_MAX}자
                    </span>
                  </div>
                  <p className="mt-1.5 text-[10.5px] font-semibold leading-snug text-[#4A28A0]/75">
                    🤖 AI 풀이가 그대로 올라가고, 친구들에게는 「AI 풀이」 표시가 붙어요.
                  </p>
                </div>
              ) : null}
            </div>
            {completeError ? (
              <div className="rounded-xl bg-red-50 px-3 py-2 text-[12px] font-semibold text-red-500">{completeError}</div>
            ) : null}
          </div>
        ) : null}
      </Modal>

      {/* 삭제 확인 */}
      <Modal
        open={Boolean(deleting)}
        title="질문을 삭제할까요?"
        description={
          deleting
            ? `${questionStudent(deleting).name} 학생의 질문과 사진·영상이 함께 지워지고, 되돌릴 수 없어요.`
            : undefined
        }
        onClose={() => (deleteBusy ? undefined : setDeleting(null))}
        footer={
          <>
            <button type="button" className="btn-outline" onClick={() => setDeleting(null)} disabled={deleteBusy}>
              취소
            </button>
            <button
              type="button"
              onClick={() => void removeQuestion()}
              disabled={deleteBusy}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-red-500 px-5 py-3 font-bold text-white transition active:scale-[0.98] disabled:opacity-50"
            >
              {deleteBusy ? <Spinner className="h-5 w-5 border-white/40 border-t-white" /> : '삭제'}
            </button>
          </>
        }
      />

      {/* 오래된 질문 정리 확인 */}
      <Modal
        open={cleanupOpen}
        title="오래된 질문을 정리할까요?"
        description={`답변 완료 후 ${QUESTION_RETENTION_DAYS}일이 지난 질문 ${cleanupCount ?? 0}개를 사진·영상과 함께 지워요. 되돌릴 수 없어요.`}
        onClose={() => (cleanupBusy ? undefined : setCleanupOpen(false))}
        footer={
          <>
            <button type="button" className="btn-outline" onClick={() => setCleanupOpen(false)} disabled={cleanupBusy}>
              취소
            </button>
            <button type="button" className="btn-navy" onClick={() => void runCleanup(false)} disabled={cleanupBusy}>
              {cleanupBusy ? <Spinner className="h-5 w-5 border-white/40 border-t-white" /> : '정리하기'}
            </button>
          </>
        }
      >
        <p className="rounded-2xl bg-blue-soft/60 px-3 py-2.5 text-[12px] leading-relaxed text-navy/60">
          질문 글과 함께 Storage 에 올라간 사진·영상 파일까지 지워서 실제 저장 용량이 비워져요. 답변을 달지 않은
          질문은 그대로 둡니다.
        </p>
      </Modal>

      {lightbox ? (
        <ImageViewer src={lightbox.src} alt={lightbox.alt} onClose={() => setLightbox(null)} />
      ) : null}

      {toast ? (
        <div className="fixed inset-x-3 bottom-4 z-[70] mx-auto flex max-w-lg items-center gap-2 rounded-2xl bg-navy px-4 py-3 text-[12px] font-semibold text-white shadow-lg">
          <span className="flex-1 break-words">{toast}</span>
          <button type="button" className="shrink-0 underline" onClick={() => setToast(null)}>
            닫기
          </button>
        </div>
      ) : null}
    </div>
  )
}
