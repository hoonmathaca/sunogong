/**
 * 📢 관리자 「공지」 탭 실서비스 확인 (2026-12-09, 개발용)
 *   node tools/check-notice-admin.mjs [url] [screenshot-dir]
 *
 * 확인하는 것 (관리자·학생 화면 360×780)
 *   1) 관리자가 /admin → 공지 탭에서 제목·내용을 쓰고 [공지 보내기] → notices 에 저장 + 알림 API 결과가 화면에 나온다
 *   2) 그 공지가 학생 앱에 들어오면 팝업으로 뜬다 (관리자 발송 → DB → 학생 화면)
 *   3) [숨기기] → 학생 화면에서 사라지고, [지우기] → 공지가 지워진다
 *   4) 최근 공지 목록·공지 알림 켠 학생 기기 수가 보인다
 *
 * 검증용 학생·공지는 끝나고 모두 지운다 (실제 학생 59명·질문 32건은 건드리지 않는다).
 */
process.env.LD_LIBRARY_PATH = ['/workspace/work/.tools/chromelibs', process.env.LD_LIBRARY_PATH]
  .filter(Boolean)
  .join(':')

import pw from '/workspace/tmp/pw/node_modules/playwright/index.js'
import { createClient } from '@supabase/supabase-js'
import { mkdirSync, readFileSync } from 'node:fs'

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
const adminPassword = env.VITE_ADMIN_PASSWORD || '0801'
const supabase = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY, {
  auth: { persistSession: false },
})

let failed = 0
const t0 = Date.now()
const step = (name) => console.log(`-- ${Math.round((Date.now() - t0) / 1000)}s ${name}`)
const check = (name, ok, detail = '') => {
  if (!ok) failed += 1
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`)
}
const run = async (promise) => {
  const { data, error } = await promise
  if (error) throw new Error(error.message)
  return data
}
const waitFor = async (fn, { timeout = 20000, gap = 400 } = {}) => {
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
for (let attempt = 0; attempt < 40 && !code; attempt += 1) {
  const candidate = String(Math.floor(1000 + Math.random() * 8999))
  if (!existingCodes.has(candidate)) code = candidate
}
const student = await run(
  supabase.from('students').insert({ name: 'zz공지관리검증', code, grade: '초3' }).select('id,name,code').single(),
)
step(`검증용 학생 ${student.name} (${code})`)

const stamp = new Date().toTimeString().slice(0, 5).replace(':', '')
const noticeTitle = `zz관리자 공지 ${stamp} — 내일 학원 쉽니다`
const noticeBody = '내일은 학원 사정으로 쉽니다.\n숙제는 오늘까지 올려 주세요.'
let noticeId = null
let browser

async function loginStudent(page) {
  await page.goto(`${base}/`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(800)
  for (const digit of String(code)) {
    await page.getByRole('button', { name: digit, exact: true }).click()
  }
  await page.getByRole('button', { name: '확인', exact: true }).click()
  await page.waitForTimeout(2200)
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const skip = page.getByRole('button', { name: '건너뛰기' }).first()
    if (!(await skip.isVisible().catch(() => false))) break
    await skip.click()
    await page.waitForTimeout(600)
  }
}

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
  const admin = await context.newPage()
  admin.on('dialog', (dialog) => dialog.accept().catch(() => {}))
  await admin.goto(`${base}/admin`, { waitUntil: 'networkidle' })
  await admin.waitForTimeout(900)
  const pwField = admin.getByLabel('관리자 비밀번호')
  if (await pwField.count()) {
    await pwField.fill(adminPassword)
    await admin.getByRole('button', { name: '입장', exact: true }).click()
    await admin.waitForTimeout(1200)
  }
  await admin.getByRole('button', { name: /^공지/ }).first().click()
  await admin.waitForTimeout(1200)
  check('관리자: 공지 탭이 열린다', (await admin.getByText('새 공지 보내기').count()) > 0)

  await admin.locator('input[placeholder*="12월 20일"]').fill(noticeTitle)
  await admin.locator('textarea').fill(noticeBody)
  await admin.waitForTimeout(300)
  await admin.getByRole('button', { name: '공지 보내기' }).click()
  const noteText = await waitFor(async () => {
    const node = admin.locator('text=/공지를 올렸어요/').first()
    return (await node.count()) ? await node.innerText() : null
  }, { timeout: 30000 })
  check('관리자: 보내면 결과 안내가 나온다', Boolean(noteText), String(noteText).slice(0, 80))
  check(
    '관리자: 알림 켠 학생 기기가 없다는 안내(0대)',
    String(noteText).includes('알림을 켠 학생 기기는 아직 없어서'),
    String(noteText).slice(0, 60),
  )
  check(
    '관리자: 최근 공지 목록에 올린 공지',
    Boolean(await waitFor(async () => ((await admin.getByText(noticeTitle).count()) > 0 ? true : null), { timeout: 10000 })),
  )
  await admin.screenshot({ path: `${shotDir}/sunogong-notice-admin-360.png`, fullPage: true })

  const saved = await waitFor(
    async () =>
      await supabase
        .from('notices')
        .select('id,title,body,active,created_by')
        .eq('title', noticeTitle)
        .maybeSingle()
        .then(({ data }) => (data?.id ? data : null)),
    { timeout: 15000 },
  )
  if (!saved) throw new Error('공지가 DB 에 저장되지 않았습니다')
  noticeId = saved.id
  check('관리자: DB 에 저장(켜짐)', saved.active === true && saved.body.includes('내일은 학원 사정으로'), JSON.stringify(saved).slice(0, 90))

  /* ---------------- 학생: 그 공지가 팝업으로 ---------------- */
  const studentPage = await context.newPage()
  await loginStudent(studentPage)
  const popup = studentPage.locator('[data-notice-modal="popup"]')
  const shown = await waitFor(async () => ((await popup.count()) > 0 ? popup : null), { timeout: 20000 })
  check('학생: 관리자가 보낸 공지가 팝업으로 뜬다', Boolean(shown))
  const popupText = shown ? await shown.innerText() : ''
  check('학생: 팝업에 관리자가 쓴 제목·내용', popupText.includes(noticeTitle) && popupText.includes('숙제는 오늘까지'), '')
  if (shown) await shown.screenshot({ path: `${shotDir}/sunogong-notice-admin-popup-360.png` })
  if (shown) await shown.getByRole('button', { name: '확인', exact: true }).click()
  await studentPage.waitForTimeout(600)

  /* ---------------- 숨기기 → 학생 화면에서 사라짐 ---------------- */
  await admin.getByRole('button', { name: '숨기기', exact: true }).first().click()
  const hidden = await waitFor(
    async () =>
      await supabase
        .from('notices')
        .select('active')
        .eq('id', noticeId)
        .maybeSingle()
        .then(({ data }) => (data && data.active === false ? data : null)),
    { timeout: 15000 },
  )
  check('관리자: 숨기면 active=false', Boolean(hidden))
  const hiddenNote = await waitFor(async () => {
    const node = admin.locator('text=/학생 화면에서 숨겼어요/').first()
    return (await node.count()) ? await node.innerText() : null
  }, { timeout: 8000 })
  check('관리자: 숨김 안내', Boolean(hiddenNote), String(hiddenNote))

  const list = await supabase.from('notices').select('id').eq('id', noticeId).eq('active', true)
  check('학생 화면 조회(active=true)에서 빠진다', (list.data ?? []).length === 0)

  /* ---------------- 지우기 ---------------- */
  await admin.getByRole('button', { name: '지우기', exact: true }).first().click()
  const removed = await waitFor(
    async () =>
      await supabase
        .from('notices')
        .select('id')
        .eq('id', noticeId)
        .maybeSingle()
        .then(({ data }) => (data ? null : true)),
    { timeout: 15000 },
  )
  check('관리자: 지우면 공지가 사라진다', Boolean(removed))
  noticeId = null
} finally {
  if (browser) await browser.close()
  if (noticeId) await supabase.from('notices').delete().eq('id', noticeId)
  await supabase.from('notices').delete().eq('title', noticeTitle)
  await supabase.from('students').delete().eq('id', student.id)
  const [leftStudents, leftNotices] = await Promise.all([
    supabase.from('students').select('id').eq('id', student.id),
    supabase.from('notices').select('id').eq('title', noticeTitle),
  ])
  console.log(
    `정리: 학생 ${leftStudents.data?.length ?? 0}건 · 공지 ${leftNotices.data?.length ?? 0}건 (모두 0이어야 함)`,
  )
  console.log(failed === 0 ? 'ALL ADMIN NOTICE CHECKS PASSED' : `${failed} FAILED`)
  if (failed > 0) process.exitCode = 1
}
