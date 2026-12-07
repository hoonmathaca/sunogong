/**
 * 과정 선택 + 🤖 AI 질문 답변 실서비스 확인 (2026-12-07, 개발용)
 *   node tools/check-ai-answer.mjs [url] [screenshot-dir]
 *
 * 확인하는 것 (360×780 모바일)
 *   · 질문 화면에 과정 고르기(초·중·고 탭 + 과정 칩)가 있고, 학생 학년(중1)에 맞는 「중1-2」가 미리 골라져 있다
 *   · 탭·칩으로 다른 과정(중2-1)을 골랐다가 「중1-2」로 되돌릴 수 있다
 *   · 문제 사진 + 메모로 질문을 올리면 DB 에 curriculum 이 함께 저장된다
 *   · 「🤖 AI에게 물어보기」 → Claude Haiku 5.5 풀이가 화면에 나오고, AI 안내(틀릴 수 있음)가 함께 보인다
 *   · DB 에 ai_answer·ai_answered_at·ai_model 이 저장되고, 다시 부르면 같은 풀이를 캐시로 돌려준다(재과금 없음)
 *   · 새로고침해도 저장된 AI 풀이가 그대로 보인다 · 360px 가로 넘침 없음
 *   · 관리자 질문함에서도 그 질문의 과정·AI 풀이가 보인다
 * 검증용 학생·질문·Storage 파일은 끝나고 모두 지운다 (실제 학생 데이터는 건드리지 않는다).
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

/* ── 검증용 학생 (중1 — 12월이면 기본 과정이 중1-2) ──────────────── */
const STUDENT_NAME = 'zzAI검증'
const existingCodes = new Set((await run(supabase.from('students').select('code'))).map((row) => row.code))
let code = ''
for (let attempt = 0; attempt < 30 && !code; attempt += 1) {
  const candidate = String(Math.floor(1000 + Math.random() * 8999))
  if (!existingCodes.has(candidate)) code = candidate
}
if (!code) throw new Error('빈 코드를 찾지 못했습니다')
const student = await run(
  supabase.from('students').insert({ name: STUDENT_NAME, code, grade: '중1' }).select('id,name,code').single(),
)
console.log(`검증용 학생 ${student.name} (${code}) ${student.id}`)

const problemPhoto = readFileSync(new URL('./fixtures/ai-problem.png', import.meta.url))

let browser
let questionId = null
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
  await page.goto(`${base}/`, { waitUntil: 'networkidle' })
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

  /* 1) 질문 화면 — 과정 고르기 */
  await page.getByRole('button', { name: /선오공에게 질문하기/ }).first().click()
  await page.waitForTimeout(1400)
  const picker = page.locator('[data-course-picker="true"]').first()
  await picker.waitFor({ timeout: 10000 })
  const selected = await picker.locator('[data-course-selected]').first().getAttribute('data-course-selected')
  check('1 과정: 학생 학년(중1) 기본 과정이 미리 골라짐', selected === '중1-2', selected ?? '')
  check('1 과정: 안내 문구', (await picker.innerText()).includes('어떤 과정 문제인가요?'))
  check('1 과정: 초·중·고 탭', (await picker.locator('[data-course-tab]').count()) === 3)

  /* 탭을 옮겨 다른 과정을 골랐다가 되돌린다 */
  await picker.locator('[data-course-tab="elementary"]').click()
  await page.waitForTimeout(300)
  const elementaryChips = await picker.locator('[data-course-chip]').count()
  check('1 과정: 초등 탭에서 초등 과정이 보인다', elementaryChips === 12, `${elementaryChips}개`)
  await picker.locator('[data-course-tab="middle"]').click()
  await page.waitForTimeout(300)
  await picker.locator('[data-course-chip="중2-1"]').click()
  await page.waitForTimeout(300)
  check(
    '1 과정: 칩으로 과정을 바꾼다',
    (await picker.locator('[data-course-selected]').first().getAttribute('data-course-selected')) === '중2-1',
  )
  await picker.locator('[data-course-chip="중1-2"]').click()
  await page.waitForTimeout(300)
  check(
    '1 과정: 다시 중1-2 로 되돌림',
    (await picker.locator('[data-course-selected]').first().getAttribute('data-course-selected')) === '중1-2',
  )
  check('1 안내: AI 답변은 틀릴 수 있음', (await page.locator('body').innerText()).includes('AI 답변은 틀릴 수 있으니 참고용으로만 쓰세요'))
  await page.screenshot({ path: `${shotDir}/sunogong-ai-course-360.png` })

  /* 2) 문제 사진 + 메모로 질문 올리기 */
  await page.locator('input[type=file]').first().setInputFiles({
    name: '중1-2_일차방정식.png',
    mimeType: 'image/png',
    buffer: problemPhoto,
  })
  await page.waitForTimeout(1500)
  await page.locator('input[placeholder="예) 3번 문제에서 막혔어요"]').fill('1번 2x+3=11 이 방정식이 어려워요')
  await page.waitForTimeout(300)
  await page.getByRole('button', { name: '질문 올리기' }).click()
  const posted = await waitFor(async () => (await page.getByText('✅ 질문을 올렸어요!').count()) > 0, { timeout: 40000 })
  check('2 질문: 올라감', Boolean(posted))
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
  check('2 질문: 과정이 함께 저장됨', row.curriculum === '중1-2', row.curriculum ?? '')
  await page.screenshot({ path: `${shotDir}/sunogong-ai-posted-360.png` })

  /* 3) 🤖 AI에게 물어보기 */
  const askButton = page.locator('[data-ai-ask]').first()
  await askButton.waitFor({ timeout: 10000 })
  check('3 AI: 올린 자리와 내 질문 카드에 버튼', (await page.locator('[data-ai-ask]').count()) >= 1)
  await askButton.click()
  const answerShown = await waitFor(
    async () => (await page.locator('[data-ai-answer]').first().isVisible().catch(() => false)) ? true : null,
    { timeout: 120000, gap: 1000 },
  )
  check('3 AI: 풀이가 화면에 나옴', Boolean(answerShown))
  const answerText = answerShown ? await page.locator('[data-ai-answer]').first().innerText() : ''
  check('3 AI: 제목', answerText.includes('AI 선오공이의 풀이'), answerText.slice(0, 40))
  check('3 AI: 풀이 본문', answerText.length > 80, `${answerText.length}자`)
  check('3 AI: 틀릴 수 있다는 안내', answerText.includes('AI 답변은 틀릴 수 있으니 참고용으로만 쓰세요'))
  await page.waitForTimeout(800)
  check('3 AI: 아래 내 질문 카드에도 바로 보인다', (await page.locator('li [data-ai-answer]').count()) >= 1)
  await page.waitForTimeout(600)
  await page.screenshot({ path: `${shotDir}/sunogong-ai-answer-360.png`, fullPage: true })

  /* 4) DB 저장 + 캐시 */
  const saved = await run(supabase.from('study_questions').select('*').eq('id', questionId).single())
  check('4 DB: ai_answer 저장', Boolean(saved.ai_answer && saved.ai_answer.trim().length > 50), `${(saved.ai_answer ?? '').length}자`)
  check('4 DB: ai_answered_at 저장', Boolean(saved.ai_answered_at), saved.ai_answered_at ?? '')
  check('4 DB: ai_model', saved.ai_model === 'claude-haiku-5-5', saved.ai_model ?? '')
  check('4 DB: 과정', saved.curriculum === '중1-2', saved.curriculum ?? '')
  console.log('---- AI 풀이 ----')
  console.log(saved.ai_answer)
  console.log('-----------------')

  const cached = await fetch(`${base}/api/ask-ai`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ questionId }),
  }).then((response) => response.json())
  check('4 캐시: 다시 불러도 API 재호출 없이 같은 풀이', cached?.ok === true && cached?.cached === true)
  check('4 캐시: 같은 시각', cached?.answeredAt === saved.ai_answered_at, `${cached?.answeredAt} / ${saved.ai_answered_at}`)

  /* 5) 새로고침해도 저장된 풀이가 그대로 — 다시 들어가면 코드부터 넣는다 */
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(1500)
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
  await page.getByRole('button', { name: /선오공에게 질문하기/ }).first().click()
  await page.waitForTimeout(1800)
  const afterReload = await page.locator('[data-ai-answer]').first().innerText().catch(() => '')
  check('5 새로고침: 저장된 AI 풀이가 그대로 보인다', afterReload.includes('AI 선오공이의 풀이'))
  check('5 새로고침: 내 질문 카드에 과정 배지', (await page.locator('[data-question-course="중1-2"]').count()) >= 1)
  const width = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: window.innerWidth }))
  check('5 360px: 가로 넘침 없음', width.scroll <= width.inner + 1, `${width.scroll} / ${width.inner}`)

  /* 6) 관리자 질문함에서도 과정·AI 풀이가 보인다 */
  const adminContext = await browser.newContext({ viewport: { width: 1024, height: 900 } })
  const admin = await adminContext.newPage()
  await admin.goto(`${base}/admin?tab=questions`, { waitUntil: 'networkidle' })
  if (await admin.getByLabel('관리자 비밀번호').count()) {
    await admin.getByLabel('관리자 비밀번호').fill('0801')
    await admin.getByRole('button', { name: '입장' }).click()
    await admin.waitForTimeout(1000)
  }
  await admin.getByText('선오공에게 온 질문').first().waitFor({ timeout: 20000 })
  await admin.getByRole('button', { name: /^전체/ }).click()
  await admin.waitForTimeout(900)
  const adminCard = admin.locator('li', { hasText: '2x+3=11' }).first()
  const adminText = await adminCard.innerText().catch(() => '')
  check('6 관리자: 질문 카드에 과정', adminText.includes('중1-2'))
  check('6 관리자: AI 풀이가 보인다', adminText.includes('AI 선오공이 풀이'))
  check('6 관리자: 선생님 답변 버튼 그대로', adminText.includes('답변 달기'))
  await admin.screenshot({ path: `${shotDir}/sunogong-ai-admin-1024.png` })
  await adminContext.close()
} catch (error) {
  failed += 1
  console.log(`FAIL 실행 오류: ${error instanceof Error ? error.message : String(error)}`)
} finally {
  await browser?.close().catch(() => {})

  /* ── 검증용 데이터 정리 ─────────────────────────────────────── */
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
    '7 정리: 검증용 학생·질문·사진 0건',
    (left.data?.length ?? 0) === 0 && (leftQuestions.data?.length ?? 0) === 0 && (leftFiles.data?.length ?? 0) === 0,
    `학생 ${left.data?.length ?? 0} · 질문 ${leftQuestions.data?.length ?? 0} · 사진 ${leftFiles.data?.length ?? 0}`,
  )
  console.log(failed === 0 ? 'ALL AI CHECKS PASSED' : `${failed} FAILED`)
  if (failed > 0) process.exitCode = 1
}
