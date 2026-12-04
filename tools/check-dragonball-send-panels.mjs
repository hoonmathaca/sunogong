/**
 * 관리자 「숙제관리」·「질문함」 바로 드래곤볼 쏘기 — 실서비스 화면 확인 (2026-12-04)
 *   node tools/check-dragonball-send-panels.mjs [url] [screenshot-dir]
 *
 * 훈출 관리자에 들어간 것과 같은 기능을 선오공에도 넣었는지 확인한다.
 *   · 숙제관리: 목록 위 노란 줄(1인당 개수) → 카드 오른쪽 「🐉 N개 쏘기」 → 그 학생에게 바로 지급
 *     · 카드 본문을 누르면 예전처럼 검토 창이 열리고, 쏘기 버튼은 창을 열지 않는다
 *   · 질문함: 목록 위 노란 줄 → 카드 하단 「🐉 드래곤볼 N개 쏘기」, 답변 창 안의 「🐉 이 학생에게 드래곤볼 · 쏘기」
 *   · 지급은 grant_dragonballs(p_mode 'single', p_note '숙제관리' / '질문함') — DB 이력·성구·토스트 문구까지 확인
 * 검증용 학생·숙제·질문·사진은 끝나고 지운다.
 */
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
const adminPassword = env.VITE_ADMIN_PASSWORD ?? '0801'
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

const text = async (locator) => (await locator.innerText()).replace(/\s+/g, ' ').trim()

/* ── 검증용 학생 ─────────────────────────────────────────────────── */
const STUDENT_NAME = 'zz드래곤볼검증'
const existingCodes = new Set((await run(supabase.from('students').select('code'))).map((row) => row.code))
let code = ''
for (let attempt = 0; attempt < 30 && !code; attempt += 1) {
  const candidate = String(Math.floor(1000 + Math.random() * 8999))
  if (!existingCodes.has(candidate)) code = candidate
}
if (!code) throw new Error('빈 코드를 찾지 못했습니다')
const student = await run(
  supabase.from('students').insert({ name: STUDENT_NAME, code, grade: '검증' }).select('id,name,code').single(),
)
console.log(`검증용 학생 ${student.name} (${code}) ${student.id}`)

/* 숙제 제출 한 건(승인 대기 · 사진 0장) — 25분 공부한 것으로 만들어 둔다 */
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
const submitted = await run(
  supabase.rpc('submit_homework', { p_session_id: session.id, p_problems: 3, p_photo_paths: [] }),
)
console.log(`검증용 숙제 제출 ${submitted.submission_id}`)

/* 질문 한 건(답변 대기) — 문제 사진도 한 장 올린다 */
const stamp = Date.now()
const questionPath = await (async () => {
  const body = readFileSync('/workspace/work/sunogong/public/images/mascot-face.png')
  const path = `${student.id}/db-${stamp}.png`
  const { error } = await supabase.storage.from('question-images').upload(path, body, { contentType: 'image/png' })
  if (error) throw new Error(`질문 사진 올리기 실패: ${error.message}`)
  return path
})()
const question = await run(
  supabase
    .from('study_questions')
    .insert({ student_id: student.id, memo: '드래곤볼 쏘기 확인용 질문', image_path: questionPath })
    .select('*')
    .single(),
)
console.log(`검증용 질문 ${question.id}`)

const ballCount = async () => {
  const row = await run(
    supabase.from('students').select('dragonball_count,dragonballs').eq('id', student.id).single(),
  )
  return Math.max(0, Number(row.dragonball_count ?? 0))
}
const lastGrant = async () => {
  const rows = await run(
    supabase
      .from('dragonball_grants')
      .select('amount,mode,note,stars,created_at')
      .eq('student_id', student.id)
      .order('created_at', { ascending: false })
      .limit(1),
  )
  return rows[0] ?? null
}

let browser
try {
  browser = await chromium.launch({
    executablePath:
      process.env.PW_CHROME ?? '/workspace/tmp/pw/browsers/chromium_headless_shell-1148/chrome-linux/headless_shell',
    args: ['--no-sandbox'],
  })

  /* ── 1280 넓은 화면(원장님 PC·태블릿) ──────────────────────────── */
  const wide = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1.5 })
  const page = await wide.newPage()
  await page.goto(`${base}/admin`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  if (await page.getByLabel('관리자 비밀번호').isVisible().catch(() => false)) {
    await page.getByLabel('관리자 비밀번호').fill(adminPassword)
    await page.getByRole('button', { name: '입장' }).click()
    await page.waitForTimeout(800)
  }

  /* ── 숙제관리 ───────────────────────────────────────────────────── */
  await page.getByRole('button', { name: /^숙제관리/ }).first().click()
  await page.waitForTimeout(1600)
  const bar = page.locator('[data-dragonball-bar="true"]').first()
  check('숙제관리: 노란 줄이 목록 위에 있음', await bar.isVisible())
  const barText = await text(bar)
  check('숙제관리: 줄 제목·1인당 개수', barText.includes('드래곤볼 쏘기') && barText.includes('1인당') && barText.includes('개'))
  check(
    '숙제관리: 줄 안내(카드 오른쪽·1~7성구 랜덤)',
    barText.includes('카드 오른쪽') && barText.includes('1~7성구가 랜덤으로 나와요'),
    barText,
  )
  check('숙제관리: 개수 조절 − +', (await bar.getByRole('button', { name: '1개 줄이기' }).count()) === 1 && (await bar.getByRole('button', { name: '1개 늘리기' }).count()) === 1)

  const card = page.locator('li', { hasText: STUDENT_NAME }).first()
  check('숙제관리: 검증 학생 카드', (await card.count()) === 1)
  const sendBtn = card.locator('[data-dragonball-send="card"]')
  check('숙제관리: 카드 오른쪽 🐉 버튼', (await sendBtn.count()) === 1)
  check('숙제관리: 버튼 문구「1개 쏘기」', (await text(sendBtn)).includes('1개 쏘기'), await text(sendBtn))
  const cardBox = await card.boundingBox()
  const sendBox = await sendBtn.boundingBox()
  check(
    '숙제관리: 버튼이 카드 오른쪽 끝에 붙음',
    Boolean(cardBox && sendBox && sendBox.x > cardBox.x + cardBox.width - 80),
    JSON.stringify({ cardRight: cardBox && cardBox.x + cardBox.width, btnLeft: sendBox && sendBox.x }),
  )

  /* 카드 본문을 누르면 예전처럼 검토 창이 열린다 */
  await page.locator('main').screenshot({ path: `${shotDir}/sunogong-homework-dragonball-bar-1280.png` })
  await card.screenshot({ path: `${shotDir}/sunogong-homework-dragonball-card-1280.png` })
  await card.getByText(STUDENT_NAME).click()
  const reviewDialog = page.getByRole('dialog', { name: '숙제 제출 확인' })
  await reviewDialog.waitFor({ state: 'visible', timeout: 8000 })
  check('숙제관리: 카드 본문 → 검토 창', await reviewDialog.isVisible())
  await page.screenshot({ path: `${shotDir}/sunogong-homework-dragonball-review-1280.png` })
  await reviewDialog.getByRole('button', { name: '닫기' }).first().click()
  await page.waitForTimeout(500)

  /* 개수를 3으로 올리면 버튼 문구도 따라 바뀐다 */
  await bar.getByRole('button', { name: '1개 늘리기' }).click()
  await bar.getByRole('button', { name: '1개 늘리기' }).click()
  await page.waitForTimeout(300)
  check('숙제관리: 개수를 올리면 버튼 문구도 3개', (await text(sendBtn)).includes('3개 쏘기'), await text(sendBtn))
  check('숙제관리: 지급 전 드래곤볼 0개', (await ballCount()) === 0)

  const before = await ballCount()
  await sendBtn.click()
  await page
    .getByText(`${STUDENT_NAME}에게 드래곤볼 3개를 쐈어요`)
    .first()
    .waitFor({ state: 'visible', timeout: 10000 })
    .catch(() => {})
  await page.waitForTimeout(600)
  const bodyAfterSend = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  check('숙제관리: 쏘기 버튼은 검토 창을 열지 않음', !(await reviewDialog.isVisible().catch(() => false)))
  check(
    '숙제관리: 토스트 문구(이름·개수·성구)',
    bodyAfterSend.includes(`${STUDENT_NAME}에게 드래곤볼 3개를 쐈어요`) && bodyAfterSend.includes('성구'),
    bodyAfterSend.slice(-260),
  )
  const afterHomework = await ballCount()
  check('숙제관리: 드래곤볼 3개 지급', afterHomework === before + 3, `${before} → ${afterHomework}`)
  const grant1 = await lastGrant()
  check('숙제관리: 지급 이력 — 개수·모드·메모', [grant1?.amount, grant1?.mode, grant1?.note], [3, 'single', '숙제관리'])
  check('숙제관리: 지급 이력 — 성구 3개', Array.isArray(grant1?.stars) && grant1.stars.length === 3, JSON.stringify(grant1?.stars))
  await page.waitForTimeout(4000)
  await page.locator('main').screenshot({ path: `${shotDir}/sunogong-homework-dragonball-sent-1280.png` })

  /* ── 질문함 ─────────────────────────────────────────────────────── */
  await page.getByRole('button', { name: /^질문함/ }).first().click()
  await page.waitForTimeout(1800)
  const qBar = page.locator('[data-dragonball-bar="true"]').first()
  check('질문함: 노란 줄이 목록 위에 있음', await qBar.isVisible())
  const qBarText = await text(qBar)
  check(
    '질문함: 줄 안내(카드·답변 창 안 버튼)',
    qBarText.includes('답변 창 안의 버튼') && qBarText.includes('질문을 쓴 학생에게 바로 쏘아요'),
    qBarText,
  )

  const qCard = page.locator('li', { hasText: STUDENT_NAME }).first()
  const pill = qCard.locator('[data-dragonball-send="pill"]')
  check('질문함: 카드 하단 🐉 알약 버튼', (await pill.count()) === 1)
  check('질문함: 버튼 문구「드래곤볼 1개 쏘기」', (await text(pill)).includes('드래곤볼 1개 쏘기'), await text(pill))
  await page.screenshot({ path: `${shotDir}/sunogong-questions-dragonball-bar-1280.png` })
  await qCard.screenshot({ path: `${shotDir}/sunogong-questions-dragonball-card-1280.png` })

  await qBar.getByRole('button', { name: '1개 늘리기' }).click()
  await page.waitForTimeout(250)
  check('질문함: 개수를 올리면 알약 문구도 2개', (await text(pill)).includes('드래곤볼 2개 쏘기'), await text(pill))

  const beforeQ = await ballCount()
  await pill.click()
  await page
    .getByText(`${STUDENT_NAME}에게 드래곤볼 2개를 쐈어요`)
    .first()
    .waitFor({ state: 'visible', timeout: 10000 })
    .catch(() => {})
  await page.waitForTimeout(600)
  const qBody = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  check(
    '질문함: 토스트 문구(이름·개수·성구)',
    qBody.includes(`${STUDENT_NAME}에게 드래곤볼 2개를 쐈어요`) && qBody.includes('성구'),
    qBody.slice(-260),
  )
  const afterQuestion = await ballCount()
  check('질문함: 드래곤볼 2개 지급', afterQuestion === beforeQ + 2, `${beforeQ} → ${afterQuestion}`)
  const grant2 = await lastGrant()
  check('질문함: 지급 이력 — 개수·모드·메모', [grant2?.amount, grant2?.mode, grant2?.note], [2, 'single', '질문함'])

  /* 답변 달기 창 안의 줄 */
  await qCard.getByRole('button', { name: '답변 달기' }).click()
  const editor = page.getByRole('dialog', { name: /답변/ }).first()
  await editor.waitFor({ state: 'visible', timeout: 8000 })
  const askRow = editor.locator('[data-dragonball-send="ask"]')
  check('답변 창: 🐉 이 학생에게 드래곤볼 줄', (await askRow.count()) === 1)
  const askText = await text(askRow)
  check('답변 창: 줄 문구(이 학생에게·개수·개)', askText.includes('이 학생에게 드래곤볼') && askText.includes('개수') && askText.includes('개'), askText)
  const askSend = askRow.getByRole('button', { name: `${STUDENT_NAME}에게 드래곤볼 2개 쏘기` })
  check('답변 창: 쏘기 버튼', (await askSend.count()) === 1)
  await page.screenshot({ path: `${shotDir}/sunogong-questions-dragonball-modal-1280.png` })

  const beforeAsk = await ballCount()
  await askSend.click()
  await page
    .getByText(`${STUDENT_NAME}에게 드래곤볼 2개를 쐈어요`)
    .first()
    .waitFor({ state: 'visible', timeout: 10000 })
    .catch(() => {})
  await page.waitForTimeout(600)
  const askBody = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  check('답변 창: 쏘기 뒤에도 창은 그대로', await editor.isVisible())
  check(
    '답변 창: 토스트 문구',
    askBody.includes(`${STUDENT_NAME}에게 드래곤볼 2개를 쐈어요`),
    askBody.slice(-220),
  )
  const afterAsk = await ballCount()
  check('답변 창: 드래곤볼 2개 지급', afterAsk === beforeAsk + 2, `${beforeAsk} → ${afterAsk}`)
  const grant3 = await lastGrant()
  check('답변 창: 지급 이력 메모 「질문함」', [grant3?.amount, grant3?.mode, grant3?.note], [2, 'single', '질문함'])
  await page.screenshot({ path: `${shotDir}/sunogong-questions-dragonball-modal-sent-1280.png` })
  await editor.getByRole('button', { name: '취소' }).click()
  await page.waitForTimeout(400)
  await wide.close()

  /* ── 360 좁은 화면(태블릿 세로·폰) — 넘치지 않는지 ───────────────── */
  const narrow = await browser.newContext({
    viewport: { width: 360, height: 780 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  })
  const small = await narrow.newPage()
  await small.goto(`${base}/admin`, { waitUntil: 'networkidle' })
  await small.waitForTimeout(700)
  if (await small.getByLabel('관리자 비밀번호').isVisible().catch(() => false)) {
    await small.getByLabel('관리자 비밀번호').fill(adminPassword)
    await small.getByRole('button', { name: '입장' }).click()
    await small.waitForTimeout(800)
  }
  await small.getByRole('button', { name: /^숙제관리/ }).first().click()
  await small.waitForTimeout(1600)
  const smallCard = small.locator('li', { hasText: STUDENT_NAME }).first()
  const smallSend = smallCard.locator('[data-dragonball-send="card"]')
  const smallSendBox = await smallSend.boundingBox()
  check(
    '360: 숙제 카드의 🐉 버튼이 화면 안',
    Boolean(smallSendBox && smallSendBox.x >= 0 && smallSendBox.x + smallSendBox.width <= 360 && smallSendBox.height >= 40),
    JSON.stringify(smallSendBox),
  )
  check('360: 숙제관리 가로 넘침 없음', (await small.evaluate(() => document.documentElement.scrollWidth)) <= 360)
  await small.locator('main').screenshot({ path: `${shotDir}/sunogong-homework-dragonball-360.png` })

  await small.getByRole('button', { name: /^질문함/ }).first().click()
  await small.waitForTimeout(1800)
  const smallQCard = small.locator('li', { hasText: STUDENT_NAME }).first()
  const smallPill = smallQCard.locator('[data-dragonball-send="pill"]')
  const smallPillBox = await smallPill.boundingBox()
  check(
    '360: 질문 카드의 알약 버튼이 화면 안',
    Boolean(smallPillBox && smallPillBox.x >= 0 && smallPillBox.x + smallPillBox.width <= 360),
    JSON.stringify(smallPillBox),
  )
  check('360: 질문함 가로 넘침 없음', (await small.evaluate(() => document.documentElement.scrollWidth)) <= 360)
  await small.locator('main').screenshot({ path: `${shotDir}/sunogong-questions-dragonball-360.png` })
  await smallQCard.screenshot({ path: `${shotDir}/sunogong-questions-dragonball-card-360.png` })
  await narrow.close()
} finally {
  if (browser) await browser.close()
  await supabase.from('dragonball_grants').delete().eq('student_id', student.id)
  await supabase.from('homework_submissions').delete().eq('student_id', student.id)
  await supabase.from('study_questions').delete().eq('student_id', student.id)
  await supabase.from('study_logs').delete().eq('student_id', student.id)
  await supabase.from('study_sessions').delete().eq('student_id', student.id)
  await supabase.from('students').delete().eq('id', student.id)
  await supabase.storage.from('question-images').remove([questionPath])
  const { data: leftFiles } = await supabase.storage.from('question-images').list(`${student.id}`)
  const { count: leftStudents } = await supabase
    .from('students')
    .select('id', { count: 'exact', head: true })
    .eq('id', student.id)
  const { count: leftGrants } = await supabase
    .from('dragonball_grants')
    .select('id', { count: 'exact', head: true })
    .eq('student_id', student.id)
  const { count: leftQuestions } = await supabase
    .from('study_questions')
    .select('id', { count: 'exact', head: true })
    .eq('student_id', student.id)
  check(
    '정리: 검증용 데이터 0건',
    leftStudents === 0 && leftGrants === 0 && leftQuestions === 0 && (leftFiles?.length ?? 0) === 0,
    { leftStudents, leftGrants, leftQuestions, leftFiles: leftFiles?.length ?? 0 },
  )
}

console.log(failed === 0 ? 'ALL DRAGONBALL SEND CHECKS PASSED' : `${failed} FAILED`)
process.exit(failed === 0 ? 0 : 1)
