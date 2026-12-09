/**
 * api/ask-ai.ts 의 「끊기면 이어 쓰기」·제목 추출·「선생님 답변 뒤 AI 차단」을 가짜 응답으로 확인하는 개발용 점검
 *   · 1차 응답을 stop_reason='max_tokens' 로 끊고, 2차 응답을 end_turn 으로 준다
 *   · 저장된 ai_answer 가 두 응답을 이어 붙인 글인지, 요청에 assistant prefill 이 실렸는지 본다
 *   · 두 번 다 끊기면 저장하지 않고 ai_truncated 오류인지 본다
 *   · answered_at 이 있는 질문은 409 answered_by_teacher 로 막고 저장 0건인지 (2026-12-09 원장님 지시)
 *   · 저장 직전에 선생님 답변이 끼어들어도 저장하지 않는지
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
  answered_at: null,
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

function installFetch({ rounds, question = QUESTION, rejectSave = false, answerDuring = false, grade = '' }) {
  let anthropicRound = 0
  let reads = 0
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url)
    calls.push({ url: u, body: init.body })
    if (u.includes('/rest/v1/study_questions') && (init.method ?? 'GET') === 'GET') {
      reads += 1
      /* answerDuring: 첫 읽기는 답변 전, 잠금을 못 잡은 뒤 다시 읽으면 선생님이 답한 것으로 */
      if (answerDuring && reads > 1) {
        return jsonResponse([{ ...question, answered_at: '2026-12-09T10:00:00.000Z' }])
      }
      return jsonResponse([question])
    }
    if (u.includes('/rest/v1/students')) return jsonResponse(grade ? [{ grade }] : [])
    if (u.includes('/rest/v1/study_questions') && init.method === 'PATCH') {
      const body = JSON.parse(init.body)
      if (body.ai_answer) {
        /* 저장 직전에 선생님이 답한 경우 — 조건부 저장이 0행으로 돌아온다 */
        if (rejectSave) return jsonResponse([])
        saved = body
        return jsonResponse([{ ...question, ...body }])
      }
      /* 잠금 잡기 — answerDuring: 잠금을 못 잡은 것으로 */
      if (answerDuring) return jsonResponse([])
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

async function run(rounds, label, questionPatch = {}, mockOptions = {}) {
  saved = null
  calls.length = 0
  const roundsSeen = installFetch({ rounds, question: { ...QUESTION, ...questionPatch }, ...mockOptions })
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

/* 5) 선생님이 이미 답변을 단 질문 — AI 를 부르지도, 저장하지도 않는다 (2026-12-09 원장님 지시) */
{
  const out = await run(
    [{ text: '제목: 닮음비\n\n1단계: 풀이', stopReason: 'end_turn' }],
    '답변 완료 질문 차단',
    { answered_at: '2026-12-09T09:30:00.000Z' },
  )
  expect('답변 완료: 상태 409', out.statusCode === 409, String(out.statusCode))
  expect(
    '답변 완료: 오류 코드 answered_by_teacher',
    out.payload?.ok === false && out.payload?.error === 'answered_by_teacher',
    JSON.stringify(out.payload),
  )
  expect(
    '답변 완료: 안내 문구',
    out.payload?.message === '선생님이 이미 답변을 달았어요. AI 풀이는 필요 없어요.',
    String(out.payload?.message),
  )
  expect('답변 완료: 저장 0건', out.saved === null)
  expect(
    '답변 완료: Claude 를 부르지 않는다',
    out.calls.filter((call) => call.url === 'https://api.anthropic.com/v1/messages').length === 0,
  )
  expect(
    '답변 완료: 잠금도 잡지 않는다',
    out.calls.filter((call) => call.url.includes('study_questions') && call.body && call.body.includes('ai_started_at')).length === 0,
  )
}

/* 6) 이미 받아 둔 AI 풀이가 있는 질문 — 답변이 있어도 캐시 응답은 그대로 (기존 12건 보존) */
{
  const out = await run(
    [{ text: '쓰지 않음', stopReason: 'end_turn' }],
    '답변 + AI 풀이 캐시',
    {
      answered_at: '2026-12-09T09:30:00.000Z',
      ai_answer: '1단계: 예전에 받은 풀이야.',
      ai_answered_at: '2026-12-08T10:00:00.000Z',
    },
  )
  expect('캐시: 상태 200', out.statusCode === 200, String(out.statusCode))
  expect('캐시: ok + cached', out.payload?.ok === true && out.payload?.cached === true, JSON.stringify(out.payload))
  expect('캐시: 저장된 풀이 그대로', out.payload?.answer === '1단계: 예전에 받은 풀이야.', String(out.payload?.answer))
  expect('캐시: 새로 저장하지 않는다', out.saved === null)
}

/* 7) 잠금을 잡는 사이 선생님이 답한 경우 — 409 answered_by_teacher */
{
  const out = await run(
    [{ text: '제목: 닮음비\n\n1단계: 풀이', stopReason: 'end_turn' }],
    '잠금 경합 중 답변',
    {},
    { answerDuring: true },
  )
  expect('잠금 경합: 상태 409', out.statusCode === 409, String(out.statusCode))
  expect(
    '잠금 경합: answered_by_teacher',
    out.payload?.error === 'answered_by_teacher',
    JSON.stringify(out.payload),
  )
  expect('잠금 경합: 저장 0건', out.saved === null)
  expect(
    '잠금 경합: Claude 를 부르지 않는다',
    out.calls.filter((call) => call.url === 'https://api.anthropic.com/v1/messages').length === 0,
  )
}

/* 8) 잠금 쿼리·저장 쿼리에 answered_at=is.null 이 들어가는지 */
{
  const out = await run([{ text: '제목: 닮음비\n\n1단계: 풀이\n답: 4\n스스로 확인: 2+2', stopReason: 'end_turn' }], '쿼리 조건')
  const claimCall = out.calls.find(
    (call) => call.url.includes('study_questions') && call.body && call.body.includes('ai_started_at') && !call.body.includes('ai_answer'),
  )
  const saveCall = out.calls.find(
    (call) => call.url.includes('study_questions') && call.body && call.body.includes('ai_answer'),
  )
  expect('쿼리: 잠금에 answered_at=is.null', String(claimCall?.url ?? '').includes('answered_at=is.null'), String(claimCall?.url ?? ''))
  expect('쿼리: 잠금에 ai_answer=is.null', String(claimCall?.url ?? '').includes('ai_answer=is.null'))
  expect('쿼리: 저장에 answered_at=is.null', String(saveCall?.url ?? '').includes('answered_at=is.null'), String(saveCall?.url ?? ''))
  expect('쿼리: 저장에 ai_answer=is.null', String(saveCall?.url ?? '').includes('ai_answer=is.null'))
  expect('쿼리: 정상 질문은 저장된다', out.payload?.ok === true && out.saved !== null, JSON.stringify(out.payload))
}

/* 9) 저장 직전에 선생님이 답한 경우 — 조건부 저장 0행이면 풀이를 버리고 잠금 해제 */
{
  const out = await run(
    [{ text: '제목: 닮음비\n\n1단계: 풀이\n답: 4\n스스로 확인: 2+2', stopReason: 'end_turn' }],
    '저장 직전 답변',
    {},
    { rejectSave: true },
  )
  expect('저장 거절: 상태 409', out.statusCode === 409, String(out.statusCode))
  expect('저장 거절: answered_by_teacher', out.payload?.error === 'answered_by_teacher', JSON.stringify(out.payload))
  expect('저장 거절: ai_answer 를 저장하지 않는다', out.saved === null)
  expect(
    '저장 거절: 잠금을 푼다',
    out.calls.some(
      (call) =>
        call.url.includes('study_questions') &&
        call.body &&
        call.body.includes('"ai_started_at":null') &&
        !call.body.includes('ai_answer'),
    ),
  )
  expect('저장 거절: 학생에게 선생님 답변 안내', String(out.payload?.message ?? '').includes('선생님이 이미 답변'), String(out.payload?.message))
}

/* 10) 과정을 고르지 않은 질문 — 학생 학년·학기 기본 과정으로 잠그고 저장한다 (2026-12-09) */
{
  const month = Number(new Date(Date.now() + 9 * 3600_000).toISOString().slice(5, 7))
  const semester = month >= 3 && month <= 8 ? 1 : 2
  const expected = `초1-${semester}`
  const out = await run(
    [{ text: '1단계: 4 + 3 = 7\n답: 7\n스스로 확인: 7 - 3 = 4', stopReason: 'end_turn' }],
    '과정 미선택',
    { curriculum: null },
    { grade: '초1' },
  )
  const claimCall = out.calls.find(
    (call) => call.url.includes('study_questions') && call.body && call.body.includes('ai_started_at') && !call.body.includes('ai_answer'),
  )
  expect('미선택: 학생 학년을 읽는다', out.calls.some((call) => call.url.includes('/rest/v1/students')), '')
  expect(
    `미선택: 학년 기본 과정(${expected})으로 잠근다`,
    String(claimCall?.body ?? '').includes(`"curriculum":"${expected}"`),
    String(claimCall?.body ?? '').slice(0, 90),
  )
  expect('미선택: 저장에도 같은 과정', out.saved?.curriculum === expected, String(out.saved?.curriculum))
  expect('미선택: 초1-1 로 잡히지 않는다', out.saved?.curriculum !== '초1-1' || expected === '초1-1')
}

console.log(results.every(Boolean) ? 'ALL ASK-AI LOGIC CHECKS PASSED' : `${results.filter((ok) => !ok).length} FAILED`)
if (!results.every(Boolean)) process.exitCode = 1