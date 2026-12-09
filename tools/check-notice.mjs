/**
 * 📢 공지(팝업·공지함·푸시) + 🏷️ 과정 미선택 표시 — 실서비스 확인 (2026-12-09, 개발용)
 *   node tools/check-notice.mjs [url] [screenshot-dir]
 *
 * 확인하는 것 (360×780 학생 화면)
 *   1) 관리자가 올린 공지가 학생 앱에 들어오면 바로 팝업으로 뜨고, [확인]을 누르면 그 기기에서 다시 뜨지 않는다
 *   2) 홈의 「📢 공지」 버튼으로 지난 공지를 모두 볼 수 있다
 *   3) POST /api/notify-notice — 관리자 확인(401) · 학생 구독 0대에서 sent:0 정상 응답
 *   4) 과정을 고르지 않고 올린 질문은 curriculum null 로 저장되고 카드에 「선택한 과정이 없습니다」
 *   5) 마지막에 고른 과정은 이 기기에 남아 다음 질문에 눌려 있고(기기 저장값),
 *      다른 기기에서도 이 학생의 가장 최근 질문 과정을 이어받는다(최근 질문 차선)
 *
 * 검증용 학생·질문·공지·사진은 끝나고 모두 지운다 (실제 학생 59명·질문 32건은 건드리지 않는다).
 */
/* 헤드리스 크롬이 쓰는 라이브러리(이 환경에는 시스템에 없음) */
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

/* ---------------------------------------------------------------- */
/* 검증용 자료                                                        */
/* ---------------------------------------------------------------- */
const existingCodes = new Set((await run(supabase.from('students').select('code'))).map((row) => row.code))
let code = ''
for (let attempt = 0; attempt < 40 && !code; attempt += 1) {
  const candidate = String(Math.floor(1000 + Math.random() * 8999))
  if (!existingCodes.has(candidate)) code = candidate
}
const student = await run(
  supabase.from('students').insert({ name: 'zz공지검증', code, grade: '초1' }).select('id,name,code,grade').single(),
)
step(`검증용 학생 ${student.name} (${code}) ${student.id}`)

const noticeTitle = 'zz검증 공지 — 12월 20일 휴무 안내'
const noticeBody = '12월 20일(토)은 학원 사정으로 쉬어요.\n숙제는 12월 19일까지 올려 주세요.'
const notice = await run(
  supabase
    .from('notices')
    .insert({ title: noticeTitle, body: noticeBody, active: true, created_by: '검증' })
    .select('id,title,body,active')
    .single(),
)
step(`검증용 공지 ${notice.id}`)
const extraNoticeIds = []

const photo = readFileSync(new URL('./fixtures/cur-pyth-m2-2.png', import.meta.url))
const questionIds = []
let browser

/** 코드로 학생 화면 들어가기 (새로 연 뒤에는 코드 화면부터 시작한다) */
async function login(page) {
  await page.goto(`${base}/`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(800)
  if ((await page.locator('[data-notice-entry="true"]').count()) === 0) {
    for (const digit of String(code)) {
      await page.getByRole('button', { name: digit, exact: true }).click()
    }
    await page.getByRole('button', { name: '확인', exact: true }).click()
    await page.waitForTimeout(2200)
  }
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const skip = page.getByRole('button', { name: '건너뛰기' }).first()
    if (!(await skip.isVisible().catch(() => false))) break
    await skip.click()
    await page.waitForTimeout(600)
  }
  await page.waitForTimeout(600)
}

async function postQuestion(page, memo, course = '') {
  await page.locator('input[type=file]').first().setInputFiles({
    name: '검증문제.png',
    mimeType: 'image/png',
    buffer: photo,
  })
  await page.waitForTimeout(1400)
  if (course) {
    await page.locator(`[data-course-chip="${course}"]`).first().click()
    await page.waitForTimeout(300)
  }
  if (memo) await page.locator('input[placeholder="예) 3번 문제에서 막혔어요"]').fill(memo)
  await page.getByRole('button', { name: '질문 올리기' }).click()
  const posted = await waitFor(async () => (await page.getByText('✅ 질문을 올렸어요!').count()) > 0, { timeout: 40000 })
  check(`질문 올라감${memo ? ` (${memo})` : ''}`, Boolean(posted))
  const row = await waitFor(
    async () =>
      await supabase
        .from('study_questions')
        .select('id,curriculum,image_path,created_at')
        .eq('student_id', student.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
        .then(({ data }) => (data?.id ? data : null)),
    { timeout: 15000 },
  )
  if (!row) throw new Error('질문이 저장되지 않았습니다')
  questionIds.push(row.id)
  return row
}

try {
  /* ---------------- ① 공지 ---------------- */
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
  await login(page)

  const popup = page.locator('[data-notice-modal="popup"]')
  const shown = await waitFor(async () => ((await popup.count()) > 0 ? popup : null), { timeout: 20000 })
  check('공지: 학생 앱에 팝업이 뜬다', Boolean(shown))
  const popupText = shown ? await shown.innerText() : ''
  check('공지: 팝업에 제목', popupText.includes(noticeTitle), popupText.slice(0, 60))
  check('공지: 팝업에 본문', popupText.includes('숙제는 12월 19일까지'), '')
  check('공지: 팝업에 날짜', /\d+월 \d+일 \([일월화수목금토]\) \d{2}:\d{2}/.test(popupText), '')
  await shown.screenshot({ path: `${shotDir}/sunogong-notice-popup-360.png` })

  const seenKey = `sunogong:notice:seen:${student.id}`
  const before = await page.evaluate((key) => window.localStorage.getItem(key), seenKey)
  check('공지: 확인 전에는 본 공지 기록이 없다', before === null || !before.includes(notice.id), String(before))

  await shown.getByRole('button', { name: '확인', exact: true }).click()
  await page.waitForTimeout(800)
  check('공지: [확인]을 누르면 팝업이 닫힌다', (await page.locator('[data-notice-modal="popup"]').count()) === 0)
  const after = await page.evaluate((key) => window.localStorage.getItem(key), seenKey)
  check('공지: 본 공지로 기기에 남는다', typeof after === 'string' && after.includes(notice.id), String(after))

  await login(page)
  await page.waitForTimeout(1500)
  check('공지: 다시 열면 같은 공지 팝업이 또 뜨지 않는다', (await page.locator('[data-notice-modal="popup"]').count()) === 0)
  await page.screenshot({ path: `${shotDir}/sunogong-notice-home-360.png`, fullPage: true })

  const entry = page.locator('[data-notice-entry="true"]').first()
  check('공지: 홈에 「📢 공지」 버튼', (await entry.count()) > 0)
  await entry.click()
  const list = page.locator('[data-notice-modal="list"]')
  await list.waitFor({ timeout: 10000 })
  const listText = await list.innerText()
  check('공지: 공지함에 공지가 보인다', listText.includes(noticeTitle) && listText.includes('12월 20일(토)'), listText.slice(0, 60))
  check('공지: 공지함에 알림 토글', listText.includes('새 공지 알림 받기') || listText.includes('공지 알림'), '')
  await list.screenshot({ path: `${shotDir}/sunogong-notice-list-360.png` })
  await list.getByRole('button', { name: '확인', exact: true }).click()
  await page.waitForTimeout(500)

  /* 접속 중 새 공지 — 60초 폴링으로 팝업이 뜬다 (2026-12-09) */
  const liveTitle = 'zz접속중 공지 — 1분 안에 떠야 함'
  const live = await run(
    supabase
      .from('notices')
      .insert({ title: liveTitle, body: '앱을 켜 둔 채로 새 공지가 올라오면 이렇게 떠요.', active: true, created_by: '검증' })
      .select('id')
      .single(),
  )
  extraNoticeIds.push(live.id)
  const livePopup = await waitFor(
    async () => ((await page.locator('[data-notice-modal="popup"]').count()) > 0 ? page.locator('[data-notice-modal="popup"]') : null),
    { timeout: 75_000, gap: 3_000 },
  )
  check('공지: 접속 중 새 공지가 1분 안에 팝업으로 뜬다', Boolean(livePopup))
  const liveText = livePopup ? await livePopup.innerText() : ''
  check('공지: 그 팝업이 새로 올린 공지', liveText.includes(liveTitle), liveText.slice(0, 40))
  if (livePopup) await livePopup.getByRole('button', { name: '확인', exact: true }).click()
  await page.waitForTimeout(500)
  await supabase.from('notices').delete().eq('id', live.id)

  /* 푸시 API — 학생 구독 0대 · 관리자 확인 */
  const noAuth = await fetch(`${base}/api/notify-notice`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ noticeId: notice.id }),
  })
  check('공지 푸시: 관리자 확인 없으면 401', noAuth.status === 401, String(noAuth.status))
  const withAuth = await fetch(`${base}/api/notify-notice`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-sunogong-admin': adminPassword },
    body: JSON.stringify({ noticeId: notice.id }),
  })
  const pushPayload = await withAuth.json().catch(() => ({}))
  const studentSubs = await run(supabase.from('push_subscriptions').select('id').eq('audience', 'student'))
  check(
    '공지 푸시: 학생 기기 0대에서 정상 응답(sent 0)',
    withAuth.status === 200 && pushPayload.ok === true && pushPayload.sent === 0 && pushPayload.devices === 0,
    `${withAuth.status} ${JSON.stringify(pushPayload)}`,
  )
  const badNotice = await fetch(`${base}/api/notify-notice`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-sunogong-admin': adminPassword },
    body: JSON.stringify({ noticeId: 'not-a-uuid' }),
  })
  check('공지 푸시: 잘못된 공지 id 는 400', badNotice.status === 400, String(badNotice.status))
  check('공지 푸시: 보낸 기기 수 = 학생 구독 수', pushPayload.devices === studentSubs.length, `${pushPayload.devices}/${studentSubs.length}`)

  /* ---------------- ② 과정 미선택 ---------------- */
  await page.getByRole('button', { name: /선오공에게 질문하기/ }).first().click()
  await page.waitForTimeout(1400)
  const picker = page.locator('[data-course-picker="true"]').first()
  await picker.waitFor({ timeout: 10000 })
  check(
    '과정: 이 학생의 저장값·최근 질문이 없으면 「선택 안 함」',
    (await picker.locator('[data-course-selected]').first().getAttribute('data-course-selected')) === '',
    '',
  )
  check('과정: 안내 문구', (await picker.innerText()).includes('고르지 않으면 「선택한 과정이 없습니다」'), '')
  await page.screenshot({ path: `${shotDir}/sunogong-course-none-360.png`, fullPage: true })

  const firstRow = await postQuestion(page, '')
  check('과정: 고르지 않고 올리면 curriculum 은 null', firstRow.curriculum === null, String(firstRow.curriculum))
  const noCourseChip = page.locator('[data-question-course=""]').first()
  const chipText = await noCourseChip.innerText().catch(() => '')
  check('과정: 질문 카드에 「선택한 과정이 없습니다」', chipText.includes('선택한 과정이 없습니다'), chipText)
  await page.screenshot({ path: `${shotDir}/sunogong-course-none-card-360.png`, fullPage: true })

  /* 과정을 고르고 한 건 더 — 기기에 남는지 */
  await picker.locator('[data-course-chip="초1-1"]').first().click()
  await page.waitForTimeout(300)
  const savedCourse = await page.evaluate(
    (key) => window.localStorage.getItem(key),
    `sunogong:last-course:${student.id}`,
  )
  check('과정: 고르면 기기에 남는다', savedCourse === '초1-1', String(savedCourse))
  const secondRow = await postQuestion(page, '')
  check('과정: 고른 과정이 저장된다', secondRow.curriculum === '초1-1', String(secondRow.curriculum))

  /* 다시 열면 기기 저장값이 먼저 눌러져 있다 */
  await login(page)
  await page.getByRole('button', { name: /선오공에게 질문하기/ }).first().click()
  await page.waitForTimeout(1200)
  await picker.waitFor({ timeout: 10000 })
  check(
    '과정: 다시 질문하기를 누르면 지난 과정이 눌려 있다(기기 저장값)',
    (await picker.locator('[data-course-selected]').first().getAttribute('data-course-selected')) === '초1-1',
    '',
  )

  /* 기기 저장값을 지우면 최근 질문의 과정을 이어받는다 */
  const latest = await run(
    supabase
      .from('study_questions')
      .insert({ student_id: student.id, image_path: 'verify/zz-notice-check.jpg', curriculum: '초1-2' })
      .select('id,curriculum,created_at')
      .single(),
  )
  questionIds.push(latest.id)
  await page.evaluate((key) => window.localStorage.removeItem(key), `sunogong:last-course:${student.id}`)
  await login(page)
  await page.getByRole('button', { name: /선오공에게 질문하기/ }).first().click()
  await page.waitForTimeout(1400)
  await picker.waitFor({ timeout: 10000 })
  const fromRecent = await waitFor(
    async () => {
      const value = await picker.locator('[data-course-selected]').first().getAttribute('data-course-selected')
      return value === '초1-2' ? value : null
    },
    { timeout: 10000 },
  )
  check('과정: 저장값이 없으면 최근 질문의 과정을 이어받는다', fromRecent === '초1-2', String(fromRecent))
  await page.screenshot({ path: `${shotDir}/sunogong-course-recent-360.png`, fullPage: true })
} finally {
  if (browser) await browser.close()
  /* 검증 자료 정리 */
  for (const id of questionIds) {
    const row = await supabase.from('study_questions').select('image_path').eq('id', id).maybeSingle()
    await supabase.from('study_questions').delete().eq('id', id)
    const path = row.data?.image_path
    if (path && path.startsWith(`${student.id}/`)) {
      await supabase.storage.from('question-images').remove([path])
    }
  }
  await supabase.from('notices').delete().eq('id', notice.id)
  for (const id of extraNoticeIds) await supabase.from('notices').delete().eq('id', id)
  await supabase.from('students').delete().eq('id', student.id)
  const [leftStudents, leftQuestions, leftNotices] = await Promise.all([
    supabase.from('students').select('id').eq('id', student.id),
    supabase.from('study_questions').select('id').eq('student_id', student.id),
    supabase.from('notices').select('id').eq('id', notice.id),
  ])
  console.log(
    `정리: 학생 ${leftStudents.data?.length ?? 0}건 · 질문 ${leftQuestions.data?.length ?? 0}건 · 공지 ${leftNotices.data?.length ?? 0}건 (모두 0이어야 함)`,
  )
  console.log(failed === 0 ? 'ALL NOTICE & COURSE CHECKS PASSED' : `${failed} FAILED`)
  if (failed > 0) process.exitCode = 1
}
