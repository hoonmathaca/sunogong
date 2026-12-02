import { useCallback, useEffect, useMemo, useState } from 'react'
import { matchesGradeFilter, normalizeGrade, type GradeFilter } from '../lib/grades'
import * as api from '../lib/api'
import {
  currentMonthKst,
  formatMinutes,
  monthRange,
  shiftMonth,
  todayKst,
} from '../lib/time'
import {
  buildStats,
  indexLogs,
  longestStreakAllTime,
  longestStreakInRange,
  rankByKind,
  rankEntries,
  scopedDays,
  scopedProblems,
  sortStudents,
  type RankedEntry,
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
import { AdminSection, EmptyBlock, ErrorBlock, GradeFilterSelect, LoadingBlock } from './ui'

type Period = 'this' | 'last' | 'pick' | 'all'

interface RankingPanelProps {
  students: Student[]
  studentsLoading: boolean
  studentsError: string | null
  reloadStudents: () => void
}

const MEDALS = ['bg-amber-400 text-white', 'bg-slate-300 text-white', 'bg-amber-600/80 text-white']

function periodRange(period: Period, pickedMonth: string, today: string): { start: string; end: string; label: string } {
  const current = currentMonthKst()
  const clamp = (end: string) => (end > today ? today : end)
  if (period === 'this') {
    const range = monthRange(current)
    return { start: range.start, end: clamp(range.end), label: `${current.slice(0, 4)}년 ${Number(current.slice(5, 7))}월` }
  }
  if (period === 'last') {
    const last = shiftMonth(current, -1)
    const range = monthRange(last)
    return { start: range.start, end: clamp(range.end), label: `${last.slice(0, 4)}년 ${Number(last.slice(5, 7))}월` }
  }
  if (period === 'pick') {
    const range = monthRange(pickedMonth)
    return { ...range, label: `${pickedMonth.slice(0, 4)}년 ${Number(pickedMonth.slice(5, 7))}월` }
  }
  return { start: '2000-01-01', end: today, label: '전체 누적' }
}

export function RankingPanel({ students, studentsLoading, studentsError, reloadStudents }: RankingPanelProps): JSX.Element {
  const today = todayKst()
  const [period, setPeriod] = useState<Period>('this')
  const [pickedMonth, setPickedMonth] = useState(currentMonthKst())
  const [grade, setGrade] = useState<GradeFilter>('전체')
  const [logs, setLogs] = useState<StudyLog[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)
  const [posterBusy, setPosterBusy] = useState(false)
  const [posterNotice, setPosterNotice] = useState<string | null>(null)

  const { start, end, label } = useMemo(() => periodRange(period, pickedMonth, today), [period, pickedMonth, today])

  const load = useCallback(async () => {
    setLoading(true)
    const res = await api.listLogs(start, end)
    if (res.ok) {
      setLogs(res.data)
      setError(null)
    } else {
      setError(res.error)
    }
    setLoading(false)
  }, [start, end])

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
  const stats = useMemo(() => buildStats(filtered, index, start, end), [filtered, index, start, end])

  const streakRanking = useMemo<RankedEntry[]>(() => {
    const items = stats.map((stat) => {
      const dates = index.get(stat.student.id)?.keys() ?? []
      const value =
        period === 'all' ? longestStreakAllTime(dates) : longestStreakInRange(dates, start, end)
      return { student: stat.student, value, days: stat.submittedDays }
    })
    return rankEntries(items)
  }, [stats, index, period, start, end])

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
          title: '연속 공부 TOP3',
          subtitle: period === 'all' ? '역대 최장' : '기간 내 최장',
          tone: 'streak',
          entries: toPosterEntries(streakRanking, (value) => `${value}일`),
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
      ]
      const filename = await downloadRankingPoster({
        academyName: ACADEMY_NAME,
        monthLabel: period === 'all' ? '전체 누적' : label,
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
    emptyText = '아직 기록이 없어요',
    note?: (entry: RankedEntry) => string | null,
  ): JSX.Element => (
    <div className="rounded-2xl border border-blue-line bg-white p-4">
      <div className="flex items-baseline justify-between">
        <h3 className="text-[14px] font-extrabold text-navy">{title}</h3>
        <span className="text-[10px] font-semibold text-navy/40">{subtitle}</span>
      </div>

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

  return (
    <div className="space-y-4">
      <AdminSection
        title="기간"
        description="매달 1일에 이번 달 기준으로 자동 바뀌어요. 공부시간은 전체 / 🏫 학원 / 🏠 숙제로 따로 뽑아요. PDF 저장은 지금 고른 기간·학년 그대로 A4 1장 포스터로 내려받아요."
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
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { key: 'this', label: '이번 달' },
              { key: 'last', label: '지난달' },
              { key: 'pick', label: '월 선택' },
              { key: 'all', label: '전체 누적' },
            ] as { key: Period; label: string }[]
          ).map((option) => (
            <button
              key={option.key}
              type="button"
              onClick={() => setPeriod(option.key)}
              className={`rounded-full px-3.5 py-1.5 text-[12px] font-bold transition ${
                period === option.key ? 'bg-navy text-white shadow-soft' : 'border border-blue-line text-navy/60 hover:bg-blue-soft'
              }`}
            >
              {option.label}
            </button>
          ))}

          {period === 'pick' ? (
            <input type="month" value={pickedMonth} onChange={(event) => setPickedMonth(event.target.value || currentMonthKst())} />
          ) : null}

          <GradeFilterSelect value={grade} onChange={setGrade} className="ml-auto" />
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
              {grade === '전체' ? '전체 학년' : grade} · {start} ~ {end}
              {period === 'all' ? ' (역대 최장 연속)' : ''}
            </p>
          </div>

          {renderRanking('연속 공부 TOP3', period === 'all' ? '역대 최장' : '기간 내 최장', streakRanking, (value) => `${value}일`)}
          {renderRanking('전체 공부시간 TOP3', '학원+숙제 합계', totalMinuteRanking, (value) => formatMinutes(value))}
          {renderRanking('🏫 학원 공부 TOP3', '기간 합계', academyMinuteRanking, (value) => formatMinutes(value))}
          {renderRanking('🏠 숙제 공부 TOP3', '기간 합계', homeworkMinuteRanking, (value) => formatMinutes(value))}
          {renderRanking(
            '🐉 드래곤볼 TOP3',
            '지금 보유 · 일반용 1마리 = 성구 7개',
            dragonballRanking,
            (_value, entry) => `${dragonballTotal(entry.student.dragonballs)}개`,
            '아직 드래곤볼을 받은 학생이 없어요',
            (entry) =>
              `🐲 일반용 ${dragonTotal(entry.student.dragons)}마리(${dragonColorKinds(entry.student.dragons)}/7색) · 🌈 무지개용 ${normalizeTicketCount(entry.student.rainbow_dragon_count)}마리`,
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
