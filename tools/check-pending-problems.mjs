/**
 * 「지난번 푼 문제 수」 — 학원 공부는 묻지 않는다 (2026-12-02 원장님 지시) 실서비스 확인
 *   node tools/check-pending-problems.mjs [url] [스크린샷 폴더]
 *
 * 규칙: **학원 공부(academy)는 푼 문제 수를 묻지 않는다. 숙제 공부(homework)만 묻는다.**
 *
 * 확인하는 것
 *   · 훈출(등·하원)이 마무리한 학원 세션(problems_pending=true)이 있어도
 *     다시 들어올 때 「지난번 푼 문제 수」 창이 뜨지 않고 홈 카드도 없다
 *     → 2026-12-02 이전에는 이 창이 매번 떠서 학생들이 문제 수를 다시 넣어야 했다(운영 DB 대기 122건).
 *   · 그 학원 세션 기록은 앱이 건드리지 않는다(problems=null · problems_pending=true 그대로)
 *   · 숙제 공부 승인 대기(문제 수 미입력)가 있으면 예전처럼 「지난 숙제 공부 제출」 창이 뜬다
 *   · 창을 건너뛰면 닫히고 홈으로 돌아간다
 *
 * 검증용 학생 2명(학원 대기 / 숙제 대기)은 끝나고 지운다.
 */
import pw from '/workspace/tmp/pw/node_modules/playwright/index.js'
import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'node:fs'

const { chromium } = pw
const base = (process.argv[2] ?? 'https://sunogong.vercel.app').replace(/\/$/, '')
const shotDir = (process.argv[3] ?? '/workspace/downloads').replace(/\/$/, '')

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
const text = async (page) => (await page.locator('body').innerText()).replace(/\s+/g, ' ')

const now = Date.now()
const iso = (msAgo) => new Date(now - msAgo).toISOString()
const today = new Date(now + 9 * 3600_000).toISOString().slice(0, 10)
const makeStudent = async (name) => {
  const code = String(Math.floor(1000 + Math.random() * 8999))
  return run(supabase.from('students').insert({ name, code, grade: '검증' }).select('id,name,code').single())
}

/* ── 검증용 학생 A — 훈출이 마무리한 학원 세션(문제 수 대기) ────────────── */
const studentA = await makeStudent('ZZ검증학원대기')
const academySession = await run(
  supabase
    .from('study_sessions')
    .insert({
      student_id: studentA.id,
      kind: 'academy',
      status: 'finished',
      started_at: iso(35 * 60_000),
      ended_at: iso(5 * 60_000),
      last_heartbeat_at: iso(5 * 60_000),
      minutes: 30,
      problems: null,
      problems_pending: true,
      date: today,
    })
    .select('id')
    .single(),
)
await run(
  supabase
    .from('study_logs')
    .insert({ student_id: studentA.id, date: today, minutes: 30, problems: 0, academy_minutes: 30, academy_problems: 0 }),
)

/* ── 검증용 학생 B — 숙제 공부가 60분 자동 종료되어 승인 대기(문제 수 미입력) ── */
const studentB = await makeStudent('ZZ검증숙제대기')
const homeworkSession = await run(
  supabase
    .from('study_sessions')
    .insert({
      student_id: studentB.id,
      kind: 'homework',
      status: 'paused',
      started_at: iso(101 * 60_000),
      paused_at: iso(62 * 60_000),
      last_heartbeat_at: iso(62 * 60_000),
      paused_seconds: 0,
      date: today,
    })
    .select('id')
    .single(),
)
/* 쉬는 지 60분 초과 → 자동 종료 → 문제 수 없는 승인 대기 제출(submitted_problems=null) */
const closed = await run(supabase.rpc('auto_end_paused_session', { p_session_id: homeworkSession.id }))
check(
  '준비: 숙제 승인 대기 제출',
  closed?.session?.status === 'finished' && closed?.problems_pending === true,
  JSON.stringify({ status: closed?.session?.status, pending: closed?.problems_pending }),
)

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

  const enter = async (studentCode) => {
    await page.evaluate(() => localStorage.clear()).catch(() => {})
    await page.goto(`${base}/`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(400)
    for (const digit of String(studentCode)) {
      await page.getByRole('button', { name: digit, exact: true }).click()
    }
    await page.getByRole('button', { name: '확인', exact: true }).click()
    await page.waitForTimeout(2600)
  }

  /* ── 1) 학원 대기 세션만 있을 때 — 창이 뜨지 않는다 ───────────────────── */
  await enter(studentA.code)
  const academyDialog = page.getByRole('dialog', { name: '지난번 푼 문제 수' })
  const academyOpen = await academyDialog.isVisible().catch(() => false)
  check('학원 대기: 「지난번 푼 문제 수」 창이 뜨지 않는다', !academyOpen)
  const homeA = await text(page)
  check('학원 대기: 홈에 「자동으로 마무리된 공부」 카드 없음', !homeA.includes('자동으로 마무리된 공부가 있어요'), homeA.slice(0, 140))
  check('학원 대기: 홈 화면으로 들어간다', homeA.includes('숙제 공부 시작') || homeA.includes('오늘의 한줄'), homeA.slice(0, 140))
  await page.screenshot({ path: `${shotDir}/sunogong-academy-pending-none-360.png` })

  const academyAfter = await run(
    supabase.from('study_sessions').select('problems,problems_pending').eq('id', academySession.id).single(),
  )
  check(
    '학원 대기: 기록은 그대로 (앱이 묻지도 고치지도 않음)',
    academyAfter.problems === null && academyAfter.problems_pending === true,
    JSON.stringify(academyAfter),
  )

  /* ── 2) 숙제 대기 — 예전처럼 「지난 숙제 공부 제출」 창이 뜬다 ────────── */
  await enter(studentB.code)
  const homeworkDialog = page.getByRole('dialog', { name: '지난 숙제 공부 제출' })
  const homeworkOpen = await homeworkDialog
    .waitFor({ state: 'visible', timeout: 8000 })
    .then(() => true)
    .catch(() => false)
  check('숙제 대기: 「지난 숙제 공부 제출」 창이 뜬다', homeworkOpen)
  if (homeworkOpen) {
    const dialogText = (await homeworkDialog.innerText()).replace(/\s+/g, ' ')
    check(
      '숙제 대기: 안내 문구(사진·문제 수)',
      dialogText.includes('오늘 공부한 페이지를 찍어올리고 푼 문제수를 적어주세요'),
      dialogText.slice(0, 160),
    )
    await page.screenshot({ path: `${shotDir}/sunogong-homework-pending-modal-360.png` })

    const skip = homeworkDialog.getByRole('button', { name: '건너뛰기', exact: true })
    await skip.click()
    await page.waitForTimeout(1000)
    const closedNow = !(await homeworkDialog.isVisible().catch(() => false))
    check('숙제 대기: 건너뛰기로 창이 닫힌다', closedNow)
  }
} finally {
  if (browser) await browser.close().catch(() => {})
  for (const student of [studentA, studentB]) {
    await supabase.from('homework_submissions').delete().eq('student_id', student.id)
    await supabase.from('study_sessions').delete().eq('student_id', student.id)
    await supabase.from('study_logs').delete().eq('student_id', student.id)
    await supabase.from('students').delete().eq('id', student.id)
  }
}

for (const student of [studentA, studentB]) {
  const left = await run(supabase.from('students').select('id').eq('id', student.id))
  check(`검증용 학생 정리됨 (${student.name})`, (left ?? []).length === 0)
}

console.log(failed === 0 ? 'ALL CHECKS PASSED' : `${failed} FAILED`)
process.exit(failed === 0 ? 0 : 1)
