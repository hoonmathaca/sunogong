/**
 * 도형 문제 보조선 지침 확인 (2026-12-08, 개발용)
 *   node tools/check-ai-auxiliary.mjs [url]
 *
 * (A) 중2-2 정사각형 + 각의 이등분선 문제 — **AQ 연장 → 점 S → △ABS ∽ △QCS** 보조선 정석으로 푸는가.
 *     문제 사진은 실제 질문 `5b3147da-7a8e-47e6-9e00-2fa8fb38c10f` 의 사진을 그대로 복사해 쓴다.
 * (B) 회귀 — 중2-1 은 여전히 「중2-2 피타고라스 정리」로, 중1-2 는 「중2-2 도형의 닮음」으로 막는가.
 * (C) 답변은 반말·500자 안쪽·「답:」·「스스로 확인:」인가.
 *
 * 실서비스(Claude Haiku 5.5)를 부르므로 과금된다. 검증용 학생·질문·사진은 끝나고 모두 지운다.
 */
process.env.LD_LIBRARY_PATH = ['/workspace/work/.tools/chromelibs', process.env.LD_LIBRARY_PATH].filter(Boolean).join(':')

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'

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
const storageGet = async (path) => {
  const res = await fetch(`${url}/storage/v1/object/question-images/${path}`, { headers: auth })
  if (!res.ok) throw new Error(`${res.status} storage ${path}`)
  return Buffer.from(await res.arrayBuffer())
}
const storagePut = async (path, buffer, contentType) => {
  const res = await fetch(`${url}/storage/v1/object/question-images/${path}`, {
    method: 'POST',
    headers: { ...auth, 'content-type': contentType, 'x-upsert': 'true' },
    body: buffer,
  })
  if (!res.ok) throw new Error(`${res.status} upload ${path} ${await res.text()}`)
}
const storageRemove = async (path) => {
  await fetch(`${url}/storage/v1/object/question-images/${path}`, { method: 'DELETE', headers: auth })
}
const fixture = (file) => readFileSync(new URL(`./fixtures/${file}`, import.meta.url))

const SOURCE_QUESTION = '5b3147da-7a8e-47e6-9e00-2fa8fb38c10f'
const HONORIFIC = /(합니다|입니다|됩니다|해요|세요|십시오|ㅂ니다)/
const MARKDOWN = /(\*\*|^#{1,6}\s)/m

const countAll = async () => {
  const students = await rest('students?select=id&limit=1000')
  const questions = await rest('study_questions?select=id&limit=1000')
  return `${students.length}명 / 질문 ${questions.length}건`
}

const allCases = [
  {
    name: '(A) 중2-2 — 정사각형 각의 이등분선 (보조선 정석)',
    curriculum: '중2-2',
    fromQuestion: SOURCE_QUESTION,
    expectSolved: true,
    mustMention: [/AQ/, /(연장|긋|잡)/, /닮음/, /답: *7l *= *6/],
    niceToMention: [/S/, /(이등변|엇각|평행)/],
    mustNotMention: [/아직 (배우|안 배)|배우지 않았|선생님께 물어보자/],
  },
  {
    name: '(A2) 중2-2 — 같은 문제 다시 (흐름이 매번 같은가)',
    curriculum: '중2-2',
    fromQuestion: SOURCE_QUESTION,
    expectSolved: true,
    mustMention: [/AQ/, /닮음/, /답: *7l *= *6/],
    mustNotMention: [/아직 (배우|안 배)|배우지 않았|선생님께 물어보자/],
  },
  {
    name: '(B) 중2-1 — 피타고라스(중2-2)가 필요한 좌표 거리',
    curriculum: '중2-1',
    file: 'cur-pyth-m2-1.png',
    expectSolved: false,
    mustMention: [/피타고라스/, /중2-2/, /물어보자/],
  },
  {
    name: '(B) 중1-2 — 닮음(중2-2)이 필요한 평행선 비',
    curriculum: '중1-2',
    file: 'cur-similar-m1-2.png',
    expectSolved: false,
    mustMention: [/닮음/, /중2-2/, /물어보자/],
  },
]

const only = (process.argv[3] ?? '').trim()
const cases = only ? allCases.filter((item) => item.name.includes(only)) : allCases

const created = []
const answers = []
let failed = 0
const before = await countAll()
console.log(`시작 상태(운영 데이터): ${before}`)
try {
  const code = String(Math.floor(1000 + Math.random() * 8999))
  const student = (
    await rest('students?select=id', {
      method: 'POST',
      headers: { prefer: 'return=representation' },
      body: JSON.stringify({ name: 'zzAI보조선검증', code, grade: '검증' }),
    })
  )[0]
  created.push(student.id)

  for (const item of cases) {
    const image = item.fromQuestion
      ? await storageGet(
          (await rest(`study_questions?id=eq.${item.fromQuestion}&select=image_path`))[0].image_path,
        )
      : fixture(item.file)
    /* 사진 종류는 서버가 내용(매직바이트)으로 판별한다 — 원본 확장자·형식을 그대로 지킨다 */
    const ext = (item.file ?? '').toLowerCase().endsWith('.png') ? 'png' : 'jpg'
    const type = ext === 'png' ? 'image/png' : 'image/jpeg'
    const path = `${student.id}/aux-${Date.now()}.${ext}`
    await storagePut(path, image, type)
    const question = (
      await rest('study_questions?select=id', {
        method: 'POST',
        headers: { prefer: 'return=representation' },
        body: JSON.stringify({ student_id: student.id, memo: null, image_path: path, curriculum: item.curriculum }),
      })
    )[0]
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
    const nice = (item.niceToMention ?? []).filter((pattern) => pattern.test(text))
    const broke = (item.mustNotMention ?? []).filter((pattern) => pattern.test(text))
    const checks = [
      ['API 성공', Boolean(answer?.ok)],
      ['기대한 표현이 나옴', missing.length === 0],
      ['막지 말아야 할 때 안 막음', broke.length === 0],
      [item.expectSolved ? '답: 있음' : '막았을 때 답을 내지 않음', item.expectSolved ? text.includes('답:') : !text.includes('답:')],
      [
        item.expectSolved ? '스스로 확인: 있음' : '스스로 확인: 없음(막음)',
        item.expectSolved ? text.includes('스스로 확인:') : !text.includes('스스로 확인:'),
      ],
      ['반말(존댓말 없음)', !HONORIFIC.test(text)],
      ['마크다운 없음', !MARKDOWN.test(text)],
      ['500자 안쪽', text.length > 0 && text.length <= 500],
    ]
    for (const [label, ok] of checks) if (!ok) failed += 1
    console.log(
      `${checks.every(([, ok]) => ok) ? 'ok  ' : 'FAIL'} ${item.name}: ${
        checks
          .filter(([, ok]) => !ok)
          .map(([label]) => label)
          .join(', ') || '모두 통과'
      } (${text.length}자, ${seconds}초)`,
    )
    if (missing.length) console.log(`   빠진 표현: ${missing.join(' / ')}`)
    if (broke.length) console.log(`   나오면 안 되는 표현: ${broke.join(' / ')}`)
    if (nice.length) console.log(`   더 나온 표현: ${nice.join(' / ')}`)
    const aux = /AQ/.test(text) ? (/(AQ.*(연장|긋))|((연장|긋).*AQ)/.test(text) ? 'AQ 연장 명시' : 'AQ 언급') : 'AQ 없음'
    console.log(`   보조선: ${aux}`)

    answers.push({ name: item.name, curriculum: item.curriculum, length: text.length, seconds, text, ok: checks.every(([, ok]) => ok) })

    await rest(`study_questions?id=eq.${question.id}`, { method: 'DELETE' })
    await storageRemove(path)
  }
} finally {
  for (const id of created) {
    await rest(`study_questions?student_id=eq.${id}`, { method: 'DELETE' })
    await rest(`students?id=eq.${id}`, { method: 'DELETE' })
  }
  console.log(`\n정리: 검증용 학생 ${created.length}건 삭제`)
  console.log(`끝 상태(운영 데이터): ${await countAll()} — 시작 ${before}`)
  mkdirSync(new URL('../.scratch', import.meta.url), { recursive: true })
  writeFileSync(new URL('../.scratch/aux-answers.json', import.meta.url), JSON.stringify(answers, null, 2))
  console.log(failed === 0 ? 'ALL AUXILIARY CHECKS PASSED' : `${failed} FAILED`)
  if (failed > 0) process.exitCode = 1
}
