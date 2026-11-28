/**
 * 숙제 제출 직후 화면 — 「제출 N개 · 승인 전」 구분 (2026-11-29, 실서비스 360px 확인)
 *   node tools/check-submitted-pending-wording.mjs [url] [screenshot-dir]
 *
 * 확인하는 것
 *   · 오늘 학원 기록(50분·20문제)이 있는 학생이 숙제(25분·12문제)를 내면
 *     결과 화면이「푼 문제 제출 12개 · 승인 전」과「오늘 문제 합계(승인된 것) 20개」로 나뉘어 보인다
 *   · 방금 낸 시간도「🏠 방금 제출 (승인 전) 25분」으로 따로 보이고, 안내에 합계 제외 설명이 있다
 *   · 오늘 합계는 승인 전 제출을 더하지 않는다(기록 20문제 그대로) — 승인 뒤에야 32문제가 된다
 *   · 360px 에서 잘리거나 가로로 넘치지 않는다
 * 검증용 학생·기록·제출·사진은 끝나고 지운다(잔여 0건).
 */
/* 헤드리스 크롬이 쓰는 라이브러리(이 환경에는 시스템에 없음) */
process.env.LD_LIBRARY_PATH = ['/workspace/work/.tools/chromelibs', process.env.LD_LIBRARY_PATH]
  .filter(Boolean)
  .join(':')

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

/* 오늘 날짜 (한국) */
const todayKst = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10)

/* 1x1 PNG — 숙제 사진으로 올릴 파일 */
const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)

const code = String(Math.floor(1000 + Math.random() * 8999))
const student = await run(
  supabase.from('students').insert({ name: '검증문구', code, grade: '검증' }).select('id,name,code').single(),
)
console.log(`검증용 학생 ${student.name} (${code}) ${student.id}`)

const today = todayKst()

/* 오늘 학원 공부 기록 — 50분 · 20문제 (승인된 오늘 합계의 기준) */
await run(
  supabase.from('study_logs').insert({
    student_id: student.id,
    date: today,
    minutes: 50,
    problems: 20,
    academy_minutes: 50,
    academy_problems: 20,
    homework_minutes: 0,
    homework_problems: 0,
  }),
)

/* 이미 25분 공부한 숙제 세션을 만들어 두고, 학생이 이어서 마무리하는 것처럼 연다 */
const session = await run(supabase.rpc('start_session', { p_student_id: student.id, p_kind: 'homework' }))
await run(
  supabase
    .from('study_sessions')
    .update({
      started_at: new Date(Date.now() - 25 * 60_000).toISOString(),
      last_heartbeat_at: new Date().toISOString(),
    })
    .eq('id', session.id),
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

  /* ── 학생: 코드 입력 → 숙제 타이머(이어서) → 제출 ───────────────── */
  await page.goto(`${base}/`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
  for (const digit of code) {
    await page.getByRole('button', { name: digit, exact: true }).click()
  }
  await page.getByRole('button', { name: '확인', exact: true }).click()
  await page.waitForTimeout(1200)
  check('학생: 숙제 타이머로 이어짐', await page.getByText('숙제 공부는 화면을 끄거나 나가면 멈춰요').first().isVisible())

  await page.getByRole('button', { name: '종료', exact: true }).click()
  await page.getByRole('button', { name: '마칠래요' }).click()

  const submitModal = page.getByRole('dialog', { name: '숙제 공부 제출' })
  await submitModal.waitFor({ state: 'visible', timeout: 8000 })
  await submitModal.locator('input[data-photo-input="album"]').setInputFiles([
    { name: 'homework.png', mimeType: 'image/png', buffer: PNG_1PX },
  ])
  await page.waitForTimeout(700)
  check('학생: 제출 창에 사진 1장 담김', (await submitModal.innerText()).includes('1/5'))

  /* 문제 수 12개 → 제출 */
  for (const digit of ['1', '2']) {
    await page.getByRole('button', { name: digit, exact: true }).click()
  }
  await page.getByRole('button', { name: '제출', exact: true }).click()
  await page.waitForTimeout(2800)

  const resultText = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  check('결과: 승인 대기 안내', resultText.includes('선생님 확인을 기다려요'))
  check('결과: 방금 낸 문제 수는 「제출 12개 · 승인 전」', resultText.includes('제출 12개 · 승인 전'), resultText.slice(0, 300))
  check('결과: 방금 낸 시간도 「방금 제출 (승인 전) 25분」', resultText.includes('방금 제출 (승인 전)') && /방금 제출 \(승인 전\)\s*25분/.test(resultText))
  check('결과: 오늘 문제 합계는 「(승인된 것)」', resultText.includes('오늘 문제 합계(승인된 것)'))
  check('결과: 오늘 합계 숫자는 승인된 20개', /오늘 문제 합계\(승인된 것\)\s*20개/.test(resultText), resultText.slice(-260))
  check('결과: 합계 제외 안내', resultText.includes('방금 낸 문제 수는 승인 전이라'))
  check('결과: 오늘 숙제 공부(승인된 것)는 0분', /오늘 숙제 공부\s*0분/.test(resultText))
  check('결과: 승인 전이 아닌 옛 표기(푼 문제 12개)는 없음', !/푼 문제\s*12개/.test(resultText))
  check('결과: 360px 가로 넘침 없음', await page.evaluate(() => document.documentElement.scrollWidth === 360))

  /* 새 문구가 360px 안에 들어오는지 (글자가 잘리지 않게) */
  const boxes = await page.evaluate(() => {
    const lines = Array.from(document.querySelectorAll('span, p'))
    const find = (text) => lines.find((node) => (node.textContent ?? '').trim() === text)
    const boxOf = (node) => {
      if (!node) return null
      const rect = node.getBoundingClientRect()
      return { left: Math.round(rect.left), right: Math.round(rect.right), height: Math.round(rect.height) }
    }
    return {
      submitted: boxOf(find('제출 12개 · 승인 전')),
      totalLabel: boxOf(find('오늘 문제 합계(승인된 것)')),
      note: boxOf(Array.from(document.querySelectorAll('p')).find((node) => (node.textContent ?? '').includes('방금 낸 문제 수는 승인 전'))),
    }
  })
  check(
    '결과: 새 문구가 360px 안(x 0~360)에 들어옴',
    Object.values(boxes).every((box) => box && box.left >= 0 && box.right <= 360),
    JSON.stringify(boxes),
  )

  await page.screenshot({ path: `${shotDir}/sunogong-submitted-pending-360.png`, fullPage: false })

  /* 저장 상태 — 오늘 합계(승인된 것)에는 아직 안 들어간다 */
  const submission = await run(
    supabase.from('homework_submissions').select('*').eq('student_id', student.id).single(),
  )
  check('저장: 승인 대기 한 줄(25분·12문제)', [submission.status, submission.submitted_minutes, submission.submitted_problems], ['pending', 25, 12])
  const logBefore = await run(supabase.from('study_logs').select('*').eq('student_id', student.id).single())
  check(
    '저장: 오늘 기록은 승인된 50분·20문제 그대로',
    [logBefore.minutes, logBefore.problems, logBefore.academy_problems, logBefore.homework_problems],
    [50, 20, 20, 0],
  )

  /* ── 선생님 승인 → 오늘 합계가 32문제가 된다 (라벨이 맞는지 확인) ── */
  await run(
    supabase.rpc('review_homework_submission', {
      p_submission_id: submission.id,
      p_time_approved: true,
      p_problems_approved: true,
      p_reject_reason: null,
    }),
  )
  const logAfter = await run(supabase.from('study_logs').select('*').eq('student_id', student.id).single())
  check(
    '승인 뒤: 오늘 기록 75분·32문제(숙제 25분·12문제 더해짐)',
    [logAfter.minutes, logAfter.problems, logAfter.homework_minutes, logAfter.homework_problems],
    [75, 32, 25, 12],
  )

  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(800)
  for (const digit of code) {
    await page.getByRole('button', { name: digit, exact: true }).click()
  }
  await page.getByRole('button', { name: '확인', exact: true }).click()
  await page.waitForTimeout(1800)
  const homeText = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  check('학생 홈(승인 뒤): 푼 문제 32개', homeText.includes('푼 문제 32개'), homeText.slice(0, 200))
  check('학생 홈(승인 뒤): 승인 표시', /승인(?!\s*대기)/.test(homeText))
  await page.screenshot({ path: `${shotDir}/sunogong-submitted-pending-approved-360.png`, fullPage: false })
} finally {
  if (browser) await browser.close()

  /* 검증용 데이터 원복 — 제출·기록·세션·학생·사진 */
  await supabase.from('homework_submissions').delete().eq('student_id', student.id)
  await supabase.from('study_logs').delete().eq('student_id', student.id)
  await supabase.from('study_sessions').delete().eq('student_id', student.id)
  await supabase.from('dragonball_grants').delete().eq('student_id', student.id)
  await supabase.from('students').delete().eq('id', student.id)
  const { data: photos } = await supabase.storage.from('homework-photos').list(`${student.id}`)
  for (const folder of photos ?? []) {
    const { data: inner } = await supabase.storage.from('homework-photos').list(`${student.id}/${folder.name}`)
    const paths = (inner ?? []).map((file) => `${student.id}/${folder.name}/${file.name}`)
    if (paths.length > 0) await supabase.storage.from('homework-photos').remove(paths)
  }
  const { data: leftovers } = await supabase.storage.from('homework-photos').list(`${student.id}`)
  const { count: leftStudents } = await supabase.from('students').select('id', { count: 'exact', head: true }).eq('id', student.id)
  const { count: leftSubs } = await supabase
    .from('homework_submissions')
    .select('id', { count: 'exact', head: true })
    .eq('student_id', student.id)
  const { count: leftLogs } = await supabase.from('study_logs').select('id', { count: 'exact', head: true }).eq('student_id', student.id)
  const { count: leftSessions } = await supabase
    .from('study_sessions')
    .select('id', { count: 'exact', head: true })
    .eq('student_id', student.id)
  check(
    '정리: 검증용 데이터 0건',
    leftStudents === 0 && leftSubs === 0 && leftLogs === 0 && leftSessions === 0 && (leftovers?.length ?? 0) === 0,
    { leftStudents, leftSubs, leftLogs, leftSessions, leftovers: leftovers?.length ?? 0 },
  )
}

console.log(failed === 0 ? 'ALL SUBMITTED-PENDING WORDING CHECKS PASSED' : `${failed} FAILED`)
process.exit(failed === 0 ? 0 : 1)
