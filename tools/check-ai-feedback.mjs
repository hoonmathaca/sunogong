/**
 * AI 풀이 「😊 이해가 됐어요 / 🤔 그래도 모르겠어요」 실서비스 확인 (2026-12-08, 개발용)
 *   node tools/check-ai-feedback.mjs [url] [screenshot-dir]
 *
 * 확인하는 것 (360×780 학생 / 1024×900 관리자)
 *   1) AI 풀이가 있고 선생님 답변이 아직 없는 질문 카드에만 두 버튼이 보인다
 *   2) 😊 이해가 됐어요 → DB ai_feedback='understood'·ai_feedback_at 채워짐, 카드가 「😊 AI 이해 완료」로 바뀌고
 *      "선생님 답변을 기다리지 않아도 돼요" 안내 + 「그래도 모르겠어요로 바꾸기」
 *   3) 그래도 모르겠어요로 바꾸기 → DB 'still_confused', 카드가 「🙋 선생님 확인 중」
 *   4) 관리자 질문함 답변 대기에서 🙋 카드가 맨 위로 올라오고 붉은 표시가 붙는다 (😊 카드는 아래로)
 *   5) DB 함수가 남의 질문·이미 답한 질문·AI 풀이 없는 질문의 표시를 막는다
 *   6) 선생님 답변이 달린 질문에는 두 버튼이 없다
 * 검증용 학생·질문·사진은 끝나고 모두 지운다 (실제 학생 데이터는 건드리지 않는다).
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
const rowOf = (id) =>
  supabase
    .from('study_questions')
    .select('id, ai_feedback, ai_feedback_at, answered_at, student_id')
    .eq('id', id)
    .maybeSingle()
    .then(({ data }) => data)

/* ── 검증용 학생 ─────────────────────────────────────────────────── */
const STUDENT_NAME = 'zzAI반응검증'
const existingCodes = new Set((await run(supabase.from('students').select('code'))).map((row) => row.code))
let code = ''
for (let attempt = 0; attempt < 40 && !code; attempt += 1) {
  const candidate = String(Math.floor(1000 + Math.random() * 8999))
  if (!existingCodes.has(candidate)) code = candidate
}
if (!code) throw new Error('빈 코드를 찾지 못했습니다')
const student = await run(
  supabase.from('students').insert({ name: STUDENT_NAME, code, grade: '중2' }).select('id,name,code').single(),
)
const otherStudent = await run(
  supabase
    .from('students')
    .insert({ name: 'zzAI반응남', code: String(Number(code) + 1).padStart(4, '0'), grade: '중2' })
    .select('id')
    .single(),
)
console.log(`검증용 학생 ${student.name} (${code}) ${student.id}`)

const MEMO_CONFUSED = 'AI 반응 검증 · 사다리꼴 EF 길이'
const MEMO_PLAIN = 'AI 반응 검증 · 😊 표시할 질문'
const MEMO_PLAIN2 = 'AI 반응 검증 · 아직 표시 없음'
const MEMO_ANSWERED = 'AI 반응 검증 · 선생님 답변 완료'
const AI_ANSWER =
  '1단계. 사다리꼴에서 윗변과 아랫변에 평행한 선분 EF를 긋습니다.\n2단계. 삼각형 두 개로 나눠 닮음을 봅니다.\n3단계. 비례식 3 : 5 = 2 : x 를 풉니다.\n답: EF = 4cm'

const problemPhoto = readFileSync(new URL('./fixtures/ai-geometry.png', import.meta.url))
const uploadedPaths = []
const questionIds = []
let browser

const insertQuestion = async ({ memo, aiAnswer, createdAt, answeredAt }) => {
  const path = `${student.id}/feedback-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.png`
  const upload = await supabase.storage.from('question-images').upload(path, problemPhoto, { contentType: 'image/png' })
  if (upload.error) throw new Error(`사진 업로드 실패: ${upload.error.message}`)
  uploadedPaths.push(path)
  const row = await run(
    supabase
      .from('study_questions')
      .insert({
        student_id: student.id,
        memo,
        image_path: path,
        curriculum: '중2-2',
        ai_answer: aiAnswer,
        ai_answered_at: createdAt,
        ai_model: 'claude-haiku-5-5',
        created_at: createdAt,
        ...(answeredAt ? { answer: aiAnswer, answered_at: answeredAt, answered_by: '선오공이' } : {}),
      })
      .select('*')
      .single(),
  )
  questionIds.push(row.id)
  return row
}

try {
  /* 0) 준비 — 반응 확인용 질문 3개 (🤔 표시할 것 / 표시 없음 / 이미 답변 완료) */
  const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString()
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString()
  const mainQuestion = await insertQuestion({ memo: MEMO_CONFUSED, aiAnswer: AI_ANSWER, createdAt: twoHoursAgo })
  const plainQuestion = await insertQuestion({ memo: MEMO_PLAIN, aiAnswer: AI_ANSWER, createdAt: oneHourAgo })
  const plain2Question = await insertQuestion({
    memo: MEMO_PLAIN2,
    aiAnswer: AI_ANSWER,
    createdAt: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
  })
  const answeredQuestion = await insertQuestion({
    memo: MEMO_ANSWERED,
    aiAnswer: AI_ANSWER,
    createdAt: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
    answeredAt: new Date(Date.now() - 20 * 60 * 1000).toISOString(),
  })
  console.log(`질문 4개 준비 ${mainQuestion.id} / ${plainQuestion.id} / ${plain2Question.id} / ${answeredQuestion.id}`)
  step('준비')

  /* 5-a) DB 함수가 남의 질문 표시를 막는지 */
  const notMine = await supabase.rpc('set_question_ai_feedback', {
    p_question_id: mainQuestion.id,
    p_student_id: otherStudent.id,
    p_feedback: 'understood',
  })
  check('5 DB: 남의 질문은 막힘(question_not_owner)', /question_not_owner/.test(notMine.error?.message ?? ''), notMine.error?.message ?? 'no error')
  const answeredTry = await supabase.rpc('set_question_ai_feedback', {
    p_question_id: answeredQuestion.id,
    p_student_id: student.id,
    p_feedback: 'understood',
  })
  check('5 DB: 이미 답한 질문은 막힘(question_already_answered)', /question_already_answered/.test(answeredTry.error?.message ?? ''), answeredTry.error?.message ?? 'no error')
  const badValue = await supabase.rpc('set_question_ai_feedback', {
    p_question_id: mainQuestion.id,
    p_student_id: student.id,
    p_feedback: 'maybe',
  })
  check('5 DB: 이상한 값은 막힘(ai_feedback_invalid)', /ai_feedback_invalid/.test(badValue.error?.message ?? ''), badValue.error?.message ?? 'no error')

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
  await page.getByRole('button', { name: /선오공에게 질문하기/ }).first().click()
  await page.waitForTimeout(2200)

  /* 1) 카드 — 두 버튼이 AI 풀이 아래에 있다 */
  const mainCard = page.locator('li', { hasText: MEMO_CONFUSED }).first()
  await mainCard.waitFor({ timeout: 25000 })
  const cardText = await mainCard.innerText()
  check('1 학생: 처음 상태는 「답변 대기」', cardText.includes('답변 대기') && !cardText.includes('선생님 확인 중'), cardText.split('\n')[0])
  const understoodButton = mainCard.locator('[data-ai-feedback-option="understood"]').first()
  const confusedButton = mainCard.locator('[data-ai-feedback-option="still_confused"]').first()
  check('1 학생: 「😊 이해가 됐어요」 버튼', (await understoodButton.count()) === 1 && (await understoodButton.innerText()).includes('😊 이해가 됐어요'))
  check('1 학생: 「🤔 그래도 모르겠어요」 버튼', (await confusedButton.count()) === 1 && (await confusedButton.innerText()).includes('🤔 그래도 모르겠어요'))
  const answeredCard = page.locator('li', { hasText: MEMO_ANSWERED }).first()
  check('6 학생: 선생님 답변 완료 카드에는 버튼 없음', (await answeredCard.locator('[data-ai-feedback-option]').count()) === 0)
  step('카드·버튼 확인')

  /* 2) 😊 이해가 됐어요 */
  await understoodButton.click()
  const understoodRow = await waitFor(async () => {
    const now = await rowOf(mainQuestion.id)
    return now?.ai_feedback === 'understood' ? now : null
  }, { timeout: 15000 })
  check('2 DB: ai_feedback = understood', understoodRow?.ai_feedback === 'understood', understoodRow?.ai_feedback ?? '')
  check('2 DB: ai_feedback_at 채워짐', Boolean(understoodRow?.ai_feedback_at), understoodRow?.ai_feedback_at ?? '')
  await page.waitForTimeout(600)
  const understoodCardText = await page.locator('li', { hasText: MEMO_CONFUSED }).first().innerText()
  check('2 학생: 카드 「😊 AI 이해 완료」', understoodCardText.includes('😊 AI 이해 완료'), understoodCardText.split('\n')[0])
  check('2 학생: 안내 문구', understoodCardText.includes('😊 이해됐어요! 선생님 답변을 기다리지 않아도 돼요.'))
  check('2 학생: 「그래도 모르겠어요로 바꾸기」', understoodCardText.includes('그래도 모르겠어요로 바꾸기'))
  const countUnderstood = await page.locator('[data-question-count="ai-understood"]').first().innerText().catch(() => '')
  check('2 학생: 상단 카운트에 😊 AI 이해', countUnderstood.includes('😊 AI 이해'), countUnderstood)
  await page.screenshot({ path: `${shotDir}/sunogong-ai-feedback-student-360.png`, fullPage: true })
  step('😊 이해 확인')

  /* 3) 그래도 모르겠어요로 바꾸기 */
  await page.locator('li', { hasText: MEMO_CONFUSED }).first().locator('[data-ai-feedback-switch="still_confused"]').first().click()
  const confusedRow = await waitFor(async () => {
    const now = await rowOf(mainQuestion.id)
    return now?.ai_feedback === 'still_confused' ? now : null
  }, { timeout: 15000 })
  check('3 DB: ai_feedback = still_confused', confusedRow?.ai_feedback === 'still_confused', confusedRow?.ai_feedback ?? '')
  await page.waitForTimeout(600)
  const confusedCardText = await page.locator('li', { hasText: MEMO_CONFUSED }).first().innerText()
  check('3 학생: 카드 「🙋 선생님 확인 중」', confusedCardText.includes('🙋 선생님 확인 중'), confusedCardText.split('\n')[0])
  check('3 학생: 안내 문구', confusedCardText.includes('🙋 선생님께 다시 물어봤어요. 선생님이 확인하고 답해 주실 거예요.'))
  check('3 학생: 「이해됐어요로 바꾸기」', confusedCardText.includes('이해됐어요로 바꾸기'))
  const countNeeds = await page.locator('[data-question-count="needs-teacher"]').first().innerText().catch(() => '')
  check('3 학생: 상단 카운트에 🙋 선생님 확인', countNeeds.includes('🙋 선생님 확인'), countNeeds)
  const stillOk = await rowOf(plainQuestion.id)
  check('3 DB: 표시 안 한 질문은 그대로 null', (stillOk?.ai_feedback ?? null) === null, String(stillOk?.ai_feedback))

  /* 3-b) 다른 질문은 😊 로 표시해 두고 관리자 화면에서 두 종류를 함께 본다 */
  const understoodMine = await supabase.rpc('set_question_ai_feedback', {
    p_question_id: plainQuestion.id,
    p_student_id: student.id,
    p_feedback: 'understood',
  })
  check('3 DB: 두 번째 질문은 understood 로 저장', !understoodMine.error && understoodMine.data?.ai_feedback === 'understood', understoodMine.error?.message ?? String(understoodMine.data?.ai_feedback))
  const width = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: window.innerWidth }))
  check('3 학생 360px: 가로 넘침 없음', width.scroll <= width.inner + 1, `${width.scroll} / ${width.inner}`)
  await page.screenshot({ path: `${shotDir}/sunogong-ai-feedback-student-360.png`, fullPage: true })
  step('🤔 모르겠어요 확인')

  /* 4) 관리자 1024 — 🙋 카드가 맨 위, 붉은 표시 */
  const adminContext = await browser.newContext({ viewport: { width: 1024, height: 900 } })
  const admin = await adminContext.newPage()
  await admin.goto(`${base}/admin?tab=questions`, { waitUntil: 'networkidle' })
  if (await admin.getByLabel('관리자 비밀번호').count()) {
    await admin.getByLabel('관리자 비밀번호').fill(env.VITE_ADMIN_PASSWORD)
    await admin.getByRole('button', { name: '입장' }).click()
    await admin.waitForTimeout(1200)
  }
  await admin.getByText('선오공에게 온 질문').first().waitFor({ timeout: 25000 })
  await admin.getByRole('button', { name: /^답변 대기/ }).click()
  await admin.waitForTimeout(1800)
  const adminCards = admin.locator('li').filter({ has: admin.locator('[data-admin-question-state]') })
  const firstCard = adminCards.first()
  await firstCard.waitFor({ timeout: 20000 })
  const firstText = await firstCard.innerText()
  check('4 관리자: 맨 위 카드가 🙋 질문', firstText.includes(MEMO_CONFUSED), firstText.split('\n')[0])
  check('4 관리자: 붉은 표시 「선생님 확인 필요」', (await firstCard.locator('[data-admin-question-flag="needs-teacher"]').count()) === 1)
  const plain2Card = adminCards.filter({ hasText: MEMO_PLAIN2 }).first()
  check('4 관리자: 표시 없는 카드에 붉은 표시 없음', (await plain2Card.locator('[data-admin-question-flag="needs-teacher"]').count()) === 0)
  const plainState = await plain2Card.locator('[data-admin-question-state]').first().getAttribute('data-admin-question-state')
  check('4 관리자: 표시 없는 카드는 「답변 대기」', plainState === 'waiting', plainState ?? '')
  const mainState = await firstCard.locator('[data-admin-question-state]').first().getAttribute('data-admin-question-state')
  check('4 관리자: 🙋 카드 상태값', mainState === 'needs_teacher', mainState ?? '')
  /* 😊 카드는 초록 표시가 붙고, 표시 없는 카드보다 아래에 온다 */
  const understoodCard = adminCards.filter({ hasText: MEMO_PLAIN }).first()
  check('4 관리자: 😊 카드에 초록 표시 「AI 풀이로 이해됨」', (await understoodCard.locator('[data-admin-question-flag="ai-understood"]').count()) === 1)
  const understoodState = await understoodCard.locator('[data-admin-question-state]').first().getAttribute('data-admin-question-state')
  check('4 관리자: 😊 카드 상태값', understoodState === 'ai_understood', understoodState ?? '')
  const orderText = await adminCards.allInnerTexts()
  const indexOf = (memo) => orderText.findIndex((text) => text.includes(memo))
  check(
    '4 관리자: 순서(🙋 → 표시 없음 → 😊)',
    indexOf(MEMO_CONFUSED) < indexOf(MEMO_PLAIN2) && indexOf(MEMO_PLAIN2) < indexOf(MEMO_PLAIN),
    `${indexOf(MEMO_CONFUSED)} / ${indexOf(MEMO_PLAIN2)} / ${indexOf(MEMO_PLAIN)}`,
  )
  const scopeChips = admin.locator('[data-admin-waiting-scope-chip]')
  check('4 관리자: 답변 대기 안에 🙋/😊 칩', (await scopeChips.count()) === 3)
  const needsChipText = await admin.locator('[data-admin-waiting-scope-chip="needs"]').first().innerText().catch(() => '')
  check('4 관리자: 🙋 칩 숫자', needsChipText.includes('🙋 선생님 확인 1'), needsChipText)
  await admin.locator('[data-admin-waiting-scope-chip="understood"]').first().click()
  await admin.waitForTimeout(900)
  const understoodOnly = await adminCards.count()
  check('4 관리자: 😊 칩을 누르면 해당 카드만', understoodOnly === 1, `${understoodOnly}장`)
  const understoodOnlyText = await adminCards.first().innerText()
  check('4 관리자: 😊 칩 결과가 이해됨 카드', understoodOnlyText.includes(MEMO_PLAIN))
  await admin.locator('[data-admin-waiting-scope-chip="needs"]').first().click()
  await admin.waitForTimeout(900)
  const needsOnly = await adminCards.first().innerText()
  check('4 관리자: 🙋 칩을 누르면 확인 필요 카드만', needsOnly.includes(MEMO_CONFUSED))
  await admin.screenshot({ path: `${shotDir}/sunogong-ai-feedback-admin-1024.png` })
  step('관리자 확인')
  await adminContext.close()

  /* 6-b) 선생님 답변이 달리면 학생 화면에서 버튼이 사라진다 */
  await run(
    supabase
      .from('study_questions')
      .update({ answer: '선생님 설명입니다.', answered_at: new Date().toISOString(), answered_by: '선오공이' })
      .eq('id', mainQuestion.id),
  )
  await signIn()
  await page.getByRole('button', { name: /선오공에게 질문하기/ }).first().click()
  await page.waitForTimeout(2200)
  const afterAnswerCard = page.locator('li', { hasText: MEMO_CONFUSED }).first()
  await afterAnswerCard.waitFor({ timeout: 20000 })
  const afterAnswerText = await afterAnswerCard.innerText()
  check('6 학생: 답변 뒤 「답변 완료」', afterAnswerText.includes('답변 완료'))
  check('6 학생: 답변 뒤에는 두 버튼·바꾸기 없음', (await afterAnswerCard.locator('[data-ai-feedback-option], [data-ai-feedback-switch]').count()) === 0)
  step('답변 뒤 확인')
} catch (error) {
  failed += 1
  console.log(`FAIL 실행 오류: ${error instanceof Error ? error.message : String(error)}`)
} finally {
  await browser?.close().catch(() => {})

  /* ── 검증용 데이터 정리 ─────────────────────────────────────── */
  for (const id of questionIds) await supabase.from('study_questions').delete().eq('id', id)
  if (uploadedPaths.length > 0) await supabase.storage.from('question-images').remove(uploadedPaths)
  await supabase.from('students').delete().eq('id', otherStudent.id)
  await supabase.from('students').delete().eq('id', student.id)
  const leftStudents = await supabase.from('students').select('id').in('id', [student.id, otherStudent.id])
  const leftQuestions = await supabase.from('study_questions').select('id').eq('student_id', student.id)
  const leftFiles = await supabase.storage.from('question-images').list(student.id)
  check(
    '7 정리: 검증용 학생·질문·사진 0건',
    (leftStudents?.length ?? 0) === 0 && (leftQuestions?.length ?? 0) === 0 && (leftFiles?.length ?? 0) === 0,
    `학생 ${leftStudents?.length ?? 0} · 질문 ${leftQuestions?.length ?? 0} · 사진 ${leftFiles?.length ?? 0}`,
  )
  const allStudents = await supabase.from('students').select('id', { count: 'exact', head: true })
  const allQuestions = await supabase.from('study_questions').select('id', { count: 'exact', head: true })
  console.log(`운영 데이터: 학생 ${allStudents.count}명 · 질문 ${allQuestions.count}건`)
  console.log(failed === 0 ? 'ALL AI FEEDBACK CHECKS PASSED' : `${failed} FAILED`)
  if (failed > 0) process.exitCode = 1
}
