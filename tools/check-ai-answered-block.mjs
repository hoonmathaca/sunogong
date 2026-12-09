/**
 * 「선생님 답변을 먼저 받은 질문은 AI 풀이를 막는다」 실서비스 확인 (2026-12-09, 개발용)
 *   node tools/check-ai-answered-block.mjs [url] [screenshot-dir]
 *
 * 확인하는 것 (360×780 학생 화면)
 *   1) answered_at 이 있는 질문에 POST /api/ask-ai → 409 answered_by_teacher, DB ai_answer 0건·잠금 0건
 *   2) 답변 없는 질문은 지금처럼 정상 생성 (본문 + 제목 roomTitle)
 *   3) 이미 AI 풀이를 받아 둔 질문(기존 12건 모양)은 답변이 있어도 200 cached 로 그대로
 *   4) 학생 화면: 답변 완료 카드에는 「AI에게 물어보기」 버튼이 없고, 답변 대기 카드에는 있다
 * 검증용 학생·질문·사진은 끝나고 모두 지운다 (실제 학생 데이터는 건드리지 않는다).
 */
/* 헤드리스 크롬이 쓰는 라이브러리(이 환경에는 시스템에 없음) */
process.env.LD_LIBRARY_PATH = ['/workspace/work/.tools/chromelibs', process.env.LD_LIBRARY_PATH]
  .filter(Boolean)
  .join(':')

import pw from '/workspace/tmp/pw/node_modules/playwright/index.js'
import { createClient } from '@supabase/supabase-js'
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'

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
const count = async (table) => {
  const { count: value } = await supabase.from(table).select('id', { count: 'exact', head: true })
  return value ?? 0
}
const rowOf = (id) =>
  supabase
    .from('study_questions')
    .select('id, ai_answer, ai_answered_at, ai_started_at, answered_at, room_title, room_published')
    .eq('id', id)
    .maybeSingle()
    .then(({ data }) => data)

const askAi = async (questionId, curriculum) => {
  const response = await fetch(`${base}/api/ask-ai`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ questionId, curriculum }),
  })
  const payload = await response.json().catch(() => null)
  return { status: response.status, payload }
}

/* ── 검증 전 운영 데이터 ─────────────────────────────────────────── */
const before = { students: await count('students'), questions: await count('study_questions') }
console.log(`검증 전: 학생 ${before.students}명 · 질문 ${before.questions}건`)

/* ── 검증용 학생 ─────────────────────────────────────────────────── */
const STUDENT_NAME = 'zzAI차단검증'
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
console.log(`검증용 학생 ${student.name} (${code}) ${student.id}`)

const MEMO_ANSWERED = 'AI 차단 검증 · 선생님 답변 완료'
const MEMO_OPEN = 'AI 차단 검증 · 답변 대기'
const MEMO_CACHED = 'AI 차단 검증 · 답변+AI 풀이'
const TEACHER_ANSWER = '선생님 풀이: 사다리꼴은 윗변과 아랫변의 길이 비로 풀어.'
const OLD_AI_ANSWER = '1단계: 예전에 받아 둔 AI 풀이야.\n답: 4 cm'

const problemPhoto = readFileSync(new URL('./fixtures/ai-geometry.png', import.meta.url))
const uploadedPaths = []
const questionIds = []
let browser
let log = ''

const insertQuestion = async ({ memo, aiAnswer, answeredAt, answer }) => {
  const path = `${student.id}/answered-block-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.png`
  const upload = await supabase.storage.from('question-images').upload(path, problemPhoto, { contentType: 'image/png' })
  if (upload.error) throw new Error(`사진 업로드 실패: ${upload.error.message}`)
  uploadedPaths.push(path)
  const now = new Date().toISOString()
  const row = await run(
    supabase
      .from('study_questions')
      .insert({
        student_id: student.id,
        memo,
        image_path: path,
        curriculum: '중2-2',
        created_at: now,
        ai_answer: aiAnswer ?? null,
        ai_answered_at: aiAnswer ? now : null,
        ai_model: aiAnswer ? 'claude-haiku-5-5' : null,
        ...(answeredAt ? { answer: answer ?? TEACHER_ANSWER, answered_at: answeredAt, answered_by: '선오공이' } : {}),
      })
      .select('*')
      .single(),
  )
  questionIds.push(row.id)
  return row
}

try {
  const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString()
  const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString()
  const answeredQuestion = await insertQuestion({ memo: MEMO_ANSWERED, answeredAt: tenMinutesAgo })
  const openQuestion = await insertQuestion({ memo: MEMO_OPEN })
  const cachedQuestion = await insertQuestion({ memo: MEMO_CACHED, aiAnswer: OLD_AI_ANSWER, answeredAt: fiveMinutesAgo })
  console.log(`질문 3개 준비 ${answeredQuestion.id} / ${openQuestion.id} / ${cachedQuestion.id}`)
  step('준비')

  /* 1) 답변 완료 질문 — 409 answered_by_teacher, 저장 0건 */
  const blocked = await askAi(answeredQuestion.id, '중2-2')
  check('1 서버: 상태 409', blocked.status === 409, String(blocked.status))
  check(
    '1 서버: 오류 코드 answered_by_teacher',
    blocked.payload?.ok === false && blocked.payload?.error === 'answered_by_teacher',
    JSON.stringify(blocked.payload),
  )
  check(
    '1 서버: 안내 문구',
    blocked.payload?.message === '선생님이 이미 답변을 달았어요. AI 풀이는 필요 없어요.',
    String(blocked.payload?.message),
  )
  const answeredRow = await rowOf(answeredQuestion.id)
  check('1 DB: ai_answer 0건', !answeredRow?.ai_answer, String(answeredRow?.ai_answer).slice(0, 20))
  check('1 DB: ai_started_at 잠금 없음', answeredRow?.ai_started_at === null, String(answeredRow?.ai_started_at))
  check(
    '1 DB: 선생님 답변 시각 그대로',
    Boolean(answeredRow?.answered_at) && new Date(answeredRow.answered_at).getTime() === new Date(tenMinutesAgo).getTime(),
    String(answeredRow?.answered_at),
  )
  step('답변 완료 차단')

  /* 3) 이미 받아 둔 AI 풀이 — 답변이 있어도 캐시 응답 그대로 */
  const cached = await askAi(cachedQuestion.id, '중2-2')
  check('3 서버: 상태 200', cached.status === 200, String(cached.status))
  check('3 서버: ok + cached', cached.payload?.ok === true && cached.payload?.cached === true, JSON.stringify(cached.payload?.cached))
  check('3 서버: 저장된 예전 풀이 그대로', cached.payload?.answer === OLD_AI_ANSWER, String(cached.payload?.answer).slice(0, 20))
  const cachedRow = await rowOf(cachedQuestion.id)
  check('3 DB: ai_answer 를 덮어쓰지 않음', cachedRow?.ai_answer === OLD_AI_ANSWER, String(cachedRow?.ai_answer).slice(0, 20))
  check(
    '3 DB: 선생님 답변 시각 그대로',
    Boolean(cachedRow?.answered_at) && new Date(cachedRow.answered_at).getTime() === new Date(fiveMinutesAgo).getTime(),
    String(cachedRow?.answered_at),
  )
  step('캐시 보존')

  /* 4) 학생 화면 — 답변 완료 카드에는 버튼이 없다 (AI 를 부르기 전에 확인) */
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
  step('로그인')
  /* 앱이 이미 질문 화면을 열어 두었을 수 있다 — 버튼이 보일 때만 누른다 */
  const openQuestionScreen = async () => {
    const entry = page.getByRole('button', { name: /선오공에게 질문하기/ }).first()
    if (await entry.isVisible().catch(() => false)) {
      await entry.click()
      await page.waitForTimeout(2200)
    }
  }
  await openQuestionScreen()

  const answeredCard = page.locator('li', { hasText: MEMO_ANSWERED }).first()
  await answeredCard.waitFor({ timeout: 25000 })
  const answeredText = await answeredCard.innerText()
  check('4 화면: 답변 완료 카드에 「AI에게 물어보기」 없음', (await answeredCard.locator('[data-ai-ask]').count()) === 0)
  check('4 화면: 답변 완료 카드에 AI 풀이 칸도 없음', (await answeredCard.locator('[data-ai-answer]').count()) === 0)
  check('4 화면: 선생님 답변이 보인다', answeredText.includes('선생님 풀이'), answeredText.split('\n').slice(0, 2).join(' / '))
  const openCard = page.locator('li', { hasText: MEMO_OPEN }).first()
  await openCard.waitFor({ timeout: 25000 })
  check('4 화면: 답변 대기 카드에는 「AI에게 물어보기」 있음', (await openCard.locator('[data-ai-ask]').count()) === 1)
  await answeredCard.scrollIntoViewIfNeeded()
  await page.screenshot({ path: `${shotDir}/sunogong-ai-answered-block-360.png`, fullPage: true })
  step('화면 확인')

  /* 2) 답변 없는 질문 — 지금처럼 정상 생성 (제목 포함) */
  const generated = await askAi(openQuestion.id, '중2-2')
  check('2 서버: 상태 200', generated.status === 200, String(generated.status))
  check('2 서버: ok + cached 아님', generated.payload?.ok === true && generated.payload?.cached === false, JSON.stringify(generated.payload?.cached))
  check('2 서버: 제목(roomTitle)이 온다', Boolean(String(generated.payload?.roomTitle ?? '').trim()), String(generated.payload?.roomTitle))
  check('2 서버: 본문에 답·확인', String(generated.payload?.answer ?? '').includes('답:'), String(generated.payload?.answer ?? '').slice(0, 30))
  const openRow = await rowOf(openQuestion.id)
  check('2 DB: ai_answer 저장됨', Boolean(openRow?.ai_answer), String(openRow?.ai_answer).slice(0, 20))
  check('2 DB: answered_at 은 여전히 비어 있음', openRow?.answered_at === null, String(openRow?.answered_at))
  check('2 DB: room_title 저장', Boolean(openRow?.room_title), String(openRow?.room_title))
  check('2 DB: 공개는 건드리지 않음', openRow?.room_published === false, String(openRow?.room_published))
  log = [
    `답변 완료 질문 ${answeredQuestion.id}: POST → ${blocked.status} ${blocked.payload?.error}`,
    `이미 AI 풀이 있음 ${cachedQuestion.id}: POST → ${cached.status} cached=${cached.payload?.cached}`,
    `답변 대기 질문 ${openQuestion.id}: POST → ${generated.status} 제목=${generated.payload?.roomTitle} 길이=${String(generated.payload?.answer ?? '').length}자`,
  ].join('\n')
  step('정상 생성')

  /* 4-b) 화면에서 직접 물어보기 — 풀이가 뜨고 버튼이 사라진다 (서버는 저장된 풀이를 캐시로 돌려준다) */
  const askButton = openCard.locator('[data-ai-ask]').first()
  await askButton.click()
  const answerBox = page.locator(`[data-ai-answer="${openQuestion.id}"]`).first()
  await answerBox.waitFor({ timeout: 30000 })
  check('4 화면: 물어본 카드에 AI 풀이가 뜬다', (await answerBox.innerText()).includes('AI 선오공이의 풀이'))
  check('4 화면: 풀이가 뜬 뒤 「AI에게 물어보기」 버튼이 사라진다', (await openCard.locator('[data-ai-ask]').count()) === 0)
  check('4 화면: 답변 완료 카드는 여전히 버튼 없음', (await page.locator('li', { hasText: MEMO_ANSWERED }).first().locator('[data-ai-ask]').count()) === 0)
  await page.locator('li', { hasText: MEMO_ANSWERED }).first().scrollIntoViewIfNeeded()
  await page.screenshot({ path: `${shotDir}/sunogong-ai-answered-block-360-after.png`, fullPage: true })
  step('풀이 표시')
} catch (error) {
  failed += 1
  console.log(`FAIL 실행 중 오류 — ${error instanceof Error ? error.message : String(error)}`)
} finally {
  if (browser) await browser.close().catch(() => {})
  /* 검증 데이터 정리 — 질문 → 사진 → 학생 */
  for (const id of questionIds) {
    await supabase.from('study_questions').delete().eq('id', id)
  }
  if (uploadedPaths.length > 0) await supabase.storage.from('question-images').remove(uploadedPaths)
  await supabase.from('students').delete().eq('id', student.id)
  const after = { students: await count('students'), questions: await count('study_questions') }
  const leftovers = await supabase.from('students').select('id').eq('name', STUDENT_NAME)
  console.log(`검증 후: 학생 ${after.students}명 · 질문 ${after.questions}건 · 임시 학생 ${(leftovers.data ?? []).length}명`)
  console.log(
    after.students === before.students && after.questions === before.questions && (leftovers.data ?? []).length === 0
      ? '운영 데이터 원상복구 OK'
      : '운영 데이터가 달라졌습니다 — 확인 필요',
  )
  if (log) console.log(log)
}

console.log(failed === 0 ? 'ALL ANSWERED-BLOCK CHECKS PASSED' : `${failed} FAILED`)
if (failed !== 0) process.exitCode = 1
