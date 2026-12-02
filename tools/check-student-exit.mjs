/**
 * 학생 화면 「뒤로가기 한 번 더 누르면 종료됩니다」 실서비스 확인 (2026-12-02, 개발용)
 *   node tools/check-student-exit.mjs [url] [screenshot-dir]
 *
 * 확인하는 것
 *   · 홈에서 뒤로가기 첫 번째 — 앱을 벗어나지 않고 안내가 2초쯤 뜬다 ('뒤로가기 한 번 더 누르면 종료됩니다')
 *   · 2초가 지나면 안내가 사라지고, 다시 뒤로가기를 누르면 다시 안내가 뜬다 (그때 또 한 번 누르면 종료)
 *   · 2초 안에 두 번째 뒤로가기 — 코드 입력 화면으로 종료되고 저장된 학생이 지워진다
 *   · 하위 화면(질문하기·질문방 목록·질문방 상세)의 뒤로가기는 앱을 닫지 않고 이전 화면으로 간다
 *     (상세 → 목록 → 홈)
 *   · 안내만 뜬 뒤에는 공부 기록·세션을 만들지 않는다
 * 검증용 학생·질문은 끝나고 지운다.
 */
process.env.LD_LIBRARY_PATH = ['/workspace/work/.tools/chromelibs', process.env.LD_LIBRARY_PATH]
  .filter(Boolean)
  .join(':')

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
const supabase = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY, {
  auth: { persistSession: false },
})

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
const TOAST = '뒤로가기 한 번 더 누르면 종료됩니다'

const STUDENT_NAME = 'zz종료검증'
const existingCodes = new Set((await run(supabase.from('students').select('code'))).map((row) => row.code))
let code = ''
for (let attempt = 0; attempt < 30 && !code; attempt += 1) {
  const candidate = String(Math.floor(1000 + Math.random() * 8999))
  if (!existingCodes.has(candidate)) code = candidate
}
const student = await run(
  supabase.from('students').insert({ name: STUDENT_NAME, code, grade: '검증' }).select('id,name,code').single(),
)
console.log(`검증용 학생 ${student.name} (${code}) ${student.id}`)

/* 질문방 상세까지 보려고 공개 질문 하나 (사진 파일은 만들지 않고 경로만) */
const question = await run(
  supabase
    .from('study_questions')
    .insert({
      student_id: student.id,
      memo: '뒤로가기 확인용 질문',
      image_path: `verify/${Date.now()}-exit.jpg`,
      answer: '뒤로가기 확인용 답변',
      answered_at: new Date().toISOString(),
    })
    .select('*')
    .single(),
)
await run(supabase.rpc('set_question_room', { p_question_id: question.id, p_title: '뒤로가기 확인 문제', p_published: true }))

let browser
try {
  browser = await chromium.launch({
    executablePath:
      process.env.PW_CHROME ?? '/workspace/tmp/pw/browsers/chromium_headless_shell-1148/chrome-linux/headless_shell',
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
  const toast = page.locator('[data-back-toast="true"]')
  const keypad = page.getByRole('button', { name: '확인', exact: true })
  const isHome = async () => (await page.getByRole('button', { name: '나가기' }).count()) > 0
  const goBack = async () => {
    await page.goBack({ timeout: 8000 }).catch(() => {})
    await page.waitForTimeout(500)
  }
  const enterCode = async () => {
    /* 앱 안에서 종료(코드 화면)한 경우에는 그 화면에서 바로 다시 들어간다 (실제 사용과 같게) */
    if ((await keypad.count()) === 0) {
      await page.goto(`${base}/`, { waitUntil: 'networkidle' })
      await page.evaluate(() => localStorage.removeItem('sunogong.current-student'))
      await page.reload({ waitUntil: 'networkidle' })
      await page.waitForTimeout(700)
    }
    for (const digit of code) {
      await page.getByRole('button', { name: digit, exact: true }).click()
    }
    await keypad.click()
    await page.waitForTimeout(1600)
  }

  /* ── 1) 홈: 첫 뒤로가기는 안내만, 2초 뒤 풀린다 ────────────────── */
  await enterCode()
  check('1 로그인 뒤 홈', await isHome())
  await goBack()
  check('1 첫 뒤로가기: 안내가 뜬다', (await toast.count()) === 1, (await toast.innerText().catch(() => '')).slice(0, 40))
  check('1 첫 뒤로가기: 안내 문구', (await toast.innerText().catch(() => '')).includes(TOAST))
  check('1 첫 뒤로가기: 앱은 그대로 (홈)', await isHome())
  check(
    '1 첫 뒤로가기: 로그인도 그대로',
    await page.evaluate(() => Boolean(localStorage.getItem('sunogong.current-student'))),
  )
  await page.screenshot({ path: `${shotDir}/sunogong-exit-toast-360.png` })
  await page.waitForTimeout(2400)
  check('1 2초 뒤 안내가 사라진다', (await toast.count()) === 0)

  /* ── 2) 2초 안에 두 번 누르면 종료 ──────────────────────────── */
  await goBack()
  check('2 다시 첫 뒤로가기: 안내', (await toast.count()) === 1)
  await goBack()
  await page.waitForTimeout(900)
  check('2 두 번째 뒤로가기: 코드 화면으로 종료', (await keypad.count()) === 1)
  check(
    '2 종료: 저장된 학생 지움',
    !(await page.evaluate(() => Boolean(localStorage.getItem('sunogong.current-student')))),
  )
  check('2 종료: 홈이 아니다', !(await isHome()))

  /* ── 3) 하위 화면(질문하기) 뒤로가기 → 홈 ───────────────────── */
  await enterCode()
  await page.getByRole('button', { name: /선오공에게 질문하기/ }).first().click()
  await page.waitForTimeout(1200)
  check('3 질문하기 화면', (await page.locator('body').innerText()).includes('내 질문'))
  await goBack()
  check('3 질문하기 뒤로가기 → 홈', await isHome())
  check('3 질문하기 뒤로가기: 안내 없음', (await toast.count()) === 0)

  /* ── 4) 질문방 목록·상세 뒤로가기 → 목록 → 홈 ──────────────── */
  await page.locator('[data-room-entry="true"]').click()
  await page.locator('[data-room-list="true"]').waitFor({ timeout: 10000 })
  await page.waitForTimeout(800)
  await goBack()
  check('4 질문방 목록 뒤로가기 → 홈', await isHome())

  await page.locator('[data-room-entry="true"]').click()
  await page.locator('[data-room-list="true"]').waitFor({ timeout: 10000 })
  await page.locator('[data-room-item]').first().click()
  await page.locator('[data-room-detail]').waitFor({ timeout: 10000 })
  await page.waitForTimeout(600)
  check('4 질문방 상세 열림', (await page.getByRole('button', { name: '목록으로' }).count()) === 1)
  await goBack()
  check('4 상세 뒤로가기 → 목록', (await page.locator('[data-room-list="true"]').count()) === 1)
  check('4 상세 뒤로가기: 홈 아님', !(await isHome()))
  await goBack()
  check('4 목록 뒤로가기 → 홈', await isHome())

  /* ── 5) 안내만으로는 공부를 만들지 않는다 ─────────────────── */
  const sessions = await run(supabase.from('study_sessions').select('id').eq('student_id', student.id))
  const logs = await run(supabase.from('study_logs').select('id').eq('student_id', student.id))
  check('5 안내만으로는 공부 세션·기록을 만들지 않음', sessions.length === 0 && logs.length === 0)

  /* ── 6) 타이머(공부 화면)도 두 번 눌러야 종료 ───────────────── */
  await page.getByRole('button', { name: /숙제 공부 시작/ }).click()
  await page.waitForTimeout(1800)
  const pauseButton = page.getByRole('button', { name: '일시정지' })
  check('6 숙제 타이머 열림', (await pauseButton.count()) > 0)
  await goBack()
  check('6 타이머 첫 뒤로가기: 안내가 뜬다', (await toast.count()) === 1)
  check('6 타이머 첫 뒤로가기: 화면 그대로', (await pauseButton.count()) > 0 && (await keypad.count()) === 0)
  await goBack()
  await page.waitForTimeout(900)
  check('6 타이머 두 번째 뒤로가기: 코드 화면으로 종료', (await keypad.count()) === 1)
  const running = await run(supabase.from('study_sessions').select('id,status,kind').eq('student_id', student.id))
  check(
    '6 종료해도 공부 세션은 서버에 그대로 (앱은 다시 들어오면 이어짐)',
    running.length >= 1 && running.some((row) => row.status !== 'finished'),
    JSON.stringify(running),
  )
} catch (error) {
  failed += 1
  console.log('EXCEPTION', error instanceof Error ? error.stack : String(error))
} finally {
  if (browser) await browser.close().catch(() => {})
  await supabase.from('study_questions').delete().eq('student_id', student.id)
  await supabase.from('study_sessions').delete().eq('student_id', student.id)
  await supabase.from('study_logs').delete().eq('student_id', student.id)
  await supabase.from('students').delete().eq('id', student.id)
  const leftQuestions = await run(supabase.from('study_questions').select('id').eq('student_id', student.id))
  const leftStudent = await run(supabase.from('students').select('id').eq('id', student.id))
  const leftSessions = await run(supabase.from('study_sessions').select('id').eq('student_id', student.id))
  const leftLogs = await run(supabase.from('study_logs').select('id').eq('student_id', student.id))
  console.log(
    `정리: 학생 ${leftStudent.length} · 질문 ${leftQuestions.length} · 세션 ${leftSessions.length} · 기록 ${leftLogs.length}`,
  )
  if (leftQuestions.length || leftStudent.length || leftSessions.length || leftLogs.length) failed += 1
  console.log(failed === 0 ? 'ALL STUDENT EXIT CHECKS PASSED' : `${failed} FAILED`)
  process.exit(failed === 0 ? 0 : 1)
}
