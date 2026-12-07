/**
 * AI 풀이 끊김 수정 + 관리자 「✅ AI 답변으로 완료」 실서비스 확인 (2026-12-07, 개발용)
 *   node tools/check-ai-complete.mjs [url] [screenshot-dir]
 *
 * 확인하는 것 (360×780 학생 / 1024×900 관리자)
 *   1) 도형 문제(사다리꼴 EF) 사진으로 질문 → 🤖 AI 풀이가 **중간에 끊기지 않고** 끝까지(답·스스로 확인) 나온다
 *      · 화면에 보이는 글자 수 = DB ai_answer 길이
 *   2) 관리자 질문함 카드에서 AI 풀이 **전문**이 잘리지 않고 보인다(기본 펼침, data-ai-chars = DB 길이)
 *   3) 「✅ AI 답변으로 완료」 → 확인 창 → 답변 완료 저장
 *      · DB: answer = ai_answer, answered_at 채워짐, answered_by '선오공이'
 *      · 관리자 카드: 「답변 완료」 배지, 완료 버튼 사라짐
 *      · 학생 화면: 「답변 완료」 + 선생님 답변에 AI 풀이 전문 + AI 칸 중복 없음
 *   4) DB answer 한도 8,000자로 넓어진 것 확인(3,000자 저장 성공)
 * 검증용 학생·질문·사진·3,000자 시험 행은 끝나고 모두 지운다 (실제 학생 데이터는 건드리지 않는다).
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

/* ── 검증용 학생 (중2 — 12월이면 기본 과정이 중2-2) ──────────────── */
const STUDENT_NAME = 'zzAI완료검증'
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

const MEMO = '사다리꼴에서 EF 길이를 모르겠어요'
const problemPhoto = readFileSync(new URL('./fixtures/ai-geometry.png', import.meta.url))

let browser
let questionId = null
let limitRowId = null
let longQuestion = null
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
  const signIn = async () => {
    await page.goto(`${base}/`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(800)
    if (await page.getByRole('button', { name: '확인', exact: true }).isVisible().catch(() => false)) {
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
    }
  }
  await signIn()
  step('로그인')

  /* 1) 질문 올리기 — 도형 사진 + 메모 (과정은 학년 기본 중2-2) */
  await page.getByRole('button', { name: /선오공에게 질문하기/ }).first().click()
  await page.waitForTimeout(1400)
  const picker = page.locator('[data-course-picker="true"]').first()
  await picker.waitFor({ timeout: 10000 })
  const course = await picker.locator('[data-course-selected]').first().getAttribute('data-course-selected')
  check('1 질문: 중2 기본 과정(중2-2)', course === '중2-2', course ?? '')
  await page.locator('input[type=file]').first().setInputFiles({
    name: '사다리꼴_EF.png',
    mimeType: 'image/png',
    buffer: problemPhoto,
  })
  await page.waitForTimeout(1500)
  await page.locator('input[placeholder="예) 3번 문제에서 막혔어요"]').fill(MEMO)
  await page.waitForTimeout(300)
  await page.getByRole('button', { name: '질문 올리기' }).click()
  const posted = await waitFor(async () => (await page.getByText('✅ 질문을 올렸어요!').count()) > 0, { timeout: 40000 })
  check('1 질문: 올라감', Boolean(posted))
  const row = await waitFor(
    async () =>
      await supabase
        .from('study_questions')
        .select('*')
        .eq('student_id', student.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
        .then(({ data }) => (data?.id ? data : null)),
    { timeout: 15000 },
  )
  if (!row) throw new Error('질문이 DB 에 저장되지 않았습니다')
  questionId = row.id
  check('1 질문: 과정 중2-2 저장', row.curriculum === '중2-2', row.curriculum ?? '')
  step('질문 등록')

  /* 2) 🤖 AI에게 물어보기 — 끝까지 쓰는지 */
  const askButton = page.locator('[data-ai-ask]').first()
  await askButton.waitFor({ timeout: 10000 })
  const askedAt = Date.now()
  await askButton.click()
  const answerShown = await waitFor(
    async () => ((await page.locator('[data-ai-answer]').first().isVisible().catch(() => false)) ? true : null),
    { timeout: 180000, gap: 1000 },
  )
  const tookSec = Math.round((Date.now() - askedAt) / 1000)
  step(`AI 응답 확인 (${tookSec}초)`)
  check('2 AI: 풀이가 화면에 나옴', Boolean(answerShown), `${tookSec}초`)
  const screenText = answerShown ? await page.locator('[data-ai-answer]').first().innerText() : ''
  const saved = await run(supabase.from('study_questions').select('*').eq('id', questionId).single())
  const aiText = (saved.ai_answer ?? '').trim()
  console.log('---- AI 풀이 ----')
  console.log(aiText)
  console.log('-----------------')
  check('2 AI: DB 에 저장됨', aiText.length > 200, `${aiText.length}자`)
  check('2 AI: 화면 글자 수 = DB 길이', screenText.includes(aiText), `${screenText.length} / ${aiText.length}`)
  const lastLine = aiText.split('\n').map((line) => line.trim()).filter(Boolean).pop() ?? ''
  check('2 AI: 답까지 씀', /답\s*:/.test(aiText), lastLine.slice(0, 60))
  check('2 AI: 스스로 확인까지 씀', aiText.includes('스스로 확인'), '')
  check('2 AI: 마지막 줄이 완결된 문장', /[.!?。]|cm|센티|원|개$/.test(lastLine) && !/[.…]{2,}$/.test(lastLine), lastLine.slice(-40))
  check('2 AI: 중간에 끊긴 표시 없음', !aiText.endsWith('…') && !aiText.endsWith('...'), aiText.slice(-20))
  check('2 AI: 길이 한도(8,000자) 안', aiText.length <= 8000, `${aiText.length}자`)
  await page.waitForTimeout(800)
  await page.screenshot({ path: `${shotDir}/sunogong-ai-complete-student-360.png`, fullPage: true })

  /* 3) 관리자 1024 — AI 풀이 전문 + ✅ AI 답변으로 완료 */
  step('학생 화면 스크린샷')
  const adminContext = await browser.newContext({ viewport: { width: 1024, height: 900 } })
  const admin = await adminContext.newPage()
  await admin.goto(`${base}/admin?tab=questions`, { waitUntil: 'networkidle' })
  if (await admin.getByLabel('관리자 비밀번호').count()) {
    await admin.getByLabel('관리자 비밀번호').fill(env.VITE_ADMIN_PASSWORD)
    await admin.getByRole('button', { name: '입장' }).click()
    await admin.waitForTimeout(1200)
  }
  await admin.getByText('선오공에게 온 질문').first().waitFor({ timeout: 20000 })
  step('관리자 질문함 열림')
  await admin.getByRole('button', { name: /^전체/ }).click()
  await admin.waitForTimeout(1200)
  const card = admin.locator('li', { hasText: MEMO }).first()
  await card.waitFor({ timeout: 20000 })
  step('관리자 카드 찾음')
  const box = card.locator('[data-ai-box="true"]').first()
  check('3 관리자: AI 풀이 칸이 있다', (await box.count()) === 1)
  check('3 관리자: 칸은 기본 펼침', (await box.getAttribute('data-ai-expanded')) === 'on')
  check('3 관리자: 칸 글자 수 = DB', Number(await box.getAttribute('data-ai-chars')) === aiText.length, `${await box.getAttribute('data-ai-chars')} / ${aiText.length}`)
  const boxText = await box.locator('[data-ai-text="true"]').innerText()
  check('3 관리자: AI 풀이 전문이 잘리지 않고 보임', boxText.includes(aiText), `${boxText.length}자`)
  const clampClass = await box.locator('[data-ai-text="true"]').getAttribute('class')
  check('3 관리자: 접힘(line-clamp) 아님', !clampClass.includes('line-clamp'))
  const boxMetrics = await box.locator('[data-ai-text="true"]').evaluate((el) => ({
    client: el.clientHeight,
    scroll: el.scrollHeight,
    overflowY: getComputedStyle(el).overflowY,
  }))
  check(
    '3 관리자: 긴 글은 칸 안에서 스크롤',
    boxMetrics.scroll <= boxMetrics.client + 1 || boxMetrics.overflowY === 'auto',
    `client ${boxMetrics.client} · scroll ${boxMetrics.scroll} · ${boxMetrics.overflowY}`,
  )
  await card.scrollIntoViewIfNeeded()
  await admin.waitForTimeout(400)
  await admin.screenshot({ path: `${shotDir}/sunogong-ai-admin-full-1024.png` })
  step('관리자 전문 확인')

  const completeButton = card.locator('[data-ai-complete]').first()
  check('3 관리자: 「✅ AI 답변으로 완료」 버튼', (await completeButton.count()) === 1)
  check('3 관리자: 카드 상태 답변 대기', (await card.innerText()).includes('답변 대기'))
  await completeButton.click()
  const dialog = admin.getByRole('dialog').first()
  await dialog.waitFor({ timeout: 10000 })
  const dialogText = await dialog.innerText()
  check('3 확인 창: 제목', dialogText.includes('AI 답변으로 답변 완료할까요?'))
  check('3 확인 창: AI 풀이 전문 보임', dialogText.includes(aiText.slice(0, 80)))
  check('3 확인 창: 질문방에 안 올라간다는 안내', dialogText.includes('친구들의 질문방에는 올라가지 않아요'))
  await admin.screenshot({ path: `${shotDir}/sunogong-ai-complete-confirm-1024.png` })
  step('확인 창')
  await dialog.locator('[data-ai-complete-confirm="true"]').click()
  const answered = await waitFor(async () => {
    const now = await supabase
      .from('study_questions')
      .select('id,answer,answered_at,answered_by,room_published')
      .eq('id', questionId)
      .maybeSingle()
      .then(({ data }) => data)
    return now?.answered_at ? now : null
  }, { timeout: 20000 })
  check('3 DB: answered_at 채워짐', Boolean(answered?.answered_at), answered?.answered_at ?? '')
  check('3 DB: answer = AI 풀이 전문', (answered?.answer ?? '').trim() === aiText, `${(answered?.answer ?? '').length}자`)
  check('3 DB: answered_by 선오공이', answered?.answered_by === '선오공이', answered?.answered_by ?? '')
  check('3 DB: 질문방에는 안 올림', answered?.room_published === false, String(answered?.room_published))
  const cardAfter = admin.locator('li', { hasText: MEMO }).first()
  await admin.waitForTimeout(1500)
  const cardAfterText = await cardAfter.innerText()
  check('3 관리자: 카드 「답변 완료」', cardAfterText.includes('답변 완료'))
  check('3 관리자: 완료 버튼 사라짐', (await cardAfter.locator('[data-ai-complete]').count()) === 0)
  check('3 관리자: 답변 칸에 AI 풀이 전문', cardAfterText.includes(aiText.slice(-60)))
  await cardAfter.scrollIntoViewIfNeeded()
  await admin.waitForTimeout(400)
  await admin.screenshot({ path: `${shotDir}/sunogong-ai-complete-admin-1024.png` })
  await adminContext.close()
  step('답변 완료 저장/확인')

  /* 4) 학생 화면 — 답변 완료 + 선생님 답변(AI 전문) + AI 칸 중복 없음 */
  await signIn()
  await page.getByRole('button', { name: /선오공에게 질문하기/ }).first().click()
  await page.waitForTimeout(2000)
  const card360 = page.locator('li', { hasText: MEMO }).first()
  await card360.waitFor({ timeout: 20000 })
  const card360Text = await card360.innerText()
  check('4 학생: 「답변 완료」 배지', card360Text.includes('답변 완료'))
  check('4 학생: 선생님 답변에 AI 풀이 전문', card360Text.includes(aiText.slice(0, 60)) && card360Text.includes(aiText.slice(-40)))
  check('4 학생: AI 칸 중복 없음', (await card360.locator('[data-ai-answer]').count()) === 0)
  check('4 학생: 확인 문구', (await card360.locator('[data-ai-answer-adopted]').count()) === 1)
  const width = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: window.innerWidth }))
  check('4 학생 360px: 가로 넘침 없음', width.scroll <= width.inner + 1, `${width.scroll} / ${width.inner}`)
  await page.screenshot({ path: `${shotDir}/sunogong-ai-complete-student-answered-360.png`, fullPage: true })
  step('학생 답변 완료 확인')

  /* 5) DB answer 한도 8,000자 (마이그레이션 확인) — 시험 행 하나 만들고 3,000자 저장 */
  const limitRow = await run(
    supabase
      .from('study_questions')
      .insert({ student_id: student.id, memo: '한도 확인용', image_path: 'verify/limit.txt' })
      .select('id')
      .single(),
  )
  limitRowId = limitRow.id
  const longText = '가'.repeat(3000)
  const limitUpdate = await supabase.from('study_questions').update({ answer: longText }).eq('id', limitRowId).select('id,answer').single()
  check('5 DB: 3,000자 답변 저장(한도 8,000)', !limitUpdate.error && (limitUpdate.data?.answer ?? '').length === 3000, limitUpdate.error?.message ?? '')
  const tooLong = await supabase.from('study_questions').update({ answer: '가'.repeat(8001) }).eq('id', limitRowId)
  check('5 DB: 8,001자는 여전히 막힘', Boolean(tooLong.error), tooLong.error?.message ?? '')
  await supabase.from('study_questions').delete().eq('id', limitRowId)
  limitRowId = null

  /* 6) 긴 풀이(문제 3개) — 예전에 1,600토큰에서 끊기던 상황. 서버 API 로 직접 확인 */
  const longPhoto = readFileSync(new URL('./fixtures/ai-geometry-long.png', import.meta.url))
  const longPath = `${student.id}/long-${Date.now()}.png`
  const upload = await supabase.storage.from('question-images').upload(longPath, longPhoto, { contentType: 'image/png' })
  if (upload.error) throw new Error(`긴 풀이 사진 업로드 실패: ${upload.error.message}`)
  const longRow = await run(
    supabase
      .from('study_questions')
      .insert({
        student_id: student.id,
        memo: '1, 2, 3번 모두 단계별로 자세히 풀어 주세요',
        image_path: longPath,
        curriculum: '중2-2',
      })
      .select('*')
      .single(),
  )
  longQuestion = { id: longRow.id, path: longPath }
  const longStarted = Date.now()
  const longRes = await fetch(`${base}/api/ask-ai`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ questionId: longRow.id }),
  }).then((response) => response.json())
  const longSec = Math.round((Date.now() - longStarted) / 1000)
  const longAnswer = (longRes?.answer ?? '').trim()
  check('6 긴 풀이: API 성공', longRes?.ok === true, longRes?.error ?? '')
  check('6 긴 풀이: 1,000자 넘게 씀', longAnswer.length > 1000, `${longAnswer.length}자 · ${longSec}초`)
  const longTail = longAnswer.split('\n').map((line) => line.trim()).filter(Boolean).pop() ?? ''
  check('6 긴 풀이: 답까지 씀', /답\s*:/.test(longAnswer))
  check('6 긴 풀이: 스스로 확인까지 씀', longAnswer.includes('스스로 확인'))
  check('6 긴 풀이: 마지막 줄 완결', /[.!?。]|cm|원|개$/.test(longTail) && !/[.…]{2,}$/.test(longTail), longTail.slice(-40))
  check('6 긴 풀이: 끊긴 표시 없음', !longAnswer.endsWith('…') && !longAnswer.endsWith('...'))
  const longSaved = await run(supabase.from('study_questions').select('ai_answer,ai_model').eq('id', longRow.id).single())
  check('6 긴 풀이: DB 에 같은 글이 저장됨', (longSaved.ai_answer ?? '').trim() === longAnswer)
  console.log('---- 긴 풀이 끝부분 ----')
  console.log(longAnswer.slice(-400))
  console.log('------------------------')
  await supabase.from('study_questions').delete().eq('id', longRow.id)
  await supabase.storage.from('question-images').remove([longPath])
  longQuestion = null
} catch (error) {
  failed += 1
  console.log(`FAIL 실행 오류: ${error instanceof Error ? error.message : String(error)}`)
} finally {
  await browser?.close().catch(() => {})

  /* ── 검증용 데이터 정리 ─────────────────────────────────────── */
  if (limitRowId) await supabase.from('study_questions').delete().eq('id', limitRowId)
  if (longQuestion) {
    await supabase.from('study_questions').delete().eq('id', longQuestion.id)
    await supabase.storage.from('question-images').remove([longQuestion.path])
  }
  if (questionId) {
    const row = await supabase.from('study_questions').select('id,image_path').eq('id', questionId).maybeSingle()
    await supabase.from('study_questions').delete().eq('id', questionId)
    const path = row?.data?.image_path
    if (path) await supabase.storage.from('question-images').remove([path])
  }
  await supabase.from('students').delete().eq('id', student.id)
  const left = await supabase.from('students').select('id').eq('id', student.id)
  const leftQuestions = await supabase.from('study_questions').select('id').eq('student_id', student.id)
  const leftFiles = await supabase.storage.from('question-images').list(student.id)
  check(
    '6 정리: 검증용 학생·질문·사진 0건',
    (left?.length ?? 0) === 0 && (leftQuestions?.length ?? 0) === 0 && (leftFiles?.length ?? 0) === 0,
    `학생 ${left?.length ?? 0} · 질문 ${leftQuestions?.length ?? 0} · 사진 ${leftFiles?.length ?? 0}`,
  )
  console.log(failed === 0 ? 'ALL AI COMPLETE CHECKS PASSED' : `${failed} FAILED`)
  if (failed > 0) process.exitCode = 1
}
