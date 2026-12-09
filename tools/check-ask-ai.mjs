/**
 * api/ask-ai.ts 의 「끊기면 이어 쓰기」를 가짜 응답으로 확인하는 개발용 점검 (2026-12-07)
 *   · 1차 응답을 stop_reason='max_tokens' 로 끊고, 2차 응답을 end_turn 으로 준다
 *   · 저장된 ai_answer 가 두 응답을 이어 붙인 글인지, 요청에 assistant prefill 이 실렸는지 본다
 *   · 두 번 다 끊기면 저장하지 않고 ai_truncated 오류인지 본다
 */
import handler from '../.tmp/api/ask-ai.js'

process.env.VITE_SUPABASE_URL = 'https://test.supabase.co'
process.env.VITE_SUPABASE_ANON_KEY = 'test-key'
process.env.ANTHROPIC_API_KEY = 'test-anthropic'

const QUESTION = {
  id: '11111111-2222-3333-4444-555555555555',
  student_id: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
  memo: '사다리꼴',
  image_path: 'student/1.jpg',
  curriculum: '중2-2',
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

function installFetch({ rounds, question = QUESTION }) {
  let anthropicRound = 0
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url)
    calls.push({ url: u, body: init.body })
    if (u.includes('/rest/v1/study_questions') && (init.method ?? 'GET') === 'GET') return jsonResponse([question])
    if (u.includes('/rest/v1/students')) return jsonResponse([])
    if (u.includes('/rest/v1/study_questions') && init.method === 'PATCH') {
      const body = JSON.parse(init.body)
      if (body.ai_answer) saved = body
      return jsonResponse([{ ...question, ...body }])
    }
    if (u.includes('/storage/v1/object/sign/')) return jsonResponse({ signedURL: '/object/sign/x?token=1' })
    if (u.includes('/storage/v1/object/sign') || u.includes('/storage/v1/object/')) return jsonResponse({})
    if (u.startsWith('https://test.supabase.co/storage/v1/')) return jsonResponse({})
    if (u === 'https://api.anthropic.com/v1/messages') {
      const body = JSON.parse(init.body)
      const answer = rounds[Math.min(anthropicRound, rounds.length - 1)]
      anthropicRound += 1
      return jsonResponse({
        content: [{ type: 'text', text: answer.text }],
        stop_reason: answer.stopReason,
      })
    }
    throw new Error(`unexpected fetch ${u}`)
  }
  return () => anthropicRound
}

async function run(rounds, label, questionPatch = {}) {
  saved = null
  calls.length = 0
  const roundsSeen = installFetch({ rounds, question: { ...QUESTION, ...questionPatch } })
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
  return { statusCode, payload, saved, calls, roundsSeen, label }
}

const results = []
const expect = (name, ok, detail = '') => {
  results.push(ok)
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`)
}

/* 1) 한 번 끊기고 이어서 끝난 경우 */
{
  const out = await run(
    [
      { text: '1단계: 대각선 AC를 긋고, AC와 EF가 만나는 점을 G라고 합', stopReason: 'max_tokens' },
      { text: '니다. 2단계: EG = 2cm, GF = 2cm 이므로 답: 4cm. 스스로 확인: 두 비율로 검산합니다.', stopReason: 'end_turn' },
    ],
    '이어쓰기',
  )
  const anthropicCalls = out.calls.filter((call) => call.url === 'https://api.anthropic.com/v1/messages')
  expect('1차 응답은 max_tokens', anthropicCalls.length === 2, `${anthropicCalls.length}회 호출`)
  const second = JSON.parse(anthropicCalls[1].body)
  expect('2차 호출에 assistant prefill 이 있다', second.messages.length === 2 && second.messages[1].role === 'assistant')
  expect(
    '2차 prefill 은 1차 글이 그대로',
    second.messages[1].content === '1단계: 대각선 AC를 긋고, AC와 EF가 만나는 점을 G라고 합',
    String(second.messages[1].content).slice(0, 30),
  )
  expect('max_tokens 는 8,192', second.max_tokens === 8192, String(second.max_tokens))
  expect('응답 성공', out.payload?.ok === true, JSON.stringify(out.payload?.error))
  expect(
    '이어 붙인 글이 저장된다',
    out.saved?.ai_answer === '1단계: 대각선 AC를 긋고, AC와 EF가 만나는 점을 G라고 합' + '니다. 2단계: EG = 2cm, GF = 2cm 이므로 답: 4cm. 스스로 확인: 두 비율로 검산합니다.',
    (out.saved?.ai_answer ?? '').slice(0, 20),
  )
  expect('저장된 글에 답·확인까지', (out.saved?.ai_answer ?? '').includes('스스로 확인'))
  expect('학생에게 돌려준 글도 같다', out.payload?.answer === out.saved?.ai_answer)
}

/* 2) 두 번 다 끊긴 경우 — 저장하지 않고 오류 */
{
  const out = await run(
    [
      { text: '1단계: 대각선을 긋습니다. 계속', stopReason: 'max_tokens' },
      { text: ' 이어서 쓰지만 또', stopReason: 'max_tokens' },
    ],
    '두 번 끊김',
  )
  expect('두 번 끊기면 저장하지 않는다', out.saved === null)
  expect('오류 코드 ai_truncated', out.payload?.ok === false && out.payload?.error === 'ai_truncated', JSON.stringify(out.payload))
  expect('잠금을 푼다(PATCH ai_started_at null)', out.calls.some((call) => call.url.includes('study_questions') && call.body && call.body.includes('"ai_started_at":null')))
  expect('학생에게 다시 시도 안내', String(out.payload?.message ?? '').includes('다시 시도'))
}

/* 3) 첫 줄 제목 — 본문에서 떼고 질문방 제목(room_title)으로 저장, 공개는 건드리지 않는다 (2026-12-09) */
{
  const out = await run(
    [
      {
        text: '제목: 닮음비\n\n1단계: AC와 DF가 평행하니까 닮은 삼각형이야.\n답: 4 cm\n스스로 확인: 6:8 = 3:4야.',
        stopReason: 'end_turn',
      },
    ],
    '제목 추출',
  )
  expect('제목: 응답 성공', out.payload?.ok === true, JSON.stringify(out.payload?.error))
  expect('제목: 돌려준 글에 제목 줄이 없다', !String(out.payload?.answer ?? '').includes('제목:'), String(out.payload?.answer ?? '').slice(0, 20))
  expect('제목: 돌려준 글이 본문부터', String(out.payload?.answer ?? '').startsWith('1단계:'), String(out.payload?.answer ?? '').slice(0, 20))
  expect('제목: 응답에 roomTitle', out.payload?.roomTitle === '닮음비', String(out.payload?.roomTitle))
  expect('제목: 저장한 글에도 제목 줄이 없다', !String(out.saved?.ai_answer ?? '').includes('제목:'), String(out.saved?.ai_answer ?? '').slice(0, 20))
  expect('제목: room_title 로 저장', out.saved?.room_title === '닮음비', String(out.saved?.room_title))
  expect('제목: room_published 는 보내지 않는다', !Object.prototype.hasOwnProperty.call(out.saved ?? {}, 'room_published'))
  expect('제목: 답·확인까지 남는다', String(out.saved?.ai_answer ?? '').includes('답: 4 cm') && String(out.saved?.ai_answer ?? '').includes('스스로 확인'))
}

/* 4) 이미 질문방 제목이 있는 질문 — AI 는 덮어쓰지 않는다 */
{
  const out = await run(
    [{ text: '제목: 피타고라스 정리\n\n1단계: 3² + 4² = 5²\n답: 5\n스스로 확인: 9 + 16 = 25', stopReason: 'end_turn' }],
    '기존 제목 유지',
    { room_title: '선생님이 쓴 제목' },
  )
  expect('기존 제목: 응답 성공', out.payload?.ok === true, JSON.stringify(out.payload?.error))
  expect('기존 제목: room_title 을 보내지 않는다', !Object.prototype.hasOwnProperty.call(out.saved ?? {}, 'room_title'))
  expect('기존 제목: 응답에 roomTitle 이 없다', out.payload?.roomTitle === undefined, String(out.payload?.roomTitle))
  expect('기존 제목: 본문은 제목 줄 없이 저장', out.saved?.ai_answer?.startsWith('1단계:'), String(out.saved?.ai_answer ?? '').slice(0, 20))
}

console.log(results.every(Boolean) ? 'ALL ASK-AI LOGIC CHECKS PASSED' : `${results.filter((ok) => !ok).length} FAILED`)
if (!results.every(Boolean)) process.exitCode = 1
