/**
 * 🤖 AI 풀이(Claude Haiku 5.5)에서 화면과 서버가 함께 쓰는 순수 함수들.
 *
 *  · 프롬프트 만들기 — 고른 과정 범위 안에서만 풀게 하는 지침 (api/ask-ai.ts 가 그대로 쓴다)
 *  · 오류 코드 → 학생이 읽을 말
 *  · 한국 시간 하루 시작 (학생 1일 한도 계산)
 *
 * 화면 없이 점검할 수 있게 따로 모아 둔다 (tools/lib-test.ts).
 */
import { AI_DISCLAIMER, COURSES, courseScope, type CourseScope } from './curriculum'
import { normalizeRoomTitle } from './questionRoom'

/** AI 풀이 모델 (원장님 확정) */
export const AI_MODEL = 'claude-haiku-5-5'

/** 한 질문의 풀이 최대 길이 (DB check 와 같다) */
export const AI_ANSWER_MAX = 8000

/** 학생 한 명이 하루에 받을 수 있는 AI 풀이 수 */
export const AI_DAILY_LIMIT = 30

/** AI 풀이가 만들어지기를 기다리는 동안 화면에 보여 준다 */
export const AI_THINKING_MESSAGE = '선오공이가 문제를 읽고 풀이를 쓰고 있어요…'

export { AI_DISCLAIMER }
export { COURSES as AI_COURSES }

/**
 * AI 풀이 지침 — 2022 개정 교육과정 기준으로 학생이 고른 과정(예: 중2-2)까지 배운 범위 안에서 풀고,
 * 학생에게 말하듯 친근한 반말로 짧고 핵심만 쓰라고 분명히 적는다 (2026-12-07 원장님 지시).
 * 「배운 개념을 안 배웠다고 막지 않기」를 2026-12-08 에 더했다(중2-2 피타고라스 사고).
 * 중2-2 이하에서 이차방정식·근호(√)를 쓰지 않게 하는 절을 2026-12-09 에 더했다(중2-2 도형 사고).
 */
export function buildAiSystemPrompt(course: string, scope: CourseScope = courseScope(course)): string {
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

/**
 * 고른 과정이 중2-2 이하인가 — 제곱근·이차방정식은 중3-1 에서 배우므로 그 전에는 쓰지 않게 (2026-12-09 원장님 지시)
 * 모르는 과정은 courseScope 가 중1-1 범위로 두는 것과 같이 '이하'로 본다.
 */
export function isBelowQuadratic(course: string | null | undefined): boolean {
  const value = (course ?? '').trim()
  const index = COURSES.indexOf(value)
  return index < 0 || index <= COURSES.indexOf('중2-2')
}

/** AI 에 함께 보내는 학생 쪽 글 (과정 + 메모) */
export function buildAiUserText(course: string, memo: string | null | undefined): string {
  const lines = [`과정: ${course}`]
  const note = (memo ?? '').replace(/\s+/g, ' ').trim()
  if (note) lines.push(`학생 메모: ${note}`)
  lines.push('위 문제 사진을 보고 풀어 줘.')
  return lines.join('\n')
}

/** 한국 시간 오늘 0시 (ISO) — 지금으로부터 오늘 하루가 시작된 시각 */
export function kstTodayStartIso(now: number = Date.now()): string {
  const kst = new Date(now + 9 * 60 * 60 * 1000)
  const start = Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate()) - 9 * 60 * 60 * 1000
  return new Date(start).toISOString()
}

/**
 * 서버가 돌려주는 오류 코드 → 학생이 읽을 말.
 * 서버가 한국어 message 를 함께 보내면 그것을 그대로 쓴다.
 */
export function aiErrorMessage(code: string | null | undefined, message?: string | null, status?: number): string {
  if (message && message.trim()) return message.trim()
  const key = (code ?? '').trim()
  if (key === 'answered_by_teacher') return '선생님이 이미 답변을 달았어요. AI 풀이는 필요 없어요.'
  if (key === 'busy' || status === 409) return '지금 이 문제의 풀이를 만들고 있어요. 조금만 기다려 주세요.'
  if (key === 'daily_limit' || status === 429) {
    return '오늘은 AI 풀이를 충분히 받았어요. 내일 다시 물어보거나 선생님께 올려 주세요.'
  }
  if (key === 'photo_type' || status === 415 || status === 413) {
    return '이 사진은 AI가 읽을 수 없어요. 문제를 다시 찍어 올려 주세요.'
  }
  if (key === 'photo_missing') return '문제 사진을 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.'
  if (key === 'not_configured' || status === 503) return 'AI 기능을 아직 준비 중이에요. 조금 뒤에 다시 시도해 주세요.'
  if (key === 'question_not_found' || key === 'invalid_question' || status === 404) {
    return '질문을 찾지 못했어요. 새로고침한 뒤 다시 시도해 주세요.'
  }
  if (key === 'ai_auth') return 'AI 연결 설정에 문제가 있어요. 선생님께 알려 주세요.'
  if (key === 'ai_rate') return 'AI가 잠깐 붐비네요. 1분 뒤 다시 시도해 주세요.'
  if (key === 'ai_empty') return 'AI가 풀이를 쓰지 못했어요. 문제를 다시 찍어 올려 주세요.'
  return 'AI 풀이를 만들지 못했어요. 잠시 뒤 다시 시도해 주세요.'
}

/** 위첨자 글자 — AI 가 쓴 거듭제곱 기호를 위첨자로 바꿀 때 쓴다 */
const SUPERSCRIPT_DIGITS = ['⁰', '¹', '²', '³', '⁴', '⁵', '⁶', '⁷', '⁸', '⁹']

/** 숫자 글자를 위첨자로 바꾼다 (2 → ², 10 → ¹⁰, -3 → ⁻³) */
export function toSuperscript(digits: string): string {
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
 * 거듭제곱 기호(^)를 위첨자로 바꾼다 — AI 가 실수로 x^2, 3^4 를 써도 아이 화면에 ^ 가 보이지 않게
 * (2026-12-09 원장님: "^이게 제곱인지도 못알아보는경우가 많아").
 * 앞에 영문자·숫자·닫는 괄호(")"·"]"·"}")·한글이 올 때만 바꾼다 — 화살표처럼 다른 뜻으로 쓴 ^ 는 건드리지 않는다.
 * 예) x^2 → x², 2^10 → 2¹⁰, (x+1)^2 → (x+1)², 10^-3 → 10⁻³
 */
export function superscriptExponents(text: string): string {
  return text.replace(/([A-Za-z0-9)\]}가-힣])\^(-?\d+)/g, (_match, head: string, digits: string) => head + toSuperscript(digits))
}

/** 풀이 글 다듬기 — 앞뒤 공백 제거, 별표 마크다운 제거, ^ 를 위첨자로, 최대 길이 자르기 (저장 전) */
export function trimAiAnswer(answer: string | null | undefined, max = AI_ANSWER_MAX): string {
  const text = superscriptExponents(stripAiMarkdown((answer ?? '').replace(/\r\n/g, '\n'))).trim()
  return text.length > max ? text.slice(0, max) : text
}

/** AI 가 가끔 섞어 쓰는 별표 굵게(**)를 글자만 남긴다 (아이 화면에 별표가 보이지 않게) */
export function stripAiMarkdown(text: string): string {
  return text
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
}

/** AI 가 쓴 제목 줄 — 「제목: 닮음비」·「제목：닮음비」(전각 콜론) */
const AI_TITLE_LINE = /^제목\s*[:：]\s*(.*)$/

/**
 * AI 답변 첫 줄의 「제목: …」을 떼어 낸다 (2026-12-09 원장님: "ai가 답변달때 제목도 간단하게 달아주면 좋겠음").
 *
 *  · 첫 줄(앞의 빈 줄은 건너뛴다)이 제목 줄이면, 제목을 질문방 제목 규칙(공백 정리·40자)으로 다듬어 돌려주고
 *    본문에서는 그 줄과 뒤따르는 빈 줄을 뺀다.
 *  · 제목 줄이 없거나 제목이 비었으면 제목 없이 본문만 돌려준다 — 지금처럼 동작한다.
 *  · api/ask-ai.ts 가 같은 함수를 따로 갖고 있다(서버는 import 를 못 한다). 글자까지 같게 유지한다.
 */
export function splitAiTitleLine(answer: string | null | undefined): { title: string; body: string } {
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

/** 제목 다듬기 — 질문방 제목과 같은 규칙 + AI 가 붙인 따옴표·끝 문장부호만 뗀다 */
function cleanAiTitle(value: string | null | undefined): string {
  const text = normalizeRoomTitle(value)
    .replace(/^["'“”‘’`「『]+/, '')
    .replace(/["'“”‘’`」』]+$/, '')
    .replace(/[.?!,]+$/, '')
  return text.trim()
}
