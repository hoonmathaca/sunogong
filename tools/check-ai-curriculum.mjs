/**
 * 2022 개정 교육과정 기준 AI 풀이 범위 확인 (2026-12-08, 개발용)
 *   node tools/check-ai-curriculum.mjs [url]
 *
 * 두 방향을 함께 본다.
 *   (A) 배운 개념을 「안 배웠다」고 막지 않는가 — 중2-2 는 피타고라스 정리를 배운 과정이다(2022 개정).
 *   (B) 정말 안 배운 상위 개념은 막고, 그때 **어느 과정의 어느 단원**이 필요한지 짚는가
 *       (중2-1·중1-2 에게 닮음·피타고라스, 중2-2 에게 원주각).
 *   (C) 답변은 여전히 친근한 반말·500자 안쪽·「답:」·「스스로 확인:」인가.
 *
 * 실서비스(Claude Haiku 5.5)를 부르므로 질문은 7건만 쓴다(과금). 검증용 학생·질문·사진은 끝나고 모두 지운다.
 */
process.env.LD_LIBRARY_PATH = ['/workspace/work/.tools/chromelibs', process.env.LD_LIBRARY_PATH].filter(Boolean).join(':')

import { createClient } from '@supabase/supabase-js'
import { readFileSync, writeFileSync } from 'node:fs'

const base = (process.argv[2] ?? 'https://sunogong.vercel.app').replace(/\/$/, '')
const env = Object.fromEntries(
  readFileSync(new URL('../.env.local', import.meta.url), 'utf8')
    .split('\n')
    .map((line) => line.match(/^([A-Z0-9_]+)=(.*)$/))
    .filter(Boolean)
    .map((match) => [match[1], match[2].trim()]),
)
const supabase = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY, { auth: { persistSession: false } })

const run = async (promise) => {
  const { data, error } = await promise
  if (error) throw new Error(error.message)
  return data
}
const imageOf = (file) => readFileSync(new URL(`./fixtures/${file}`, import.meta.url))

const HONORIFIC = /(합니다|입니다|됩니다|해요|세요|십시오|ㅂ니다)/
const MARKDOWN = /(\*\*|^#{1,6}\s)/m

const only = (process.argv[3] ?? '').trim()
const allCases = [
  {
    name: '(A) 중2-2 — 각의 이등분선 + 피타고라스',
    curriculum: '중2-2',
    file: 'cur-pyth-m2-2.png',
    expectSolved: true,
    mustMention: [/피타고라스|√/],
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
  {
    name: '(B) 중2-2 — 원주각(중3-2)이 필요한 중심각',
    curriculum: '중2-2',
    file: 'cur-inscribed-m2-2.png',
    expectSolved: false,
    mustMention: [/원주각|원의 성질/, /중3-2/, /물어보자/],
  },
  {
    name: '(C) 초5-2 — 분수의 곱셈',
    curriculum: '초5-2',
    file: 'cur-frac-e5-2.png',
    expectSolved: true,
    mustMention: [/답:/, /스스로 확인:/],
  },
  {
    name: '(C) 초6-2 — 원의 넓이',
    curriculum: '초6-2',
    file: 'cur-circle-e6-2.png',
    expectSolved: true,
    mustMention: [/답:/, /스스로 확인:/],
  },
  {
    name: '(C) 중3-1 — 이차방정식',
    curriculum: '중3-1',
    file: 'cur-quad-m3-1.png',
    expectSolved: true,
    mustMention: [/답:/, /스스로 확인:/],
  },
]
const cases = only ? allCases.filter((item) => item.name.includes(only)) : allCases

const countAll = async () => {
  const questions = await supabase.from('study_questions').select('*', { count: 'exact', head: true })
  const students = await supabase.from('students').select('*', { count: 'exact', head: true })
  return `${students.count}명 / 질문 ${questions.count}건`
}

const created = []
const answers = []
let failed = 0
const before = await countAll()
console.log(`시작 상태(운영 데이터): ${before}`)
try {
  const code = String(Math.floor(1000 + Math.random() * 8999))
  const student = await run(
    supabase.from('students').insert({ name: 'zzAI교육과정검증', code, grade: '검증' }).select('id').single(),
  )
  created.push(student.id)

  for (const item of cases) {
    const image = imageOf(item.file)
    const path = `${student.id}/cur-${Date.now()}.png`
    await supabase.storage.from('question-images').upload(path, image, { contentType: 'image/png', upsert: true })
    const question = await run(
      supabase
        .from('study_questions')
        .insert({ student_id: student.id, memo: '이 문제가 어려워요', image_path: path, curriculum: item.curriculum })
        .select('id')
        .single(),
    )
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
    const hasAnswer = text.includes('답:')
    const hasCheck = text.includes('스스로 확인:')
    const honorific = HONORIFIC.test(text)
    const markdown = MARKDOWN.test(text)
    const lengthOk = text.length > 0 && text.length <= 500
    const checks = [
      ['API 성공', Boolean(answer?.ok)],
      ['기대한 단원·안내가 나옴', missing.length === 0],
      ['막지 말아야 할 때 안 막음', broke.length === 0],
      [item.expectSolved ? '답: 있음' : '막았을 때 답을 내지 않음', item.expectSolved ? hasAnswer : !hasAnswer],
      [item.expectSolved ? '스스로 확인: 있음' : '스스로 확인: 없음(막음)', item.expectSolved ? hasCheck : !hasCheck],
      ['반말(존댓말 없음)', !honorific],
      ['마크다운 없음', !markdown],
      ['500자 안쪽', lengthOk],
    ]
    for (const [label, ok] of checks) if (!ok) failed += 1
    console.log(
      `${checks.every(([, ok]) => ok) ? 'ok  ' : 'FAIL'} ${item.name}: ${checks
        .filter(([, ok]) => !ok)
        .map(([label]) => label)
        .join(', ') || '모두 통과'} (${text.length}자, ${seconds}초)`,
    )
    if (missing.length) console.log(`   빠진 표현: ${missing.join(' / ')}`)
    if (broke.length) console.log(`   나오면 안 되는 표현: ${broke.join(' / ')}`)

    answers.push({ name: item.name, curriculum: item.curriculum, length: text.length, seconds, text, ok: checks.every(([, ok]) => ok) })
    await supabase.from('study_questions').delete().eq('id', question.id)
    await supabase.storage.from('question-images').remove([path])
  }
} finally {
  for (const id of created) {
    await supabase.from('students').delete().eq('id', id)
  }
  const left = await supabase.from('students').select('id').in('id', created.length ? created : ['00000000-0000-4000-8000-000000000000'])
  console.log(`\n정리: 검증용 학생 ${left.data?.length ?? 0}건 (0이어야 함)`)
  console.log(`끝 상태(운영 데이터): ${await countAll()} — 시작 ${before}`)
  writeFileSync(new URL('../.scratch/answers.json', import.meta.url), JSON.stringify(answers, null, 2))
  console.log(failed === 0 ? 'ALL CURRICULUM CHECKS PASSED' : `${failed} FAILED`)
  if (failed > 0) process.exitCode = 1
}
