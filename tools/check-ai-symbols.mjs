/**
 * api/ask-ai.ts 의 「팩토리얼·^ 금지」를 가짜 응답으로 확인하는 개발용 점검 (2026-12-09)
 *   · 보내는 풀이 지침(system)에 팩토리얼 금지·거듭제곱 ^ 금지·위첨자 지침이 들어 있는지
 *   · AI 가 실수로 x^2, 3^4, (x+1)^2, 2^10, 10^-3 을 써도 저장되는 ai_answer 가 위첨자(x², 3⁴ …)인지
 *   · 화살표처럼 다른 뜻으로 쓴 ^ 는 건드리지 않는지
 *
 * 실행 (앞에 `export PATH=/workspace/work/.tools/node-v20.18.0-linux-x64/bin:$PATH`):
 *   npx vite build --ssr api/ask-ai.ts --outDir .tmp/api && node tools/check-ai-symbols.mjs
 */
import handler from '../.tmp/api/ask-ai.js'

process.env.VITE_SUPABASE_URL = 'https://test.supabase.co'
process.env.VITE_SUPABASE_ANON_KEY = 'test-key'
process.env.ANTHROPIC_API_KEY = 'test-anthropic'

const QUESTION = {
  id: '11111111-2222-3333-4444-555555555555',
  student_id: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
  memo: '거듭제곱 문제',
  image_path: 'student/1.jpg',
  curriculum: '중3-1',
  ai_answer: null,
  ai_answered_at: null,
  ai_started_at: null,
}

const calls = []
let saved = null

const jsonResponse = (body, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  text: async () => JSON.stringify(body),
  json: async () => body,
  arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer,
})

globalThis.fetch = async (url, init = {}) => {
  const u = String(url)
  calls.push({ url: u, body: init.body })
  if (u.includes('/rest/v1/study_questions') && (init.method ?? 'GET') === 'GET') return jsonResponse([QUESTION])
  if (u.includes('/rest/v1/students')) return jsonResponse([])
  if (u.includes('/rest/v1/study_questions') && init.method === 'PATCH') {
    const body = JSON.parse(init.body)
    if (body.ai_answer) saved = body
    return jsonResponse([{ ...QUESTION, ...body }])
  }
  if (u.includes('/storage/v1/object/sign/')) return jsonResponse({ signedURL: '/object/sign/x?token=1' })
  if (u.includes('/storage/v1/object/sign') || u.includes('/storage/v1/object/')) return jsonResponse({})
  if (u.startsWith('https://test.supabase.co/storage/v1/')) return jsonResponse({})
  if (u === 'https://api.anthropic.com/v1/messages') {
    return jsonResponse({
      content: [
        {
          type: 'text',
          text:
            '1단계: (x+1)^2을 펼치면 x^2 + 2x + 1이야. 3^4 = 81, 2^10 = 1024야.\n' +
            '2단계: 10^-3 = 0.001이야. 가위바위보 6번은 (1/3)^6 = 1/3^6이야. 화살표 ^ 표시는 그대로 둬.\n' +
            '답: x^2 + 2x + 1\n스스로 확인: 3^4를 곱셈으로 풀어 봐.',
        },
      ],
      stop_reason: 'end_turn',
    })
  }
  throw new Error(`unexpected fetch ${u}`)
}

const results = []
const expect = (name, ok, detail = '') => {
  results.push(ok)
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`)
}

let statusCode = 0
let payload = null
const res = {
  status(code) {
    statusCode = code
    return this
  },
  json(body) {
    payload = body
  },
}
await handler({ method: 'POST', headers: {}, body: { questionId: QUESTION.id } }, res)

const anthropicBody = JSON.parse(calls.find((call) => call.url === 'https://api.anthropic.com/v1/messages').body)
const system = String(anthropicBody.system ?? '')
const answer = String(saved?.ai_answer ?? '')

expect('응답 성공', statusCode === 200 && payload?.ok === true, JSON.stringify(payload?.error))
expect('지침에 팩토리얼 금지', system.includes('팩토리얼 기호(!)는 쓰지 않는다'))
expect('지침에 확률과 통계 밖 팩토리얼 절대 금지', system.includes('「확률과 통계」 과정이 아니면 절대 쓰지 마'))
expect('지침에 ^ 금지', system.includes('거듭제곱에 ^ 기호(3^2, x^2, (1/3)^6)를 쓰지 않는다'))
expect('지침에 초·중등 ^ 절대 금지', system.includes('초등·중등 과정에서는 ^ 기호를 절대 쓰지 않는다'))
expect('지침에 위첨자 글자', system.includes('⁰¹²³⁴⁵⁶⁷⁸⁹'))
/* 2026-12-09 원장님 지시 — 「소수」는 문맥을 보고 스스로 판단해 바로 풀기 */
expect('지침에 소수 절', system.includes('[용어 — 소수]'))
expect('지침에 소수 뜻은 스스로 판단', system.includes('문제에 「소수」가 나오면 그 뜻을 스스로 판단해서 풀어라'))
expect('지침에 소수 뜻 확인으로 미루지 않기', system.includes('「소수의 뜻 확인이 필요해」처럼 풀이를 미루거나 답을 비우지 말고'))
expect('지침에 경우의 수·확률은 prime number', system.includes('1보다 크고 약수가 1과 자기 자신뿐인 수: 2, 3, 5, 7, 11, …'))
expect('지침에 소수점 문맥은 decimal', system.includes('0.xy 같은 소수(decimal — 예: 0.5, 2.7)'))
expect('지침이 소수를 무조건 prime으로 단정하지 않다', !system.includes('무조건 prime'))
/* 2026-12-09 원장님 정석 풀이 사진 — 같은 것이 있는 순열도 중등 식으로 풀어 쓰기 */
expect('지침에 같은 것이 있는 순열 풀이 예시', system.includes('6!/(2!·2!·2!) 대신 (6×5)/(2×1) × (4×3)/(2×1) = 90'))
expect('지침에 3개·3개 예시', system.includes('6!/(3!·3!) 대신 (6×5×4)/(3×2×1) = 20'))
expect('지침에 (1/3)⁶ 예시', system.includes('(1/3)^6)를 쓰지 않는다') && system.includes('확률의 분모도 3⁶처럼 쓴다'))
expect('저장된 풀이에 ^숫자 가 없다', !/\^\s*-?\d/.test(answer), answer.slice(0, 60))
expect('화살표처럼 쓴 ^ 는 그대로', answer.includes('화살표 ^ 표시'))
expect('x^2 → x²', answer.includes('x²'))
expect('(x+1)^2 → (x+1)²', answer.includes('(x+1)²'))
expect('3^4 → 3⁴', answer.includes('3⁴'))
expect('2^10 → 2¹⁰', answer.includes('2¹⁰'))
expect('(1/3)^6 → (1/3)⁶', answer.includes('(1/3)⁶'))
expect('1/3^6 → 1/3⁶', answer.includes('1/3⁶'))
expect('10^-3 → 10⁻³', answer.includes('10⁻³'))
expect('숫자로 푼 값은 그대로(81·1024·0.001)', answer.includes('81') && answer.includes('1024') && answer.includes('0.001'))
expect('학생에게 돌려준 글도 같다', payload?.answer === saved?.ai_answer)
expect('답·스스로 확인까지 남아 있다', answer.includes('답: x² + 2x + 1') && answer.includes('스스로 확인:'))

console.log(results.every(Boolean) ? 'ALL AI SYMBOL CHECKS PASSED' : `${results.filter((ok) => !ok).length} FAILED`)
if (!results.every(Boolean)) process.exitCode = 1
