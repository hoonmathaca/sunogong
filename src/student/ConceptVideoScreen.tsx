import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BrandFooter, Mascot } from '../components/Brand'
import { Spinner } from '../components/Keypad'
import { bodyScrollLock } from '../lib/bodyScrollLock'
import {
  DEFAULT_CONCEPT_GRADE,
  DEFAULT_CONCEPT_SEMESTER,
  ELEMENTARY_GRADES,
  MIDDLE_GRADES,
  bundledConceptVideos,
  conceptVideoKey,
  fetchConceptVideosFromServer,
  filterConceptVideos,
  isConceptVideoPlayable,
  resolveConceptVideoUrl,
  type ConceptChapter,
  type ConceptGrade,
  type ConceptSemester,
  type ConceptVideo,
} from '../lib/conceptVideos'
import { exitFullscreen } from '../lib/fullscreen'
import { modalStack } from '../lib/modalStack'
import type { Student } from '../lib/types'

interface ConceptVideoScreenProps {
  student: Student
  onBack: () => void
}

/**
 * 「훈개」 — 학년 → 학기 → 단원을 골라 개념 영상(Cloudflare R2 MP4)을 보는 화면 (2026-12-28).
 *
 * · 영상은 HTML5 <video> 로 R2 MP4 를 바로 재생한다 (유튜브 임베드 없음).
 * · 영상을 누르면 전체화면으로 커지고, 전체화면에서 다시 누르면 일시정지 / 이어서 재생.
 * · ready:false 단원은 「준비 중」 배지를 달고, 누르면 재생하지 않고 가벼운 안내만 띄운다.
 * · 목록은 열릴 때 `/api/hungae-chapters`(R2 chapters.json 자동 연동)로 받아 오고,
 *   실패하면 번들 시드(src/data/conceptVideos.json, 99개 전체)로 그대로 동작한다(2027-01-01).
 * · 챕터가 있는 영상은 아래 카드에 「장면 바로가기」 버튼을 보여 주고, 누르면 그 시각으로 간다.
 */
const NO_CHAPTERS: ConceptChapter[] = []
export function ConceptVideoScreen({ student, onBack }: ConceptVideoScreenProps): JSX.Element {
  const [grade, setGrade] = useState<ConceptGrade>(DEFAULT_CONCEPT_GRADE)
  const [semester, setSemester] = useState<ConceptSemester>(DEFAULT_CONCEPT_SEMESTER)
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [playing, setPlaying] = useState(false)
  const [loadingVideo, setLoadingVideo] = useState(false)
  const [playError, setPlayError] = useState(false)
  /* 브라우저 전체화면(stage 요소가 전체화면) / 앱 안 전체화면 덮개(아이폰 등에서 안 될 때) */
  const [nativeFs, setNativeFs] = useState(false)
  const [overlayFs, setOverlayFs] = useState(false)
  /** 전체화면에서 누를 때 잠깐 보여 주는 재생/일시정지 아이콘 */
  const [statusIcon, setStatusIcon] = useState<'play' | 'pause' | null>(null)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  /** 영상 목록 — 번들 시드로 시작해서 서버(/api/hungae-chapters) 목록을 받으면 바꾼다 */
  const [allVideos, setAllVideos] = useState<ConceptVideo[]>(() => bundledConceptVideos())
  const [videosFromServer, setVideosFromServer] = useState(false)

  const stageRef = useRef<HTMLDivElement | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const toastTimer = useRef<number | null>(null)
  const statusTimer = useRef<number | null>(null)
  /** 영상이 아직 안 열렸을 때 누른 장면 시각 — metadata 가 오면 그때 옮긴다 */
  const pendingSeekRef = useRef<number | null>(null)

  /* 열릴 때 R2 chapters.json 자동 연동을 한 번 시도한다 (실패하면 시드 그대로) */
  useEffect(() => {
    let alive = true
    void fetchConceptVideosFromServer().then((remote) => {
      if (!alive || !remote) return
      setAllVideos(remote)
      setVideosFromServer(true)
    })
    return () => {
      alive = false
    }
  }, [])

  const units = useMemo(() => filterConceptVideos(allVideos, grade, semester), [allVideos, grade, semester])
  const selected = useMemo(
    () => units.find((video) => conceptVideoKey(video) === selectedKey) ?? null,
    [units, selectedKey],
  )
  const selectedPlayable = selected ? isConceptVideoPlayable(selected) : false
  const selectedUrl = selected && selectedPlayable ? resolveConceptVideoUrl(selected) : ''
  const chapters = selected?.chapters ?? NO_CHAPTERS
  const activeChapterIndex = useMemo(() => {
    if (!selectedPlayable || chapters.length === 0) return -1
    let index = -1
    chapters.forEach((chapter, i) => {
      if (currentTime + 0.3 >= chapter.start) index = i
    })
    return index
  }, [chapters, currentTime, selectedPlayable])
  const fullscreenNow = nativeFs || overlayFs

  const showToast = useCallback((message: string) => {
    setToast(message)
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 2400)
  }, [])

  const flashStatus = useCallback((kind: 'play' | 'pause') => {
    setStatusIcon(kind)
    if (statusTimer.current !== null) window.clearTimeout(statusTimer.current)
    statusTimer.current = window.setTimeout(() => setStatusIcon(null), 750)
  }, [])

  /* 홈에서 스크롤을 내린 채로 들어와도 화면 맨 위(제목·학년 선택)부터 보이게 */
  useEffect(() => {
    if (typeof window !== 'undefined') window.scrollTo(0, 0)
  }, [])

  useEffect(
    () => () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current)
      if (statusTimer.current !== null) window.clearTimeout(statusTimer.current)
    },
    [],
  )

  /* 브라우저 전체화면 상태를 따라간다 (Esc·뒤로가기로 나가도 다시 원래 크기로) */
  useEffect(() => {
    const sync = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null }
      const current = doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null
      setNativeFs(current !== null && current === stageRef.current)
    }
    document.addEventListener('fullscreenchange', sync)
    document.addEventListener('webkitfullscreenchange', sync)
    return () => {
      document.removeEventListener('fullscreenchange', sync)
      document.removeEventListener('webkitfullscreenchange', sync)
    }
  }, [])

  /* 화면을 나가면 전체화면도 함께 닫는다 */
  useEffect(
    () => () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null }
      const current = doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null
      if (current === stageRef.current) void exitFullscreen()
    },
    [],
  )

  /* 앱 안 전체화면 덮개 — 스크롤 잠금, Esc 닫기, 안드로이드 뒤로가기는 덮개부터 닫기 */
  useEffect(() => {
    if (!overlayFs) return undefined
    bodyScrollLock.lock()
    const unregister = modalStack.push(() => setOverlayFs(false))
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOverlayFs(false)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      unregister()
      window.removeEventListener('keydown', onKey)
      bodyScrollLock.unlock()
    }
  }, [overlayFs])

  /* 단원을 고르면 바로 재생한다 */
  useEffect(() => {
    if (!selectedKey || !selectedPlayable) return
    const video = videoRef.current
    if (!video) return
    pendingSeekRef.current = null
    setPlayError(false)
    setPlaying(false)
    setLoadingVideo(true)
    setCurrentTime(0)
    setDuration(0)
    const attempt = video.play()
    if (attempt && typeof attempt.catch === 'function') {
      attempt.catch(() => {
        /* 소리 있는 자동 재생이 막히면 로딩 표시만 끄고, 학생이 재생 버튼을 누르게 둔다 */
        setLoadingVideo(false)
      })
    }
    /* 세로 화면(휴대폰)에서는 목록 아래 영상 자리로 스크롤해 준다 */
    if (typeof window !== 'undefined' && window.matchMedia('(max-width: 1023px)').matches) {
      stageRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    }
  }, [selectedKey, selectedPlayable])

  const closeFullscreen = useCallback(() => {
    setOverlayFs(false)
    void exitFullscreen()
  }, [])

  const resetSelection = () => {
    closeFullscreen()
    pendingSeekRef.current = null
    setSelectedKey(null)
    setPlaying(false)
    setLoadingVideo(false)
    setPlayError(false)
    setCurrentTime(0)
    setDuration(0)
    setToast(null)
  }

  const chooseGrade = (next: ConceptGrade) => {
    if (next === grade) return
    setGrade(next)
    resetSelection()
  }

  const chooseSemester = (next: ConceptSemester) => {
    if (next === semester) return
    setSemester(next)
    resetSelection()
  }

  const handleSelect = (video: ConceptVideo) => {
    closeFullscreen()
    setSelectedKey(conceptVideoKey(video))
    setPlayError(false)
    setPlaying(false)
    setLoadingVideo(false)
    if (!isConceptVideoPlayable(video)) {
      /* 준비 안 된 단원은 재생하지 않고 가벼운 안내만 */
      showToast('영상 준비 중이에요')
    }
  }

  /** 장면(챕터) 버튼 — 누른 시각으로 옮기고, 멈춰 있으면 이어서 재생한다 */
  const jumpToChapter = useCallback((start: number) => {
    const video = videoRef.current
    if (!video) return
    const target = Number.isFinite(start) && start > 0 ? start : 0
    if (video.readyState === 0) {
      /* 아직 영상 정보가 안 왔으면 metadata 가 올 때 옮긴다 */
      pendingSeekRef.current = target
      return
    }
    try {
      video.currentTime = target
    } catch {
      pendingSeekRef.current = target
      return
    }
    setCurrentTime(target)
    if (video.paused || video.ended) {
      const attempt = video.play()
      if (attempt && typeof attempt.catch === 'function') attempt.catch(() => undefined)
    }
  }, [])

  const togglePlayback = useCallback(() => {
    const video = videoRef.current
    if (!video) return
    if (video.paused || video.ended) {
      const attempt = video.play()
      if (attempt && typeof attempt.catch === 'function') attempt.catch(() => undefined)
      flashStatus('play')
    } else {
      video.pause()
      flashStatus('pause')
    }
  }, [flashStatus])

  const enterStageFullscreen = async () => {
    const stage = stageRef.current
    const video = videoRef.current
    if (!stage || !video) return
    type StageElement = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void }
    const element = stage as StageElement
    if (typeof element.requestFullscreen === 'function') {
      try {
        await element.requestFullscreen({ navigationUI: 'hide' })
        return
      } catch {
        /* 옵션을 받지 않거나 막히면 아래 방법으로 */
      }
    }
    if (typeof element.webkitRequestFullscreen === 'function') {
      try {
        await element.webkitRequestFullscreen()
        return
      } catch {
        /* 아래 방법으로 */
      }
    }
    /* 아이폰 사파리: <video> 자체의 전체화면 */
    type IosVideo = HTMLVideoElement & { webkitEnterFullscreen?: () => void }
    const iosVideo = video as IosVideo
    if (typeof iosVideo.webkitEnterFullscreen === 'function') {
      try {
        iosVideo.webkitEnterFullscreen()
        return
      } catch {
        /* 아래 방법으로 */
      }
    }
    /* 그래도 안 되면 앱 안의 전체화면 덮개로 보여 준다 */
    setOverlayFs(true)
  }

  const handleVideoTap = () => {
    if (fullscreenNow) {
      /* 전체화면 상태에서 영상을 누르면 일시정지 / 이어서 재생 */
      togglePlayback()
      return
    }
    void enterStageFullscreen()
  }

  const retryVideo = () => {
    const video = videoRef.current
    if (!video) return
    setPlayError(false)
    setLoadingVideo(true)
    video.load()
    const attempt = video.play()
    if (attempt && typeof attempt.catch === 'function') attempt.catch(() => setLoadingVideo(false))
  }

  const handleBack = () => {
    closeFullscreen()
    onBack()
  }

  return (
    <div
      data-concept-screen="true"
      data-concept-source={videosFromServer ? 'server' : 'seed'}
      className="screen bg-gradient-to-b from-blue-soft/70 to-white"
    >
      <header className="sticky top-0 z-20 border-b border-blue-line/70 bg-white/95 px-4 pb-3 pt-[max(1rem,env(safe-area-inset-top))] backdrop-blur lg:px-8">
        <div className="mx-auto flex w-full max-w-6xl items-center gap-2">
          <button
            type="button"
            onClick={handleBack}
            aria-label="뒤로"
            className="-ml-1 flex h-10 w-10 items-center justify-center rounded-full text-navy/60 transition hover:bg-blue-soft"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2.2}>
              <path d="M15 19l-7-7 7-7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <Mascot variant="face" className="h-9 w-9" />
          <div className="min-w-0 flex-1">
            <h1 className="font-round text-[19px] font-extrabold leading-none text-navy lg:text-[21px]">
              훈개
            </h1>
            <p className="mt-1 truncate text-[11px] font-semibold text-navy/45">
              {student.name} · 학년과 단원을 골라 개념 영상을 봐요
            </p>
          </div>
        </div>
      </header>

      <div className="mx-auto w-full max-w-6xl flex-1 px-4 pb-3 pt-3 lg:px-8">
        {/* 학년 · 학기 고르기 */}
        <section className="rounded-3xl border border-blue-line bg-white p-3 shadow-card lg:p-4" aria-label="학년과 학기 선택">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
              <div className="flex flex-wrap items-center gap-1 sm:gap-1.5" role="group" aria-label="초등 학년">
                <span className="mr-0.5 text-[11px] font-extrabold text-navy/40">초등</span>
                {ELEMENTARY_GRADES.map((option) => (
                  <GradeButton key={option} grade={option} active={grade === option} onSelect={chooseGrade} />
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1 sm:gap-1.5" role="group" aria-label="중등 학년">
                <span className="mr-0.5 text-[11px] font-extrabold text-navy/40">중등</span>
                {MIDDLE_GRADES.map((option) => (
                  <GradeButton key={option} grade={option} active={grade === option} onSelect={chooseGrade} />
                ))}
              </div>
            </div>
            <div className="flex shrink-0 self-start rounded-2xl bg-blue-soft p-1 xl:self-auto" role="group" aria-label="학기 선택">
              {([1, 2] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => chooseSemester(option)}
                  aria-pressed={semester === option}
                  data-semester={option}
                  data-semester-active={semester === option ? 'true' : 'false'}
                  className={`h-11 min-w-[92px] rounded-xl px-4 text-[15px] font-extrabold transition active:scale-[0.98] ${
                    semester === option ? 'bg-navy text-white shadow-soft' : 'text-navy/55'
                  }`}
                >
                  {option}학기
                </button>
              ))}
            </div>
          </div>
        </section>

        <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start">
          {/* 단원 목록 */}
          <section aria-label="단원 목록">
            <div className="flex items-end justify-between gap-2 px-1">
              <h2 className="text-[15px] font-bold text-navy">단원 목록</h2>
              <p className="text-[11.5px] font-semibold tabular text-navy/45">
                {grade} · {semester}학기{units.length > 0 ? ` · ${units.length}개 단원` : ''}
              </p>
            </div>
            {units.length === 0 ? (
              <div className="mt-2 flex flex-col items-center justify-center rounded-3xl border border-dashed border-blue-line bg-white/80 px-5 py-10 text-center">
                <span className="text-[34px]" aria-hidden="true">
                  📺
                </span>
                <p className="mt-2 font-round text-[17px] font-extrabold text-navy">영상 준비 중</p>
                <p className="mt-1 break-keep text-[12.5px] font-semibold leading-relaxed text-navy/50">
                  {grade} {semester}학기 개념 영상은 아직 준비 중이에요.
                  <br />
                  다른 학년이나 학기를 골라 보세요.
                </p>
              </div>
            ) : (
              <ul className="mt-2 space-y-2">
                {units.map((video) => {
                  const key = conceptVideoKey(video)
                  const active = key === selectedKey
                  const playable = isConceptVideoPlayable(video)
                  return (
                    <li key={key}>
                      <button
                        type="button"
                        onClick={() => handleSelect(video)}
                        aria-pressed={active}
                        data-unit-button={video.unit}
                        data-unit-ready={playable ? 'true' : 'false'}
                        data-unit-active={active ? 'true' : 'false'}
                        className={`flex min-h-[68px] w-full items-center gap-3 rounded-2xl border-2 px-3.5 py-2.5 text-left transition active:scale-[0.99] ${
                          active ? 'border-navy bg-white shadow-soft' : 'border-blue-line bg-white/85 shadow-card hover:bg-white'
                        }`}
                      >
                        <span
                          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-[17px] font-extrabold tabular ${
                            active ? 'bg-navy text-white' : 'bg-blue-soft text-navy'
                          }`}
                          aria-hidden="true"
                        >
                          {video.unit}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[11px] font-bold text-navy/40">{video.unit}단원</span>
                          <span className="mt-0.5 block break-keep text-[16px] font-extrabold leading-snug text-navy lg:text-[17px]">
                            {video.title}
                          </span>
                        </span>
                        {playable ? (
                          <span
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-navy text-white shadow-sm"
                            aria-hidden="true"
                          >
                            <PlayIcon className="h-4 w-4 translate-x-[1px]" />
                          </span>
                        ) : (
                          <span className="shrink-0 rounded-full bg-[#FFF4D6] px-2.5 py-1.5 text-[11.5px] font-extrabold text-[#8A5A00]">
                            준비 중
                          </span>
                        )}
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>

          {/* 개념 영상 */}
          {/* 덮개 전체화면일 때는 이 칸을 헤더(z-20)보다 위로 올려야 닫기 버튼이 눌린다 */}
          <section
            aria-label="개념 영상"
            className={`lg:sticky lg:top-[88px] ${overlayFs ? 'z-[70]' : ''}`}
          >
            <div
              ref={stageRef}
              data-concept-stage="true"
              data-fullscreen={fullscreenNow ? 'true' : 'false'}
              data-overlay-fullscreen={overlayFs ? 'true' : 'false'}
              className={
                fullscreenNow
                  ? 'concept-stage fixed inset-0 z-[70] flex h-dvh w-screen items-center justify-center bg-black'
                  : 'concept-stage relative aspect-video w-full overflow-hidden rounded-3xl border border-blue-line bg-black shadow-soft'
              }
            >
              {selected && selectedPlayable ? (
                <>
                  <video
                    key={selectedKey}
                    ref={videoRef}
                    src={selectedUrl}
                    playsInline
                    preload="metadata"
                    data-concept-video="true"
                    aria-label={`${selected.title} 개념 영상`}
                    className="h-full w-full cursor-pointer select-none object-contain"
                    onClick={handleVideoTap}
                    onPlay={() => setPlaying(true)}
                    onPause={() => setPlaying(false)}
                    onPlaying={() => {
                      setLoadingVideo(false)
                      setPlayError(false)
                    }}
                    onLoadedMetadata={(event) => {
                      const node = event.currentTarget
                      setDuration(Number.isFinite(node.duration) ? node.duration : 0)
                      setLoadingVideo(false)
                      const pending = pendingSeekRef.current
                      if (pending !== null) {
                        pendingSeekRef.current = null
                        try {
                          node.currentTime = pending
                          setCurrentTime(pending)
                        } catch {
                          /* 옮기지 못하면 처음부터 재생 */
                        }
                      }
                    }}
                    onLoadedData={() => setLoadingVideo(false)}
                    onCanPlay={() => setLoadingVideo(false)}
                    onWaiting={() => setLoadingVideo(true)}
                    onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
                    onEnded={() => setPlaying(false)}
                    onError={() => {
                      setLoadingVideo(false)
                      setPlaying(false)
                      setPlayError(true)
                    }}
                  />

                  {loadingVideo && !playError ? (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                      <Spinner className="h-9 w-9 border-white/30 border-t-white" />
                    </div>
                  ) : null}

                  {statusIcon ? (
                    <div
                      className="pointer-events-none absolute inset-0 flex items-center justify-center"
                      data-status-icon={statusIcon}
                    >
                      <span className="flex h-20 w-20 animate-pop items-center justify-center rounded-full bg-black/60 text-white shadow-lg">
                        {statusIcon === 'pause' ? (
                          <PauseIcon className="h-8 w-8" />
                        ) : (
                          <PlayIcon className="h-8 w-8 translate-x-[2px]" />
                        )}
                      </span>
                    </div>
                  ) : null}

                  {playError ? (
                    <div
                      role="alert"
                      data-concept-error="true"
                      className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-black/95 px-5 text-center text-white"
                    >
                      <span className="text-[30px]" aria-hidden="true">
                        😥
                      </span>
                      <p className="font-round text-[16px] font-extrabold">영상을 불러오지 못했어요</p>
                      <p className="break-keep text-[12.5px] font-semibold leading-relaxed text-white/70">
                        인터넷 연결을 확인하고 다시 눌러 주세요.
                      </p>
                      <button
                        type="button"
                        onClick={retryVideo}
                        className="mt-2 h-11 rounded-2xl bg-white px-5 text-[14px] font-extrabold text-navy shadow-soft transition active:scale-[0.98]"
                      >
                        다시 시도
                      </button>
                    </div>
                  ) : null}

                  {fullscreenNow ? (
                    <button
                      type="button"
                      onClick={closeFullscreen}
                      aria-label="전체화면 닫기"
                      data-fullscreen-close="true"
                      className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full bg-black/60 text-white shadow-lg transition active:scale-[0.95]"
                    >
                      <CloseIcon className="h-5 w-5" />
                    </button>
                  ) : null}

                  {!playError ? (
                    <div
                      data-video-controls="true"
                      className="absolute inset-x-0 bottom-0 flex items-center gap-2 bg-gradient-to-t from-black/80 via-black/45 to-transparent px-3 pb-2.5 pt-10 text-white"
                    >
                    <button
                      type="button"
                      onClick={togglePlayback}
                      aria-label={playing ? '일시정지' : '재생'}
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/15 transition active:scale-[0.94]"
                    >
                      {playing ? (
                        <PauseIcon className="h-5 w-5" />
                      ) : (
                        <PlayIcon className="h-5 w-5 translate-x-[1px]" />
                      )}
                    </button>
                    <span className="text-[12.5px] font-bold tabular text-white/90">
                      {formatTime(currentTime)} <span className="text-white/45">/</span> {formatTime(duration)}
                    </span>
                    <span className="ml-auto hidden text-[11.5px] font-semibold text-white/65 sm:block">
                      {fullscreenNow ? '화면을 누르면 멈춤 · 이어서 재생' : '영상을 누르면 전체화면'}
                    </span>
                    <button
                      type="button"
                      onClick={fullscreenNow ? closeFullscreen : () => void enterStageFullscreen()}
                      aria-label={fullscreenNow ? '전체화면 나가기' : '전체화면'}
                      className="ml-auto flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-white/15 px-3.5 text-[12.5px] font-extrabold transition active:scale-[0.96] sm:ml-0"
                    >
                      {fullscreenNow ? <ShrinkIcon className="h-4 w-4" /> : <ExpandIcon className="h-4 w-4" />}
                      <span>{fullscreenNow ? '나가기' : '전체화면'}</span>
                    </button>
                    </div>
                  ) : null}
                </>
              ) : (
                <div className="flex h-full min-h-[200px] w-full flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-navy-deep via-navy to-navy-soft px-5 py-8 text-center text-white lg:min-h-0">
                  {selected ? (
                    <>
                      <span className="rounded-full bg-white/10 px-3 py-1 text-[11.5px] font-extrabold text-white/80">
                        {selected.grade} {selected.semester}학기 · {selected.unit}단원
                      </span>
                      <p className="mt-1 break-keep font-round text-[18px] font-extrabold leading-snug lg:text-[20px]">
                        {selected.title}
                      </p>
                      <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#FFD86B] px-4 py-2 text-[13.5px] font-extrabold text-[#5B4300]">
                        <span aria-hidden="true">⏳</span> 영상 준비 중이에요
                      </span>
                      <p className="mt-2 break-keep text-[12px] font-semibold text-white/65">
                        선생님이 개념 영상을 만들고 있어요. 조금만 기다려 주세요!
                      </p>
                    </>
                  ) : (
                    <>
                      <span className="text-[40px]" aria-hidden="true">
                        📺
                      </span>
                      <p className="font-round text-[18px] font-extrabold">단원을 골라 주세요</p>
                      <p className="break-keep text-[12.5px] font-semibold leading-relaxed text-white/65">
                        {grade} {semester}학기 단원을 누르면
                        <br />
                        여기에서 개념 영상이 나와요
                      </p>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* 영상 아래 안내 */}
            {!overlayFs ? (
              <div className="mt-3 rounded-3xl border border-blue-line bg-white px-4 py-3.5 shadow-card">
                {selected ? (
                  <>
                    <p className="text-[11.5px] font-bold tabular text-navy/45">
                      {selected.grade} {selected.semester}학기 · {selected.unit}단원
                    </p>
                    <p className="mt-0.5 font-round text-[17px] font-extrabold text-navy">{selected.title}</p>
                    <p className="mt-1.5 break-keep text-[12px] font-semibold leading-relaxed text-navy/55">
                      {selectedPlayable
                        ? '영상을 누르면 전체화면으로 커져요. 전체화면에서 다시 누르면 멈추거나 이어서 재생돼요.'
                        : '이 단원의 개념 영상은 아직 준비 중이에요. 영상이 올라오면 여기에서 바로 볼 수 있어요.'}
                    </p>
                    {selectedPlayable && chapters.length > 0 ? (
                      <div className="mt-3 border-t border-blue-line/70 pt-3" data-concept-chapters="true">
                        <p className="text-[11.5px] font-bold text-navy/45">장면 바로가기</p>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {chapters.map((chapter, index) => {
                            const active = index === activeChapterIndex
                            return (
                              <button
                                key={`${chapter.start}-${index}`}
                                type="button"
                                onClick={() => jumpToChapter(chapter.start)}
                                data-chapter-index={index}
                                data-chapter-active={active ? 'true' : 'false'}
                                aria-current={active ? 'true' : undefined}
                                className={`flex min-h-[44px] items-center gap-1.5 rounded-2xl border px-3 py-1.5 text-left text-[12.5px] font-bold transition active:scale-[0.97] ${
                                  active
                                    ? 'border-navy bg-navy text-white'
                                    : 'border-blue-line bg-blue-soft/50 text-navy/75'
                                }`}
                              >
                                <span className="tabular opacity-70">{formatTime(chapter.start)}</span>
                                <span className="break-keep">{chapter.title}</span>
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    ) : null}
                  </>
                ) : (
                  <>
                    <p className="font-round text-[15.5px] font-extrabold text-navy">개념 영상을 어떻게 볼까요?</p>
                    <p className="mt-1 break-keep text-[12px] font-semibold leading-relaxed text-navy/55">
                      학년·학기를 고르고 보고 싶은 단원을 누르면 돼요. 영상을 누르면 전체화면으로 보여요.
                    </p>
                  </>
                )}
              </div>
            ) : null}
          </section>
        </div>
      </div>

      <BrandFooter />

      {toast ? (
        <div
          role="status"
          data-concept-toast="true"
          className="fixed inset-x-4 bottom-8 z-[80] mx-auto w-fit max-w-[92%] animate-fadein rounded-2xl bg-navy/95 px-5 py-3 text-center text-[13.5px] font-extrabold text-white shadow-lg"
        >
          {toast}
        </div>
      ) : null}
    </div>
  )
}

function GradeButton({
  grade,
  active,
  onSelect,
}: {
  grade: ConceptGrade
  active: boolean
  onSelect: (grade: ConceptGrade) => void
}): JSX.Element {
  return (
    <button
      type="button"
      onClick={() => onSelect(grade)}
      aria-pressed={active}
      data-grade={grade}
      data-grade-active={active ? 'true' : 'false'}
      className={`h-11 min-w-[44px] rounded-xl px-2.5 text-[15px] font-extrabold transition active:scale-[0.96] sm:min-w-[50px] sm:px-3 ${
        active ? 'bg-navy text-white shadow-soft' : 'border border-blue-line bg-white text-navy/65 hover:bg-blue-soft'
      }`}
    >
      {grade}
    </button>
  )
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const total = Math.floor(seconds)
  const minutes = Math.floor(total / 60)
  const rest = total % 60
  return `${minutes}:${String(rest).padStart(2, '0')}`
}

function PlayIcon({ className = '' }: { className?: string }): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="M8 5.5v13a1 1 0 0 0 1.52.85l10.2-6.5a1 1 0 0 0 0-1.7L9.52 4.65A1 1 0 0 0 8 5.5z" />
    </svg>
  )
}

function PauseIcon({ className = '' }: { className?: string }): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <rect x="6" y="5" width="4.2" height="14" rx="1.2" />
      <rect x="13.8" y="5" width="4.2" height="14" rx="1.2" />
    </svg>
  )
}

function ExpandIcon({ className = '' }: { className?: string }): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden="true">
      <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function ShrinkIcon({ className = '' }: { className?: string }): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden="true">
      <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function CloseIcon({ className = '' }: { className?: string }): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden="true">
      <path d="M18 6 6 18M6 6l12 12" strokeLinecap="round" />
    </svg>
  )
}
