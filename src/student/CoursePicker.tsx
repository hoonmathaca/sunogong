import { useEffect, useMemo, useState } from 'react'
import {
  COURSE_AUTO_PICK,
  COURSE_GROUPS,
  COURSE_NONE_CHIP,
  COURSE_CLEAR_HINT,
  COURSE_NONE_HINT,
  COURSE_PICK_HINT,
  COURSE_PICK_LABEL,
  courseGroupOf,
  type CourseGroupKey,
} from '../lib/curriculum'

interface CoursePickerProps {
  /** 지금 고른 과정 (예: '중1-2') — 고르지 않았으면 '' */
  value: string
  onChange: (course: string) => void
  /** 탭을 처음 열 때 어느 묶음을 보여 줄지 — 기본은 고른 과정의 묶음 */
  defaultGroup?: CourseGroupKey | null
  /** 학년에 맞는 기본 과정 (예: '초1-2') — 「자동 선택」 버튼에 쓴다. 없으면 버튼도 없다 */
  autoCourse?: string | null
  disabled?: boolean
}

/**
 * 수학 과정 고르기 — 초등/중등/고등 탭 + 과정 칩.
 *
 * 2026-12-09 원장님 지시로 **미리 골라 두지 않는다** — 학생이 고르지 않으면
 * 「선택한 과정이 없습니다」로 올라가고(초1-1 로 잡히지 않는다), AI 풀이는 학생 학년에 맞는 과정으로 푼다.
 * 학년 과정으로 채우고 싶으면 「학년에 맞는 과정 자동 선택」을 누르면 된다(강제 아님).
 */
export function CoursePicker({
  value,
  onChange,
  defaultGroup = null,
  autoCourse = null,
  disabled = false,
}: CoursePickerProps): JSX.Element {
  const groupOfValue = courseGroupOf(value)
  const groupOfAuto = courseGroupOf(autoCourse)
  const [group, setGroup] = useState<CourseGroupKey>(groupOfValue ?? groupOfAuto ?? defaultGroup ?? 'middle')

  /* 바깥에서 과정이 바뀌면(자동 선택 등) 그 묶음 탭으로 따라간다 */
  useEffect(() => {
    const next = courseGroupOf(value)
    if (next) setGroup(next)
  }, [value])

  const active = useMemo(
    () => COURSE_GROUPS.find((item) => item.key === group) ?? COURSE_GROUPS[1],
    [group],
  )

  const selected = (value ?? '').trim()
  const auto = (autoCourse ?? '').trim()
  const canAuto = Boolean(auto) && auto !== selected

  return (
    <div data-course-picker="true" className="rounded-2xl border border-blue-line bg-blue-soft/40 px-3 py-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[12.5px] font-bold text-navy">{COURSE_PICK_LABEL}</p>
        <span
          data-course-selected={selected}
          className={`shrink-0 rounded-full px-2.5 py-1 text-[11.5px] font-bold ${
            selected ? 'bg-[#6D3BD6] text-white' : 'border border-blue-line bg-white text-navy/45'
          }`}
        >
          {selected || COURSE_NONE_CHIP}
        </span>
      </div>

      <div className="mt-2 flex gap-1.5" role="tablist" aria-label="과정 묶음">
        {COURSE_GROUPS.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={group === item.key}
            data-course-tab={item.key}
            disabled={disabled}
            onClick={() => setGroup(item.key)}
            className={`h-8 flex-1 rounded-lg text-[12px] font-bold transition ${
              group === item.key ? 'bg-navy text-white shadow-soft' : 'bg-white text-navy/55'
            } disabled:opacity-50`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="mt-2 flex flex-wrap gap-1.5">
        {active.courses.map((course) => {
          const isSelected = course === selected
          return (
            <button
              key={course}
              type="button"
              data-course-chip={course}
              aria-pressed={isSelected}
              disabled={disabled}
              onClick={() => onChange(isSelected ? '' : course)}
              className={`h-8 rounded-lg px-2.5 text-[12px] font-bold transition ${
                isSelected
                  ? 'bg-[#6D3BD6] text-white shadow-sm'
                  : 'border border-blue-line bg-white text-navy/65'
              } disabled:opacity-50`}
            >
              {course}
            </button>
          )
        })}
      </div>

      {canAuto ? (
        <button
          type="button"
          data-course-auto={auto}
          disabled={disabled}
          onClick={() => onChange(auto)}
          className="mt-2 inline-flex items-center gap-1 rounded-full border border-[#6D3BD6]/30 bg-white px-2.5 py-1 text-[11px] font-bold text-[#4A28A0] transition disabled:opacity-50"
        >
          ✨ {COURSE_AUTO_PICK}
          <span className="font-semibold text-[#4A28A0]/60">({auto})</span>
        </button>
      ) : null}

      <p className="mt-2 text-[10.5px] font-semibold leading-snug text-navy/45">
        {selected ? (
          <>
            {COURSE_PICK_HINT}
            <span className="mt-0.5 block text-navy/40">{COURSE_CLEAR_HINT}</span>
          </>
        ) : (
          <span data-course-none-hint="true" className="block text-navy/40">
            {COURSE_NONE_HINT}
          </span>
        )}
      </p>
    </div>
  )
}
