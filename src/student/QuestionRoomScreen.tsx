import { useCallback, useEffect, useMemo, useState } from 'react'
import { BrandFooter, Mascot } from '../components/Brand'
import { ImageViewer } from '../components/ImageViewer'
import { PhotoImage } from '../components/PhotoImage'
import { Spinner } from '../components/Keypad'
import * as questionsApi from '../lib/questions'
import { courseLabel } from '../lib/curriculum'
import {
  ROOM_DETAIL_HINT,
  ROOM_EMPTY_HINT,
  ROOM_EMPTY_TITLE,
  ROOM_SCREEN_SUBTITLE,
  ROOM_SEARCH_EMPTY,
  ROOM_SEARCH_EMPTY_HINT,
  ROOM_SEARCH_PLACEHOLDER,
  filterRoomQuestions,
  formatRoomDate,
  normalizeRoomTitle,
  roomAiNote,
  roomAnswerIsAi,
  roomAnswerMediaKind,
  roomAnsweredAtText,
  roomAnswerText,
  roomCourse,
  roomDetailSubtitle,
  roomMetaLine,
  sortRoomQuestions,
} from '../lib/questionRoom'
import type { StudyQuestion } from '../lib/types'

interface QuestionRoomScreenProps {
  onBack: () => void
  /** 부모가 뒤로가기를 눌렀을 때 — 상세를 보고 있으면 목록으로 (값이 바뀌면 닫는다, 2026-12-02) */
  backSignal?: number
  /** 상세를 열었는지 알려 준다 (부모의 뒤로가기 판단) */
  onDetailChange?: (open: boolean) => void
}

/**
 * 학생용 「친구들의 질문방」 (2026-12-02).
 * 선생님이 제목을 붙여 공개한 질문(설명 영상·사진)을 제목으로 찾아 본다.
 * 질문한 친구의 이름은 목록에도 상세에도 보이지 않는다.
 */
export function QuestionRoomScreen({ onBack, backSignal = 0, onDetailChange }: QuestionRoomScreenProps): JSX.Element {
  const [questions, setQuestions] = useState<StudyQuestion[]>([])
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [lightbox, setLightbox] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    const res = await questionsApi.listPublishedQuestions()
    if (!res.ok) {
      setError(res.error)
      setQuestions([])
      setLoading(false)
      return
    }
    const list = sortRoomQuestions(res.data ?? [])
    setQuestions(list)
    setError(null)
    setLoading(false)
    void questionsApi
      .signQuestionMedia(list.flatMap((question) => [question.image_path, question.answer_media_path]))
      .then(setUrls)
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const visible = useMemo(() => filterRoomQuestions(questions, query), [questions, query])
  const selected = selectedId ? questions.find((question) => question.id === selectedId) ?? null : null

  /* 뒤로가기 — 상세를 보고 있으면 목록으로 (부모가 신호를 보낸다) */
  useEffect(() => {
    if (backSignal > 0) setSelectedId(null)
  }, [backSignal])

  useEffect(() => {
    onDetailChange?.(Boolean(selectedId))
  }, [selectedId, onDetailChange])

  /* 목록 머리말 — 검색 중이면 찾은 수, 아니면 공개된 전체 수 */
  const headerSub = query.trim()
    ? `‘${query.trim()}’ 찾은 질문 ${visible.length}개`
    : `${ROOM_SCREEN_SUBTITLE} ${questions.length}개`

  if (selected) {
    return (
      <QuestionRoomDetailView
        question={selected}
        photoUrl={urls[selected.image_path]}
        answerMediaUrl={selected.answer_media_path ? urls[selected.answer_media_path] : undefined}
        onBack={() => setSelectedId(null)}
        onPhoto={setLightbox}
        lightbox={lightbox}
        onClosePhoto={() => setLightbox(null)}
      />
    )
  }

  return (
    <div className="screen bg-gradient-to-b from-blue-soft/70 to-white" data-room-list="true">
      <header className="sticky top-0 z-20 border-b border-blue-line/70 bg-white/95 px-4 pb-2.5 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            aria-label="뒤로"
            className="-ml-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-navy/60 transition hover:bg-blue-soft"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2.2}>
              <path d="M15 19l-7-7 7-7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <Mascot variant="face" className="h-8 w-8" />
          <div className="min-w-0 flex-1">
            <h1 className="font-round text-[19px] font-extrabold leading-none text-navy">친구들의 질문방</h1>
            <p className="mt-1 truncate text-[11px] font-semibold text-navy/45">{headerSub}</p>
          </div>
        </div>
      </header>

      <div className="flex-1 px-4 pb-2 pt-3">
        <label className="card flex items-center gap-2 !px-3.5 !py-2.5">
          <span className="text-[14px] text-navy/35" aria-hidden="true">
            🔍
          </span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={ROOM_SEARCH_PLACEHOLDER}
            aria-label="질문방 제목 검색"
            className="w-full bg-transparent text-[13.5px] font-bold text-navy placeholder:font-bold placeholder:text-navy/30 focus:outline-none"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="검색어 지우기"
              className="shrink-0 text-[13px] font-bold text-navy/35"
            >
              ✕
            </button>
          ) : null}
        </label>

        {loading ? (
          <div className="flex h-40 items-center justify-center">
            <Spinner className="h-6 w-6 border-navy/20 border-t-navy" />
          </div>
        ) : error ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-red-50 px-3 py-3 text-[12px] text-red-500">
            <span className="break-words">{error}</span>
            <button type="button" className="shrink-0 font-bold underline" onClick={() => void load()}>
              다시
            </button>
          </div>
        ) : questions.length === 0 ? (
          <div className="mt-3 rounded-3xl border border-dashed border-blue-line px-4 py-10 text-center">
            <p className="text-[13px] font-bold text-navy/45">{ROOM_EMPTY_TITLE}</p>
            <p className="mt-1 text-[12px] font-semibold text-navy/35">{ROOM_EMPTY_HINT}</p>
          </div>
        ) : visible.length === 0 ? (
          <div className="mt-3 rounded-3xl border border-dashed border-blue-line px-4 py-10 text-center">
            <p className="text-[13px] font-bold text-navy/45">{ROOM_SEARCH_EMPTY}</p>
            <p className="mt-1 text-[12px] font-semibold text-navy/35">{ROOM_SEARCH_EMPTY_HINT}</p>
          </div>
        ) : (
          <ul className="mt-3 space-y-2" data-room-count={visible.length}>
            {visible.map((question) => {
              const kind = roomAnswerMediaKind(question)
              const course = roomCourse(question)
              const isAi = roomAnswerIsAi(question)
              return (
                <li key={question.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(question.id)}
                    data-room-item={question.id}
                    data-room-item-ai={isAi ? 'true' : undefined}
                    className="flex w-full items-center gap-3 rounded-2xl border border-blue-line bg-white px-3.5 py-3 text-left shadow-card transition active:scale-[0.99]"
                  >
                    <span
                      className={`flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-xl text-[18px] ${
                        kind === 'video'
                          ? 'bg-[#0E1630]'
                          : 'border border-blue-line bg-gradient-to-br from-white to-[#E7EEFB]'
                      }`}
                      aria-hidden="true"
                    >
                      {kind === 'video' ? (
                        <span className="ml-0.5 block h-0 w-0 border-b-[7px] border-l-[11px] border-t-[7px] border-b-transparent border-l-white border-t-transparent opacity-90" />
                      ) : kind === 'image' ? (
                        <span>📷</span>
                      ) : isAi ? (
                        <span>🤖</span>
                      ) : (
                        <span>📝</span>
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14.5px] font-extrabold leading-snug text-navy">
                        {normalizeRoomTitle(question.room_title)}
                      </span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-1">
                        <span className="block text-[11px] font-bold tabular text-navy/40">{roomMetaLine(question)}</span>
                        {course ? (
                          <span
                            data-room-course={course}
                            className="rounded-full bg-blue-soft px-1.5 py-0.5 text-[9.5px] font-bold text-navy/55"
                          >
                            {course}
                          </span>
                        ) : (
                          <span
                            data-room-course=""
                            className="rounded-full bg-[#F1F4F9] px-1.5 py-0.5 text-[9.5px] font-bold text-navy/40"
                          >
                            {courseLabel(question.curriculum)}
                          </span>
                        )}
                        {isAi ? (
                          <span
                            data-room-ai="list"
                            className="rounded-full bg-[#F5F0FF] px-1.5 py-0.5 text-[9.5px] font-bold text-[#4A28A0]"
                          >
                            🤖 AI 풀이
                          </span>
                        ) : null}
                      </span>
                    </span>
                    <span className="shrink-0 text-[20px] leading-none text-navy/30" aria-hidden="true">
                      ›
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <BrandFooter />
    </div>
  )
}


interface QuestionRoomDetailViewProps {
  question: StudyQuestion
  photoUrl?: string
  answerMediaUrl?: string
  onBack: () => void
  onPhoto: (src: string) => void
  lightbox: string | null
  onClosePhoto: () => void
}

/** 질문방 상세 — 질문 사진·메모 + 선생님 답변 글·영상(사진). 질문한 친구 이름은 보이지 않는다 */
export function QuestionRoomDetailView({
  question,
  photoUrl,
  answerMediaUrl,
  onBack,
  onPhoto,
  lightbox,
  onClosePhoto,
}: QuestionRoomDetailViewProps): JSX.Element {
  const title = normalizeRoomTitle(question.room_title)
  const answerMediaKind = roomAnswerMediaKind(question)
  const isAi = roomAnswerIsAi(question)
  const course = roomCourse(question)
  const answerText = roomAnswerText(question)
  const aiNote = roomAiNote(question)
  return (
      <div className="screen bg-gradient-to-b from-blue-soft/70 to-white" data-room-detail={question.id}>
        <header className="sticky top-0 z-20 border-b border-blue-line/70 bg-white/95 px-4 pb-2.5 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onBack()}
              aria-label="목록으로"
              className="-ml-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-navy/60 transition hover:bg-blue-soft"
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2.2}>
                <path d="M15 19l-7-7 7-7" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            <div className="min-w-0 flex-1">
              <h1 className="truncate font-round text-[17px] font-extrabold leading-tight text-navy">{title}</h1>
              <p className="mt-1 text-[11px] font-semibold text-navy/45">{roomDetailSubtitle(question)}</p>
            </div>
          </div>
        </header>

        <div className="flex-1 px-4 pb-2 pt-3">
          <article className="overflow-hidden rounded-3xl border border-blue-line bg-white shadow-card">
            <div className="flex items-center justify-between gap-2 px-4 pt-3">
              <span
                data-room-detail-badge={isAi ? 'ai' : 'teacher'}
                className="rounded-full bg-[#F5F0FF] px-2.5 py-1 text-[11px] font-bold text-[#4A28A0]"
              >
                {isAi ? '🤖 AI 풀이' : '선생님 설명'}
              </span>
              <span className="flex shrink-0 items-center gap-1.5">
                <span
                  data-room-course={course}
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    course ? 'bg-blue-soft text-navy/55' : 'bg-[#F1F4F9] text-navy/40'
                  }`}
                >
                  {courseLabel(question.curriculum)}
                </span>
                <span className="text-[11px] font-semibold text-navy/40">
                  {formatRoomDate(question.answered_at ?? question.ai_answered_at)}
                </span>
              </span>
            </div>

            <button
              type="button"
              onClick={() => photoUrl && onPhoto(photoUrl)}
              disabled={!photoUrl}
              className="mt-2 block w-full px-4 text-left"
              aria-label="문제 사진 크게 보기"
            >
              {photoUrl ? (
                <PhotoImage
                  src={photoUrl}
                  alt="문제 사진"
                  loading="lazy"
                  className="max-h-[300px] w-full rounded-2xl bg-blue-soft object-contain"
                  fallback={
                    <span className="flex h-32 w-full items-center justify-center rounded-2xl bg-blue-soft text-[12px] font-semibold text-navy/30">
                      문제 사진 불러오는 중…
                    </span>
                  }
                />
              ) : (
                <span className="flex h-32 w-full items-center justify-center rounded-2xl bg-blue-soft text-[12px] font-semibold text-navy/30">
                  문제 사진 불러오는 중…
                </span>
              )}
            </button>

            {question.memo ? (
              <p className="whitespace-pre-wrap px-4 pb-3 pt-2 text-[14px] font-semibold leading-snug text-navy">
                {question.memo}
              </p>
            ) : (
              <div className="pb-1" />
            )}

            <div className="mx-3 mb-3 rounded-2xl bg-[#F5F0FF] p-3.5">
              <div className="flex items-center gap-1.5">
                <Mascot variant="face" className="h-5 w-5" />
                <p className="text-[12px] font-bold text-[#4A28A0]">선오공이</p>
                {isAi ? (
                  <span
                    data-room-ai="detail"
                    className="rounded-full bg-white/80 px-1.5 py-0.5 text-[9.5px] font-bold text-[#4A28A0]"
                  >
                    🤖 AI 풀이
                  </span>
                ) : null}
                <span className="ml-auto text-[10px] font-semibold text-[#4A28A0]/50">
                  {roomAnsweredAtText(question)}
                </span>
              </div>
              {answerText ? (
                <p className="mt-1.5 whitespace-pre-wrap text-[14px] leading-relaxed text-navy">{answerText}</p>
              ) : (
                <p className="mt-1.5 text-[13px] font-semibold text-[#4A28A0]/70">풀이 사진·영상을 보내줬어요.</p>
              )}
              {aiNote ? (
                <p
                  data-room-ai-note="true"
                  className="mt-2 rounded-lg bg-white/70 px-2.5 py-1.5 text-[10.5px] font-semibold leading-snug text-[#4A28A0]/70"
                >
                  {aiNote}
                </p>
              ) : null}
              {question.answer_media_path ? (
                answerMediaUrl ? (
                  answerMediaKind === 'video' ? (
                    <video
                      src={answerMediaUrl}
                      controls
                      playsInline
                      preload="metadata"
                      data-room-video="true"
                      className="mt-2.5 max-h-[340px] w-full rounded-xl bg-black"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => onPhoto(answerMediaUrl)}
                      className="mt-2.5 block w-full"
                      aria-label="풀이 사진 크게 보기"
                    >
                      <PhotoImage
                        src={answerMediaUrl}
                        alt="선생님 풀이 사진"
                        loading="lazy"
                        data-room-photo="true"
                        className="max-h-[300px] w-full rounded-xl bg-white object-contain"
                        fallback={
                          <span className="flex h-28 w-full items-center justify-center rounded-xl bg-white text-[11px] font-semibold text-navy/35">
                            설명 사진을 불러오는 중…
                          </span>
                        }
                      />
                    </button>
                  )
                ) : (
                  <p className="mt-2 rounded-xl bg-white/70 px-3 py-2 text-[11px] font-semibold text-navy/35">
                    설명 영상·사진을 불러오는 중…
                  </p>
                )
              ) : null}
            </div>
          </article>

          <p className="mt-3 rounded-2xl bg-blue-soft px-3.5 py-3 text-[11.5px] font-semibold leading-relaxed text-[#1D4A9B]/70">
            💡 {ROOM_DETAIL_HINT}
          </p>
        </div>

        <BrandFooter />
        <ImageViewer src={lightbox} alt="문제 사진" onClose={onClosePhoto} />
      </div>
  )
}
