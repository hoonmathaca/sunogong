import { useCallback, useEffect, useRef, useState } from 'react'
import * as api from '../lib/api'
import * as questionsApi from '../lib/questions'
import { normalizeKind, type SessionKind } from '../lib/kinds'
import { closeTopModal } from '../lib/modalStack'
import { autoEndNotice } from '../lib/pauseWatch'
import { isAcademySessionActive } from '../lib/session'
import type { AutoEndResult, FinishResult, Student, StudyQuestion, StudySession } from '../lib/types'
import { ChooseStudentScreen } from './ChooseStudentScreen'
import { CodeEntryScreen } from './CodeEntryScreen'
import { ConceptVideoScreen } from './ConceptVideoScreen'
import { NoticeModal, useNotices } from './NoticePopup'
import { PendingProblemsModal } from './PendingProblemsModal'
import { QuestionBoardScreen } from './QuestionBoardScreen'
import { QuestionRoomScreen } from './QuestionRoomScreen'
import { ResultScreen } from './ResultScreen'
import { StudentHomeScreen } from './StudentHomeScreen'
import { TimerScreen } from './TimerScreen'
import { usePendingProblems } from './usePendingProblems'
import type { DiscardReason, FinishReason } from './useStudyTimer'

type Phase = 'code' | 'choose' | 'home' | 'timer' | 'result' | 'questions' | 'room' | 'concepts'

const STORAGE_KEY = 'sunogong.current-student'

interface SavedStudent {
  id: string
  name: string
  code: string
  grade: string
}

function saveStudent(student: Student): void {
  try {
    const payload: SavedStudent = { id: student.id, name: student.name, code: student.code, grade: student.grade }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload))
  } catch {
    /* 저장 실패해도 앱은 계속 */
  }
}

function readStudent(): SavedStudent | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as SavedStudent
    if (!parsed || typeof parsed.id !== 'string') return null
    return parsed
  } catch {
    return null
  }
}

function clearStudent(): void {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    /* 무시 */
  }
}

export interface StudentAppProps {
  onAdmin: () => void
}

/** 학생용 화면 묶음: 코드 입력 → (이름 선택) → 홈 → 타이머 → 결과 */
export function StudentApp({ onAdmin }: StudentAppProps): JSX.Element {
  const [phase, setPhase] = useState<Phase>('code')
  const [student, setStudent] = useState<Student | null>(null)
  const [candidates, setCandidates] = useState<Student[]>([])
  const [enteredCode, setEnteredCode] = useState('')
  const [initialSession, setInitialSession] = useState<StudySession | null>(null)
  const [result, setResult] = useState<{ data: FinishResult; reason: FinishReason } | null>(null)
  const [busy, setBusy] = useState(false)
  const [startError, setStartError] = useState<string | null>(null)
  const [flash, setFlash] = useState<string | null>(null)
  /* 방금 한 공부 종류 — 결과 화면의 "공부 더 하기" 가 같은 종류로 이어진다 */
  const [lastKind, setLastKind] = useState<SessionKind>('academy')
  /* 학원 등원 중(훈출이 연 학원 세션) — 이때는 홈의 「숙제 공부 시작」을 잠근다 (2026-11-28) */
  const [academyActive, setAcademyActive] = useState(false)
  /* 새로 온 선오공이 답변 (홈 배지·맨 위 알림 배너) */
  const [unreadAnswerList, setUnreadAnswerList] = useState<StudyQuestion[]>([])
  const [unreadAnswers, setUnreadAnswers] = useState(0)
  /* 친구들에게 공개된 질문 수 (홈 「친구들의 질문방」 카드 배지 — 2026-12-02) */
  const [roomCount, setRoomCount] = useState(0)
  /* 홈 알림 배너에서 '답변 보기'를 누른 질문 — 질문 화면에서 그 답변을 펼쳐 보여 준다 */
  const [focusQuestionId, setFocusQuestionId] = useState<string | null>(null)
  /* 지난 공부를 마저 내면 홈의 숙제 제출 목록을 다시 읽게 하는 값 */
  const [homeRefresh, setHomeRefresh] = useState(0)
  /* 자동 종료된 지난 숙제·문제 수 입력 (학원 공부는 푼 문제 수를 묻지 않는다 — 2026-12-02) */
  const pendingProblems = usePendingProblems(student?.id ?? null)
  /* 뒤로가기 한 번 더 누르면 종료 (2026-12-02) — 홈에서 첫 뒤로가기는 안내만 띄운다 */
  const [backToast, setBackToast] = useState(false)
  const backArmedAt = useRef(0)
  const backToastTimer = useRef<number | null>(null)
  const backGuardPushed = useRef(false)
  /* 질문방 상세를 보고 있으면 뒤로가기는 목록으로 (화면이 알려 준다) */
  const roomDetailOpen = useRef(false)
  const [roomBackSignal, setRoomBackSignal] = useState(0)
  /* 📢 공지 — 안 본 공지 팝업과 「📢 공지」 목록 (2026-12-09) */
  const notices = useNotices(student?.id ?? null)
  const [noticeListOpen, setNoticeListOpen] = useState(false)
  /* 이번 화면에서 이미 확인한 공지 — 다시 팝업을 띄우지 않는다 */
  const [noticeAcked, setNoticeAcked] = useState<string[]>([])

  const discardMessage = (reason: DiscardReason) =>
    reason === 'stale'
      ? '자정 전에 끝내지 않은 공부라 기록하지 않았어요'
      : '자정이 지나서 오늘 공부는 기록하지 않았어요'

  /* 진행 중인 공부가 있으면 앱을 다시 열었을 때 타이머로 바로 복귀 */
  useEffect(() => {
    const saved = readStudent()
    if (!saved) return
    let alive = true
    void (async () => {
      try {
        const active = await api.getActiveSession(saved.id)
        if (!alive || !active.ok) return
        if (active.data.discarded) {
          setFlash(discardMessage('stale'))
          return
        }
        const found = active.data.session
        if (!found || found.status === 'finished') return
        setStudent({ ...saved, created_at: '' })
        setInitialSession(found)
        setPhase('timer')
      } catch (error) {
        console.warn('[sunogong] 진행 중인 공부 확인 실패:', error)
      }
    })()
    return () => {
      alive = false
    }
  }, [])

  /* 아직 열지 않은 답변을 읽어 둔다 (질문 기능이 아직 없어도 홈은 그대로) */
  const loadUnreadAnswers = useCallback(async (studentId: string) => {
    const res = await questionsApi.listUnreadAnswers(studentId)
    if (!res.ok) return
    const list = res.data ?? []
    setUnreadAnswerList(list)
    setUnreadAnswers(list.length)
  }, [])

  /* 친구들의 질문방 공개 수 — 실패해도 홈은 그대로 (기능 준비 전 DB) */
  const loadRoomCount = useCallback(async () => {
    const res = await questionsApi.countPublishedQuestions()
    setRoomCount(res.ok ? res.data : 0)
  }, [])

  const enterWithStudent = useCallback(async (target: Student) => {
    setBusy(true)
    setStartError(null)
    try {
      saveStudent(target)
      setStudent(target)
      void loadUnreadAnswers(target.id)
      void loadRoomCount()
      const active = await api.getActiveSession(target.id)
      if (active.ok && active.data.discarded) setFlash(discardMessage('stale'))
      const found = active.ok ? active.data.session : null
      if (found && found.status !== 'finished') {
        setAcademyActive(isAcademySessionActive(found))
        setInitialSession(found)
        setPhase('timer')
      } else {
        setAcademyActive(false)
        setInitialSession(null)
        setPhase('home')
      }
      if (!active.ok) setStartError(active.error)
    } finally {
      setBusy(false)
    }
  }, [loadUnreadAnswers])

  const handleCode = useCallback(
    async (code: string): Promise<{ ok: boolean; error?: string }> => {
      const res = await api.findStudentsByCode(code)
      if (!res.ok) return { ok: false, error: res.error }
      const found = res.data ?? []
      if (found.length === 0) return { ok: false, error: '코드를 확인해주세요' }
      if (found.length === 1) {
        await enterWithStudent(found[0])
        return { ok: true }
      }
      setCandidates(found)
      setEnteredCode(code)
      setPhase('choose')
      return { ok: true }
    },
    [enterWithStudent],
  )

  const startStudy = useCallback(async (kind: SessionKind = 'academy') => {
    if (!student) return
    setBusy(true)
    setStartError(null)
    try {
      const res = await api.startSession(student.id, kind)
      if (res.ok) {
        // DB 마이그레이션 전에는 세션에 종류가 없으므로, 방금 고른 종류를 붙여 넘긴다
        setInitialSession({ ...res.data, kind: res.data.kind ?? kind })
        setLastKind(normalizeKind(res.data.kind ?? kind))
        setAcademyActive(isAcademySessionActive(res.data))
        setPhase('timer')
      } else {
        // 학원 등원 중 숙제 시작 거부 → 홈의 안내(버튼 잠금)도 바로 켠다
        if (res.code === 'academy_session_active') setAcademyActive(true)
        setStartError(res.error)
      }
    } finally {
      setBusy(false)
    }
  }, [student])

  const exitToCode = useCallback(() => {
    clearStudent()
    setStudent(null)
    setCandidates([])
    setInitialSession(null)
    setResult(null)
    setPhase('code')
  }, [])

  /* 브라우저·안드로이드 뒤로가기 — 앱 안에서는 화면만 되돌리고, 홈에서는 두 번 눌러야 종료한다.
   * (첫 뒤로가기: '뒤로가기 한 번 더 누르면 종료됩니다' 안내 → 2초 안에 한 번 더 누르면 코드 화면으로) */
  const backGuarded = phase === 'choose' || (Boolean(student) && phase !== 'code')
  useEffect(() => {
    if (!backGuarded) return undefined
    /* 지금 기록 칸에 가드가 없을 때만 한 칸 쌓는다 (새로 열거나 다시 들어와도 한 번은 막히게) */
    if (window.history.state?.sunogongBackGuard !== true) {
      try {
        window.history.pushState({ sunogongBackGuard: true }, '')
        backGuardPushed.current = true
      } catch {
        /* 기록을 못 넣어도 화면은 그대로 */
      }
    }
    const onPop = () => {
      /* 앱을 벗어나지 않게 한 칸 다시 쌓아 둔다 */
      try {
        window.history.pushState({ sunogongBackGuard: true }, '')
      } catch {
        /* 무시 */
      }
      /* 창(문제 수 입력·숙제 제출·질문·드래곤볼 등)이 떠 있으면 앱을 끄지 않고 그 창부터 닫는다 (2026-12-07).
       * 예전에는 창이 떠 있어도 '뒤로가기 한 번 더 → 종료'로 가서, 문제 수를 적다가 코드 화면으로 튕겼다. */
      if (closeTopModal()) {
        backArmedAt.current = 0
        setBackToast(false)
        if (backToastTimer.current !== null) window.clearTimeout(backToastTimer.current)
        return
      }
      if (phase === 'room' && roomDetailOpen.current) {
        setRoomBackSignal((value) => value + 1)
        return
      }
      if (phase === 'choose') {
        setCandidates([])
        setPhase('code')
        return
      }
      if (phase === 'questions' || phase === 'result' || phase === 'room' || phase === 'concepts') {
        setPhase('home')
        return
      }
      /* 홈·타이머(공부 화면)는 두 번 눌러야 종료 (2026-12-02) */
      const now = Date.now()
      if (now - backArmedAt.current <= 2000) {
        backArmedAt.current = 0
        setBackToast(false)
        if (backToastTimer.current !== null) window.clearTimeout(backToastTimer.current)
        exitToCode()
        return
      }
      backArmedAt.current = now
      setBackToast(true)
      if (backToastTimer.current !== null) window.clearTimeout(backToastTimer.current)
      backToastTimer.current = window.setTimeout(() => {
        if (Date.now() - backArmedAt.current >= 2000) setBackToast(false)
      }, 2100)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [backGuarded, phase, exitToCode])

  useEffect(
    () => () => {
      if (backToastTimer.current !== null) window.clearTimeout(backToastTimer.current)
    },
    [],
  )

  const handleFinished = useCallback((data: FinishResult, reason: FinishReason) => {    setLastKind(normalizeKind(data.kind))
    setResult({ data, reason })
    setPhase('result')
  }, [])

  /* 쉬는 시간이 60분을 넘어 자동 종료 → 홈으로 나간다 (숙제는 밑에 제출 카드가 뜬다) */
  const reloadPendingRef = useRef(pendingProblems.reload)
  reloadPendingRef.current = pendingProblems.reload
  const handleAutoEnded = useCallback((data: AutoEndResult) => {
    setInitialSession(null)
    setResult(null)
    setFlash(autoEndNotice(data.minutes, data.kind))
    setPhase('home')
    void reloadPendingRef.current()
  }, [])

  /* 홈으로 돌아올 때마다 새 답변 배지·알림 배너를 새로 읽는다 */
  useEffect(() => {
    if (!student || (phase !== 'home' && phase !== 'result')) return
    void loadUnreadAnswers(student.id)
    void loadRoomCount()
  }, [phase, student?.id, loadUnreadAnswers, loadRoomCount])

  /* 홈 알림 배너 — '답변 보기'는 그 질문을 펼쳐 열고, '확인했어요'는 알림만 닫는다(읽음으로 남김) */
  const openAnswer = useCallback((questionId: string) => {
    setFocusQuestionId(questionId)
    setPhase('questions')
  }, [])

  const confirmAnswers = useCallback(() => {
    const ids = unreadAnswerList.map((question) => question.id)
    setUnreadAnswerList([])
    setUnreadAnswers(0)
    if (ids.length === 0) return
    void questionsApi.markAnswersRead(ids).then((res) => {
      if (!res.ok) console.warn('[sunogong] 답변 읽음 표시 실패:', res.error)
    })
  }, [unreadAnswerList])

  /* 질문 화면이 답변을 모두 열었을 때 — 배지·배너를 비운다 (함수가 매번 새로 생기면
   * 질문 화면의 목록 읽기가 끝없이 다시 도는 일이 있어 useCallback 으로 고정한다) */
  const handleUnreadChange = useCallback((count: number) => {
    setUnreadAnswers(count)
    if (count === 0) setUnreadAnswerList([])
  }, [])

  /* 홈에 머무는 동안에도 학원 등원 여부를 확인한다 —
   * 앱을 홈에 띄워 둔 사이 훈출이 등원시키면, 예전에는 그대로 「숙제 공부」가 눌려
   * 학원 타이머가 켜졌다. 30초마다·화면이 다시 보일 때 진행 중 세션을 읽는다. */
  useEffect(() => {
    if (!student || phase !== 'home') return
    let alive = true
    const tick = async () => {
      const res = await api.getActiveSession(student.id)
      if (!alive || !res.ok) return
      setAcademyActive(isAcademySessionActive(res.data.session))
    }
    void tick()
    const timer = window.setInterval(() => void tick(), 30_000)
    const onVisible = () => {
      if (document.visibilityState === 'visible') void tick()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      alive = false
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [student?.id, phase])

  return (
    <div className="min-h-dvh bg-white">
      {phase === 'code' ? <CodeEntryScreen onSubmit={handleCode} onAdmin={onAdmin} /> : null}

      {phase === 'choose' ? (
        <ChooseStudentScreen
          code={enteredCode}
          candidates={candidates}
          busy={busy}
          onSelect={(chosen) => void enterWithStudent(chosen)}
          onBack={() => {
            setCandidates([])
            setPhase('code')
          }}
        />
      ) : null}

      {phase === 'home' && student ? (
        <StudentHomeScreen
          student={student}
          onStart={(kind) => void startStudy(kind)}
          onExit={exitToCode}
          onQuestions={() => {
            setFocusQuestionId(null)
            setPhase('questions')
          }}
          unreadAnswers={unreadAnswers}
          roomCount={roomCount}
          onQuestionRoom={() => setPhase('room')}
          onConceptVideos={() => setPhase('concepts')}
          unreadAnswer={unreadAnswerList[0] ?? null}
          onOpenAnswer={openAnswer}
          onConfirmAnswer={confirmAnswers}
          pendingProblems={pendingProblems.count}
          pendingHomework={pendingProblems.hasHomework}
          onPendingProblems={pendingProblems.reopen}
          refreshKey={homeRefresh}
          academyActive={academyActive}
          busy={busy}
          noticeCount={notices.unseenCount}
          onNotices={() => setNoticeListOpen(true)}
        />
      ) : null}

      {phase === 'questions' && student ? (
        <QuestionBoardScreen
          student={student}
          focusId={focusQuestionId}
          onBack={() => {
            setFocusQuestionId(null)
            setPhase('home')
          }}
          onUnreadChange={handleUnreadChange}
        />
      ) : null}

      {phase === 'concepts' && student ? (
        <ConceptVideoScreen student={student} onBack={() => setPhase('home')} />
      ) : null}

      {phase === 'room' && student ? (
        <QuestionRoomScreen
          onBack={() => setPhase('home')}
          backSignal={roomBackSignal}
          onDetailChange={(open) => {
            roomDetailOpen.current = open
          }}
        />
      ) : null}

      {phase === 'timer' && student ? (
        <TimerScreen
          student={student}
          initialSession={initialSession}
          onFinished={handleFinished}
          onAutoEnded={handleAutoEnded}
          onDiscarded={(reason: DiscardReason) => {
            setInitialSession(null)
            setResult(null)
            setFlash(discardMessage(reason))
            setPhase('home')
          }}
          onExit={() => setPhase('home')}
        />
      ) : null}

      {/* 자동 종료된 지난 공부의 문제 수·숙제 사진 — 홈에 들어오면 한 번 물어본다 */}
      {phase === 'home' && student && pendingProblems.current ? (
        <PendingProblemsModal
          key={pendingProblems.current.id}
          studentId={student.id}
          item={pendingProblems.current}
          busy={pendingProblems.busy}
          error={pendingProblems.error}
          onSubmit={(problems, photoPaths) => {
            void pendingProblems.submit(problems, photoPaths).then((ok) => {
              if (ok) setHomeRefresh((value) => value + 1)
            })
          }}
          onSkip={pendingProblems.skip}
        />
      ) : null}

      {phase === 'result' && student && result ? (
        <ResultScreen
          student={student}
          result={result.data}
          reason={result.reason}
          busy={busy}
          onHome={() => {
            setInitialSession(null)
            setPhase('home')
          }}
          onAgain={() => void startStudy(normalizeKind(result.data.kind ?? lastKind))}
        />
      ) : null}

      {startError && phase !== 'code' ? (
        <div className="fixed inset-x-3 bottom-4 z-40 mx-auto flex max-w-sm items-center gap-2 rounded-2xl bg-red-500 px-4 py-3 text-[12px] font-semibold text-white shadow-lg">
          <span className="flex-1 break-words">{startError}</span>
          <button type="button" className="shrink-0 underline" onClick={() => setStartError(null)}>
            닫기
          </button>
        </div>
      ) : null}

      {backToast ? (
        <div
          data-back-toast="true"
          role="status"
          className="fixed inset-x-4 bottom-24 z-50 mx-auto max-w-xs rounded-full bg-navy/95 px-4 py-2.5 text-center text-[12.5px] font-semibold text-white shadow-lg"
        >
          뒤로가기 한 번 더 누르면 종료됩니다
        </div>
      ) : null}

      {flash ? (
        <div className="fixed inset-x-3 bottom-4 z-40 mx-auto flex max-w-sm items-center gap-2 rounded-2xl bg-navy px-4 py-3 text-[12px] font-semibold text-white shadow-lg">
          <span className="flex-1 break-words">{flash}</span>
          <button type="button" className="shrink-0 underline" onClick={() => setFlash(null)}>
            닫기
          </button>
        </div>
      ) : null}

      {/* 📢 안 본 공지가 있으면 접속하자마자 팝업 (접속 중 새 공지도 60초 안에 뜬다) */}
      <NoticeModal
        student={student}
        notices={notices.notices}
        unseen={notices.unseen}
        loading={notices.loading}
        error={notices.error}
        variant="popup"
        open={
          Boolean(student) &&
          !noticeListOpen &&
          notices.unseen.length > 0 &&
          !noticeAcked.includes(notices.unseen[0].id)
        }
        onClose={() => setNoticeAcked((prev) => [...prev, ...notices.unseen.map((notice) => notice.id)])}
        onSeen={notices.markSeen}
        onRetry={notices.reload}
      />

      {/* 📢 공지 — 홈의 종 버튼으로 연 지난 공지 목록 */}
      <NoticeModal
        student={student}
        notices={notices.notices}
        unseen={notices.unseen}
        loading={notices.loading}
        error={notices.error}
        variant="list"
        open={Boolean(student) && noticeListOpen}
        onClose={() => setNoticeListOpen(false)}
        onSeen={notices.markSeen}
        onRetry={notices.reload}
      />
    </div>
  )
}
