import { useEffect, useMemo, useState } from 'react'
import {
  COURSE_GROUPS,
  COURSE_PICK_HINT,
  COURSE_PICK_LABEL,
  courseGroupOf,
  type CourseGroupKey,
} from '../lib/curriculum'

interface CoursePickerProps {
  /** 지금 고른 과정 (예: '중1-2') */
  value: string
  onChange: (course: string) => void
  /** 탭을 처음 열 때 어느 묶음을 보여 줄지 — 기본은 고른 과정의 묶음 */
  defaultGroup?: CourseGroupKey | null
  disabled?: boolean
}

/**
 * 수학 과정 고르기 — 초등/중등/고등 탭 + 과정 칩.
 * 학생 학년에 맞는 과정이 미리 골라져 있고, 선행·복습 중이면 탭을 옮겨 바로 바꾼다.
 */
export function CoursePicker({ value, onChange, defaultGroup = null, disabled = false }: CoursePickerProps): JSX.Element {
  const groupOfValue = courseGroupOf(value)
  const [group, setGroup] = useState<CourseGroupKey>(groupOfValue ?? defaultGroup ?? 'middle')

  /* 바깥에서 과정이 바뀌면(기본 과정 다시 계산 등) 그 묶음 탭으로 따라간다 */
  useEffect(() => {
    const next = courseGroupOf(value)
    if (next) setGroup(next)
  }, [value])

  const active = useMemo(
    () => COURSE_GROUPS.find((item) => item.key === group) ?? COURSE_GROUPS[1],
    [group],
  )

  return (
    <div data-course-picker="true" className="rounded-2xl border border-blue-line bg-blue-soft/40 px-3 py-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[12.5px] font-bold text-navy">{COURSE_PICK_LABEL}</p>
        <span
          data-course-selected={value}
          className="shrink-0 rounded-full bg-[#6D3BD6] px-2.5 py-1 text-[11.5px] font-bold text-white"
        >
          {value}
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
          const selected = course === value
          return (
            <button
              key={course}
              type="button"
              data-course-chip={course}
              aria-pressed={selected}
              disabled={disabled}
              onClick={() => onChange(course)}
              className={`h-8 rounded-lg px-2.5 text-[12px] font-bold transition ${
                selected
                  ? 'bg-[#6D3BD6] text-white shadow-sm'
                  : 'border border-blue-line bg-white text-navy/65'
              } disabled:opacity-50`}
            >
              {course}
            </button>
          )
        })}
      </div>

      <p className="mt-2 text-[10.5px] font-semibold leading-snug text-navy/45">{COURSE_PICK_HINT}</p>
    </div>
  )
}
