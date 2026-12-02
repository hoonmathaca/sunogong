/**
 * 관리자 랭킹 기간 — 이번 달 / 지난달 / 월 선택 / 학기별 / 연간 / 전체 누적.
 *
 * 화면 배너와 A4 포스터가 **같은 기간**을 쓰도록 계산을 한곳에 모아 둔다(단위 테스트 대상).
 *   · 학기: 1학기 3월 1일 ~ 8월 31일, 2학기 9월 1일 ~ 다음 해 2월 말일
 *   · 연간: 1월 1일 ~ 12월 31일
 *   · 전체 누적: **실제 첫 기록 날짜** ~ 오늘 (기록이 하나도 없으면 오늘)
 * 진행 중인 기간(이번 학기·올해)은 오늘까지만 센다 — 아직 오지 않은 날의 빈 기록을 세지 않는다.
 */

import { monthRange, shiftMonth } from './time'

export type RankingPeriod = 'this' | 'last' | 'pick' | 'semester' | 'year' | 'all'

export type Semester = 1 | 2

export interface RankingPeriodSelection {
  period: RankingPeriod
  /** 월 선택 — `YYYY-MM` */
  pickedMonth: string
  /** 학기별·연간에서 고른 연도 */
  pickedYear: number
  /** 학기별에서 고른 학기 */
  pickedSemester: Semester
}

export interface RankingPeriodRange {
  /** 조회·집계 시작일(YYYY-MM-DD) */
  start: string
  /** 조회·집계 끝일(YYYY-MM-DD) — 진행 중인 기간은 오늘 */
  end: string
  /** 화면 배너·포스터 제목에 쓰는 이름 — `2026년 2학기`, `2026년 연간`, `전체 누적` */
  label: string
}

export interface SemesterChoice {
  /** `<select>` 값 — `2026-2` */
  key: string
  /** 화면·제목에 쓰는 이름 — `2026년 2학기` */
  label: string
  year: number
  semester: Semester
}

/** 그 날짜가 속한 학기 — 1·2월은 지난해 2학기다. */
export function currentSemester(today: string): { year: number; semester: Semester } {
  const year = Number(today.slice(0, 4))
  const month = Number(today.slice(5, 7))
  if (month >= 3 && month <= 8) return { year, semester: 1 }
  if (month >= 9) return { year, semester: 2 }
  return { year: year - 1, semester: 2 }
}

/** 학기 범위 — 2학기는 다음 해 2월 말일까지(윤년이면 2월 29일). */
export function semesterRange(year: number, semester: Semester): { start: string; end: string } {
  if (semester === 1) return { start: `${year}-03-01`, end: `${year}-08-31` }
  const february = monthRange(`${year + 1}-02`)
  return { start: `${year}-09-01`, end: february.end }
}

/** 연간 범위 — 1월 1일 ~ 12월 31일 */
export function yearRange(year: number): { start: string; end: string } {
  return { start: `${year}-01-01`, end: `${year}-12-31` }
}

export function semesterLabel(year: number, semester: Semester): string {
  return `${year}년 ${semester}학기`
}

export function yearLabel(year: number): string {
  return `${year}년 연간`
}

export function semesterKey(year: number, semester: Semester): string {
  return `${year}-${semester}`
}

/** `<select>` 값(`2026-2`) → 연도·학기. 잘못된 값이면 null */
export function parseSemesterKey(key: string): { year: number; semester: Semester } | null {
  const match = /^(\d{4})-([12])$/.exec(String(key ?? '').trim())
  if (!match) return null
  return { year: Number(match[1]), semester: Number(match[2]) as Semester }
}

function yearOf(dateStr: string | null | undefined): number | null {
  if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null
  return Number(dateStr.slice(0, 4))
}

/**
 * 고른 기간의 범위와 이름.
 * `firstRecord` 는 선오공에 기록이 처음 남은 날(전체 누적의 시작일) — 없으면 오늘부터 본다.
 */
export function rankingPeriodRange(
  selection: RankingPeriodSelection,
  today: string,
  firstRecord: string | null = null,
): RankingPeriodRange {
  const { period, pickedMonth, pickedYear, pickedSemester } = selection
  const clampEnd = (end: string) => (end > today ? today : end)

  if (period === 'this') {
    const current = today.slice(0, 7)
    const range = monthRange(current)
    return { start: range.start, end: clampEnd(range.end), label: `${current.slice(0, 4)}년 ${Number(current.slice(5, 7))}월` }
  }
  if (period === 'last') {
    const last = shiftMonth(today.slice(0, 7), -1)
    const range = monthRange(last)
    return { start: range.start, end: clampEnd(range.end), label: `${last.slice(0, 4)}년 ${Number(last.slice(5, 7))}월` }
  }
  if (period === 'pick') {
    const range = monthRange(pickedMonth)
    return { ...range, label: `${pickedMonth.slice(0, 4)}년 ${Number(pickedMonth.slice(5, 7))}월` }
  }
  if (period === 'semester') {
    const range = semesterRange(pickedYear, pickedSemester)
    const end = clampEnd(range.end)
    return { start: range.start > end ? end : range.start, end, label: semesterLabel(pickedYear, pickedSemester) }
  }
  if (period === 'year') {
    const range = yearRange(pickedYear)
    const end = clampEnd(range.end)
    return { start: range.start > end ? end : range.start, end, label: yearLabel(pickedYear) }
  }
  /* 전체 누적 — 실제 첫 기록 날짜부터. 기록이 없거나 아직 못 읽었으면 오늘 하루로 둔다 */
  const start = firstRecord && firstRecord <= today ? firstRecord : today
  return { start, end: today, label: '전체 누적' }
}

/**
 * 학기별에서 고를 수 있는 학기 — 최신부터, 첫 기록이 있는 해까지.
 * 시작일이 아직 오지 않은 학기(다음 학기)는 넣지 않는다.
 */
export function semesterChoices(firstRecord: string | null, today: string): SemesterChoice[] {
  const current = currentSemester(today)
  const firstYear = yearOf(firstRecord) ?? current.year
  const from = Math.min(firstYear, current.year)
  const out: SemesterChoice[] = []
  for (let year = current.year; year >= from; year -= 1) {
    for (const semester of [2, 1] as Semester[]) {
      if (semesterRange(year, semester).start > today) continue
      out.push({ key: semesterKey(year, semester), label: semesterLabel(year, semester), year, semester })
    }
  }
  return out
}

/** 연간에서 고를 수 있는 해 — 최신부터, 첫 기록이 있는 해까지 */
export function yearChoices(firstRecord: string | null, today: string): number[] {
  const currentYear = Number(today.slice(0, 4))
  const firstYear = yearOf(firstRecord) ?? currentYear
  const from = Math.min(firstYear, currentYear)
  const out: number[] = []
  for (let year = currentYear; year >= from; year -= 1) out.push(year)
  return out
}

