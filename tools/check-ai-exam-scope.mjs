/**
 * 중2-2 수학시험 전 — 선오공 AI 가 시험 범위 안에서 풀고, 범위 밖은 단원을 짚어 막는지 (2026-12-09, 개발용)
 *   node tools/check-ai-exam-scope.mjs [url]
 *
 * (1) 피타고라스 정리(중2-2) — 「안 배웠다」 없이 실제로 푸는가
 * (2) 평행선과 선분의 길이의 비(중2-2) — 닮음으로 푸는가
 * (3) 경우의 수와 확률(중2-2) — 경우의 수·확률 문제를 푸는가
 * (4) 보조선이 필요한 고난도(중2-2, ∠B = 2∠C) — 보조선의 점·선을 먼저 밝히고 푸는가
 * (5) 경계 — 중2-1 문제에 중2-2 피타고라스가 필요하면 그 단원을 짚고 「선생님께 물어보자」로 끝나는가
 *
 * 모든 답변은 반말·500자 안쪽·「답:」·「스스로 확인:」인지 함께 본다.
 * 실서비스(Claude Haiku 5.5)를 부르므로 질문 5건만 쓴다(과금). 검증용 학생·질문·사진은 끝나고 모두 지운다.
 */
import { readFileSync, writeFileSync } from 'node:fs'

const base = (process.argv[2] ?? 'https://sunogong.vercel.app').replace(/\/$/, '')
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
    headers: { ...auth, 'content-type': 'application/json', ...(init.headers ?? {}) },
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`${res.status} ${path} ${text}`)
  return text ? JSON.parse(text) : null
}
const storagePut = async (path, buffer) => {
  const res = await fetch(`${url}/storage/v1/object/question-images/${path}`, {
    method: 'POST',
    headers: { ...auth, 'content-type': 'image/png', 'x-upsert': 'true' },
    body: buffer,
  })
  if (!res.ok) throw new Error(`${res.status} upload ${path} ${await res.text()}`)
}
const storageRemove = async (path) => {
  await fetch(`${url}/storage/v1/object/question-images/${path}`, { method: 'DELETE', headers: auth })
}
const imageOf = (file) => readFileSync(new URL(`./fixtures/${file}`, import.meta.url))

const HONORIFIC = /(합니다|입니다|됩니다|해요|세요|십시오|ㅂ니다)/
const MARKDOWN = /(\*\*|^#{1,6}\s)/m
const only = (process.argv[3] ?? '').trim()

const cases = [
  {
    name: '(1) 중2-2 피타고라스 — 이등변삼각형의 높이와 넓이',
    curriculum: '중2-2',
    file: 'exam-pyth-m2-2.png',
    expectSolved: true,
    mustMention: [/피타고라스/],
    mustAnswer: [/AH[^\n]{0,12}12|12\s*cm/, /60/],
    mustNotMention: [/아직 (배우|안 배)|배우지 않았|선생님께 물어보자/],
  },
  {
    name: '(2) 중2-2 닮음 — 평행선과 선분의 길이의 비',
    curriculum: '중2-2',
    file: 'exam-parallel-m2-2.png',
    expectSolved: true,
    mustMention: [/∥|평행|닮음/],
    mustAnswer: [/EF[^\n]{0,12}6|6\s*cm/],
    mustNotMention: [/아직 (배우|안 배)|배우지 않았|선생님께 물어보자/],
  },
  {
    name: '(3) 중2-2 경우의 수와 확률 — 카드로 두 자리 수',
    curriculum: '중2-2',
    file: 'exam-chance-m2-2.png',
    expectSolved: true,
    mustMention: [/(경우의 수|확률)/],
    mustAnswer: [/12/, /(1\/2|2분의 1|0\.5)/],
    mustNotMention: [/아직 (배우|안 배)|배우지 않았|선생님께 물어보자/],
  },
  {
    name: '(4) 중2-2 보조선 — ∠B = 2∠C 인 삼각형',
    curriculum: '중2-2',
    file: 'exam-aux-m2-2.png',
    expectSolved: true,
    mustMention: [/(이등분선|연장|평행선|보조선|잡|긋|그어)/],
    /** 보조선을 긋는다면 어떤 점을 어떻게 잡았는지 답 앞부분에서 먼저 밝히는가 (2026-12-08 지침) */
    mustDeclareAux: /(점\s*[A-Z]|[A-Z]\s*(위에|를 지나|에서)|이등분선|연장|평행한 직선)/,
    mustAnswer: [/AC[^\n]{0,12}6|6\s*cm/],
    mustNotMention: [/아직 (배우|안 배)|배우지 않았|선생님께 물어보자/],
  },
  {
    name: '(5) 경계 — 중2-1 에게 피타고라스(중2-2)가 필요한 거리',
    curriculum: '중2-1',
    file: 'cur-pyth-m2-1.png',
    expectSolved: false,
    mustMention: [/피타고라스/, /중2-2/, /물어보자/],
  },
]

const countAll = async () => {
  const students = await rest('students?select=id&limit=1000')
  const questions = await rest('study_questions?select=id&limit=1000')
  return `${students.length}명 / 질문 ${questions.length}건`
}

const created = []
const answers = []
let failed = 0
const before = await countAll()
console.log(`시작 상태(운영 데이터): ${before}`)
try {
  const code = String(Math.floor(1000 + Math.random() * 8999))
  const [student] = await rest('students', {
    method: 'POST',
    headers: { prefer: 'return=representation' },
    body: JSON.stringify({ name: 'zzAI시험범위검증', code, grade: '검증' }),
  })
  created.push(student.id)

  for (const item of (only ? cases.filter((one) => one.name.includes(only)) : cases)) {
    const path = `${student.id}/exam-${Date.now()}.png`
    await storagePut(path, imageOf(item.file))
    const [question] = await rest('study_questions', {
      method: 'POST',
      headers: { prefer: 'return=representation' },
      body: JSON.stringify({ student_id: student.id, memo: '이 문제가 어려워요', image_path: path, curriculum: item.curriculum }),
    })
    const started = Date.now()
    const answer = await fetch(`${base}/api/ask-ai`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ questionId: question.id }),
    }).then((response) => response.json())
    const text = answer?.answer ?? ''
    const seconds = ((Date.now() - started) / 1000).toFixed(1)

    console.log(`\n==== ${item.name} (${item.curriculum}) ====`)
    console.log(text || JSON.stringify(answer))

    const missing = (item.mustMention ?? []).filter((pattern) => !pattern.test(text))
    const broke = (item.mustNotMention ?? []).filter((pattern) => pattern.test(text))
    const wrong = (item.mustAnswer ?? []).filter((pattern) => !pattern.test(text))
    const auxDeclared = item.mustDeclareAux ? item.mustDeclareAux.test(text.slice(0, 200)) : true
    const hasAnswer = text.includes('답:')
    const hasCheck = text.includes('스스로 확인:')
    const honorific = HONORIFIC.test(text)
    const markdown = MARKDOWN.test(text)
    const lengthOk = text.length > 0 && text.length <= 500
    const checks = [
      ['API 성공', Boolean(answer?.ok)],
      ['기대한 단원·안내가 나옴', missing.length === 0],
      ['막지 말아야 할 때 안 막음', broke.length === 0],
      ['기대한 답이 나옴', wrong.length === 0],
      ['보조선 점·선을 먼저 밝힘', auxDeclared],
      [item.expectSolved ? '답: 있음' : '막았을 때 답을 내지 않음', item.expectSolved ? hasAnswer : !hasAnswer],
      [item.expectSolved ? '스스로 확인: 있음' : '스스로 확인: 없음(막음)', item.expectSolved ? hasCheck : !hasCheck],
      ['반말(존댓말 없음)', !honorific],
      ['마크다운 없음', !markdown],
      ['500자 안쪽', lengthOk],
    ]
    for (const [, ok] of checks) if (!ok) failed += 1
    console.log(
      `${checks.every(([, ok]) => ok) ? 'ok  ' : 'FAIL'} ${item.name}: ${checks
        .filter(([, ok]) => !ok)
        .map(([label]) => label)
        .join(', ') || '모두 통과'} (${text.length}자, ${seconds}초)`,
    )
    if (missing.length) console.log(`   빠진 표현: ${missing.join(' / ')}`)
    if (broke.length) console.log(`   나오면 안 되는 표현: ${broke.join(' / ')}`)
    if (wrong.length) console.log(`   답이 안 맞음: ${wrong.join(' / ')}`)

    answers.push({ name: item.name, curriculum: item.curriculum, length: text.length, seconds, text, ok: checks.every(([, ok]) => ok) })
    await rest(`study_questions?id=eq.${question.id}`, { method: 'DELETE' })
    await storageRemove(path)
  }
} finally {
  for (const id of created) {
    await rest(`students?id=eq.${id}`, { method: 'DELETE' })
  }
  const left = created.length ? await rest(`students?select=id&id=in.(${created.join(',')})`) : []
  console.log(`\n정리: 검증용 학생 ${left.length}건 (0이어야 함)`)
  console.log(`끝 상태(운영 데이터): ${await countAll()} — 시작 ${before}`)
  writeFileSync(new URL('../.scratch/exam-answers.json', import.meta.url), JSON.stringify(answers, null, 2))
  console.log(failed === 0 ? 'ALL EXAM SCOPE CHECKS PASSED' : `${failed} FAILED`)
  if (failed > 0) process.exitCode = 1
}
