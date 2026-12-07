/**
 * 중2-2 피타고라스 풀이가 학생 화면에 나오는지 확인 + 스크린샷 (2026-12-08, 개발용)
 *   node tools/check-ai-curriculum-ui.mjs [url] [screenshot-dir]
 *
 * · 중2 학생(12월 → 기본 과정 중2-2)으로 로그인해 문제 사진을 올리고 🤖 AI에게 물어보기
 * · 풀이에 피타고라스 정리가 실제로 쓰였는지, 「아직 안 배웠다」가 없는지 본다
 * · 360px 화면 스크린샷을 남기고, 검증용 학생·질문·사진은 모두 지운다
 */
process.env.LD_LIBRARY_PATH = ['/workspace/work/.tools/chromelibs', process.env.LD_LIBRARY_PATH].filter(Boolean).join(':')

import pw from '/workspace/tmp/pw/node_modules/playwright/index.js'
import { createClient } from '@supabase/supabase-js'
import { readFileSync, mkdirSync } from 'node:fs'

const { chromium } = pw
const base = (process.argv[2] ?? 'https://sunogong.vercel.app').replace(/\/$/, '')
const shotDir = (process.argv[3] ?? '/workspace/downloads').replace(/\/$/, '')
mkdirSync(shotDir, { recursive: true })
const env = Object.fromEntries(
  readFileSync(new URL('../.env.local', import.meta.url), 'utf8')
    .split('\n')
    .map((line) => line.match(/^([A-Z0-9_]+)=(.*)$/))
    .filter(Boolean)
    .map((match) => [match[1], match[2].trim()]),
)
const supabase = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY, { auth: { persistSession: false } })

let failed = 0
const check = (name, ok, detail = '') => {
  if (!ok) failed += 1
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`)
}
const run = async (promise) => {
  const { data, error } = await promise
  if (error) throw new Error(error.message)
  return data
}
const waitFor = async (fn, { timeout = 20000, gap = 500 } = {}) => {
  const end = Date.now() + timeout
  while (Date.now() < end) {
    const value = await fn()
    if (value) return value
    await new Promise((resolve) => setTimeout(resolve, gap))
  }
  return null
}

const existingCodes = new Set((await run(supabase.from('students').select('code'))).map((row) => row.code))
let code = ''
for (let attempt = 0; attempt < 30 && !code; attempt += 1) {
  const candidate = String(Math.floor(1000 + Math.random() * 8999))
  if (!existingCodes.has(candidate)) code = candidate
}
const student = await run(
  supabase.from('students').insert({ name: 'zzAI중2검증', code, grade: '중2' }).select('id,name,code').single(),
)
console.log(`검증용 학생 ${student.name} (${code}) ${student.id}`)
const photo = readFileSync(new URL('./fixtures/cur-pyth-m2-2.png', import.meta.url))

let browser
let questionId = null
try {
  browser = await chromium.launch({
    executablePath: process.env.PW_CHROME ?? '/workspace/tmp/pw/browsers/chromium_headless_shell-1148/chrome-linux/headless_shell',
    args: ['--no-sandbox'],
  })
  const context = await browser.newContext({
    viewport: { width: 360, height: 780 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    userAgent:
      'Mozilla/5.0 (Linux; Android 14; SM-P613) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  })
  const page = await context.newPage()
  await page.goto(`${base}/`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  for (const digit of String(code)) {
    await page.getByRole('button', { name: digit, exact: true }).click()
  }
  await page.getByRole('button', { name: '확인', exact: true }).click()
  await page.waitForTimeout(1800)
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const skip = page.getByRole('button', { name: '건너뛰기' }).first()
    if (!(await skip.isVisible().catch(() => false))) break
    await skip.click()
    await page.waitForTimeout(600)
  }

  await page.getByRole('button', { name: /선오공에게 질문하기/ }).first().click()
  await page.waitForTimeout(1400)
  const picker = page.locator('[data-course-picker="true"]').first()
  await picker.waitFor({ timeout: 10000 })
  const selected = await picker.locator('[data-course-selected]').first().getAttribute('data-course-selected')
  check('중2 기본 과정이 중2-2 로 골라짐', selected === '중2-2', selected ?? '')

  await page.locator('input[type=file]').first().setInputFiles({ name: '중2-2_피타고라스.png', mimeType: 'image/png', buffer: photo })
  await page.waitForTimeout(1500)
  await page.locator('input[placeholder="예) 3번 문제에서 막혔어요"]').fill('이 문제가 어려워요')
  await page.waitForTimeout(300)
  await page.getByRole('button', { name: '질문 올리기' }).click()
  const posted = await waitFor(async () => (await page.getByText('✅ 질문을 올렸어요!').count()) > 0, { timeout: 40000 })
  check('질문 올라감', Boolean(posted))
  const row = await waitFor(
    async () =>
      await supabase
        .from('study_questions')
        .select('id,curriculum')
        .eq('student_id', student.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
        .then(({ data }) => (data?.id ? data : null)),
    { timeout: 15000 },
  )
  if (!row) throw new Error('질문이 저장되지 않았습니다')
  questionId = row.id
  check('과정이 중2-2 로 저장됨', row.curriculum === '중2-2', row.curriculum ?? '')

  await page.locator('[data-ai-ask]').first().click()
  const shown = await waitFor(
    async () => ((await page.locator('[data-ai-answer]').first().isVisible().catch(() => false)) ? true : null),
    { timeout: 120000, gap: 1000 },
  )
  check('AI 풀이가 화면에 나옴', Boolean(shown))
  const text = shown ? await page.locator('[data-ai-answer]').first().innerText() : ''
  check('풀이에 피타고라스 정리가 쓰임', /피타고라스/.test(text), `${text.length}자`)
  check('「아직 배우지 않았다」가 없음', !/아직 (배우|안 배)|배우지 않았/.test(text))
  check('「답:」·「스스로 확인:」 있음', text.includes('답:') && text.includes('스스로 확인:'))
  await page.waitForTimeout(800)
  await page.screenshot({ path: `${shotDir}/sunogong-ai-curriculum-m2-2-360.png`, fullPage: true })

  const saved = await run(supabase.from('study_questions').select('ai_answer,ai_answered_at,ai_model').eq('id', questionId).single())
  check('DB 에 풀이 저장', Boolean(saved.ai_answer && saved.ai_answer.trim().length > 50), `${(saved.ai_answer ?? '').length}자`)
  console.log('---- 화면에 보인 풀이 ----')
  console.log(saved.ai_answer ?? '')
  console.log('--------------------------')
  await supabase.from('study_questions').delete().eq('id', questionId)
  questionId = null
} finally {
  if (browser) await browser.close()
  if (questionId) await supabase.from('study_questions').delete().eq('id', questionId)
  await supabase.from('students').delete().eq('id', student.id)
  const left = await supabase.from('students').select('id').eq('id', student.id)
  console.log(`정리: 검증용 학생 ${left.data?.length ?? 0}건 (0이어야 함)`)
  console.log(failed === 0 ? 'ALL CURRICULUM UI CHECKS PASSED' : `${failed} FAILED`)
  if (failed > 0) process.exitCode = 1
}
