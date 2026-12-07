/**
 * 수학 과정(학기 단위) 목록과 '학생 학년에 맞는 기본 과정' 계산.
 *
 *  · 질문을 올릴 때 「어떤 과정 문제인지」를 고른다 (예: 중1-2, 공통수학1).
 *  · 학생의 학년(grade)과 지금 학기로 기본 과정을 미리 골라 두고, 선행·복습 중이면 탭으로 바꾼다.
 *  · 고른 과정은 AI 풀이(api/ask-ai.ts)에 그대로 넘겨 **그 과정 범위 안에서만** 풀게 하는 기준이 된다.
 *    → 과정별 '아는 개념 / 쓰면 안 되는 상위 개념'도 여기서 한 곳에 모아 둔다.
 *      (api/ask-ai.ts 가 이 파일을 그대로 import 한다 — 두 곳에 나눠 적지 않는다)
 */

export type CourseGroupKey = 'elementary' | 'middle' | 'high'

export interface CourseGroup {
  key: CourseGroupKey
  label: string
  hint: string
  courses: string[]
}

export const COURSE_GROUPS: CourseGroup[] = [
  {
    key: 'elementary',
    label: '초등',
    hint: '초1 ~ 초6',
    courses: [
      '초1-1', '초1-2', '초2-1', '초2-2', '초3-1', '초3-2',
      '초4-1', '초4-2', '초5-1', '초5-2', '초6-1', '초6-2',
    ],
  },
  {
    key: 'middle',
    label: '중등',
    hint: '중1 ~ 중3',
    courses: ['중1-1', '중1-2', '중2-1', '중2-2', '중3-1', '중3-2'],
  },
  {
    key: 'high',
    label: '고등',
    hint: '공통수학 ~ 기하',
    courses: ['공통수학1', '공통수학2', '대수', '미적분1', '미적분2', '확률과 통계', '기하'],
  },
]

/** 전체 과정 (초등 → 중등 → 고등 순서) */
export const COURSES: string[] = COURSE_GROUPS.flatMap((group) => group.courses)

export const DEFAULT_COURSE = '중1-2'

export function isCourse(value: string | null | undefined): boolean {
  return COURSES.includes((value ?? '').trim())
}

/** 이 과정이 속한 묶음 (초등/중등/고등). 모르는 값이면 null */
export function courseGroupOf(course: string | null | undefined): CourseGroupKey | null {
  const value = (course ?? '').trim()
  const group = COURSE_GROUPS.find((item) => item.courses.includes(value))
  return group?.key ?? null
}

export function courseGroupLabel(course: string | null | undefined): string {
  const key = courseGroupOf(course)
  return COURSE_GROUPS.find((group) => group.key === key)?.label ?? ''
}

/** 이 과정의 학년 칸 (초3-1 → 초3, 공통수학1 → '') */
export function gradeOfCourse(course: string | null | undefined): string {
  const value = (course ?? '').trim()
  const match = /^(초[1-6]|중[1-3])-[12]$/.exec(value)
  return match ? match[1] : ''
}

/* ------------------------------------------------------------------ */
/* 학년 → 기본 과정                                                     */
/* ------------------------------------------------------------------ */

/**
 * 지금이 몇 학기인가 — 3~8월은 1학기, 9~2월은 2학기 (한국 학교 기준).
 * month 는 1~12 (한국 시간 기준으로 넘긴다).
 */
export function semesterOfMonth(month: number): 1 | 2 {
  const safe = Number.isFinite(month) ? Math.floor(month) : 1
  return safe >= 3 && safe <= 8 ? 1 : 2
}

/** 고등 과정의 학기별 기본값 (2022 개정 교육과정 기준) */
const HIGH_SCHOOL_DEFAULT: Record<string, [string, string]> = {
  // [1학기, 2학기]
  고1: ['공통수학1', '공통수학2'],
  고2: ['대수', '미적분1'],
  고3: ['미적분2', '확률과 통계'],
}

/**
 * 학생 학년에 맞는 기본 과정 — 학년과 지금 학기로 고른다.
 *   초5 · 12월(2학기) → '초5-2' / 중1 · 3월(1학기) → '중1-1' / 고2 · 9월 → '미적분1'
 * 학년을 모르면(미지정) DEFAULT_COURSE.
 */
export function defaultCourseFor(grade: string | null | undefined, month: number): string {
  const value = (grade ?? '').trim()
  const semester = semesterOfMonth(month)
  const elementaryMiddle = /^(초[1-6]|중[1-3])$/.exec(value)
  if (elementaryMiddle) return `${elementaryMiddle[1]}-${semester}`
  const high = HIGH_SCHOOL_DEFAULT[value]
  if (high) return high[semester - 1]
  return DEFAULT_COURSE
}

/**
 * 화면에 보여 줄 과정 — 저장된 과정이 올바르면 그대로, 아니면 학년 기본 과정.
 */
export function normalizeCourse(course: string | null | undefined, grade: string | null | undefined, month: number): string {
  const value = (course ?? '').trim()
  return isCourse(value) ? value : defaultCourseFor(grade, month)
}

/** 저장 전 검사 — 올바른 과정이면 다듬어 돌려주고, 아니면 null (DB check 와 같은 40자 제한) */
export function courseForSave(course: string | null | undefined): string | null {
  const value = (course ?? '').trim()
  if (!value || value.length > 40) return null
  return value
}

/* ------------------------------------------------------------------ */
/* 과정별 범위 — AI 풀이가 넘어가지 말아야 할 선                        */
/* ------------------------------------------------------------------ */

export interface CourseScope {
  /** 이 과정까지 배운 개념 (이 안에서만 풀어야 한다) */
  knows: string
  /** 아직 배우지 않은 상위 개념 — 절대 쓰면 안 되는 것 */
  avoid: string
}

/** 학년(초1~중3) 공통 범위 */
const GRADE_SCOPE: Record<string, CourseScope> = {
  초1: {
    knows: '100까지의 수, 한 자리 수의 덧셈·뺄셈, 여러 가지 모양, 비교하기, 규칙 찾기, 시계 보기',
    avoid: '곱셈·나눗셈, 분수·소수, 문자(□, x)를 쓴 식, 방정식, 넓이 공식, 피타고라스, 삼각비, 함수, 미적분',
  },
  초2: {
    knows: '세 자리 수, 두 자리 수의 덧셈·뺄셈, 곱셈구구, 길이 재기, 시간과 달력, 표와 그래프, 규칙 찾기',
    avoid: '나눗셈, 분수·소수, 문자를 쓴 식, 방정식, 넓이·부피 공식, 피타고라스, 삼각비, 함수, 미적분',
  },
  초3: {
    knows: '곱셈과 나눗셈, 분수와 소수의 기초, 길이·시간, 원, 들이와 무게, 평면도형(직각삼각형·직사각형), 그림그래프',
    avoid: '문자를 쓴 식, 방정식, 약수·배수, 통분·약분, 다각형의 넓이 공식, 비와 비율, 피타고라스, 삼각비, 함수, 미적분',
  },
  초4: {
    knows: '큰 수, 각도, 곱셈과 나눗셈, 분수의 덧셈·뺄셈, 소수의 덧셈·뺄셈, 삼각형·사각형의 성질, 막대그래프·꺾은선그래프',
    avoid: '문자를 쓴 식, 방정식, 약수·배수, 다각형의 넓이 공식, 비와 비율, 원주율, 피타고라스, 삼각비, 함수, 미적분',
  },
  초5: {
    knows: '자연수의 혼합 계산, 약수와 배수, 규칙과 대응, 약분과 통분, 분수의 덧셈·뺄셈, 다각형의 넓이, 평균',
    avoid: '문자를 쓴 식, 방정식, 비례식·비례배분, 원의 넓이, 피타고라스, 삼각비, 함수, 미적분',
  },
  초6: {
    knows: '분수·소수의 나눗셈, 공간과 입체, 비와 비율, 비례식과 비례배분, 원의 넓이, 원기둥·원뿔·구, 자료의 정리',
    avoid: '문자를 쓴 식, 방정식, 정수·유리수의 사칙계산, 좌표평면, 피타고라스, 삼각비, 함수, 미적분',
  },
  중1: {
    knows: '정수와 유리수의 사칙계산, 문자를 쓴 식과 그 계산, 일차방정식, 좌표평면과 그래프, 기본 도형과 작도, 평면도형의 성질, 입체도형, 자료의 정리',
    avoid: '연립일차방정식, 일차부등식, 이차방정식, 이차함수, 피타고라스 정리, 삼각비, 도형의 닮음, 확률, 경우의 수 계산, 지수·로그, 삼각함수, 미적분',
  },
  중2: {
    knows: '유리수와 순환소수, 식의 계산, 일차부등식, 연립일차방정식, 일차함수와 그래프, 확률, 삼각형·사각형의 성질, 도형의 닮음',
    avoid: '이차방정식, 이차함수, 피타고라스 정리, 삼각비, 원의 성질, 통계(대푯값·산포도), 경우의 수 계산, 지수·로그, 삼각함수, 미적분',
  },
  중3: {
    knows: '제곱근과 실수, 다항식의 곱셈과 인수분해, 이차방정식, 이차함수, 피타고라스 정리, 삼각비, 원의 성질, 대푯값과 산포도',
    avoid: '고등 과정(공통수학1·2, 대수, 미적분, 확률과 통계, 기하)의 개념·공식, 지수·로그, 삼각함수, 수열, 미적분',
  },
}

/** 고등 과정별 범위 — 학년이 아니라 과목으로 나뉘므로 따로 적는다 */
const HIGH_COURSE_SCOPE: Record<string, CourseScope> = {
  공통수학1: {
    knows: '다항식의 연산과 인수분해, 이차방정식·이차함수, 여러 가지 방정식·부등식, 경우의 수, 행렬',
    avoid: '삼각함수, 지수·로그, 수열, 미분, 적분, 이차곡선, 벡터, 공간도형, 확률의 계산·통계적 추정',
  },
  공통수학2: {
    knows: '도형의 방정식(직선·원), 집합과 명제, 함수와 그 그래프, 유리함수·무리함수',
    avoid: '삼각함수, 지수·로그, 수열, 미분, 적분, 이차곡선, 벡터, 공간도형, 확률의 계산·통계적 추정',
  },
  대수: {
    knows: '지수와 로그, 지수함수·로그함수, 삼각함수와 그 그래프, 등차·등비수열, 수열의 합, 귀납법',
    avoid: '미분, 적분, 이차곡선, 벡터, 공간도형, 확률의 계산·통계적 추정',
  },
  미적분1: {
    knows: '함수의 극한과 연속, 미분계수·도함수, 여러 가지 미분법, 도함수의 활용, 부정적분·정적분, 정적분의 활용',
    avoid: '여러 가지 함수(지수·로그·삼각함수)의 미분·적분(미적분2), 이차곡선, 벡터, 공간도형, 통계적 추정',
  },
  미적분2: {
    knows: '지수·로그·삼각함수의 미분과 적분, 여러 가지 적분법, 정적분의 여러 가지 활용',
    avoid: '이차곡선, 벡터, 공간도형, 확률의 계산·통계적 추정 (다른 과목 개념은 확인이 필요하면 그렇다고 말한다)',
  },
  '확률과 통계': {
    knows: '여러 가지 순열·조합, 이항정리, 확률의 뜻과 덧셈·곱셈 정리, 조건부 확률, 확률분포, 통계적 추정',
    avoid: '미분, 적분, 이차곡선, 벡터, 공간도형 (다른 과목 개념은 확인이 필요하면 그렇다고 말한다)',
  },
  기하: {
    knows: '이차곡선, 평면벡터, 공간도형과 공간좌표',
    avoid: '미분, 적분, 확률의 계산·통계적 추정 (다른 과목 개념은 확인이 필요하면 그렇다고 말한다)',
  },
}

/**
 * 과정에 맞는 「아는 것 / 쓰면 안 되는 것」.
 * 모르는 과정이면 중1 범위로 두어 지나치게 높은 개념이 나가지 않게 한다.
 */
export function courseScope(course: string | null | undefined): CourseScope {
  const value = (course ?? '').trim()
  if (HIGH_COURSE_SCOPE[value]) return HIGH_COURSE_SCOPE[value]
  const grade = gradeOfCourse(value)
  if (grade && GRADE_SCOPE[grade]) return GRADE_SCOPE[grade]
  return GRADE_SCOPE.중1
}

/** 화면 안내 문구 */
export const COURSE_PICK_LABEL = '어떤 과정 문제인가요?'
export const COURSE_PICK_HINT = '학년에 맞는 과정을 골라 두었어요. 선행·복습 중이면 바꿔 주세요.'
export const AI_DISCLAIMER = 'AI 답변은 틀릴 수 있으니 참고용으로만 쓰세요.'
