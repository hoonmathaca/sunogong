/**
 * 「친구들의 질문방」 실서비스 확인 (2026-12-02, 개발용)
 *   node tools/check-question-room.mjs [url] [screenshot-dir]
 *
 * 확인하는 것
 *   · 관리자 답변 창에 「질문방 제목」 칸과 「친구들에게 공개」 스위치가 있고, 처음 답변에는 기본 ON
 *   · 제목을 적고 저장 → 관리자 목록 배지 「공개중 · 제목」, DB room_published/room_title/room_published_at
 *   · 제목을 비우고 저장해도 오류 없이 질문 내용(메모)·날짜로 제목이 채워져 공개된다
 *   · 가리기(스위치 OFF) → 학생 화면 목록·검색·개수에서 내려가고 DB room_published=false, 제목은 남는다
 *   · 학생 홈 「🎬 친구들의 질문방 N개」 카드 → 목록(제목·영상/사진 표시) → 제목 검색(공백 무시)
 *   · 상세에서 문제 사진·답변 글·훈노트 영상(재생)·해설지 사진이 보이고, 질문한 친구 이름은 어디에도 없다
 *   · 공개한 질문도 답변 7일 뒤 자동 정리에서 빠지지 않는다 (파일까지 지워진다)
 * 검증용 학생·질문·Storage 파일은 끝나고 모두 지운다 (실제 학생 데이터는 건드리지 않는다).
 */
/* 헤드리스 크롬이 쓰는 라이브러리(이 환경에는 시스템에 없음) */
process.env.LD_LIBRARY_PATH = ['/workspace/work/.tools/chromelibs', process.env.LD_LIBRARY_PATH]
  .filter(Boolean)
  .join(':')

import pw from '/workspace/tmp/pw/node_modules/playwright/index.js'
import { createClient } from '@supabase/supabase-js'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'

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
const waitFor = async (fn, { timeout = 15000, gap = 400 } = {}) => {
  const end = Date.now() + timeout
  while (Date.now() < end) {
    const value = await fn()
    if (value) return value
    await new Promise((resolve) => setTimeout(resolve, gap))
  }
  return null
}

/* ── 검증용 학생 ─────────────────────────────────────────────────── */
const STUDENT_NAME = 'zz질문방검증'
const grade = '검증'
const existingCodes = new Set((await run(supabase.from('students').select('code'))).map((row) => row.code))
let code = ''
for (let attempt = 0; attempt < 30 && !code; attempt += 1) {
  const candidate = String(Math.floor(1000 + Math.random() * 8999))
  if (!existingCodes.has(candidate)) code = candidate
}
if (!code) throw new Error('빈 코드를 찾지 못했습니다')
const student = await run(
  supabase.from('students').insert({ name: STUDENT_NAME, code, grade }).select('id,name,code').single(),
)
console.log(`검증용 학생 ${student.name} (${code}) ${student.id}`)

const files = {
  question: readFileSync('/workspace/work/sunogong/public/images/mascot-face.png'),
  answerPhoto: readFileSync('/workspace/tmp/qr-answer-photo.png'),
}
const upload = async (path, body, contentType) => {
  const { error } = await supabase.storage.from('question-images').upload(path, body, { contentType, upsert: true })
  if (error) throw new Error(`업로드 실패 ${path}: ${error.message}`)
  return path
}
const stamp = Date.now()
const questionPhoto = await upload(`${student.id}/qr-${stamp}.png`, files.question, 'image/png')
const answerPhoto = await upload(`answers/qr-photo-${stamp}.png`, files.answerPhoto, 'image/png')
const answerVideo = await upload(`answers/qr-video-${stamp}.webm`, readFileSync('/workspace/tmp/qr-test.webm'), 'video/webm')
const uploaded = [questionPhoto, answerPhoto, answerVideo]

const addQuestion = async ({ memo, answer = null, answeredAt = null, imagePath }) =>
  run(
    supabase
      .from('study_questions')
      .insert({
        student_id: student.id,
        memo,
        image_path: imagePath ?? questionPhoto,
        answer,
        answered_at: answeredAt,
      })
      .select('*')
      .single(),
  )

const q1 = await addQuestion({ memo: '16번에서 막혔어요' })
const q2 = await addQuestion({ memo: '8번 이등변삼각형이 어려워요' })
const q3 = await addQuestion({ memo: '메모만 있는 질문' })

const dbRow = (id) => run(supabase.from('study_questions').select('*').eq('id', id).single())

let browser
try {
  browser = await chromium.launch({
    executablePath:
      process.env.PW_CHROME ?? '/workspace/tmp/pw/browsers/chromium_headless_shell-1148/chrome-linux/headless_shell',
    args: ['--no-sandbox'],
  })

  /* ════════════════════════════════════════════════════════════════
     1) 관리자 — 답변 창의 질문방 칸 (기본 공개 ON)
     ════════════════════════════════════════════════════════════════ */
  const adminContext = await browser.newContext({ viewport: { width: 1024, height: 900 } })
  const admin = await adminContext.newPage()
  await admin.goto(`${base}/admin?tab=questions`, { waitUntil: 'networkidle' })
  if (await admin.getByLabel('관리자 비밀번호').count()) {
    await admin.getByLabel('관리자 비밀번호').fill('0801')
    await admin.getByRole('button', { name: '입장' }).click()
    await admin.waitForTimeout(900)
  }
  await admin.getByText('선오공에게 온 질문').first().waitFor({ timeout: 15000 })

  const openAnswer = async (memo) => {
    const card = admin.locator('li', { hasText: memo }).first()
    await card.getByRole('button', { name: /답변 달기|답변 수정/ }).click()
    const dialog = admin.getByRole('dialog')
    await dialog.waitFor({ timeout: 8000 })
    return dialog
  }

  const dialog1 = await openAnswer('16번에서 막혔어요')
  const titleInput1 = dialog1.locator('[data-room-title-input="true"]')
  check('1 답변 창: 질문방 제목 칸 있음', (await titleInput1.count()) === 1)
  const prefilled = await titleInput1.inputValue()
  check('1 답변 창: 제목은 질문 메모로 미리 채워짐', prefilled === '16번에서 막혔어요', prefilled)
  const switch1 = dialog1.locator('[data-room-publish-switch]')
  check('1 답변 창: 공개 스위치 기본 ON', (await switch1.getAttribute('data-room-publish-switch')) === 'on')
  check('1 답변 창: 안내 문구', (await dialog1.innerText()).includes('친구들의 질문방'))
  await admin.waitForTimeout(500)
  await admin.screenshot({ path: `${shotDir}/sunogong-question-room-admin-modal-1024.png` })

  await titleInput1.fill('1-2 셤대비2 16번')
  await dialog1.locator('textarea').fill('꼭짓점의 y좌표가 최댓값이에요. 영상에서 두 가지 방법을 같이 풀었어요.')
  await dialog1.locator('input[type=file]').setInputFiles({
    name: '훈노트_16번.webm',
    mimeType: 'video/webm',
    buffer: readFileSync('/workspace/tmp/qr-test.webm'),
  })
  await admin.waitForTimeout(400)
  await dialog1.getByRole('button', { name: '답변 저장' }).click()
  await admin.getByRole('dialog').waitFor({ state: 'hidden', timeout: 20000 }).catch(() => {})
  await admin.waitForTimeout(800)
  /* 답변을 달면 「답변 대기」 목록에서 사라지므로 전체로 바꿔 배지를 확인한다 */
  await admin.getByRole('button', { name: /^전체/ }).click()
  await admin.waitForTimeout(600)

  const row1 = await dbRow(q1.id)
  check('1 저장: 답변 글', row1.answer?.includes('최댓값'), row1.answer ?? '')
  check('1 저장: 답변 영상 경로', Boolean(row1.answer_media_path), row1.answer_media_path ?? '')
  check('1 저장: 공개됨', row1.room_published === true)
  check('1 저장: 제목', row1.room_title === '1-2 셤대비2 16번', row1.room_title ?? '')
  check('1 저장: 공개 시각', Boolean(row1.room_published_at), row1.room_published_at ?? '')
  uploaded.push(row1.answer_media_path)
  const badge1 = admin.locator('li', { hasText: '16번에서 막혔어요' }).first().locator('[data-room-badge]')
  check(
    '1 관리자 목록: 공개중 배지',
    (await badge1.innerText()).includes('공개중 · 1-2 셤대비2 16번'),
    (await badge1.innerText()).slice(0, 60),
  )
  await admin.screenshot({ path: `${shotDir}/sunogong-question-room-admin-list-1024.png` })

  /* ── 사진 답변 + 공개 ── */
  const dialog2 = await openAnswer('8번 이등변삼각형이 어려워요')
  await dialog2.locator('[data-room-title-input="true"]').fill('2-1 시험대비 8번')
  await dialog2.locator('textarea').fill('밑각이 같으면 이등변삼각형이에요. 아래 풀이 사진을 봐요!')
  await dialog2.locator('input[type=file]').setInputFiles({
    name: '해설지.png',
    mimeType: 'image/png',
    buffer: files.answerPhoto,
  })
  await admin.waitForTimeout(400)
  await dialog2.getByRole('button', { name: '답변 저장' }).click()
  await admin.getByRole('dialog').waitFor({ state: 'hidden', timeout: 20000 }).catch(() => {})
  await admin.waitForTimeout(800)
  const row2 = await dbRow(q2.id)
  uploaded.push(row2.answer_media_path)
  check('2 사진 답변: 공개·제목', row2.room_published === true && row2.room_title === '2-1 시험대비 8번')

  /* ── 제목을 비우고 저장해도 오류 없이 공개 (메모 폴백) ── */
  const dialog3 = await openAnswer('메모만 있는 질문')
  await dialog3.locator('[data-room-title-input="true"]').fill('')
  await dialog3.locator('textarea').fill('메모로 제목을 대신 채우는지 확인')
  await dialog3.getByRole('button', { name: '답변 저장' }).click()
  await admin.getByRole('dialog').waitFor({ state: 'hidden', timeout: 20000 }).catch(() => {})
  await admin.waitForTimeout(800)
  const row3 = await dbRow(q3.id)
  check('3 빈 제목: 오류 없이 공개', row3.room_published === true, String(row3.room_published))
  check('3 빈 제목: 메모로 채움', row3.room_title === '메모만 있는 질문', row3.room_title ?? '')

  /* ════════════════════════════════════════════════════════════════
     2) 학생 — 홈 카드 · 목록 · 검색 · 상세
     ════════════════════════════════════════════════════════════════ */
  const context = await browser.newContext({
    viewport: { width: 360, height: 780 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    userAgent:
      'Mozilla/5.0 (Linux; Android 14; SM-P613) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  })
  let page = await context.newPage()
  const enterCode = async () => {
    await page.goto(`${base}/`, { waitUntil: 'networkidle' })
    await page.evaluate(() => localStorage.removeItem('sunogong.current-student'))
    await page.reload({ waitUntil: 'networkidle' })
    await page.waitForTimeout(600)
    for (const digit of code) {
      await page.getByRole('button', { name: digit, exact: true }).click()
    }
    await page.getByRole('button', { name: '확인', exact: true }).click()
    await page.waitForTimeout(1600)
  }

  await enterCode()
  let bodyText = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  const entryText = (await page.locator('[data-room-entry="true"]').innerText()).replace(/\s+/g, ' ')
  check('4 홈: 친구들의 질문방 카드', entryText.includes('친구들의 질문방'))
  check('4 홈: 공개 개수 3개', entryText.includes('3개'), entryText)
  check('4 홈: 질문하기 위에 있음', (await page.locator('[data-room-entry="true"]').count()) === 1)
  const entryBox = await page.locator('[data-room-entry="true"]').boundingBox()
  const questionBox = await page.getByRole('button', { name: /선오공에게 질문하기/ }).first().boundingBox()
  check(
    '4 홈: 카드가 질문하기 버튼보다 위',
    Boolean(entryBox && questionBox && entryBox.y < questionBox.y),
    `카드 y=${Math.round(entryBox?.y ?? -1)}, 질문 y=${Math.round(questionBox?.y ?? -1)}`,
  )
  await page.screenshot({ path: `${shotDir}/sunogong-question-room-home-360.png` })
  await page.locator('[data-room-entry="true"]').scrollIntoViewIfNeeded()
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${shotDir}/sunogong-question-room-home-card-360.png` })

  await page.locator('[data-room-entry="true"]').click()
  await page.locator('[data-room-list="true"]').waitFor({ timeout: 10000 })
  await page.waitForTimeout(1200)
  const listText = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  check('5 목록: 제목 3개', ['1-2 셤대비2 16번', '2-1 시험대비 8번', '메모만 있는 질문'].every((t) => listText.includes(t)))
  check('5 목록: 영상·사진 표시', listText.includes('영상') && listText.includes('사진'))
  check('5 목록: 질문자 이름 없음', !listText.includes(STUDENT_NAME) && !listText.includes('검증'))
  await page.screenshot({ path: `${shotDir}/sunogong-question-room-list-360.png` })

  /* 검색 — 공백 무시 */
  const search = page.getByLabel('질문방 제목 검색')
  await search.fill('1-2셤대비216번')
  await page.waitForTimeout(400)
  check('6 검색: 공백 없이도 찾음', (await page.locator('[data-room-item]').count()) === 1)
  await search.fill('시험대비')
  await page.waitForTimeout(400)
  check('6 검색: 일부 제목', (await page.locator('[data-room-item]').count()) === 1)
  await page.screenshot({ path: `${shotDir}/sunogong-question-room-search-360.png` })
  await search.fill('없는문제')
  await page.waitForTimeout(400)
  check(
    '6 검색: 결과 없음 안내',
    (await page.locator('body').innerText()).includes('찾는 제목이 없어요'),
  )
  await page.screenshot({ path: `${shotDir}/sunogong-question-room-empty-360.png` })
  await search.fill('')
  await page.waitForTimeout(400)

  /* 상세 — 영상 */
  await page.locator('[data-room-item]', { hasText: '1-2 셤대비2 16번' }).first().click()
  await page.locator('[data-room-detail]').waitFor({ timeout: 10000 })
  await page.waitForTimeout(2000)
  const detailText = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  check('7 상세: 제목', detailText.includes('1-2 셤대비2 16번'))
  check('7 상세: 질문 메모', detailText.includes('16번에서 막혔어요'))
  check('7 상세: 답변 글', detailText.includes('꼭짓점의 y좌표가 최댓값'))
  check('7 상세: 질문자 이름 없음', !detailText.includes(STUDENT_NAME) && !detailText.includes('검증'))
  const photo = page.locator('[data-room-detail] img[alt="문제 사진"]')
  check('7 상세: 문제 사진 로드', (await photo.count()) === 1 && (await photo.evaluate((node) => node.naturalWidth)) > 0)
  const video = page.locator('video[data-room-video="true"]')
  check('7 상세: 영상 요소', (await video.count()) === 1)
  const videoState = await video.evaluate(async (node) => {
    node.muted = true
    const meta = await new Promise((resolve) => {
      if (node.readyState >= 1) resolve(true)
      else {
        node.addEventListener('loadedmetadata', () => resolve(true), { once: true })
        setTimeout(() => resolve(false), 6000)
      }
    })
    let played = false
    try {
      await node.play()
      await new Promise((resolve) => setTimeout(resolve, 700))
      played = node.currentTime > 0 && !node.paused
      node.pause()
    } catch {
      played = false
    }
    return { meta, duration: node.duration, played, currentTime: node.currentTime }
  })
  check('7 상세: 영상 메타 로드(길이)', Boolean(videoState.meta) && videoState.duration > 0, JSON.stringify(videoState))
  check('7 상세: 영상 재생', videoState.played, JSON.stringify(videoState))
  await page.screenshot({ path: `${shotDir}/sunogong-question-room-detail-video-360.png` })

  /* 상세 — 사진 */
  await page.getByRole('button', { name: '목록으로' }).click()
  await page.waitForTimeout(600)
  await page.locator('[data-room-item]', { hasText: '2-1 시험대비 8번' }).first().click()
  await page.locator('[data-room-detail]').waitFor({ timeout: 10000 })
  await page.waitForTimeout(1500)
  const answerPhoto = page.locator('[data-room-detail] img[data-room-photo="true"]')
  check(
    '8 상세(사진): 해설지 사진 로드',
    (await answerPhoto.count()) === 1 && (await answerPhoto.evaluate((node) => node.naturalWidth)) > 0,
  )
  await page.screenshot({ path: `${shotDir}/sunogong-question-room-detail-photo-360.png` })
  await page.getByRole('button', { name: '목록으로' }).click()
  await page.waitForTimeout(400)
  await page.getByRole('button', { name: '뒤로' }).click()
  await page.waitForTimeout(1000)
  /* 영상을 재생한 화면은 이 환경의 헤드리스 크롬이 무거워하므로 새 화면으로 이어 간다 */
  await page.close().catch(() => {})
  page = await context.newPage()

  /* ════════════════════════════════════════════════════════════════
     3) 가리기 — 학생 화면에서 내려간다
     ════════════════════════════════════════════════════════════════ */
  const dialog4 = await openAnswer('16번에서 막혔어요')
  const switch4 = dialog4.locator('[data-room-publish-switch]')
  check('9 수정 창: 공개 상태 ON 으로 열림', (await switch4.getAttribute('data-room-publish-switch')) === 'on')
  check(
    '9 수정 창: 기존 제목 그대로',
    (await dialog4.locator('[data-room-title-input="true"]').inputValue()) === '1-2 셤대비2 16번',
  )
  await switch4.click()
  check('9 수정 창: 스위치 OFF', (await switch4.getAttribute('data-room-publish-switch')) === 'off')
  await dialog4.getByRole('button', { name: '답변 저장' }).click()
  await admin.getByRole('dialog').waitFor({ state: 'hidden', timeout: 20000 }).catch(() => {})
  await admin.waitForTimeout(800)
  const hiddenRow = await dbRow(q1.id)
  check('9 가리기: 공개 해제', hiddenRow.room_published === false)
  check('9 가리기: 공개 시각 지움', hiddenRow.room_published_at === null)
  check('9 가리기: 제목은 남김', hiddenRow.room_title === '1-2 셤대비2 16번', hiddenRow.room_title ?? '')
  const hiddenBadge = admin.locator('li', { hasText: '16번에서 막혔어요' }).first().locator('[data-room-badge]')
  check('9 가리기: 관리자 배지 「공개 안 함」', (await hiddenBadge.innerText()).includes('공개 안 함'))

  await enterCode()
  bodyText = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  const entryText9 = (await page.locator('[data-room-entry="true"]').innerText()).replace(/\s+/g, ' ')
  check('9 가리기: 홈 개수 2개', entryText9.includes('2개'), entryText9)
  await page.locator('[data-room-entry="true"]').click()
  await page.locator('[data-room-list="true"]').waitFor({ timeout: 10000 })
  await waitFor(async () => (await page.locator('[data-room-item]').count()) >= 2, { timeout: 10000 })
  await page.waitForTimeout(400)
  const hiddenListText = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  check('9 가리기: 목록에서 내려감', !hiddenListText.includes('1-2 셤대비2 16번'))
  check('9 가리기: 다른 질문은 그대로', hiddenListText.includes('2-1 시험대비 8번'))
  await page.getByRole('button', { name: '뒤로' }).click()
  await page.waitForTimeout(600)

  /* 다시 공개 (뒤 단계에서 사용) */
  const dialog5 = await openAnswer('16번에서 막혔어요')
  const switch5 = dialog5.locator('[data-room-publish-switch]')
  check('10 다시 열기: 가린 답변은 OFF 로 열림', (await switch5.getAttribute('data-room-publish-switch')) === 'off')
  await switch5.click()
  await dialog5.getByRole('button', { name: '답변 저장' }).click()
  await admin.getByRole('dialog').waitFor({ state: 'hidden', timeout: 20000 }).catch(() => {})
  await admin.waitForTimeout(800)
  const republished = await dbRow(q1.id)
  check('10 다시 공개: 공개·제목 유지', republished.room_published === true && republished.room_title === '1-2 셤대비2 16번')

  /* 관리자 화면의 답변 영상들이 쌓여 무거워지기 전에 닫아 둔다 (뒤 단계는 새 화면으로) */
  await admin.close().catch(() => {})

  /* ════════════════════════════════════════════════════════════════
     4) 7일 자동 정리 — 공개한 질문도 빠지지 않는다
     ════════════════════════════════════════════════════════════════ */
  const oldPhoto = await upload(`${student.id}/qr-old-${stamp}.png`, files.question, 'image/png')
  uploaded.push(oldPhoto)
  const oldRow = await run(
    supabase
      .from('study_questions')
      .insert({
        student_id: student.id,
        memo: '8일 지난 공개 질문',
        image_path: oldPhoto,
        answer: '지난 답변',
        answered_at: new Date(Date.now() - 8 * 24 * 3600 * 1000).toISOString(),
        room_title: '7일 지난 공개 질문',
        room_published: true,
        room_published_at: new Date(Date.now() - 8 * 24 * 3600 * 1000).toISOString(),
      })
      .select('*')
      .single(),
  )
  await enterCode()
  const entryText11 = (await page.locator('[data-room-entry="true"]').innerText()).replace(/\s+/g, ' ')
  check('11 7일 지난 공개 질문: 아직 목록에 있음', entryText11.includes('4개'), entryText11)

  /* 새 관리자 화면에서 정리 (오래 열어 둔 화면은 동영상이 쌓여 무거워진다) */
  const admin2 = await adminContext.newPage()
  await admin2.goto(`${base}/admin?tab=questions`, { waitUntil: 'networkidle' })
  await admin2.getByText('선오공에게 온 질문').first().waitFor({ timeout: 15000 })
  await admin2.getByRole('button', { name: '숫자 새로고침' }).click()
  await admin2.waitForTimeout(1200)
  await admin2.getByRole('button', { name: '지금 정리' }).click()
  await admin2.getByRole('dialog').getByRole('button', { name: '정리하기' }).click()
  const removed = await waitFor(async () => {
    const row = await run(supabase.from('study_questions').select('id').eq('id', oldRow.id))
    return row.length === 0
  }, { timeout: 20000 })
  check('11 7일 정리: 공개 질문도 삭제', Boolean(removed))
  const leftFiles = await run(supabase.storage.from('question-images').list(student.id))
  check('11 7일 정리: 질문 사진 파일도 삭제', !leftFiles.some((file) => file.name === oldPhoto.split('/').pop()))
  const publishedLeft = await run(
    supabase.from('study_questions').select('id').eq('student_id', student.id).eq('room_published', true),
  )
  check('11 7일 정리 뒤 공개 질문 3개', publishedLeft.length === 3, `공개 ${publishedLeft.length}개`)

  /* 무거워진 화면을 닫고 새 화면으로 마지막 확인 */
  await admin2.close().catch(() => {})
  await page.close().catch(() => {})
  page = await context.newPage()
  await enterCode()
  const entryTextAfter = (await page.locator('[data-room-entry="true"]').innerText()).replace(/\s+/g, ' ')
  check('11 7일 정리 뒤 홈 개수 3개', entryTextAfter.includes('3개'), entryTextAfter)
} catch (error) {
  failed += 1
  console.log('EXCEPTION', error instanceof Error ? error.stack : String(error))
} finally {
  if (browser) await browser.close().catch(() => {})
  /* ── 검증 데이터 정리 ─────────────────────────────────────────── */
  const questions = await run(supabase.from('study_questions').select('id,image_path,answer_media_path').eq('student_id', student.id))
  const paths = [
    ...uploaded.filter(Boolean),
    ...questions.flatMap((row) => [row.image_path, row.answer_media_path]).filter(Boolean),
  ]
  if (paths.length) {
    const unique = [...new Set(paths)]
    const { error } = await supabase.storage.from('question-images').remove(unique)
    if (error) console.log('storage remove error:', error.message)
  }
  await supabase.from('study_questions').delete().eq('student_id', student.id)
  await supabase.from('students').delete().eq('id', student.id)
  const leftQuestions = await run(supabase.from('study_questions').select('id').eq('student_id', student.id))
  const leftStudent = await run(supabase.from('students').select('id').eq('id', student.id))
  const leftQuestionDir = await run(supabase.storage.from('question-images').list(student.id))
  const leftAnswers = await run(supabase.storage.from('question-images').list('answers'))
  const stray = leftAnswers.filter((file) => file.name.includes(`qr-`))
  console.log(
    `정리: 학생 ${leftStudent.length} · 질문 ${leftQuestions.length} · 학생 폴더 파일 ${leftQuestionDir.length} · answers/qr-* ${stray.length}`,
  )
  if (leftQuestions.length || leftStudent.length || leftQuestionDir.length || stray.length) failed += 1
  console.log(failed === 0 ? 'ALL QUESTION ROOM CHECKS PASSED' : `${failed} FAILED`)
  process.exit(failed === 0 ? 0 : 1)
}
