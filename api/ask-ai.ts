/**
 * 🤖 AI에게 물어보기 — Vercel Serverless Function (POST /api/ask-ai)
 *
 *  · 학생이 올린 질문(문제 사진 + 한 줄 메모 + 고른 과정)을 Claude Haiku 5.5 에게 보내
 *    **고른 과정 범위 안에서만** 단계별 풀이를 한국어로 받아 study_questions.ai_answer 에 저장한다.
 *  · 한 번 만든 풀이는 DB 에 남겨 두고, 다시 부르면 API 를 다시 부르지 않고 저장된 것을 돌려준다
 *    (중복 과금 방지). 같은 질문을 동시에 두 번 눌러도 ai_started_at 잠금으로 한 번만 만든다.
 *
 *  필요한 Vercel 환경변수 (Production)
 *    ANTHROPIC_API_KEY        (필수, 비밀) — 브라우저 번들(VITE_*)에는 절대 넣지 않는다
 *    VITE_SUPABASE_URL        앱과 같은 값
 *    VITE_SUPABASE_ANON_KEY   앱과 같은 값 (질문 읽기·풀이 저장·사진 서명 주소 만들기)
 *
 *  요청  { questionId: uuid, curriculum?: string }
 *  응답  { ok: true, answer, model, answeredAt, cached } | { ok: false, error, message }
 *
 *  ⚠️ 이 파일은 다른 모듈을 import 하지 않는다 — Vercel 은 api/ 의 함수를 파일 단위로만 올려서
 *  `../src/lib/...` 같은 import 는 실행할 때 찾지 못한다(ERR_MODULE_NOT_FOUND, 2026-12-07 확인).
 *  그래서 과정 목록·범위·프롬프트를 여기에 함께 둔다. 앱 쪽(src/lib/curriculum.ts·aiAnswer.ts)과
 *  어긋나지 않았는지는 tools/lib-test.ts 의 「AI: 서버와 앱의 과정 목록이 같다」 검사가 본다.
 */

/* ------------------------------------------------------------------ */
/* 과정 목록 · 범위 (src/lib/curriculum.ts 와 같은 내용)                 */
/* ------------------------------------------------------------------ */

type CourseScope = { knows: string; avoid: string }

const COURSES: string[] = [
  '초1-1', '초1-2', '초2-1', '초2-2', '초3-1', '초3-2',
  '초4-1', '초4-2', '초5-1', '초5-2', '초6-1', '초6-2',
  '중1-1', '중1-2', '중2-1', '중2-2', '중3-1', '중3-2',
  '공통수학1', '공통수학2', '대수', '미적분1', '미적분2', '확률과 통계', '기하',
]
const DEFAULT_COURSE = '중1-2'

function isCourse(value: string | null | undefined): boolean {
  return COURSES.includes((value ?? '').trim())
}

/** 고등 과정의 학기별 기본값 (앱 src/lib/curriculum.ts 와 같음) */
const HIGH_SCHOOL_DEFAULT: Record<string, [string, string]> = {
  고1: ['공통수학1', '공통수학2'],
  고2: ['대수', '미적분1'],
  고3: ['미적분2', '확률과 통계'],
}

/** 학년·학기로 기본 과정 (질문에 과정이 안 적혀 있는 예전 질문에 쓴다) */
function defaultCourseFor(grade: string | null | undefined, month: number): string {
  const value = (grade ?? '').trim()
  const semester = month >= 3 && month <= 8 ? 1 : 2
  const basic = /^(초[1-6]|중[1-3])$/.exec(value)
  if (basic) return `${basic[1]}-${semester}`
  const high = HIGH_SCHOOL_DEFAULT[value]
  if (high) return high[semester - 1]
  return DEFAULT_COURSE
}

/** 과정별 범위 — 2022 개정 교육과정 기준 (src/lib/curriculum.ts 와 같은 내용) */
/*
 *  2026년 현재 중3·고3 은 아직 2015 개정이라 두 개정이 학원 안에서 섞여 있다.
 *  2022 개정은 중학교를 '1~3학년군'으로 제시해 학년 배치가 교과서 편성에 따르므로,
 *  학기가 갈리는 단원(대푯값 등)은 두 편성을 모두 knows 에 넣어 어느 쪽 학생도 막히지 않게 한다.
 *  knows 는 그 과정까지 누적한 것, avoid 는 아직 확실히 안 배운 상위 개념만 적는다.
 *  ⚠️ 이 표는 src/lib/curriculum.ts 의 courseScope() 결과와 글자까지 같아야 한다
 *     (tools/lib-test.ts 「AI: 서버와 앱의 과정 범위가 같다」).
 */
const COURSE_SCOPE: Record<string, CourseScope> = {
  '초1-1': {
    knows: '9까지의 수, 여러 가지 모양, 덧셈과 뺄셈, 비교하기, 50까지의 수',
    avoid: '곱셈·나눗셈(초2-1~초3-1), 분수·소수(초3-1), x를 쓴 식·방정식(중1-1, □는 배움), 넓이·부피 공식(초5-1~초6-2), 비와 비율(초6-1), 피타고라스 정리(중2-2), 삼각비(중3-2), 함수·좌표평면(중1-1), 미적분(고등)',
  },
  '초1-2': {
    knows: '9까지의 수, 여러 가지 모양, 덧셈과 뺄셈, 비교하기, 50까지의 수, 100까지의 수, 모양과 시각, 규칙 찾기',
    avoid: '곱셈·나눗셈(초2-1~초3-1), 분수·소수(초3-1), x를 쓴 식·방정식(중1-1, □는 배움), 넓이·부피 공식(초5-1~초6-2), 비와 비율(초6-1), 피타고라스 정리(중2-2), 삼각비(중3-2), 함수·좌표평면(중1-1), 미적분(고등)',
  },
  '초2-1': {
    knows: '9까지의 수, 여러 가지 모양, 덧셈과 뺄셈, 비교하기, 50까지의 수, 100까지의 수, 모양과 시각, 규칙 찾기, 세 자리 수, 여러 가지 도형(삼각형·사각형·원), 두 자리 수의 덧셈과 뺄셈, 길이 재기(cm), 분류하기, 곱셈',
    avoid: '나눗셈(초3-1), 분수·소수(초3-1), x를 쓴 식·방정식(중1-1), 넓이·부피 공식(초5-1~초6-2), 비와 비율(초6-1), 원주율(초6-2), 피타고라스 정리(중2-2), 삼각비(중3-2), 함수·좌표평면(중1-1), 미적분(고등)',
  },
  '초2-2': {
    knows: '9까지의 수, 여러 가지 모양, 덧셈과 뺄셈, 비교하기, 50까지의 수, 100까지의 수, 모양과 시각, 규칙 찾기, 세 자리 수, 여러 가지 도형(삼각형·사각형·원), 두 자리 수의 덧셈과 뺄셈, 길이 재기(cm), 분류하기, 곱셈, 네 자리 수, 곱셈구구, 길이 재기(m), 시각과 시간, 표와 그래프, 규칙 찾기(초2)',
    avoid: '나눗셈(초3-1), 분수·소수(초3-1), x를 쓴 식·방정식(중1-1), 넓이·부피 공식(초5-1~초6-2), 비와 비율(초6-1), 원주율(초6-2), 피타고라스 정리(중2-2), 삼각비(중3-2), 함수·좌표평면(중1-1), 미적분(고등)',
  },
  '초3-1': {
    knows: '9까지의 수, 여러 가지 모양, 덧셈과 뺄셈, 비교하기, 50까지의 수, 100까지의 수, 모양과 시각, 규칙 찾기, 세 자리 수, 여러 가지 도형(삼각형·사각형·원), 두 자리 수의 덧셈과 뺄셈, 길이 재기(cm), 분류하기, 곱셈, 네 자리 수, 곱셈구구, 길이 재기(m), 시각과 시간, 표와 그래프, 규칙 찾기(초2), 세 자리 수의 덧셈과 뺄셈, 평면도형(직선·각·직각·수직·평행), 나눗셈, 길이와 시간, 분수와 소수',
    avoid: '문자를 쓴 식·방정식(중1-1), 약수와 배수(초5-1), 통분·약분(초5-1), 다각형의 넓이(초5-1), 비와 비율(초6-1), 원주율과 원의 넓이(초6-2), 입체도형의 겉넓이·부피(초6-1), 피타고라스 정리(중2-2), 삼각비(중3-2), 함수·좌표평면(중1-1), 미적분(고등)',
  },
  '초3-2': {
    knows: '9까지의 수, 여러 가지 모양, 덧셈과 뺄셈, 비교하기, 50까지의 수, 100까지의 수, 모양과 시각, 규칙 찾기, 세 자리 수, 여러 가지 도형(삼각형·사각형·원), 두 자리 수의 덧셈과 뺄셈, 길이 재기(cm), 분류하기, 곱셈, 네 자리 수, 곱셈구구, 길이 재기(m), 시각과 시간, 표와 그래프, 규칙 찾기(초2), 세 자리 수의 덧셈과 뺄셈, 평면도형(직선·각·직각·수직·평행), 나눗셈, 길이와 시간, 분수와 소수, 곱셈(초3), 나눗셈(초3), 원(중심·반지름·지름), 분수, 들이와 무게, 그림그래프',
    avoid: '문자를 쓴 식·방정식(중1-1), 약수와 배수(초5-1), 통분·약분(초5-1), 다각형의 넓이(초5-1), 비와 비율(초6-1), 원주율과 원의 넓이(초6-2), 입체도형의 겉넓이·부피(초6-1), 피타고라스 정리(중2-2), 삼각비(중3-2), 함수·좌표평면(중1-1), 미적분(고등)',
  },
  '초4-1': {
    knows: '9까지의 수, 여러 가지 모양, 덧셈과 뺄셈, 비교하기, 50까지의 수, 100까지의 수, 모양과 시각, 규칙 찾기, 세 자리 수, 여러 가지 도형(삼각형·사각형·원), 두 자리 수의 덧셈과 뺄셈, 길이 재기(cm), 분류하기, 곱셈, 네 자리 수, 곱셈구구, 길이 재기(m), 시각과 시간, 표와 그래프, 규칙 찾기(초2), 세 자리 수의 덧셈과 뺄셈, 평면도형(직선·각·직각·수직·평행), 나눗셈, 길이와 시간, 분수와 소수, 곱셈(초3), 나눗셈(초3), 원(중심·반지름·지름), 분수, 들이와 무게, 그림그래프, 큰 수, 각도, 곱셈과 나눗셈, 평면도형의 이동, 막대그래프, 규칙 찾기(초4)',
    avoid: '문자를 쓴 식·방정식(중1-1), 약수와 배수(초5-1), 통분·약분(초5-1), 다각형의 넓이(초5-1), 비와 비율(초6-1), 원주율과 원의 넓이(초6-2), 입체도형의 겉넓이·부피(초6-1), 피타고라스 정리(중2-2), 삼각비(중3-2), 함수·좌표평면(중1-1), 미적분(고등)',
  },
  '초4-2': {
    knows: '9까지의 수, 여러 가지 모양, 덧셈과 뺄셈, 비교하기, 50까지의 수, 100까지의 수, 모양과 시각, 규칙 찾기, 세 자리 수, 여러 가지 도형(삼각형·사각형·원), 두 자리 수의 덧셈과 뺄셈, 길이 재기(cm), 분류하기, 곱셈, 네 자리 수, 곱셈구구, 길이 재기(m), 시각과 시간, 표와 그래프, 규칙 찾기(초2), 세 자리 수의 덧셈과 뺄셈, 평면도형(직선·각·직각·수직·평행), 나눗셈, 길이와 시간, 분수와 소수, 곱셈(초3), 나눗셈(초3), 원(중심·반지름·지름), 분수, 들이와 무게, 그림그래프, 큰 수, 각도, 곱셈과 나눗셈, 평면도형의 이동, 막대그래프, 규칙 찾기(초4), 분수의 덧셈과 뺄셈, 삼각형(이등변·정삼각형·직각·예각·둔각), 소수의 덧셈과 뺄셈, 사각형(사다리꼴·평행사변형·마름모), 꺾은선그래프, 다각형',
    avoid: '문자를 쓴 식·방정식(중1-1), 약수와 배수(초5-1), 통분·약분(초5-1), 다각형의 넓이(초5-1), 비와 비율(초6-1), 원주율과 원의 넓이(초6-2), 입체도형의 겉넓이·부피(초6-1), 피타고라스 정리(중2-2), 삼각비(중3-2), 함수·좌표평면(중1-1), 미적분(고등)',
  },
  '초5-1': {
    knows: '9까지의 수, 여러 가지 모양, 덧셈과 뺄셈, 비교하기, 50까지의 수, 100까지의 수, 모양과 시각, 규칙 찾기, 세 자리 수, 여러 가지 도형(삼각형·사각형·원), 두 자리 수의 덧셈과 뺄셈, 길이 재기(cm), 분류하기, 곱셈, 네 자리 수, 곱셈구구, 길이 재기(m), 시각과 시간, 표와 그래프, 규칙 찾기(초2), 세 자리 수의 덧셈과 뺄셈, 평면도형(직선·각·직각·수직·평행), 나눗셈, 길이와 시간, 분수와 소수, 곱셈(초3), 나눗셈(초3), 원(중심·반지름·지름), 분수, 들이와 무게, 그림그래프, 큰 수, 각도, 곱셈과 나눗셈, 평면도형의 이동, 막대그래프, 규칙 찾기(초4), 분수의 덧셈과 뺄셈, 삼각형(이등변·정삼각형·직각·예각·둔각), 소수의 덧셈과 뺄셈, 사각형(사다리꼴·평행사변형·마름모), 꺾은선그래프, 다각형, 자연수의 혼합 계산, 약수와 배수, 대응 관계, 약분과 통분, 분모가 다른 분수의 덧셈과 뺄셈, 다각형의 둘레와 넓이',
    avoid: '문자를 쓴 식·방정식(중1-1), 비와 비율(초6-1), 비례식과 비례배분(초6-2), 원주율과 원의 둘레·넓이(초6-2), 각기둥과 각뿔(초6-1), 원기둥·원뿔·구(초6-2), 입체도형의 겉넓이·부피(초6-1), 피타고라스 정리(중2-2), 삼각비(중3-2), 함수·좌표평면(중1-1), 미적분(고등)',
  },
  '초5-2': {
    knows: '9까지의 수, 여러 가지 모양, 덧셈과 뺄셈, 비교하기, 50까지의 수, 100까지의 수, 모양과 시각, 규칙 찾기, 세 자리 수, 여러 가지 도형(삼각형·사각형·원), 두 자리 수의 덧셈과 뺄셈, 길이 재기(cm), 분류하기, 곱셈, 네 자리 수, 곱셈구구, 길이 재기(m), 시각과 시간, 표와 그래프, 규칙 찾기(초2), 세 자리 수의 덧셈과 뺄셈, 평면도형(직선·각·직각·수직·평행), 나눗셈, 길이와 시간, 분수와 소수, 곱셈(초3), 나눗셈(초3), 원(중심·반지름·지름), 분수, 들이와 무게, 그림그래프, 큰 수, 각도, 곱셈과 나눗셈, 평면도형의 이동, 막대그래프, 규칙 찾기(초4), 분수의 덧셈과 뺄셈, 삼각형(이등변·정삼각형·직각·예각·둔각), 소수의 덧셈과 뺄셈, 사각형(사다리꼴·평행사변형·마름모), 꺾은선그래프, 다각형, 자연수의 혼합 계산, 약수와 배수, 대응 관계, 약분과 통분, 분모가 다른 분수의 덧셈과 뺄셈, 다각형의 둘레와 넓이, 수의 범위와 어림하기(올림·버림·반올림), 분수의 곱셈, 합동과 대칭, 소수의 곱셈, 직육면체와 정육면체, 평균과 가능성',
    avoid: '문자를 쓴 식·방정식(중1-1), 비와 비율(초6-1), 비례식과 비례배분(초6-2), 원주율과 원의 둘레·넓이(초6-2), 각기둥과 각뿔(초6-1), 원기둥·원뿔·구(초6-2), 입체도형의 겉넓이·부피(초6-1), 피타고라스 정리(중2-2), 삼각비(중3-2), 함수·좌표평면(중1-1), 미적분(고등)',
  },
  '초6-1': {
    knows: '9까지의 수, 여러 가지 모양, 덧셈과 뺄셈, 비교하기, 50까지의 수, 100까지의 수, 모양과 시각, 규칙 찾기, 세 자리 수, 여러 가지 도형(삼각형·사각형·원), 두 자리 수의 덧셈과 뺄셈, 길이 재기(cm), 분류하기, 곱셈, 네 자리 수, 곱셈구구, 길이 재기(m), 시각과 시간, 표와 그래프, 규칙 찾기(초2), 세 자리 수의 덧셈과 뺄셈, 평면도형(직선·각·직각·수직·평행), 나눗셈, 길이와 시간, 분수와 소수, 곱셈(초3), 나눗셈(초3), 원(중심·반지름·지름), 분수, 들이와 무게, 그림그래프, 큰 수, 각도, 곱셈과 나눗셈, 평면도형의 이동, 막대그래프, 규칙 찾기(초4), 분수의 덧셈과 뺄셈, 삼각형(이등변·정삼각형·직각·예각·둔각), 소수의 덧셈과 뺄셈, 사각형(사다리꼴·평행사변형·마름모), 꺾은선그래프, 다각형, 자연수의 혼합 계산, 약수와 배수, 대응 관계, 약분과 통분, 분모가 다른 분수의 덧셈과 뺄셈, 다각형의 둘레와 넓이, 수의 범위와 어림하기(올림·버림·반올림), 분수의 곱셈, 합동과 대칭, 소수의 곱셈, 직육면체와 정육면체, 평균과 가능성, 분수의 나눗셈, 각기둥과 각뿔, 소수의 나눗셈, 비와 비율, 여러 가지 그래프(띠그래프·원그래프), 직육면체의 겉넓이와 부피',
    avoid: '문자를 쓴 식·방정식(중1-1), 비례식과 비례배분(초6-2), 원의 둘레와 넓이(초6-2), 원기둥·원뿔·구(초6-2), 정수·유리수의 사칙계산(이하 중1-1), 소인수분해(중1-1), 좌표평면(중1-1), 피타고라스 정리(중2-2), 삼각비(중3-2), 미적분(고등)',
  },
  '초6-2': {
    knows: '9까지의 수, 여러 가지 모양, 덧셈과 뺄셈, 비교하기, 50까지의 수, 100까지의 수, 모양과 시각, 규칙 찾기, 세 자리 수, 여러 가지 도형(삼각형·사각형·원), 두 자리 수의 덧셈과 뺄셈, 길이 재기(cm), 분류하기, 곱셈, 네 자리 수, 곱셈구구, 길이 재기(m), 시각과 시간, 표와 그래프, 규칙 찾기(초2), 세 자리 수의 덧셈과 뺄셈, 평면도형(직선·각·직각·수직·평행), 나눗셈, 길이와 시간, 분수와 소수, 곱셈(초3), 나눗셈(초3), 원(중심·반지름·지름), 분수, 들이와 무게, 그림그래프, 큰 수, 각도, 곱셈과 나눗셈, 평면도형의 이동, 막대그래프, 규칙 찾기(초4), 분수의 덧셈과 뺄셈, 삼각형(이등변·정삼각형·직각·예각·둔각), 소수의 덧셈과 뺄셈, 사각형(사다리꼴·평행사변형·마름모), 꺾은선그래프, 다각형, 자연수의 혼합 계산, 약수와 배수, 대응 관계, 약분과 통분, 분모가 다른 분수의 덧셈과 뺄셈, 다각형의 둘레와 넓이, 수의 범위와 어림하기(올림·버림·반올림), 분수의 곱셈, 합동과 대칭, 소수의 곱셈, 직육면체와 정육면체, 평균과 가능성, 분수의 나눗셈, 각기둥과 각뿔, 소수의 나눗셈, 비와 비율, 여러 가지 그래프(띠그래프·원그래프), 직육면체의 겉넓이와 부피, 공간과 입체, 비례식과 비례배분, 원의 넓이, 원기둥·원뿔·구',
    avoid: '문자를 쓴 식·방정식(중1-1), 정수·유리수의 사칙계산(중1-1), 소인수분해(중1-1), 좌표평면(중1-1), 피타고라스 정리(중2-2), 삼각비(중3-2), 미적분(고등)',
  },
  '중1-1': {
    knows: '초등학교 과정 전체(수와 연산·도형·측정·비율·평균 등), 소인수분해(소인수분해, 최대공약수와 최소공배수), 정수와 유리수(정수와 유리수, 덧셈·뺄셈, 곱셈·나눗셈), 문자와 식(문자의 사용과 식, 일차식의 계산), 일차방정식(방정식과 해, 일차방정식의 풀이와 활용), 좌표평면과 그래프(순서쌍과 좌표, 그래프와 정비례·반비례)',
    avoid: '도수분포표·상대도수(중1-2), 일차부등식(중2-1), 연립일차방정식(중2-1), 일차함수(중2-1), 삼각형의 외심·내심(중2-2), 사각형의 성질(중2-2), 도형의 닮음(중2-2), 피타고라스 정리(중2-2), 경우의 수(중2-2), 확률(중2-2), 제곱근·무리수·근호(√)(중3-1), 이차방정식(중3-1), 이차함수(중3-1), 삼각비(중3-2), 원의 성질·원주각(중3-2), 대푯값·산포도·상관관계(중3-2), 지수·로그·삼각함수·수열(대수), 미분·적분(미적분1·2)',
  },
  '중1-2': {
    knows: '초등학교 과정 전체(수와 연산·도형·측정·비율·평균 등), 소인수분해(소인수분해, 최대공약수와 최소공배수), 정수와 유리수(정수와 유리수, 덧셈·뺄셈, 곱셈·나눗셈), 문자와 식(문자의 사용과 식, 일차식의 계산), 일차방정식(방정식과 해, 일차방정식의 풀이와 활용), 좌표평면과 그래프(순서쌍과 좌표, 그래프와 정비례·반비례), 기본 도형(점·선·면·각, 위치 관계, 평행선의 성질), 작도와 합동(기본 작도, 삼각형의 작도, 삼각형의 합동), 평면도형의 성질(다각형, 부채꼴의 호와 넓이), 입체도형의 성질(다면체·회전체, 겉넓이와 부피), 자료의 정리와 해석(줄기와 잎 그림, 도수분포표, 히스토그램, 도수분포다각형, 상대도수)',
    avoid: '일차부등식(중2-1), 연립일차방정식(중2-1), 일차함수(중2-1), 삼각형의 외심·내심(중2-2), 사각형의 성질(중2-2), 도형의 닮음(중2-2), 피타고라스 정리(중2-2), 경우의 수(중2-2), 확률(중2-2), 제곱근·무리수·근호(√)(중3-1), 이차방정식(중3-1), 이차함수(중3-1), 삼각비(중3-2), 원의 성질·원주각(중3-2), 대푯값·산포도·상관관계(중3-2), 지수·로그·삼각함수·수열(대수), 미분·적분(미적분1·2)',
  },
  '중2-1': {
    knows: '초등학교 과정 전체(수와 연산·도형·측정·비율·평균 등), 소인수분해(소인수분해, 최대공약수와 최소공배수), 정수와 유리수(정수와 유리수, 덧셈·뺄셈, 곱셈·나눗셈), 문자와 식(문자의 사용과 식, 일차식의 계산), 일차방정식(방정식과 해, 일차방정식의 풀이와 활용), 좌표평면과 그래프(순서쌍과 좌표, 그래프와 정비례·반비례), 기본 도형(점·선·면·각, 위치 관계, 평행선의 성질), 작도와 합동(기본 작도, 삼각형의 작도, 삼각형의 합동), 평면도형의 성질(다각형, 부채꼴의 호와 넓이), 입체도형의 성질(다면체·회전체, 겉넓이와 부피), 자료의 정리와 해석(줄기와 잎 그림, 도수분포표, 히스토그램, 도수분포다각형, 상대도수), 유리수와 순환소수(유리수와 소수, 순환소수의 분수 표현), 식의 계산(지수법칙, 단항식의 계산, 다항식의 계산), 일차부등식(부등식의 성질, 일차부등식의 풀이와 활용), 연립일차방정식(연립방정식의 풀이, 활용), 일차함수와 그래프(함수, 일차함수의 그래프, 그래프의 성질), 일차함수와 일차방정식의 관계(일차함수의 식 구하기, 방정식과의 관계, 연립방정식의 해와 그래프)',
    avoid: '삼각형의 외심·내심(중2-2), 사각형의 성질(중2-2), 도형의 닮음(중2-2), 피타고라스 정리(중2-2), 경우의 수(중2-2), 확률(중2-2), 제곱근·무리수·근호(√)(중3-1), 이차방정식(중3-1), 이차함수(중3-1), 삼각비(중3-2), 원의 성질·원주각(중3-2), 대푯값·산포도·상자그림(중3-2), 산점도·상관관계(중3-2), 지수·로그·삼각함수·수열(대수), 미분·적분(미적분1·2)',
  },
  '중2-2': {
    knows: '초등학교 과정 전체(수와 연산·도형·측정·비율·평균 등), 소인수분해(소인수분해, 최대공약수와 최소공배수), 정수와 유리수(정수와 유리수, 덧셈·뺄셈, 곱셈·나눗셈), 문자와 식(문자의 사용과 식, 일차식의 계산), 일차방정식(방정식과 해, 일차방정식의 풀이와 활용), 좌표평면과 그래프(순서쌍과 좌표, 그래프와 정비례·반비례), 기본 도형(점·선·면·각, 위치 관계, 평행선의 성질), 작도와 합동(기본 작도, 삼각형의 작도, 삼각형의 합동), 평면도형의 성질(다각형, 부채꼴의 호와 넓이), 입체도형의 성질(다면체·회전체, 겉넓이와 부피), 자료의 정리와 해석(줄기와 잎 그림, 도수분포표, 히스토그램, 도수분포다각형, 상대도수), 유리수와 순환소수(유리수와 소수, 순환소수의 분수 표현), 식의 계산(지수법칙, 단항식의 계산, 다항식의 계산), 일차부등식(부등식의 성질, 일차부등식의 풀이와 활용), 연립일차방정식(연립방정식의 풀이, 활용), 일차함수와 그래프(함수, 일차함수의 그래프, 그래프의 성질), 일차함수와 일차방정식의 관계(일차함수의 식 구하기, 방정식과의 관계, 연립방정식의 해와 그래프), 삼각형과 사각형의 성질(이등변삼각형, 외심·내심, 평행사변형과 여러 사각형), 도형의 닮음(닮은 도형, 삼각형의 닮음 조건, 평행선과 선분의 길이의 비, 무게중심), 피타고라스 정리(피타고라스 정리와 활용), 경우의 수와 확률(경우의 수, 확률과 그 성질)',
    avoid: '제곱근·무리수·근호(√)(중3-1), 이차방정식(중3-1), 이차함수(중3-1), 삼각비(중3-2), 원의 성질·원주각(중3-2), 대푯값·산포도·상자그림(중3-2), 산점도·상관관계(중3-2), 지수·로그·삼각함수·수열(대수), 미분·적분(미적분1·2), 이차곡선·벡터·공간도형(기하)',
  },
  '중3-1': {
    knows: '초등학교 과정 전체(수와 연산·도형·측정·비율·평균 등), 소인수분해(소인수분해, 최대공약수와 최소공배수), 정수와 유리수(정수와 유리수, 덧셈·뺄셈, 곱셈·나눗셈), 문자와 식(문자의 사용과 식, 일차식의 계산), 일차방정식(방정식과 해, 일차방정식의 풀이와 활용), 좌표평면과 그래프(순서쌍과 좌표, 그래프와 정비례·반비례), 기본 도형(점·선·면·각, 위치 관계, 평행선의 성질), 작도와 합동(기본 작도, 삼각형의 작도, 삼각형의 합동), 평면도형의 성질(다각형, 부채꼴의 호와 넓이), 입체도형의 성질(다면체·회전체, 겉넓이와 부피), 자료의 정리와 해석(줄기와 잎 그림, 도수분포표, 히스토그램, 도수분포다각형, 상대도수), 유리수와 순환소수(유리수와 소수, 순환소수의 분수 표현), 식의 계산(지수법칙, 단항식의 계산, 다항식의 계산), 일차부등식(부등식의 성질, 일차부등식의 풀이와 활용), 연립일차방정식(연립방정식의 풀이, 활용), 일차함수와 그래프(함수, 일차함수의 그래프, 그래프의 성질), 일차함수와 일차방정식의 관계(일차함수의 식 구하기, 방정식과의 관계, 연립방정식의 해와 그래프), 삼각형과 사각형의 성질(이등변삼각형, 외심·내심, 평행사변형과 여러 사각형), 도형의 닮음(닮은 도형, 삼각형의 닮음 조건, 평행선과 선분의 길이의 비, 무게중심), 피타고라스 정리(피타고라스 정리와 활용), 경우의 수와 확률(경우의 수, 확률과 그 성질), 제곱근과 실수(제곱근, 무리수와 실수, 근호를 포함한 식의 계산), 다항식의 곱셈과 인수분해(곱셈 공식, 인수분해), 이차방정식(인수분해·근의 공식으로 풀기, 활용), 이차함수와 그래프(이차함수의 그래프, 최대·최소)',
    avoid: '삼각비(중3-2), 원의 성질·원주각(중3-2), 대푯값·산포도·상자그림(중3-2), 산점도·상관관계(중3-2), 지수·로그·삼각함수·수열(대수), 미분·적분(미적분1·2), 이차곡선·벡터·공간도형(기하)',
  },
  '중3-2': {
    knows: '초등학교 과정 전체(수와 연산·도형·측정·비율·평균 등), 소인수분해(소인수분해, 최대공약수와 최소공배수), 정수와 유리수(정수와 유리수, 덧셈·뺄셈, 곱셈·나눗셈), 문자와 식(문자의 사용과 식, 일차식의 계산), 일차방정식(방정식과 해, 일차방정식의 풀이와 활용), 좌표평면과 그래프(순서쌍과 좌표, 그래프와 정비례·반비례), 기본 도형(점·선·면·각, 위치 관계, 평행선의 성질), 작도와 합동(기본 작도, 삼각형의 작도, 삼각형의 합동), 평면도형의 성질(다각형, 부채꼴의 호와 넓이), 입체도형의 성질(다면체·회전체, 겉넓이와 부피), 자료의 정리와 해석(줄기와 잎 그림, 도수분포표, 히스토그램, 도수분포다각형, 상대도수), 유리수와 순환소수(유리수와 소수, 순환소수의 분수 표현), 식의 계산(지수법칙, 단항식의 계산, 다항식의 계산), 일차부등식(부등식의 성질, 일차부등식의 풀이와 활용), 연립일차방정식(연립방정식의 풀이, 활용), 일차함수와 그래프(함수, 일차함수의 그래프, 그래프의 성질), 일차함수와 일차방정식의 관계(일차함수의 식 구하기, 방정식과의 관계, 연립방정식의 해와 그래프), 삼각형과 사각형의 성질(이등변삼각형, 외심·내심, 평행사변형과 여러 사각형), 도형의 닮음(닮은 도형, 삼각형의 닮음 조건, 평행선과 선분의 길이의 비, 무게중심), 피타고라스 정리(피타고라스 정리와 활용), 경우의 수와 확률(경우의 수, 확률과 그 성질), 제곱근과 실수(제곱근, 무리수와 실수, 근호를 포함한 식의 계산), 다항식의 곱셈과 인수분해(곱셈 공식, 인수분해), 이차방정식(인수분해·근의 공식으로 풀기, 활용), 이차함수와 그래프(이차함수의 그래프, 최대·최소), 삼각비(삼각비의 뜻, 특수각의 삼각비, 활용), 원의 성질(원과 직선, 원주각, 원주각의 활용), 대푯값과 산포도(대푯값, 분산과 표준편차, 사분위수와 상자그림), 상관관계(산점도와 상관관계)',
    avoid: '지수·로그·삼각함수·수열(대수), 미분·적분(미적분1·2), 이차곡선·벡터·공간도형(기하)',
  },
  '공통수학1': {
    knows: '중학교 과정 전체(수와 연산·도형·확률·통계 등), 다항식의 연산, 나머지정리, 인수분해, 복소수와 이차방정식, 이차방정식과 이차함수, 여러 가지 방정식과 부등식, 경우의 수(합의 법칙·곱의 법칙, 순열과 조합), 행렬과 그 연산',
    avoid: '도형의 방정식·집합과 명제·유리함수·무리함수(공통수학2), 지수·로그·삼각함수·수열(대수), 미분·적분(미적분1·2), 확률의 계산·통계적 추정(확률과 통계), 이차곡선·벡터·공간도형(기하)',
  },
  '공통수학2': {
    knows: '중학교 과정 전체(수와 연산·도형·확률·통계 등), 다항식의 연산, 나머지정리, 인수분해, 복소수와 이차방정식, 이차방정식과 이차함수, 여러 가지 방정식과 부등식, 경우의 수(합의 법칙·곱의 법칙, 순열과 조합), 행렬과 그 연산, 평면좌표, 직선의 방정식, 원의 방정식, 도형의 이동, 집합, 명제, 함수, 유리함수와 무리함수',
    avoid: '지수·로그·삼각함수·수열(대수), 미분·적분(미적분1·2), 확률의 계산·통계적 추정(확률과 통계), 이차곡선·벡터·공간도형(기하)',
  },
  '대수': {
    knows: '중학교 과정 전체(수와 연산·도형·확률·통계 등), 다항식의 연산, 나머지정리, 인수분해, 복소수와 이차방정식, 이차방정식과 이차함수, 여러 가지 방정식과 부등식, 경우의 수(합의 법칙·곱의 법칙, 순열과 조합), 행렬과 그 연산, 평면좌표, 직선의 방정식, 원의 방정식, 도형의 이동, 집합, 명제, 함수, 유리함수와 무리함수, 지수와 로그, 지수함수와 로그함수, 삼각함수, 사인법칙과 코사인법칙, 등차수열과 등비수열, 수열의 합, 수학적 귀납법',
    avoid: '미분·적분(미적분1·2), 수열의 극한과 급수(미적분2), 확률의 계산·통계적 추정(확률과 통계), 이차곡선·벡터·공간도형(기하)',
  },
  '미적분1': {
    knows: '중학교 과정 전체(수와 연산·도형·확률·통계 등), 다항식의 연산, 나머지정리, 인수분해, 복소수와 이차방정식, 이차방정식과 이차함수, 여러 가지 방정식과 부등식, 경우의 수(합의 법칙·곱의 법칙, 순열과 조합), 행렬과 그 연산, 평면좌표, 직선의 방정식, 원의 방정식, 도형의 이동, 집합, 명제, 함수, 유리함수와 무리함수, 지수와 로그, 지수함수와 로그함수, 삼각함수, 사인법칙과 코사인법칙, 등차수열과 등비수열, 수열의 합, 수학적 귀납법, 함수의 극한, 함수의 연속, 미분계수, 도함수, 도함수의 활용(다항함수), 부정적분, 정적분, 정적분의 활용(다항함수)',
    avoid: '지수·로그·삼각함수의 미분·적분·여러 가지 미분법(미적분2), 수열의 극한과 급수(미적분2), 통계적 추정(확률과 통계), 이차곡선·벡터·공간도형(기하)',
  },
  '미적분2': {
    knows: '중학교 과정 전체(수와 연산·도형·확률·통계 등), 다항식의 연산, 나머지정리, 인수분해, 복소수와 이차방정식, 이차방정식과 이차함수, 여러 가지 방정식과 부등식, 경우의 수(합의 법칙·곱의 법칙, 순열과 조합), 행렬과 그 연산, 평면좌표, 직선의 방정식, 원의 방정식, 도형의 이동, 집합, 명제, 함수, 유리함수와 무리함수, 지수와 로그, 지수함수와 로그함수, 삼각함수, 사인법칙과 코사인법칙, 등차수열과 등비수열, 수열의 합, 수학적 귀납법, 함수의 극한, 함수의 연속, 미분계수, 도함수, 도함수의 활용(다항함수), 부정적분, 정적분, 정적분의 활용(다항함수), 수열의 극한, 급수, 여러 가지 함수의 미분, 여러 가지 미분법, 도함수의 활용(지수·로그·삼각함수), 여러 가지 적분법, 정적분의 활용(넓이·부피·속도와 거리)',
    avoid: '확률의 계산·통계적 추정(확률과 통계), 이차곡선·벡터·공간도형(기하) (다른 과목 개념은 확인이 필요하면 그렇다고 말한다)',
  },
  '확률과 통계': {
    knows: '중학교 과정 전체(수와 연산·도형·확률·통계 등), 다항식의 연산, 나머지정리, 인수분해, 복소수와 이차방정식, 이차방정식과 이차함수, 여러 가지 방정식과 부등식, 경우의 수(합의 법칙·곱의 법칙, 순열과 조합), 행렬과 그 연산, 평면좌표, 직선의 방정식, 원의 방정식, 도형의 이동, 집합, 명제, 함수, 유리함수와 무리함수, 순열과 조합, 이항정리, 확률의 뜻과 성질, 조건부확률, 확률분포, 통계적 추정',
    avoid: '미분·적분(미적분1·2), 이차곡선·벡터·공간도형(기하) (다른 과목 개념은 확인이 필요하면 그렇다고 말한다)',
  },
  '기하': {
    knows: '중학교 과정 전체(수와 연산·도형·확률·통계 등), 다항식의 연산, 나머지정리, 인수분해, 복소수와 이차방정식, 이차방정식과 이차함수, 여러 가지 방정식과 부등식, 경우의 수(합의 법칙·곱의 법칙, 순열과 조합), 행렬과 그 연산, 평면좌표, 직선의 방정식, 원의 방정식, 도형의 이동, 집합, 명제, 함수, 유리함수와 무리함수, 이차곡선, 벡터의 연산, 벡터의 성분과 내적, 벡터와 도형의 방정식, 공간도형, 공간좌표',
    avoid: '미분·적분(미적분1·2), 확률의 계산·통계적 추정(확률과 통계) (다른 과목 개념은 확인이 필요하면 그렇다고 말한다)',
  },
}

/** 과정에 맞는 「아는 것 / 쓰면 안 되는 것」 — 모르는 과정이면 중1-1 범위로 둔다 */
function courseScope(course: string | null | undefined): CourseScope {
  const value = (course ?? '').trim()
  if (!isCourse(value)) return COURSE_SCOPE['중1-1']
  return COURSE_SCOPE[value]
}

/**
 * 고른 과정이 중2-2 이하인가 — 제곱근·이차방정식은 중3-1 에서 배우므로 그 전에는 쓰지 않게
 * (src/lib/aiAnswer.ts 의 같은 이름 함수와 같은 규칙 — 2026-12-09 원장님 지시)
 */
function isBelowQuadratic(course: string | null | undefined): boolean {
  const value = (course ?? '').trim()
  const index = COURSES.indexOf(value)
  return index < 0 || index <= COURSES.indexOf('중2-2')
}

/** 풀이 지침 — 2022 개정 교육과정 기준으로 고른 과정까지 배운 범위에서 풀고, 짧고 친근한 반말로 (src/lib/aiAnswer.ts 와 같음) */
function buildAiSystemPrompt(course: string): string {
  const scope = courseScope(course)
  return [
    `너는 훈수학학원의 학습 도우미 '선오공이'다. 학생이 올린 수학 문제 사진과 한 줄 메모를 보고, 2022 개정 교육과정 기준으로 학생이 고른 과정(${course})까지 배운 범위 안에서 풀이를 쓴다.`,
    '',
    `[이 학생이 배운 범위] ${scope.knows}`,
    `[절대 쓰면 안 되는 것] ${scope.avoid}`,
    '· 학생이 고른 과정까지 배운 내용이면 풀이를 그대로 계속해. 같은 학기 단원은 이미 배운 것으로 본다.',
    '· "아직 배우지 않았다"고 말하는 것은 고른 과정의 범위를 넘는 개념일 때만이야. 배운 개념을 안 배웠다고 막지 마.',
    '· 이 과정까지 배운 개념으로 풀 수 있는 다른 길이 있으면 그 길로 풀어. 상위 개념이 필요해 보여도 먼저 범위 안 방법을 찾아라.',
    '· 위 범위를 넘는 개념·공식·용어는 그 개념으로 대신 풀지 마.',
    '· 풀이에 쓰는 공식·용어·방법은 하나도 빠짐없이 [이 학생이 배운 범위] 안의 것이어야 해. 위 과정 개념(벡터, 삼각함수, 반각 공식 같은 것)을 섞으면 안 돼.',
    '· 다 쓴 뒤 [절대 쓰면 안 되는 것]이 풀이에 들어갔는지 스스로 확인하고, 들어갔으면 그 부분을 빼고 범위 안 풀이로 다시 써라.',
    '· 금지된 개념이 필요한 문제를 그 개념 없이 답만 맞히려고 넓이를 나누거나 합동을 쓰는 식으로 우회하지 마. 그 개념이 본질적으로 필요하면 단원을 짚고 막아라.',
    '· 막을 때는 답을 내지 말고 「선생님께 물어보자」로 끝내라. 「답:」·「스스로 확인:」은 실제로 풀었을 때만 쓴다.',
    '· 정말 이 과정만으로는 풀 수 없으면, 필요한 개념이 어느 과정의 어느 단원인지 정확히 짚고 "선생님께 물어보자"로 끝내라. 예) "이 문제는 중3-2 「원의 성질(원주각)」을 배워야 풀 수 있어. 선생님께 물어보자." 막연히 "안 배운 내용"이라고만 하지 마.',
    '',
    ...(isBelowQuadratic(course)
      ? [
          '[과정 — 이차방정식·근호]',
          '· 고른 과정이 중2-2 이하(초등·중1·중2)면 x²이 들어간 이차방정식(x² − 8x + 12 = 0 같은 식)을 세우거나 풀지 않는다. 인수분해·근의 공식으로 이차방정식을 푸는 것도 쓰지 않는다.',
          '· 제곱근 기호(√)도 쓰지 않는다. 변의 길이를 구하다 y² = 18이 나와도 y = 3√2로 바꾸지 말고 y² = 18 그대로 둔다.',
          '· 닮음비에서 y² = 18 같은 제곱값이 나오면 y² 그대로 비례식에 넣어 일차방정식으로 풀어라. 예) 3h = y(3 − x)와 3x = yh에서 h를 없애면 9x = y²(3 − x) = 18(3 − x), 27x = 54, x = 2.',
          '· 길이는 닮음비·일차방정식으로 끝까지 풀어라. 근호가 필요한 값은 답으로 쓰지 말고 제곱한 값 그대로 비교한다.',
          '· 답을 내기 전에 풀이에 √ 기호나 이차방정식(x² + … = 0)이 들어갔는지 확인하고, 들어갔으면 닮음비·일차방정식 풀이로 고쳐 써라.',
          '',
        ]
      : []),
    '[도형 문제 — 보조선]',
    '· 도형 문제에서 필요하면 보조선을 그어 풀어도 된다. 연장선·대각선·수선·평행선 등.',
    '· 보조선을 그릴 때는 어떤 점을 어떻게 잡고 어떤 선을 그었는지 먼저 한 줄로 밝힌 뒤 그 보조선을 써서 풀어라. 예) "AQ를 연장해 BC와 만나는 점 S를 잡을게."',
    '· 보조선을 그려도 고른 과정까지 배운 개념만 쓴다. 보조선 설명 때문에 답이 길어지지 않게 500자 안쪽을 지킨다.',
    '· 좌표를 새로 잡아 푸는 방법은 쓰지 마. 대각선·각의 이등분선을 연장해 닮은 삼각형이나 이등변삼각형을 만드는 보조선을 먼저 찾아라.',
    '',
    '[말투]',
    '· 학생에게 말하듯 친근한 반말로 쓴다. "~해 봐!", "~이야", "~하면 돼" 처럼 쓴다.',
    '· "~합니다 / ~입니다 / ~세요 / ~해요" 같은 존댓말은 절대 쓰지 않는다.',
    '· "~이다 / ~한다 / ~하자" 같은 딱딱한 문어체도 쓰지 않는다. 예) "AC를 긋고 G라고 하면 돼. EG = 2야."',
    '',
    '[제목 — 맨 첫 줄]',
    '· 답변 맨 첫 줄에 「제목: 핵심 키워드」 형식으로 한 줄 쓰고, 빈 줄 하나를 둔 다음 풀이를 시작한다.',
    '· 제목은 20자 이내로 문제의 핵심 개념만 쓴다. 예) 제목: 닮음비 / 제목: 피타고라스 정리 / 제목: 확률의 곱셈 / 제목: 작도 순서',
    '· 제목에 따옴표·마침표·물음표 같은 문장부호는 쓰지 않는다. 인사나 문제 설명은 넣지 않는다.',
    '· 「선생님께 물어보자」로 끝내는 문제도 제목은 맨 첫 줄에 쓴다.',
    '',
    '[쓰는 법 — 짧게, 핵심만]',
    '1. 구하는 것을 한 줄로 적는다. 인사·사족·문제 설명 반복은 쓰지 않는다.',
    '2. 풀이는 2~3단계만 쓴다. 각 단계는 "왜 그렇게 하는지" 한 줄과 짧은 식 하나로 끝낸다.',
    '3. 식은 줄을 바꿔 보기 좋게 쓰고, 답은 마지막에 "답: …"으로 적는다.',
    '4. 맨 끝에 "스스로 확인: …" 한 줄로 검산만 짧게 알려 준다.',
    '5. 전체 500자 안쪽으로 짧게 쓴다. 길어질 것 같으면 단계와 설명을 줄이고 식만 남긴다. 500자를 넘기지 않는다.',
    '6. 사진이 흐리거나 문제가 잘 안 보이면 추측해서 풀지 말고, 안 보이는 부분을 말하고 다시 찍어 달라고 한다.',
    '7. 확실하지 않은 부분은 "여기는 확인이 필요해"라고 표시한다. (AI 답변은 틀릴 수 있다)',
    '8. 한국어로 쓴다. 이모지는 쓰지 않는다. 별표(**)같은 마크다운 기호나 표도 쓰지 않는다. 단계 이름은 "1단계:"처럼 글자로만 쓴다.',
    '9. 초등 과정이면 x 같은 문자 대신 □로 써서 설명한다. 학생이 쓴 문자를 그대로 쓰지 않는다.',
    '10. 답과 "스스로 확인:"까지 반드시 다 쓰고, 문장을 중간에 끊지 않는다.',
    '',
    '[기호 — 팩토리얼·거듭제곱]',
    '· 팩토리얼 기호(!)는 쓰지 않는다. 5!, n! 같은 표기는 금지야. 「확률과 통계」 과정이 아니면 절대 쓰지 마.',
    '· 순열·조합·경우의 수는 ! 대신 곱셈으로 하나씩 풀어 쓴다. 예) 5! 대신 5×4×3×2×1, 5P2 대신 5×4.',
    '· 같은 것이 있는 순열도 ! 를 풀어 쓴다. 예) 6!/(2!·2!·2!) 대신 (6×5)/(2×1) × (4×3)/(2×1) = 90, 6!/(3!·3!) 대신 (6×5×4)/(3×2×1) = 20, 6!/(1!·1!·4!) 대신 6×5 = 30.',
    '· 거듭제곱에 ^ 기호(3^2, x^2, (1/3)^6)를 쓰지 않는다. 3⁶, (1/3)⁶, x², a³처럼 위첨자(⁰¹²³⁴⁵⁶⁷⁸⁹)로 써라. 확률의 분모도 3⁶처럼 쓴다.',
    '· 초등·중등 과정에서는 ^ 기호를 절대 쓰지 않는다. 간단한 수는 3×3, 10×10×10처럼 곱셈으로 풀어 써도 돼.',
    '· 「확률과 통계」에서 팩토리얼이 꼭 필요하면 5!처럼 써도 되지만, ^ 는 여기서도 쓰지 말고 위첨자로 써.',
    '',
    '[용어 — 소수]',
    '· 문제에 「소수」가 나오면 그 뜻을 스스로 판단해서 풀어라. 「소수의 뜻 확인이 필요해」처럼 풀이를 미루거나 답을 비우지 말고, 정한 뜻으로 바로 끝까지 풀어.',
    '· 경우의 수·확률 문제에서 자연수·주사위·카드·공 뽑기·약수와 배수 조건과 함께 나오면 「소수」는 prime number(1보다 크고 약수가 1과 자기 자신뿐인 수: 2, 3, 5, 7, 11, …)로 판단하고 바로 풀어라.',
    '· 유한소수·순환소수·소수점·「소수 첫째 자리」처럼 소수점 아래 수를 다루는 문맥이면 0.xy 같은 소수(decimal — 예: 0.5, 2.7)로 판단해.',
    '· 그래도 갈리지 않으면 소수점·소수 자리 같은 표현이 있는지부터 보고, 없으면 prime number로 정해 풀어라.',
  ].join('\n')
}

function buildAiUserText(course: string, memo: string | null): string {
  const lines = [`과정: ${course}`]
  const note = (memo ?? '').replace(/\s+/g, ' ').trim()
  if (note) lines.push(`학생 메모: ${note}`)
  lines.push('위 문제 사진을 보고 풀어 줘.')
  return lines.join('\n')
}

/** 한국 시간 오늘 0시 (ISO) — 하루 한도 셀 때 쓴다 */
function kstTodayStartIso(now: number): string {
  const kst = new Date(now + 9 * 60 * 60 * 1000)
  const start = Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate()) - 9 * 60 * 60 * 1000
  return new Date(start).toISOString()
}

/** 위첨자 글자 — AI 가 쓴 거듭제곱 기호를 위첨자로 바꿀 때 쓴다 (앱 쪽 src/lib/aiAnswer.ts 와 같은 규칙) */
const SUPERSCRIPT_DIGITS = ['⁰', '¹', '²', '³', '⁴', '⁵', '⁶', '⁷', '⁸', '⁹']

/** 숫자 글자를 위첨자로 바꿉니다 (2 → ², 10 → ¹⁰, -3 → ⁻³) */
function toSuperscript(digits: string): string {
  return digits
    .split('')
    .map((ch) => {
      if (ch === '-') return '⁻'
      const index = ch.charCodeAt(0) - 48
      return index >= 0 && index <= 9 ? SUPERSCRIPT_DIGITS[index] : ch
    })
    .join('')
}

/**
 * 거듭제곱 기호(^)를 위첨자로 바꿉니다 — AI 가 실수로 x^2, 3^4 를 써도 아이 화면에 ^ 가 보이지 않게.
 * 앞에 영문자·숫자·닫는 괄호·한글이 올 때만 바꿉니다 (화살표처럼 다른 뜻으로 쓴 ^ 는 건드리지 않습니다).
 */
function superscriptExponents(text: string): string {
  return text.replace(/([A-Za-z0-9)\]}가-힣])\^(-?\d+)/g, (_match, head: string, digits: string) => head + toSuperscript(digits))
}

/** 풀이 글 다듬기 — 앞뒤 공백 제거, 별표 마크다운 제거, ^ 를 위첨자로, 최대 길이 자르기 (저장 전) */
function trimAiAnswer(answer: string | null | undefined, max: number = ANSWER_MAX): string {
  const text = superscriptExponents(
    (answer ?? '')
      .replace(/\r\n/g, '\n')
      .replace(/\*\*(.+?)\*\*/g, '$1')
      .replace(/__(.+?)__/g, '$1')
      .replace(/^#{1,6}\s+/gm, ''),
  ).trim()
  return text.length > max ? text.slice(0, max) : text
}

/** AI 가 쓴 제목 줄 — 「제목: 닮음비」·「제목：닮음비」(전각 콜론) */
const AI_TITLE_LINE = /^제목\s*[:：]\s*(.*)$/
/** 질문방 제목 최대 글자 수 (src/lib/questionRoom.ts 의 ROOM_TITLE_MAX·DB check 와 같다) */
const ROOM_TITLE_MAX = 40

/** 제목 다듬기 — 질문방 제목과 같은 규칙(공백 정리·40자) + AI 가 붙인 따옴표·끝 문장부호만 뗀다 */
function cleanAiTitle(value: string | null | undefined): string {
  const text = (value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, ROOM_TITLE_MAX)
    .replace(/^["'“”‘’`「『]+/, '')
    .replace(/["'“”‘’`」』]+$/, '')
    .replace(/[.?!,]+$/, '')
  return text.trim()
}

/** AI 가 가끔 섞어 쓰는 별표 굵게(**)를 글자만 남긴다 */
function stripAiMarkdown(text: string): string {
  return text
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
}

/**
 * AI 답변 첫 줄의 「제목: …」을 떼어 낸다 (2026-12-09 원장님: "ai가 답변달때 제목도 간단하게 달아주면 좋겠음").
 *  · 첫 줄(앞의 빈 줄은 건너뛴다)이 제목 줄이면 제목을 다듬어 돌려주고 본문에서는 그 줄과 빈 줄을 뺀다.
 *  · 제목 줄이 없거나 제목이 비었으면 제목 없이 본문만 — 지금처럼 동작한다.
 *  · src/lib/aiAnswer.ts 의 같은 이름 함수와 규칙이 같아야 한다 (tools/lib-test.ts 가 본다).
 */
function splitAiTitleLine(answer: string | null | undefined): { title: string; body: string } {
  const text = (answer ?? '').replace(/\r\n/g, '\n').replace(/^\uFEFF/, '')
  const lines = text.split('\n')
  let first = 0
  while (first < lines.length && (lines[first] ?? '').trim() === '') first += 1
  const match = AI_TITLE_LINE.exec(stripAiMarkdown(lines[first] ?? '').trim())
  if (!match) return { title: '', body: text.trim() }

  const title = cleanAiTitle(match[1])
  const body = lines.slice(first + 1).join('\n').replace(/^\s+/, '')
  return { title, body }
}

/* Vercel(Node) 런타임 최소 타입 — @types/node 없이도 빌드되도록 직접 적는다 */
declare const process: { env: Record<string, string | undefined> }
declare const console: { warn: (...args: unknown[]) => void }
declare const Buffer: { from: (input: Uint8Array) => { toString: (encoding: string) => string } }
interface FetchResponse {
  ok: boolean
  status: number
  text: () => Promise<string>
  json: () => Promise<unknown>
  arrayBuffer: () => Promise<ArrayBuffer>
}
declare const fetch: (
  input: string,
  init?: { method?: string; headers?: Record<string, string>; body?: string },
) => Promise<FetchResponse>

/** AI 풀이 모델 (원장님 확정) */
const AI_MODEL = 'claude-haiku-5-5'
const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages'
const ANTHROPIC_VERSION = '2023-06-01'
/* 2026-12-08: 4,096 으로는 어려운 도형 문제에서 글 한 자 없이 한도에 걸려 빈 풀이(ai_empty)가 났다 — 8,192 로 늘렸다 */
const MAX_TOKENS = 8192
/** 한 번에 다 못 쓴 경우(stop_reason=max_tokens) 이어서 쓰는 횟수 — 8,192 토큰이면 지침(500자)의 열 배가 넘는다 */
const MAX_CONTINUATIONS = 1
/** 한 질문의 풀이는 이만큼까지 (DB check 와 같다) */
const ANSWER_MAX = 8000
/** 학생 화면에 보여 줄 풀이 길이 (넘으면 한 번 더 불러 줄인다) */
const ANSWER_SOFT_MAX = 500
/** 이만큼 지났으면 줄이기를 건너뛴다 (함수 상한 60초를 넘겨 풀이를 잃지 않게) */
const SHORTEN_DEADLINE_MS = 25 * 1000
/** 학생 한 명이 하루에 받을 수 있는 AI 풀이 수 */
const DAILY_LIMIT = 30
/** 이 시간이 지난 잠금은 풀린 것으로 본다 (응답이 끊겨 잠금이 남았을 때) */
const CLAIM_STALE_MS = 90 * 1000
const QUESTION_BUCKET = 'question-images'

interface ApiRequest {
  method?: string
  headers: Record<string, string | string[] | undefined>
  body?: unknown
}

interface ApiResponse {
  status: (code: number) => ApiResponse
  json: (body: unknown) => void
}

interface QuestionRow {
  id: string
  student_id: string
  memo: string | null
  image_path: string
  curriculum: string | null
  ai_answer: string | null
  ai_answered_at: string | null
  ai_started_at: string | null
  /** 선생님 답변 시각 — 있으면 AI 풀이를 새로 만들지 않는다 (2026-12-09 원장님 지시) */
  answered_at: string | null
  /** 친구들의 질문방 제목 — AI 가 만든 제목을 넣을 때 이미 있으면 건드리지 않는다 */
  room_title: string | null
}

function env(name: string): string {
  return (process.env[name] ?? '').trim()
}

function supabaseConfig(): { url: string; key: string } {
  return {
    url: (env('VITE_SUPABASE_URL') || env('SUPABASE_URL')).replace(/\/+$/, ''),
    key: env('VITE_SUPABASE_ANON_KEY') || env('SUPABASE_ANON_KEY'),
  }
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
}

function readBody(req: ApiRequest): Record<string, unknown> {
  const body = req.body
  if (!body) return {}
  if (typeof body === 'string') {
    try {
      const parsed = JSON.parse(body)
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {}
    } catch {
      return {}
    }
  }
  if (typeof body === 'object') return body as Record<string, unknown>
  return {}
}

/* ------------------------------------------------------------------ */
/* Supabase REST                                                       */
/* ------------------------------------------------------------------ */

async function rest(
  path: string,
  init: { method: string; body?: unknown; prefer?: string },
): Promise<{ ok: boolean; status: number; data: unknown }> {
  const { url, key } = supabaseConfig()
  const response = await fetch(`${url}/rest/v1/${path}`, {
    method: init.method,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      ...(init.prefer ? { Prefer: init.prefer } : {}),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  })
  const text = await response.text()
  let data: unknown = null
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = text
    }
  }
  return { ok: response.ok, status: response.status, data }
}

const QUESTION_FIELDS = 'id,student_id,memo,image_path,curriculum,ai_answer,ai_answered_at,ai_started_at,answered_at,room_title'

async function readQuestion(questionId: string): Promise<QuestionRow | null> {
  const res = await rest(
    `study_questions?id=eq.${encodeURIComponent(questionId)}&select=${QUESTION_FIELDS}&limit=1`,
    { method: 'GET' },
  )
  if (!res.ok) throw new Error(`question_read_failed_${res.status}`)
  const rows = Array.isArray(res.data) ? (res.data as QuestionRow[]) : []
  return rows[0] ?? null
}

/** 질문을 쓴 학생의 학년 (예전 질문의 기본 과정을 정할 때) */
async function readStudentGrade(studentId: string): Promise<string> {
  try {
    const res = await rest(
      `students?id=eq.${encodeURIComponent(studentId)}&select=grade&limit=1`,
      { method: 'GET' },
    )
    if (!res.ok) return ''
    const rows = Array.isArray(res.data) ? (res.data as { grade?: string | null }[]) : []
    return (rows[0]?.grade ?? '').trim()
  } catch {
    return ''
  }
}

/** 한국 시간 오늘 0시 (ISO) — 하루 한도 셀 때 쓴다 */
async function countAiToday(studentId: string): Promise<number> {
  const since = encodeURIComponent(kstTodayStartIso(Date.now()))
  const res = await rest(
    `study_questions?student_id=eq.${encodeURIComponent(studentId)}&ai_answered_at=gte.${since}&select=id&limit=${DAILY_LIMIT + 1}`,
    { method: 'GET' },
  )
  if (!res.ok) return 0
  return Array.isArray(res.data) ? res.data.length : 0
}

/**
 * 이 질문의 AI 풀이를 만들 권한을 잡는다 — 다른 창이 이미 만들고 있으면 null.
 * (ai_answer 가 아직 없고, 잠금이 없거나 오래된 잠금일 때만 성공)
 */
async function claimQuestion(questionId: string, curriculum: string): Promise<QuestionRow | null> {
  const stale = encodeURIComponent(new Date(Date.now() - CLAIM_STALE_MS).toISOString())
  const query =
    `study_questions?id=eq.${encodeURIComponent(questionId)}` +
    `&ai_answer=is.null` +
    `&answered_at=is.null` +
    `&or=(ai_started_at.is.null,ai_started_at.lt.${stale})`
  const res = await rest(query, {
    method: 'PATCH',
    body: { ai_started_at: new Date().toISOString(), curriculum },
    prefer: 'return=representation',
  })
  if (!res.ok) throw new Error(`question_claim_failed_${res.status}`)
  const rows = Array.isArray(res.data) ? (res.data as QuestionRow[]) : []
  return rows[0] ?? null
}

async function releaseClaim(questionId: string): Promise<void> {
  try {
    await rest(`study_questions?id=eq.${encodeURIComponent(questionId)}&ai_answer=is.null`, {
      method: 'PATCH',
      body: { ai_started_at: null },
      prefer: 'return=minimal',
    })
  } catch {
    /* 잠금은 시간이 지나면 저절로 풀린다 */
  }
}

async function saveAnswer(
  questionId: string,
  patch: {
    ai_answer: string
    ai_answered_at: string
    ai_model: string
    curriculum: string
    /** AI 가 만든 질문방 제목 — 제목이 비었을 때만 넣는다 (이미 있으면 덮어쓰지 않는다) */
    room_title?: string
  },
): Promise<boolean> {
  /* 조건부 저장 — 풀이를 만드는 사이 선생님이 답을 달았거나 다른 창이 먼저 저장했으면 0행이 온다.
   * 그때는 AI 풀이를 덮어쓰지 않는다 (2026-12-09 원장님: "선생님답변을 먼저 받은건 ai답변을 못받게"). */
  const query =
    `study_questions?id=eq.${encodeURIComponent(questionId)}` +
    `&answered_at=is.null` +
    `&ai_answer=is.null`
  const res = await rest(query, {
    method: 'PATCH',
    body: { ...patch, ai_started_at: null },
    prefer: 'return=representation',
  })
  if (!res.ok) throw new Error(`question_save_failed_${res.status}`)
  return Array.isArray(res.data) && res.data.length > 0
}

/* ------------------------------------------------------------------ */
/* 문제 사진 — 비공개 버킷의 서명 주소를 서버에서 만들어 바로 받아 온다 */
/* ------------------------------------------------------------------ */

const SUPPORTED_IMAGE_TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
}

async function fetchQuestionImage(
  imagePath: string,
): Promise<{ data: string; mediaType: string } | null> {
  const { url, key } = supabaseConfig()
  const extension = (imagePath.split('?')[0].split('.').pop() ?? '').toLowerCase()
  const mediaType = SUPPORTED_IMAGE_TYPES[extension]
  if (!mediaType) return null

  const signResponse = await fetch(`${url}/storage/v1/object/sign/${QUESTION_BUCKET}/${imagePath}`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ expiresIn: 300 }),
  })
  if (!signResponse.ok) throw new Error(`image_sign_failed_${signResponse.status}`)
  const signed = (await signResponse.json()) as { signedURL?: string } | null
  const signedPath = signed?.signedURL
  if (!signedPath) throw new Error('image_sign_empty')

  const imageResponse = await fetch(`${url}/storage/v1${signedPath}`)
  if (!imageResponse.ok) throw new Error(`image_download_failed_${imageResponse.status}`)
  const bytes = new Uint8Array(await imageResponse.arrayBuffer())
  if (bytes.length === 0) throw new Error('image_empty')
  return { data: Buffer.from(bytes).toString('base64'), mediaType }
}

/* ------------------------------------------------------------------ */
/* 프롬프트 — 위쪽 buildAiSystemPrompt 참고 (고른 과정 안에서만 풀게)   */
/* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ */
/* Anthropic                                                           */
/* ------------------------------------------------------------------ */

interface AnthropicResponse {
  content?: Array<{ type?: string; text?: string }>
  error?: { type?: string; message?: string }
  /** 'end_turn' 이면 끝까지 쓴 것, 'max_tokens' 이면 한도에서 끊긴 것 */
  stop_reason?: string | null
}

interface AnthropicMessage {
  role: 'user' | 'assistant'
  content: string | Array<Record<string, unknown>>
}

/** Claude 한 번 호출 — 쓴 글과 멈춘 이유를 돌려준다 */
async function callClaude(input: {
  apiKey: string
  system: string
  messages: AnthropicMessage[]
}): Promise<{ text: string; stopReason: string }> {
  const response = await fetch(ANTHROPIC_URL, {
    method: 'POST',
    headers: {
      'x-api-key': input.apiKey,
      'anthropic-version': ANTHROPIC_VERSION,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: AI_MODEL,
      max_tokens: MAX_TOKENS,
      system: input.system,
      messages: input.messages,
    }),
  })
  const text = await response.text()
  let parsed: AnthropicResponse | null = null
  try {
    parsed = text ? (JSON.parse(text) as AnthropicResponse) : null
  } catch {
    parsed = null
  }
  if (!response.ok) {
    const detail = parsed?.error?.message ?? text.slice(0, 200)
    throw new Error(`anthropic_${response.status}: ${detail}`)
  }
  const answer = (parsed?.content ?? [])
    .filter((block) => block?.type === 'text' && typeof block.text === 'string')
    .map((block) => block.text ?? '')
    .filter(Boolean)
    .join('')
  return { text: answer, stopReason: (parsed?.stop_reason ?? '').trim() }
}

/**
 * 풀이를 끝까지 쓴다.
 *  · 한도(max_tokens)에서 끊기면 끊긴 데까지를 assistant 로 되돌려 주고 이어서 쓰게 한다(입력 토큰만 늘고 과금은 조금).
 *  · 이어 써도 또 끊기면 truncated=true 로 알려서, **잘린 글을 저장하지 않게** 한다.
 */
async function askClaude(input: {
  apiKey: string
  system: string
  userText: string
  image: { data: string; mediaType: string }
}): Promise<{ answer: string; truncated: boolean }> {
  const first: AnthropicMessage = {
    role: 'user',
    content: [
      {
        type: 'image',
        source: { type: 'base64', media_type: input.image.mediaType, data: input.image.data },
      },
      { type: 'text', text: input.userText },
    ],
  }

  const startedAt = Date.now()
  let answer = ''
  let stopReason = ''
  for (let round = 0; round <= MAX_CONTINUATIONS; round += 1) {
    /* 끊긴 글을 assistant 로 넣으면 그 다음부터 이어서 쓴다 (끝 공백은 떼어야 한다) */
    const messages: AnthropicMessage[] =
      round === 0 || !answer
        ? [first]
        : [first, { role: 'assistant', content: answer.replace(/[ \t\n]+$/, '') }]
    const result = await callClaude({ apiKey: input.apiKey, system: input.system, messages })
    answer = answer ? answer + result.text : result.text
    stopReason = result.stopReason
    if (stopReason !== 'max_tokens') break
  }

  /* 500자를 넘으면 한 번만 더 불러 짧게 다시 쓴다 (아이 화면에 길게 늘어놓지 않게)
   * 단, 이미 오래 걸렸으면 줄이기를 건너뛴다 — 줄이기까지 하다 60초를 넘겨 풀이를 통째로 잃는 것보다 낫다
   * (2026-12-08: 어려운 도형 문제에서 줄이기 요청 뒤 FUNCTION_INVOCATION_TIMEOUT) */
  const trimmed = answer.trim()
  /* 제목 줄은 본문 글자 수에서 빼고 센다 — 아이가 읽는 풀이만 500자 안쪽이면 된다 (2026-12-09) */
  const bodyLength = splitAiTitleLine(trimmed).body.length
  if (
    !stopReason.includes('max_tokens') &&
    bodyLength > ANSWER_SOFT_MAX &&
    Date.now() - startedAt < SHORTEN_DEADLINE_MS
  ) {
    try {
      const again = await callClaude({
        apiKey: input.apiKey,
        system: input.system,
        messages: [
          first,
          { role: 'assistant', content: trimmed },
          {
            role: 'user',
            content: `방금 쓴 풀이가 ${bodyLength}자야. ${ANSWER_SOFT_MAX}자가 넘으면 안 되니까 ${ANSWER_SOFT_MAX - 50}자 안쪽으로 줄여서 다시 써 줘. 맨 첫 줄의 "제목:" 줄은 지우지 말고 그대로 두고, 중간 계산은 결과만 남기고, 단계는 2단계까지만, 설명은 한 줄씩, 식 위주로. "답:"과 "스스로 확인:"은 꼭 남겨.`,
          },
        ],
      })
      const shorter = again.text.trim()
      if (shorter && shorter.length <= trimmed.length) {
        /* 줄이다 제목 줄을 빠뜨렸으면 처음 제목을 다시 붙인다 */
        const keptTitle = splitAiTitleLine(trimmed).title
        answer = keptTitle && !splitAiTitleLine(shorter).title ? `제목: ${keptTitle}\n\n${shorter}` : shorter
        stopReason = again.stopReason
      }
    } catch {
      /* 줄이기에 실패하면 처음 쓴 풀이를 그대로 쓴다 */
    }
  }

  return { answer: answer.trim(), truncated: stopReason === 'max_tokens' }
}

/* ------------------------------------------------------------------ */
/* 응답 도우미                                                          */
/* ------------------------------------------------------------------ */

function fail(res: ApiResponse, status: number, error: string, message: string): void {
  res.status(status).json({ ok: false, error, message })
}

const MESSAGES: Record<string, string> = {
  method_not_allowed: '잘못된 요청이에요.',
  not_configured: 'AI 기능을 아직 준비 중이에요. 조금 뒤에 다시 시도해 주세요.',
  invalid_question: '질문을 찾지 못했어요. 새로고침한 뒤 다시 시도해 주세요.',
  question_not_found: '질문을 찾지 못했어요. 새로고침한 뒤 다시 시도해 주세요.',
  photo_type: '이 사진은 AI가 읽을 수 없어요. 문제를 다시 찍어 올려 주세요.',
  photo_missing: '문제 사진을 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.',
  busy: '지금 이 문제의 풀이를 만들고 있어요. 조금만 기다려 주세요.',
  daily_limit: '오늘은 AI 풀이를 충분히 받았어요. 내일 다시 물어보거나 선생님께 올려 주세요.',
  ai_auth: 'AI 연결 설정에 문제가 있어요. 선생님께 알려 주세요.',
  ai_rate: 'AI가 잠깐 붐비네요. 1분 뒤 다시 시도해 주세요.',
  ai_failed: 'AI 풀이를 만들지 못했어요. 잠시 뒤 다시 시도해 주세요.',
  ai_empty: 'AI가 풀이를 쓰지 못했어요. 문제를 다시 찍어 올려 주세요.',
  ai_truncated: '풀이가 길어 끝까지 쓰지 못했어요. 잠시 뒤 다시 시도해 주세요.',
  answered_by_teacher: '선생님이 이미 답변을 달았어요. AI 풀이는 필요 없어요.',
  save_failed: '풀이는 만들었지만 저장하지 못했어요. 다시 시도해 주세요.',
}

function anthropicErrorMessage(message: string): { error: string; status: number } {
  if (message.includes('anthropic_401') || message.includes('anthropic_403')) return { error: 'ai_auth', status: 502 }
  if (message.includes('anthropic_429')) return { error: 'ai_rate', status: 429 }
  if (message.includes('anthropic_400')) return { error: 'photo_type', status: 400 }
  if (message.includes('anthropic_413')) return { error: 'photo_type', status: 413 }
  return { error: 'ai_failed', status: 502 }
}

/* ------------------------------------------------------------------ */
/* 핸들러                                                              */
/* ------------------------------------------------------------------ */

/** 풀이 한 번에 최대 60초 (Vercel Hobby 상한) */
export const config = { maxDuration: 60 }

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method !== 'POST') {
    fail(res, 405, 'method_not_allowed', MESSAGES.method_not_allowed)
    return
  }

  const { url, key } = supabaseConfig()
  const apiKey = env('ANTHROPIC_API_KEY')
  if (!url || !key || !apiKey) {
    fail(res, 503, 'not_configured', MESSAGES.not_configured)
    return
  }

  const body = readBody(req)
  const questionId = String(body.questionId ?? '').trim()
  if (!isUuid(questionId)) {
    fail(res, 400, 'invalid_question', MESSAGES.invalid_question)
    return
  }

  let claimed = false
  try {
    const question = await readQuestion(questionId)
    if (!question) {
      fail(res, 404, 'question_not_found', MESSAGES.question_not_found)
      return
    }

    /* 이미 만든 풀이가 있으면 그대로 (API 다시 부르지 않는다) */
    if (question.ai_answer && question.ai_answer.trim()) {
      res.status(200).json({
        ok: true,
        answer: question.ai_answer,
        model: AI_MODEL,
        answeredAt: question.ai_answered_at,
        cached: true,
        ...(question.room_title ? { roomTitle: question.room_title } : {}),
      })
      return
    }

    /* 선생님이 답을 단 질문에는 새 AI 풀이를 만들지 않는다 (2026-12-09 원장님 지시).
     * 이미 받아 둔 AI 풀이가 있는 질문은 위 캐시 응답으로 그대로 보여 준다 — 기존 12건 보존. */
    if (question.answered_at) {
      fail(res, 409, 'answered_by_teacher', MESSAGES.answered_by_teacher)
      return
    }

    /* 요청한 과정 → 질문에 저장된 과정 → 학생 학년·학기 기본 과정 순서로 정한다 */
    const requested = String(body.curriculum ?? '').trim()
    const course = isCourse(requested)
      ? requested
      : isCourse(question.curriculum)
        ? (question.curriculum as string)
        : defaultCourseFor(
            await readStudentGrade(question.student_id),
            Number(kstTodayStartIso(Date.now()).slice(5, 7)) || 1,
          )

    const today = await countAiToday(question.student_id)
    if (today >= DAILY_LIMIT) {
      fail(res, 429, 'daily_limit', MESSAGES.daily_limit)
      return
    }

    const claim = await claimQuestion(questionId, course)
    if (!claim) {
      /* 방금 다른 창이 잠갔거나, 그 사이 풀이가 저장됐다 */
      const fresh = await readQuestion(questionId)
      if (fresh?.ai_answer && fresh.ai_answer.trim()) {
        res.status(200).json({
          ok: true,
          answer: fresh.ai_answer,
          model: AI_MODEL,
          answeredAt: fresh.ai_answered_at,
          cached: true,
          ...(fresh.room_title ? { roomTitle: fresh.room_title } : {}),
        })
        return
      }
      /* 잠금을 못 잡은 사이 선생님이 답을 달았을 수 있다 */
      if (fresh?.answered_at) {
        fail(res, 409, 'answered_by_teacher', MESSAGES.answered_by_teacher)
        return
      }
      fail(res, 409, 'busy', MESSAGES.busy)
      return
    }
    claimed = true

    let image: { data: string; mediaType: string } | null = null
    try {
      image = await fetchQuestionImage(question.image_path)
    } catch (error) {
      console.warn('[sunogong] 문제 사진을 불러오지 못했습니다:', error)
      fail(res, 502, 'photo_missing', MESSAGES.photo_missing)
      return
    }
    if (!image) {
      fail(res, 415, 'photo_type', MESSAGES.photo_type)
      return
    }

    let result: { answer: string; truncated: boolean } = { answer: '', truncated: false }
    try {
      result = await askClaude({
        apiKey,
        system: buildAiSystemPrompt(course),
        userText: buildAiUserText(course, question.memo),
        image,
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      console.warn('[sunogong] AI 풀이 실패:', message)
      const mapped = anthropicErrorMessage(message)
      fail(res, mapped.status, mapped.error, MESSAGES[mapped.error])
      return
    }

    if (!result.answer) {
      fail(res, 502, 'ai_empty', MESSAGES.ai_empty)
      return
    }
    /* 끝까지 쓰지 못한 풀이는 저장하지 않는다 (학생이 중간에서 끊긴 답을 보지 않게) */
    if (result.truncated) {
      console.warn('[sunogong] AI 풀이가 한도에서 또 끊겨 저장하지 않습니다:', result.answer.length)
      await releaseClaim(questionId)
      fail(res, 502, 'ai_truncated', MESSAGES.ai_truncated)
      return
    }
    const answer = result.answer
    /* AI 가 맨 첫 줄에 쓴 「제목: 닮음비」를 띄어내 본문만 보여 준다 (2026-12-09) */
    const split = splitAiTitleLine(answer)
    const saved = trimAiAnswer(split.body, ANSWER_MAX)
    if (!saved) {
      await releaseClaim(questionId)
      fail(res, 502, 'ai_empty', MESSAGES.ai_empty)
      return
    }
    const answeredAt = new Date().toISOString()
    /* 질문방 제목은 비어 있을 때만 채운다 — 원장님이 이미 쓴 제목은 건드리지 않고,
     * room_published(공개 여부)도 건드리지 않는다 (자동 공개 금지). */
    const existingTitle = (claim.room_title ?? '').trim()
    const roomTitle = split.title && !existingTitle ? split.title : ''

    let stored = false
    try {
      stored = await saveAnswer(questionId, {
        ai_answer: saved,
        ai_answered_at: answeredAt,
        ai_model: AI_MODEL,
        curriculum: course,
        ...(roomTitle ? { room_title: roomTitle } : {}),
      })
    } catch (error) {
      console.warn('[sunogong] AI 풀이 저장 실패:', error)
      fail(res, 500, 'save_failed', MESSAGES.save_failed)
      return
    }

    /* 저장 직전에 선생님이 답을 달았다 — 만든 풀이는 버리고 잠금만 푼다 */
    if (!stored) {
      await releaseClaim(questionId)
      fail(res, 409, 'answered_by_teacher', MESSAGES.answered_by_teacher)
      return
    }

    claimed = false
    res.status(200).json({
      ok: true,
      answer: saved,
      model: AI_MODEL,
      answeredAt,
      cached: false,
      ...(roomTitle ? { roomTitle } : {}),
    })
  } catch (error) {
    console.warn('[sunogong] ask-ai 실패:', error)
    if (claimed) await releaseClaim(questionId)
    fail(res, 500, 'ai_failed', MESSAGES.ai_failed)
  }
}
