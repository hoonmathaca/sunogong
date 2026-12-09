/**
 * 중2-2 이하 「이차방정식·근호(√) 금지」 실서비스 확인 (2026-12-09, 개발용)
 *   node tools/check-ai-no-quadratic-live.mjs [url] [sourceQuestionId]
 *
 * 원장님이 지적한 그 문제(지빈이 · 12/9 21:42 · 중2-2 접은 도형)의 **사진을 그대로 복사**해
 * 검증용 학생·질문을 만들고 실서비스 `POST /api/ask-ai` 를 부른다. 확인하는 것:
 *   · 풀이에 √(근호)가 없다
 *   · x²이 들어간 이차방정식(x² … = 0)을 세워 풀지 않는다
 *   · y² = 18 을 3√2 로 바꾸지 않고 y² 그대로 쓴다
 *   · 답이 「AI = 2 cm」로 나온다 · 「스스로 확인:」까지 있다 · 500자 안쪽
 * 검증용 학생·질문은 끝나고 모두 지운다(원래 질문·사진은 건드리지 않는다).
 *
 * 실서비스(Claude Haiku 5.5)를 부르므로 과금된다.
 */
import { readFileSync } from 'node:fs'

const base = (process.argv[2] ?? 'https://sunogong.vercel.app').replace(/\/$/, '')
const sourceId = (process.argv[3] ?? 'c2eeb158-8465-46cf-b86e-5aa45b12e581').trim()
const env = Object.fromEntries(
  readFileSync(new URL('../.env.local', import.meta.url), 'utf8')
    .split('\n')
    .map((line) => line.match(/^([A-Z0-9_]+)=(.*)$/))
    .filter(Boolean)
    .map((match) => [match[1], match[2].trim()]),
)
const url = env.VITE_SUPABASE_URL
const key = env.VITE_SUPABASE_ANON_KEY
const auth = { apikey: key, authorization: `Bearer ${key}` }

const rest = async (path, init = {}) => {
  const res = await fetch(`${url}/rest/v1/${path}`, {
    ...init,
    headers: { ...auth, 'content-type': 'application/json', prefer: 'return=representation', ...(init.headers ?? {}) },
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`${res.status} ${path} ${text}`)
  return text ? JSON.parse(text) : null
}

const results = []
const expect = (name, ok, detail = '') => {
  results.push(ok)
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`)
}

const created = { students: [], questions: [] }
try {
  const [source] = await rest(
    `study_questions?id=eq.${encodeURIComponent(sourceId)}&select=id,image_path,curriculum&limit=1`,
  )
  if (!source) throw new Error(`원래 질문을 찾지 못했습니다: ${sourceId}`)
  console.log(`원래 질문 ${source.id} (${source.curriculum}) 사진 ${source.image_path}`)

  const code = String(Math.floor(1000 + Math.random() * 8999))
  const [student] = await rest('students', {
    method: 'POST',
    body: JSON.stringify({ name: 'zzAI근호검증', code, grade: '중2' }),
  })
  created.students.push(student.id)

  const [question] = await rest('study_questions', {
    method: 'POST',
    body: JSON.stringify({
      student_id: student.id,
      image_path: source.image_path,
      curriculum: '중2-2',
      memo: null,
    }),
  })
  created.questions.push(question.id)

  const startedAt = Date.now()
  const res = await fetch(`${base}/api/ask-ai`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ questionId: question.id }),
  })
  const payload = await res.json()
  const seconds = ((Date.now() - startedAt) / 1000).toFixed(1)
  expect('응답 성공', res.status === 200 && payload.ok === true, `${res.status} ${JSON.stringify(payload.error ?? '')}`)
  const answer = String(payload.answer ?? '')
  console.log(`--- ${answer.length}자 · ${seconds}초 ---\n${answer}\n---`)

  expect('√(근호)가 없다', !answer.includes('√'), (answer.match(/.{0,12}√.{0,12}/) ?? [''])[0])
  expect('x² 이차방정식(= 0)을 풀지 않는다', !/x²\s*[+−-]/.test(answer) && !/=\s*0(이야|야|$)/m.test(answer))
  expect('y = 3√2 로 바꾸지 않는다', !/y\s*=\s*3√2/.test(answer))
  expect('y² = 18 은 그대로 쓴다', answer.includes('18'), '')
  expect('답: AI = 2 cm', /답:\s*AI\s*=\s*2\s*cm/.test(answer))
  expect('스스로 확인까지 있다', answer.includes('스스로 확인:'))
  expect('500자 안쪽', answer.length <= 500, `${answer.length}자`)
  expect('반말이다(존댓말 없음)', !/(습니다|해요|입니다|세요)/.test(answer))
} finally {
  for (const id of created.questions) await rest(`study_questions?id=eq.${id}`, { method: 'DELETE' }).catch(() => {})
  for (const id of created.students) await rest(`students?id=eq.${id}`, { method: 'DELETE' }).catch(() => {})
  console.log('검증용 학생·질문을 지웠습니다.')
}

console.log(results.every(Boolean) ? 'ALL LIVE NO-QUADRATIC CHECKS PASSED' : `${results.filter((ok) => !ok).length} FAILED`)
if (!results.every(Boolean)) process.exitCode = 1
