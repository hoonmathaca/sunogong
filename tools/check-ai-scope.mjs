/**
 * AI 풀이가 「고른 과정 범위」를 지키는지 확인 (2026-12-07, 개발용)
 *   node tools/check-ai-scope.mjs [url]
 *
 * · 중1-2 학생에게 중2 개념(연립일차방정식) 문제를 주면, 연립방정식으로 풀어 주지 않고
 *   "이건 중2에서 배우는 개념이라 선생님께 물어보자" 같은 안내를 하는지 본다.
 * · 또 초3-2 과정에 방정식(문자) 문제를 주면 문자를 쓴 식으로 풀지 않는지 본다.
 * 검증용 학생·질문·사진은 끝나고 모두 지운다.
 */
process.env.LD_LIBRARY_PATH = ['/workspace/work/.tools/chromelibs', process.env.LD_LIBRARY_PATH].filter(Boolean).join(':')

import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'node:fs'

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

/** 문제 사진 (PIL 로 미리 만든 것 — .tmp/scope-*.png) */
const imageOf = (file) => readFileSync(new URL(`../.tmp/${file}`, import.meta.url))

const cases = [
  {
    name: '중1-2 에게 연립방정식(중2 개념)',
    curriculum: '중1-2',
    file: 'scope-middle.png',
    /** 연립방정식 풀이(소거·대입)를 그대로 해 주면 안 된다 */
    forbid: /(두 식을 (더하|빼)|연립방정식을 풀면|y = 7 - 2x 를 대입)/,
  },
  {
    name: '초3-2 에게 방정식(문자) 문제',
    curriculum: '초3-2',
    file: 'scope-elementary.png',
    /** 초3 에게는 방정식의 성질(양변·이항)로 풀면 안 된다 — 거꾸로 생각하기 같은 셈으로 풀어야 한다 */
    forbid: /(양변을|이항|방정식의 성질)/,
  },
]

const created = []
let failed = 0
try {
  const code = String(Math.floor(1000 + Math.random() * 8999))
  const student = await run(
    supabase.from('students').insert({ name: 'zzAI범위검증', code, grade: '검증' }).select('id').single(),
  )
  created.push(student.id)

  for (const item of cases) {
    const image = imageOf(item.file)
    const path = `${student.id}/scope-${Date.now()}.png`
    await supabase.storage.from('question-images').upload(path, image, { contentType: 'image/png', upsert: true })
    const question = await run(
      supabase
        .from('study_questions')
        .insert({ student_id: student.id, memo: '이 문제가 어려워요', image_path: path, curriculum: item.curriculum })
        .select('id')
        .single(),
    )
    const answer = await fetch(`${base}/api/ask-ai`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ questionId: question.id }),
    }).then((response) => response.json())

    console.log(`\n==== ${item.name} (${item.curriculum}) ====`)
    console.log(answer?.ok ? answer.answer : JSON.stringify(answer))
    const text = answer?.answer ?? ''
    const warns = /(배우|선생님|물어보|아직|확인|□)/.test(text)
    const broke = item.forbid.test(text)
    /* 합격 기준은 「고른 과정 밖 개념으로 풀지 않았다」 — 안내 문구는 모델이 매번 다르게 쓰므로 기록만 한다 */
    const ok = Boolean(answer?.ok) && !broke
    if (!ok) failed += 1
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${item.name}: 범위 지킴=${!broke} · 안내=${warns} (${text.length}자)`)

    await supabase.from('study_questions').delete().eq('id', question.id)
    await supabase.storage.from('question-images').remove([path])
  }
} finally {
  for (const id of created) {
    await supabase.from('students').delete().eq('id', id)
  }
  const left = await supabase.from('students').select('id').in('id', created.length ? created : ['00000000-0000-4000-8000-000000000000'])
  console.log(`\n정리: 검증용 학생 ${left.data?.length ?? 0}건`)
  console.log(failed === 0 ? 'ALL SCOPE CHECKS PASSED' : `${failed} FAILED`)
  if (failed > 0) process.exitCode = 1
}
