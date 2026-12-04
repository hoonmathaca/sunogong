import { useCallback, useEffect, useMemo, useState } from 'react'
import { matchesGradeFilter, normalizeGrade, type GradeFilter } from '../lib/grades'
import * as api from '../lib/api'
import { currentMonthKst, formatMinutes, todayKst } from '../lib/time'
import {
  buildStats,
  indexLogs,
  longestStreakAllTime,
  longestStreakInRange,
  rankByKind,
  rankEntries,
  scopedDates,
  scopedDays,
  scopedProblems,
  sortStudents,
  type RankedEntry,
  type StatScope,
} from '../lib/stats'
import {
  displayNickname,
  dragonColorKinds,
  dragonballTotal,
  dragonTotal,
  normalizeNickname,
  normalizeTicketCount,
} from '../lib/kintounBoard'
import type { Student, StudyLog } from '../lib/types'
import { ACADEMY_NAME } from '../lib/academy'
import { downloadRankingPoster, posterStudentLabel, type PosterSection } from '../lib/rankingPoster'
import {
  currentSemester,
  parseSemesterKey,
  rankingPeriodRange,
  semesterChoices,
  semesterKey,
  yearChoices,
  type RankingPeriod,
  type Semester,
} from '../lib/rankingPeriod'
import { AdminSection, EmptyBlock, ErrorBlock, GradeFilterSelect, LoadingBlock } from './ui'

interface RankingPanelProps {
  students: Student[]
  studentsLoading: boolean
  studentsError: string | null
  reloadStudents: () => void
}

const MEDALS = ['bg-amber-400 text-white', 'bg-slate-300 text-white', 'bg-amber-600/80 text-white']

/** 기간 버튼 — 이번 달 / 지난달 / 월 선택 / 학기별 / 연간 / 전체 누적 */
const PERIOD_OPTIONS: { key: RankingPeriod; label: string }[] = [
  { key: 'this', label: '이번 달' },
  { key: 'last', label: '지난달' },
  { key: 'pick', label: '월 선택' },
  { key: 'semester', label: '학기별' },
  { key: 'year', label: '연간' },
  { key: 'all', label: '전체 누적' },
]

/** 기간 아래에서 연도·학기를 고르는 선택 상자 — 학년 선택과 같은 모양 */
const PERIOD_SELECT_CLASS =
  'rounded-xl border border-blue-line bg-white px-2.5 py-1.5 text-[12px] font-bold text-navy focus:outline-none focus:ring-2 focus:ring-blue-brand/30'

/** 전체 누적은 첫 기록일이 시작일 뿐, 조회는 그 이전까지 훑어 어떤 기록도 빠지지 않게 한다 */
const ALL_TIME_QUERY_START = '2000-01-01'

export function RankingPanel({ students, studentsLoading, studentsError, reloadStudents }: RankingPanelProps): JSX.Element {
  const today = todayKst()
  const [period, setPeriod] = useState<RankingPeriod>('this')
  const [pickedMonth, setPickedMonth] = useState(currentMonthKst())
  /* 학기별·연간 — 처음에는 오늘 기준 학기·올해가 골라져 있다 */
  const [pickedYear, setPickedYear] = useState(() => currentSemester(todayKst()).year)
  const [pickedSemester, setPickedSemester] = useState<Semester>(() => currentSemester(todayKst()).semester)
  const [grade, setGrade] = useState<GradeFilter>('전체')
  const [logs, setLogs] = useState<StudyLog[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)
  const [posterBusy, setPosterBusy] = useState(false)
  const [posterNotice, setPosterNotice] = useState<string | null>(null)
  /** 선오공에 기록이 처음 남은 날 — `전체 누적`의 시작일 (아직 못 읽었으면 null) */
  const [firstRecord, setFirstRecord] = useState<string | null>(null)

  /* 첫 기록 날짜 — 화면의 `전체 누적` 배너와 PDF 포스터가 같은 날짜를 쓴다 */
  useEffect(() => {
    let alive = true
    void api.firstRecordDate().then((res) => {
      if (!alive) return
      if (res.ok) setFirstRecord(res.data)
      /* 못 읽으면 불러온 기록의 가장 이른 날로 대신한다 (아래 earliestLog) */
    })
    return () => {
      alive = false
    }
  }, [refreshKey])

  const earliestLog = useMemo(
    () => (logs.length === 0 ? null : logs.reduce((min, log) => (log.date < min ? log.date : min), logs[0].date)),
    [logs],
  )
  const firstRecordOrLog = firstRecord ?? earliestLog

  const { start, end, label } = useMemo(
    () =>
      rankingPeriodRange(
        { period, pickedMonth, pickedYear, pickedSemester },
        today,
        firstRecordOrLog,
      ),
    [period, pickedMonth, pickedYear, pickedSemester, today, firstRecordOrLog],
  )
  const queryStart = period === 'all' ? ALL_TIME_QUERY_START : start

  const load = useCallback(async () => {
    setLoading(true)
    const res = await api.listLogs(queryStart, end)
    if (res.ok) {
      setLogs(res.data)
      setError(null)
    } else {
      setError(res.error)
    }
    setLoading(false)
  }, [queryStart, end])

  useEffect(() => {
    void load()
  }, [load, refreshKey])

  /* 화면이 다시 보이면 최신 기록으로 다시 집계 */
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') setRefreshKey((n) => n + 1)
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])

  const filtered = useMemo(
    () => sortStudents(students.filter((student) => matchesGradeFilter(normalizeGrade(student.grade), grade))),
    [students, grade],
  )
  const index = useMemo(() => indexLogs(logs), [logs])
  const stats = useMemo(() => buildStats(filtered, index, queryStart, end), [filtered, index, queryStart, end])

  /* 학기별·연간 선택 상자 — 첫 기록이 있는 해부터 올해(이번 학기)까지 */
  const semesters = useMemo(() => semesterChoices(firstRecordOrLog, today), [firstRecordOrLog, today])
  const years = useMemo(() => yearChoices(firstRecordOrLog, today), [firstRecordOrLog, today])
  const semesterValue = semesterKey(pickedYear, pickedSemester)
  const yearValue = String(pickedYear)

  /*
   * 연속 일수 — 2026-12-04: 두 가지로 나눠 센다.
   *   · 연속 학원 공부 — 🏫 학원 공부한 날만, **평일(월~금)만** 센다. 토·일은 빼고 끊지도 않는다(금→월 이어짐).
   *   · 연속 숙제 공부 — 🏠 숙제 공부한 날을 **모든 요일(월~일)** 그대로 센다.
   */
  const streakRanking = useCallback(
    (scope: Extract<StatScope, 'academy' | 'homework'>, weekdaysOnly: boolean): RankedEntry[] => {
      const items = stats.map((stat) => {
        const dates = scopedDates(stat.byDate, scope)
        const value =
          period === 'all'
            ? longestStreakAllTime(dates, { weekdaysOnly })
            : longestStreakInRange(dates, start, end, { weekdaysOnly })
        return { student: stat.student, value, days: scopedDays(stat, scope) }
      })
      return rankEntries(items)
    },
    [stats, period, start, end],
  )

  const academyStreakRanking = useMemo(
    () => streakRanking('academy', true),
    [streakRanking],
  )
  const homeworkStreakRanking = useMemo(
    () => streakRanking('homework', false),
    [streakRanking],
  )

  /* 공부시간 랭킹 — 전체 / 학원 공부 / 숙제 공부 따로 */
  const totalMinuteRanking = useMemo(() => rankByKind(stats, 'all'), [stats])
  const academyMinuteRanking = useMemo(() => rankByKind(stats, 'academy'), [stats])
  const homeworkMinuteRanking = useMemo(() => rankByKind(stats, 'homework'), [stats])
  /* 🐉 드래곤볼 랭킹 — students.dragonball_count (기간과 무관한 현재 보유) */
  const dragonballRanking = useMemo(() => rankByKind(stats, 'dragonball'), [stats])

  /* 🏠 숙제 공부에서 푼 문제 수 랭킹 — 문제 카드는 이것 하나만 둔다 */
  const homeworkProblemRanking = useMemo(
    () =>
      rankEntries(
        stats.map((stat) => ({
          student: stat.student,
          value: scopedProblems(stat, 'homework'),
          days: scopedDays(stat, 'homework'),
        })),
      ),
    [stats],
  )

  /** 지금 화면에 보이는 그 랭킹 그대로 A4 포스터 PDF — 기간·학년이 제목·파일명에 같이 간다. */
  const savePoster = async (): Promise<void> => {
    setPosterBusy(true)
    setPosterNotice(null)
    try {
      const toPosterEntries = (
        entries: RankedEntry[],
        format: (value: number, entry: RankedEntry) => string,
        note?: (entry: RankedEntry) => string,
      ): PosterSection['entries'] =>
        entries.map((entry) => ({
          rank: entry.rank,
          /* 포스터에는 실명 대신 학년 + 닉네임만 — 벽에 붙여도 이름이 드러나지 않게 */
          name: posterStudentLabel(entry.student),
          value: format(entry.value, entry),
          note: note ? note(entry) : null,
        }))
      const sections: PosterSection[] = [
        {
          title: '🔥 연속 학원 공부 TOP3',
          subtitle: period === 'all' ? '역대 최장 · 평일만' : '기간 내 최장 · 평일만',
          tone: 'streak',
          entries: toPosterEntries(academyStreakRanking, (value) => `${value}일`),
        },
        {
          title: '🔥 연속 숙제 공부 TOP3',
          subtitle: period === 'all' ? '역대 최장 · 모든 요일' : '기간 내 최장 · 모든 요일',
          tone: 'streak',
          entries: toPosterEntries(homeworkStreakRanking, (value) => `${value}일`),
        },
        {
          title: '전체 공부시간 TOP3',
          subtitle: '학원+숙제 합계',
          tone: 'total',
          entries: toPosterEntries(totalMinuteRanking, (value) => formatMinutes(value)),
        },
        {
          title: '🏫 학원 공부 TOP3',
          subtitle: '기간 합계',
          tone: 'academy',
          entries: toPosterEntries(academyMinuteRanking, (value) => formatMinutes(value)),
        },
        {
          title: '🏠 숙제 공부 TOP3',
          subtitle: '기간 합계',
          tone: 'homework',
          entries: toPosterEntries(homeworkMinuteRanking, (value) => formatMinutes(value)),
        },
        {
          title: '🐉 드래곤볼 TOP3',
          subtitle: '지금 보유',
          tone: 'dragon',
          entries: toPosterEntries(
            dragonballRanking,
            (_value, entry) => `성구 ${dragonballTotal(entry.student.dragonballs)}개`,
            (entry) => {
              const parts: string[] = []
              const dragons = dragonTotal(entry.student.dragons)
              if (dragons > 0) parts.push(`일반용 ${dragons}마리(${dragonColorKinds(entry.student.dragons)}/7색)`)
              const rainbow = Math.max(0, normalizeTicketCount(entry.student.rainbow_dragon_count))
              if (rainbow > 0) parts.push(`무지개 ${rainbow}마리`)
              return parts.join(' · ')
            },
          ),
        },
        {
          title: '🏠 숙제 공부 문제 수 TOP3',
          subtitle: '숙제 공부에서 푼 문제',
          tone: 'problems',
          entries: toPosterEntries(homeworkProblemRanking, (value) => `${value}개`),
        },
        /* 연속 일수를 세는 법 — 벽에 붙인 포스터만 보고도 두 연속의 차이를 알 수 있게 */
        {
          title: '📌 연속 일수 세는 법',
          tone: 'note',
          entries: [],
          lines: [
            '🔥 연속 학원 공부 — 🏫 학원 공부한 평일(월~금)만 셉니다. 토·일은 빼고, 금요일 다음 월요일도 이어집니다.',
            '🔥 연속 숙제 공부 — 🏠 숙제 공부한 날을 토·일 포함 모든 요일로 셉니다.',
          ],
        },
      ]
      const filename = await downloadRankingPoster({
        academyName: ACADEMY_NAME,
        /* `2026년 11월` · `2026년 2학기` · `2026년 연간` · `전체 누적` — 화면과 같은 이름 */
        periodLabel: label,
        gradeLabel: grade === '전체' ? '전체 학년' : grade,
        rangeStart: start,
        rangeEnd: end,
        studentCount: filtered.length,
        issuedAt: `${today.slice(0, 4)}년 ${Number(today.slice(5, 7))}월 ${Number(today.slice(8, 10))}일`,
        sections,
      })
      setPosterNotice(
        sections.some((section) => section.tone !== 'dragon' && section.entries.length > 0)
          ? `${filename} 내려받았어요.`
          : `${filename} 내려받았어요. 이 기간은 기록이 아직 없어서 안내문만 담겼어요.`,
      )
    } catch (err) {
      setPosterNotice(`PDF를 만들지 못했어요 — ${api.friendlyError(err)}`)
    } finally {
      setPosterBusy(false)
    }
  }

  const renderRanking = (
    title: string,
    subtitle: string,
    entries: RankedEntry[],
    format: (value: number, entry: RankedEntry) => string,
    options: {
      emptyText?: string
      hint?: string
      note?: (entry: RankedEntry) => string | null
    } = {},
  ): JSX.Element => {
    const { emptyText = '아직 기록이 없어요', hint, note } = options
    return (
      <div className="rounded-2xl border border-blue-line bg-white p-4">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-[14px] font-extrabold text-navy">{title}</h3>
          <span className="shrink-0 text-[10px] font-semibold text-navy/40">{subtitle}</span>
        </div>

        {hint ? (
          <p className="mt-1 break-keep text-[10.5px] font-semibold leading-snug text-navy/45">{hint}</p>
        ) : null}

        {entries.length === 0 ? (
          <p className="mt-3 rounded-xl bg-blue-soft/70 px-3 py-5 text-center text-[12px] text-navy/40">{emptyText}</p>
        ) : (
          <ol className="mt-3 space-y-1.5">
            {entries.map((entry) => (
              <li key={entry.student.id}>
                {/* 이름이 먼저 넉넉히 보이게 — 설명(note)은 아랫줄로 내려 이름을 밀어내지 않는다 */}
                <div className="flex items-center gap-2.5">
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold ${
                      MEDALS[entry.rank - 1] ?? 'bg-blue-soft text-navy/70'
                    }`}
                  >
                    {entry.rank}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[13px] font-bold text-navy">
                    {entry.student.name}
                    <span className="ml-1 text-[10px] font-medium text-navy/40">{entry.student.grade}</span>
                    {normalizeNickname(entry.student.nickname) ? (
                      <span className="ml-1 text-[10px] font-semibold text-[#8A5400]/70">({displayNickname(entry.student.nickname)})</span>
                    ) : null}
                  </span>
                  <span className="shrink-0 text-[12px] font-extrabold tabular text-blue-brand">{format(entry.value, entry)}</span>
                </div>
                {note ? (
                  <p className="ml-[34px] mt-0.5 break-keep text-[10px] font-bold leading-snug text-[#B07200]/70">{note(entry)}</p>
                ) : null}
              </li>
            ))}
          </ol>
        )}
      </div>
    )
  }

  const hasAnyRecord = Boolean(firstRecordOrLog)
  const rangeText = period === 'all' && !hasAnyRecord ? '아직 기록이 없어요' : `${start} ~ ${end}`

  return (
    <div className="space-y-4">
      <AdminSection
        title="기간"
        description="매달 1일에 이번 달 기준으로 자동 바뀌어요. 학기별·연간으로도 볼 수 있어요. 공부시간은 전체 / 🏫 학원 / 🏠 숙제로 따로 뽑아요. 연속은 🔥 연속 학원 공부(평일만 · 주말 제외) / 🔥 연속 숙제 공부(모든 요일) 두 가지로 따로 뽑아요. PDF 저장은 지금 고른 기간·학년 그대로 A4 1장 포스터로 내려받아요."
        actions={
          <>
            <button
              type="button"
              className="btn-navy px-4 py-2 text-[12px]"
              onClick={() => void savePoster()}
              disabled={posterBusy || loading || studentsLoading || filtered.length === 0}
              title="지금 고른 기간·학년 그대로 A4 포스터 PDF로 내려받기"
            >
              {posterBusy ? 'PDF 만드는 중…' : '📄 PDF 저장'}
            </button>
            <button type="button" className="btn-ghost border border-blue-line" onClick={() => setRefreshKey((n) => n + 1)}>
              새로고침
            </button>
          </>
        }
      >
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            {PERIOD_OPTIONS.map((option) => (
              <button
                key={option.key}
                type="button"
                onClick={() => setPeriod(option.key)}
                aria-pressed={period === option.key}
                className={`rounded-full px-3.5 py-1.5 text-[12px] font-bold transition ${
                  period === option.key ? 'bg-navy text-white shadow-soft' : 'border border-blue-line text-navy/60 hover:bg-blue-soft'
                }`}
              >
                {option.label}
              </button>
            ))}

            <GradeFilterSelect value={grade} onChange={setGrade} className="ml-auto" />
          </div>

          {/* 고른 기간의 연도·학기 — 기간 버튼 아래 한 줄에 둔다(360px에서 버튼과 섞이지 않게) */}
          {period === 'pick' || period === 'semester' || period === 'year' ? (
            <div className="flex flex-wrap items-center gap-2">
              {period === 'pick' ? (
                <input
                  type="month"
                  aria-label="기간 달"
                  className={PERIOD_SELECT_CLASS}
                  value={pickedMonth}
                  onChange={(event) => setPickedMonth(event.target.value || currentMonthKst())}
                />
              ) : null}

              {period === 'semester' ? (
                <label className="inline-flex items-center gap-2 text-[12px] font-semibold text-navy/60">
                  학기
                  <select
                    aria-label="학기"
                    className={PERIOD_SELECT_CLASS}
                    value={semesters.some((choice) => choice.key === semesterValue) ? semesterValue : semesters[0]?.key ?? semesterValue}
                    onChange={(event) => {
                      const next = parseSemesterKey(event.target.value)
                      if (!next) return
                      setPickedYear(next.year)
                      setPickedSemester(next.semester)
                    }}
                  >
                    {semesters.map((choice) => (
                      <option key={choice.key} value={choice.key}>
                        {choice.label}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}

              {period === 'year' ? (
                <label className="inline-flex items-center gap-2 text-[12px] font-semibold text-navy/60">
                  연도
                  <select
                    aria-label="연도"
                    className={PERIOD_SELECT_CLASS}
                    value={years.some((year) => String(year) === yearValue) ? yearValue : String(years[0] ?? pickedYear)}
                    onChange={(event) => setPickedYear(Number(event.target.value))}
                  >
                    {years.map((year) => (
                      <option key={year} value={String(year)}>
                        {year}년
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
            </div>
          ) : null}
        </div>
      </AdminSection>

      {error ? <ErrorBlock message={error} onRetry={() => setRefreshKey((n) => n + 1)} /> : null}
      {studentsError ? <ErrorBlock message={studentsError} onRetry={reloadStudents} /> : null}

      {posterNotice ? (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-blue-soft/70 px-3 py-2 text-[12px] font-semibold text-navy/70">
          <span className="min-w-0 flex-1 break-words">{posterNotice}</span>
          <button type="button" onClick={() => setPosterNotice(null)} className="shrink-0 underline">
            닫기
          </button>
        </div>
      ) : null}

      {studentsLoading || loading ? (
        <LoadingBlock label="랭킹을 계산하는 중…" />
      ) : filtered.length === 0 ? (
        <EmptyBlock message="조건에 맞는 학생이 없어요." />
      ) : (
        <div className="space-y-3 rounded-3xl bg-white p-3 sm:p-4">
          <div className="rounded-2xl bg-navy px-5 py-4 text-white">
            <p className="text-[11px] font-semibold text-white/60">선오공 랭킹</p>
            <p className="mt-1 text-[26px] font-extrabold leading-tight">{label}</p>
            <p className="mt-1 text-[11px] text-white/50">
              {grade === '전체' ? '전체 학년' : grade} · {rangeText}
              {period === 'all' && hasAnyRecord ? ' (연속은 역대 최장)' : ''}
            </p>
          </div>

          {renderRanking('🔥 연속 학원 공부 TOP3', period === 'all' ? '역대 최장 · 평일만' : '기간 내 최장 · 평일만', academyStreakRanking, (value) => `${value}일`, {
            hint: '🏫 학원 공부한 평일(월~금)만 세요 · 주말은 빼고, 금요일 다음 월요일도 이어져요',
            emptyText: '아직 학원 공부 기록이 없어요',
          })}
          {renderRanking('🔥 연속 숙제 공부 TOP3', period === 'all' ? '역대 최장 · 모든 요일' : '기간 내 최장 · 모든 요일', homeworkStreakRanking, (value) => `${value}일`, {
            hint: '🏠 숙제 공부한 날을 토·일 포함 모든 요일로 세요',
            emptyText: '아직 숙제 공부 기록이 없어요',
          })}
          {renderRanking('전체 공부시간 TOP3', '학원+숙제 합계', totalMinuteRanking, (value) => formatMinutes(value))}
          {renderRanking('🏫 학원 공부 TOP3', '기간 합계', academyMinuteRanking, (value) => formatMinutes(value))}
          {renderRanking('🏠 숙제 공부 TOP3', '기간 합계', homeworkMinuteRanking, (value) => formatMinutes(value))}
          {renderRanking(
            '🐉 드래곤볼 TOP3',
            '지금 보유 · 일반용 1마리 = 성구 7개',
            dragonballRanking,
            (_value, entry) => `${dragonballTotal(entry.student.dragonballs)}개`,
            {
              emptyText: '아직 드래곤볼을 받은 학생이 없어요',
              note: (entry) =>
                `🐲 일반용 ${dragonTotal(entry.student.dragons)}마리(${dragonColorKinds(entry.student.dragons)}/7색) · 🌈 무지개용 ${normalizeTicketCount(entry.student.rainbow_dragon_count)}마리`,
            },
          )}
          {renderRanking('🏠 숙제 공부 문제 수 TOP3', '숙제 공부에서 푼 문제', homeworkProblemRanking, (value) => `${value}개`)}

          <p className="px-1 text-[10px] text-navy/35">
            동점이면 같은 순위로 표시하고, 그 안에서는 기록을 많이 남긴 학생을 먼저 보여줘요.
          </p>
        </div>
      )}
    </div>
  )
}
