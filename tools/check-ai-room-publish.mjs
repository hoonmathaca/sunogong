/**
 * 「AI 답변도 친구들의 질문방에」 + 선오공이 풀이 반말·짧게 — 실서비스 확인 (2026-12-07, 개발용)
 *   node tools/check-ai-room-publish.mjs [url] [screenshot-dir]
 *
 * 확인하는 것 (360×780 학생 / 1024×900 관리자)
 *   1) 중2 학생이 도형 문제 사진으로 질문 → 🤖 AI 풀이가 **짧은 반말**(존댓말 없음, 500자 안팎)로 나온다
 *      · '답:'·'스스로 확인:'까지 쓰고, '습니다/입니다/하세요/해요' 같은 존댓말이 없다
 *   2) 관리자 「✅ AI 답변으로 완료」 확인 창에 「📢 친구들의 질문방에도 올리기」 체크 + 제목 칸이 있다
 *      · 체크 → 제목 입력(미리 채워짐) → 「답변 완료 · 질문방 공개」
 *      · DB: answer = ai_answer, answered_at, room_published = true, room_title, room_published_at
 *   3) 학생 「친구들의 질문방」: 제목 검색 → 목록에 제목·과정·🤖 AI 풀이 배지 → 상세에 문제 사진 + AI 풀이 + 안내
 *      · 질문한 친구 이름은 목록·상세 어디에도 없다
 *   4) AI 풀이만 있고 선생님 답변이 없는 질문도 「답변 달기」에서 「AI 풀이만 공개」로 올릴 수 있다
 *      · DB: room_published = true, answer = null, answered_at = null → 학생 상세에 「참고용」 안내
 * 검증용 학생·질문·사진은 끝나고 모두 지운다. 운영 질문은 건드리지 않고, 끝나고 개수가 그대로인지 확인한다.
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
const waitFor = async (fn, { timeout = 20000, gap = 500 } = {}) => {
  const end = Date.now() + timeout
  while (Date.now() < end) {
    const value = await fn()
    if (value) return value
    await new Promise((resolve) => setTimeout(resolve, gap))
  }
  return null
}

/* ── 검증용 학생 (중2 — 12월 기본 과정 중2-2) ───────────────────── */
const STUDENT_NAME = 'zzAI방검증'
const beforeCountRes = await supabase.from('study_questions').select('id', { count: 'exact', head: true })
const beforeCount = beforeCountRes.count ?? 0
const existingCodes = new Set((await run(supabase.from('students').select('code'))).map((row) => row.code))
let code = ''
for (let attempt = 0; attempt < 30 && !code; attempt += 1) {
  const candidate = String(Math.floor(1000 + Math.random() * 8999))
  if (!existingCodes.has(candidate)) code = candidate
}
if (!code) throw new Error('빈 코드를 찾지 못했습니다')
const student = await run(
  supabase.from('students').insert({ name: STUDENT_NAME, code, grade: '중2' }).select('id,name,code').single(),
)
console.log(`검증용 학생 ${student.name} (${code}) ${student.id}`)

const problemPhoto = readFileSync(new URL('./fixtures/ai-geometry.png', import.meta.url))
const stamp = Date.now()
const uploadPath = `${student.id}/room-ai-${stamp}.png`
const uploaded = await supabase.storage
  .from('question-images')
  .upload(uploadPath, problemPhoto, { contentType: 'image/png', upsert: true })
if (uploaded.error) throw new Error(`사진 업로드 실패: ${uploaded.error.message}`)

const MEMO = '사다리꼴에서 EF 길이를 모르겠어요'
const ROOM_TITLE = '2-2 셤대비 16번 (AI 검증)'
const question = await run(
  supabase
    .from('study_questions')
    .insert({ student_id: student.id, memo: MEMO, image_path: uploadPath, curriculum: '중2-2' })
    .select('*')
    .single(),
)
let questionId = question.id
/* AI 풀이만 공개 확인용 두 번째 질문 — AI 글은 직접 넣는다(공개 경로만 확인) */
const onlyQuestion = await run(
  supabase
    .from('study_questions')
    .insert({
      student_id: student.id,
      memo: 'AI 풀이만 공개 확인용',
      image_path: uploadPath,
      curriculum: '중2-2',
      ai_answer: '구하는 것: EF 길이\n\n1단계: EG = 6 × 1/3 = 2 cm 야.\n답: EF = 4 cm\n\n스스로 확인: EG + GF 가 4 cm 인지 봐.',
      ai_answered_at: new Date().toISOString(),
      ai_model: 'claude-haiku-5-5',
    })
    .select('*')
    .single(),
)
const onlyId = onlyQuestion.id

let browser
try {
  /* ── 1) AI 풀이 만들기 (서버 API — 학생 버튼과 같은 경로) ────── */
  step('AI 풀이 요청')
  const started = Date.now()
  const aiRes = await fetch(`${base}/api/ask-ai`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ questionId }),
  }).then((response) => response.json())
  const aiText = (aiRes?.answer ?? '').trim()
  const aiSec = Math.round((Date.now() - started) / 1000)
  step(`AI 응답 (${aiSec}초)`)
  check('1 AI: API 성공', aiRes?.ok === true, aiRes?.error ?? '')
  console.log('---- AI 풀이 ----')
  console.log(aiText)
  console.log('-----------------')
  check('1 AI: 답까지 씀', /답\s*:/.test(aiText))
  check('1 AI: 스스로 확인까지 씀', aiText.includes('스스로 확인'))
  check('1 AI: 짧게 씀(600자 이하)', aiText.length > 0 && aiText.length <= 600, `${aiText.length}자`)
  const polite = ['습니다', '입니다', '하세요', '해요', '세요.'].filter((word) => aiText.includes(word))
  check('1 AI: 존댓말 없음(반말)', polite.length === 0, polite.join(' ') || '없음')
  const friendly = /(돼|이야|봐|야|해 봐)/.test(aiText)
  const stiff = ['이다', '한다', '하자'].filter((word) => aiText.includes(word))
  check('1 AI: 반말 어미가 보임', friendly, aiText.slice(0, 60))
  check('1 AI: 딱딱한 문어체 거의 없음(1개 이하)', stiff.length <= 1, stiff.join(' ') || '없음')
  const savedAi = await run(supabase.from('study_questions').select('*').eq('id', questionId).single())
  check('1 AI: DB 에 같은 글이 저장됨', (savedAi.ai_answer ?? '').trim() === aiText)

  browser = await chromium.launch({
    executablePath:
      process.env.PW_CHROME ?? '/workspace/tmp/pw/browsers/chromium_headless_shell-1148/chrome-linux/headless_shell',
    args: ['--no-sandbox'],
  })

  /* ── 2) 관리자 1024 — AI 답변으로 완료 + 질문방 공개 ──────────── */
  const adminContext = await browser.newContext({ viewport: { width: 1024, height: 900 } })
  const admin = await adminContext.newPage()
  await admin.goto(`${base}/admin?tab=questions`, { waitUntil: 'networkidle' })
  if (await admin.getByLabel('관리자 비밀번호').count()) {
    await admin.getByLabel('관리자 비밀번호').fill(env.VITE_ADMIN_PASSWORD)
    await admin.getByRole('button', { name: '입장' }).click()
    await admin.waitForTimeout(1200)
  }
  await admin.getByText('선오공에게 온 질문').first().waitFor({ timeout: 20000 })
  await admin.getByRole('button', { name: /^전체/ }).click()
  await admin.waitForTimeout(1200)
  const card = admin.locator('li', { hasText: MEMO }).first()
  await card.waitFor({ timeout: 20000 })
  await card.locator('[data-ai-complete]').first().click()
  const dialog = admin.getByRole('dialog').first()
  await dialog.waitFor({ timeout: 10000 })
  const checkbox = dialog.locator('[data-ai-room-publish]')
  check('2 확인 창: 질문방 올리기 체크 있음', (await checkbox.count()) === 1)
  check('2 확인 창: 기본은 꺼짐', (await checkbox.getAttribute('data-ai-room-publish')) === 'off')
  check('2 확인 창: 제목 칸은 체크 전 숨김', (await dialog.locator('[data-ai-room-title="true"]').count()) === 0)
  await checkbox.click()
  await admin.waitForTimeout(400)
  check('2 확인 창: 체크하면 켜짐', (await checkbox.getAttribute('data-ai-room-publish')) === 'on')
  const titleInput = dialog.locator('[data-ai-room-title="true"]')
  check('2 확인 창: 제목 칸 나타남', (await titleInput.count()) === 1)
  const prefilled = await titleInput.inputValue()
  check('2 확인 창: 제목 미리 채움(질문 메모)', prefilled === MEMO, prefilled)
  check('2 확인 창: AI 풀이 그대로 올라간다는 안내', (await dialog.innerText()).includes('AI 풀이'))
  await admin.screenshot({ path: `${shotDir}/sunogong-ai-room-confirm-1024.png` })
  await titleInput.fill(ROOM_TITLE)
  const confirmButton = dialog.locator('[data-ai-complete-confirm="true"]')
  check('2 확인 창: 버튼 글자에 질문방 공개', (await confirmButton.innerText()).includes('질문방 공개'))
  await confirmButton.click()
  const published = await waitFor(async () => {
    const now = await supabase
      .from('study_questions')
      .select('id,answer,answered_at,answered_by,room_published,room_title,room_published_at')
      .eq('id', questionId)
      .maybeSingle()
      .then(({ data }) => data)
    return now?.room_published ? now : null
  }, { timeout: 20000 })
  check('2 DB: 답변 완료', Boolean(published?.answered_at), published?.answered_at ?? '')
  check('2 DB: answer = AI 풀이', (published?.answer ?? '').trim() === aiText, `${(published?.answer ?? '').length}자`)
  check('2 DB: answered_by 선오공이', published?.answered_by === '선오공이', published?.answered_by ?? '')
  check('2 DB: 질문방 공개', published?.room_published === true)
  check('2 DB: 제목', published?.room_title === ROOM_TITLE, published?.room_title ?? '')
  check('2 DB: 공개 시각', Boolean(published?.room_published_at), published?.room_published_at ?? '')
  await admin.getByRole('dialog').waitFor({ state: 'hidden', timeout: 20000 }).catch(() => {})
  await admin.waitForTimeout(1200)
  const badge = admin.locator('li', { hasText: MEMO }).first().locator('[data-room-badge]')
  check('2 관리자 카드: 공개중 배지', (await badge.innerText()).includes(`공개중 · ${ROOM_TITLE}`), (await badge.innerText()).slice(0, 60))
  await admin.locator('li', { hasText: MEMO }).first().scrollIntoViewIfNeeded()
  await admin.screenshot({ path: `${shotDir}/sunogong-ai-room-admin-1024.png` })
  step('답변 완료 + 질문방 공개')

  /* ── 3) AI 풀이만 있는 질문 — 「AI 풀이만 공개」 ─────────────── */
  const onlyCard = admin.locator('li', { hasText: 'AI 풀이만 공개 확인용' }).first()
  await onlyCard.waitFor({ timeout: 20000 })
  await onlyCard.getByRole('button', { name: /답변 달기/ }).click()
  const editor = admin.getByRole('dialog').first()
  await editor.waitFor({ timeout: 10000 })
  check('3 답변 창: 공개 스위치 기본 ON', (await editor.locator('[data-room-publish-switch]').getAttribute('data-room-publish-switch')) === 'on')
  check('3 답변 창: AI 풀이 안내', (await editor.locator('[data-ai-fill="true"]').count()) === 1)
  check('3 답변 창: AI 풀이만 공개 안내', (await editor.locator('[data-room-publish-only="true"]').count()) === 1)
  /* 앞 창이 닫히는 애니메이션과 토스트가 사라지기를 기다린 뒤, 답변 창만 찍는다 */
  await admin.waitForTimeout(6000)
  await editor.screenshot({ path: `${shotDir}/sunogong-ai-room-only-1024.png` })
  const saveOnly = editor.getByRole('button', { name: 'AI 풀이만 공개' })
  check('3 답변 창: 저장 버튼이 「AI 풀이만 공개」', (await saveOnly.count()) === 1)
  await saveOnly.click()
  const onlyPublished = await waitFor(async () => {
    const now = await supabase
      .from('study_questions')
      .select('answer,answered_at,room_published,room_title')
      .eq('id', onlyId)
      .maybeSingle()
      .then(({ data }) => data)
    return now?.room_published ? now : null
  }, { timeout: 20000 })
  check('3 DB: AI 풀이만 공개됨', onlyPublished?.room_published === true)
  check('3 DB: 답변은 그대로 비어 있음', onlyPublished?.answer === null && onlyPublished?.answered_at === null, `${onlyPublished?.answer} / ${onlyPublished?.answered_at}`)
  check('3 DB: 제목은 메모로 채움', onlyPublished?.room_title === 'AI 풀이만 공개 확인용', onlyPublished?.room_title ?? '')

  /* ── 4) 학생 360 — 목록·검색·상세 ────────────────────────────── */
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
  await page.evaluate(() => localStorage.removeItem('sunogong.current-student'))
  await page.reload({ waitUntil: 'networkidle' })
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
  const entry = page.locator('[data-room-entry="true"]')
  await entry.waitFor({ timeout: 20000 })
  await entry.scrollIntoViewIfNeeded()
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${shotDir}/sunogong-ai-room-home-360.png` })
  await entry.click()
  await page.locator('[data-room-list="true"]').waitFor({ timeout: 15000 })
  await page.waitForTimeout(1500)
  const allCount = await page.locator('[data-room-item]').count()
  const allText = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  check('4 목록: 공개된 질문이 보임', allCount > 0 && allText.includes(ROOM_TITLE), `${allCount}건`)
  const search = page.getByLabel('질문방 제목 검색')
  await search.fill('2-2셤대비16번')
  await page.waitForTimeout(400)
  const items = page.locator('[data-room-item]')
  check('4 검색: 공백 없이도 1건', (await items.count()) === 1, `${await items.count()}건`)
  const listText = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  check('4 목록: 제목', listText.includes(ROOM_TITLE))
  check('4 목록: 과정 배지(중2-2)', (await page.locator('[data-room-course="중2-2"]').count()) >= 1)
  check('4 목록: AI 풀이 배지', (await page.locator('[data-room-ai="list"]').count()) >= 1)
  check('4 목록: 질문자 이름 없음', !listText.includes(STUDENT_NAME) && !listText.includes('zzAI방검증'))
  await page.screenshot({ path: `${shotDir}/sunogong-ai-room-list-360.png` })

  await items.first().click()
  await page.locator('[data-room-detail]').waitFor({ timeout: 15000 })
  await page.waitForTimeout(2500)
  const detail = page.locator('[data-room-detail]')
  const detailText = (await detail.innerText()).replace(/\s+/g, ' ')
  check('4 상세: 제목', detailText.includes(ROOM_TITLE))
  const aiHead = aiText.replace(/\s+/g, ' ').slice(0, 40)
  check('4 상세: AI 풀이 글', detailText.includes(aiHead), aiHead)
  check('4 상세: AI 풀이 배지', (await detail.locator('[data-room-ai="detail"]').count()) === 1)
  check('4 상세: 확인 안내', detailText.includes('AI가 쓴 풀이를 선생님이 확인해서 올렸어'))
  check('4 상세: 과정 배지', (await detail.locator('[data-room-course="중2-2"]').count()) === 1)
  check('4 상세: 질문자 이름 없음', !detailText.includes(STUDENT_NAME))
  const photo = detail.locator('img[alt="문제 사진"]')
  check(
    '4 상세: 문제 사진 로드',
    (await photo.count()) === 1 && (await photo.first().evaluate((node) => node.naturalWidth)) > 0,
  )
  const width = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: window.innerWidth }))
  check('4 학생 360px: 가로 넘침 없음', width.scroll <= width.inner + 1, `${width.scroll} / ${width.inner}`)
  await page.screenshot({ path: `${shotDir}/sunogong-ai-room-detail-360.png`, fullPage: true })

  /* AI 풀이만 공개한 질문 — 상세에 참고용 안내 */
  await page.getByRole('button', { name: '목록으로' }).click()
  await page.waitForTimeout(600)
  await search.fill('AI 풀이만 공개 확인용')
  await page.waitForTimeout(400)
  check('4 검색: AI 풀이만 공개한 글 1건', (await items.count()) === 1, `${await items.count()}건`)
  await items.first().click()
  await page.locator('[data-room-detail]').waitFor({ timeout: 15000 })
  await page.waitForTimeout(1500)
  const onlyDetail = await page.locator('[data-room-detail]').innerText()
  check('4 상세(AI만): AI 글 표시', onlyDetail.includes('EF = 4 cm'))
  check('4 상세(AI만): 참고용 안내', onlyDetail.includes('AI가 쓴 풀이야. 참고로 보고'))
  await page.screenshot({ path: `${shotDir}/sunogong-ai-room-detail-only-360.png`, fullPage: true })
  step('학생 화면 확인')
} catch (error) {
  failed += 1
  console.log(`FAIL 실행 오류: ${error instanceof Error ? error.message : String(error)}`)
  if (error instanceof Error && error.stack) console.log(error.stack.split('\n').slice(0, 6).join('\n'))
} finally {
  await browser?.close().catch(() => {})
  /* ── 검증 데이터 정리 ─────────────────────────────────────────── */
  const rows = await run(
    supabase.from('study_questions').select('id,image_path,answer_media_path').eq('student_id', student.id),
  )
  const paths = [...new Set(rows.flatMap((row) => [row.image_path, row.answer_media_path]).filter(Boolean))]
  if (paths.length) await supabase.storage.from('question-images').remove(paths)
  await supabase.from('study_questions').delete().eq('student_id', student.id)
  await supabase.from('students').delete().eq('id', student.id)
  const leftQuestions = await run(supabase.from('study_questions').select('id').eq('student_id', student.id))
  const leftStudent = await run(supabase.from('students').select('id').eq('id', student.id))
  const leftFiles = await run(supabase.storage.from('question-images').list(student.id))
  const after = await run(supabase.from('study_questions').select('id'))
  check(
    '5 정리: 검증용 학생·질문·사진 0건',
    leftQuestions.length === 0 && leftStudent.length === 0 && leftFiles.length === 0,
    `질문 ${leftQuestions.length} · 학생 ${leftStudent.length} · 사진 ${leftFiles.length}`,
  )
  check('5 정리: 운영 질문 수 그대로', after.length === beforeCount, `${beforeCount} → ${after.length}`)
  console.log(failed === 0 ? 'ALL AI QUESTION ROOM CHECKS PASSED' : `${failed} FAILED`)
  if (failed > 0) process.exitCode = 1
}
