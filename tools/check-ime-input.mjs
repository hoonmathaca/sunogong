/**
 * 한글 입력(IME) 조합 중 글자가 사라지지 않는지 확인 — 2026-11-29
 *   node tools/check-ime-input.mjs [url]
 *
 * 배경(사용자 제보): "타자 칠 때 (타)까지는 써지다가 (탖)이 되면 글씨가 사라졌다가 (ㅏ)를 붙이면 다시 (타자)로 나타남"
 *  · 조합 중인 글자는 DOM 에 먼저 들어가고 앱 상태에는 늦게 들어오는데, 그 찰나에 화면이 다시 그려지면
 *    React(controlled 입력칸)가 자기 상태 값으로 DOM 을 되돌려 조합 글자를 지웠다. (1초 타이머가 도는 화면에서 잘 생긴다)
 *
 * 이 검사는 실제 IME 대신 그 순간을 그대로 만든다.
 *  · compositionstart → (input 이벤트 없이) DOM 값만 조금 앞서게 바꿈 → 1.5초 기다림(타이머 1~2회)
 *  · 조합을 이어서(input + compositionend) 확정
 * 확인하는 것
 *  1) 조합 중 글자가 지워지지 않는다 (값 변경 0회)·포커스 유지
 *  2) 조합을 마치면 글자 수 표시·목록 필터 같은 앱 상태가 그대로 따라온다
 *  3) 한글 입력칸이 모두 IME 안전 훅(useImeField)을 쓰고 있다 (소스 점검)
 *
 * url 을 주지 않으면 `dist/` 를 이 스크립트가 직접 띄워서 본다(배포 전 확인).
 * 검증용 학생·질문·숙제 제출은 끝나고 지운다.
 */
process.env.LD_LIBRARY_PATH = ['/workspace/work/.tools/chromelibs', process.env.LD_LIBRARY_PATH]
  .filter(Boolean)
  .join(':')

import pw from '/workspace/tmp/pw/node_modules/playwright/index.js'
import { createClient } from '@supabase/supabase-js'
import { createServer } from 'node:http'
import { readFileSync, existsSync, statSync } from 'node:fs'
import { extname, join, resolve } from 'node:path'

const { chromium } = pw
const distDir = resolve('.', 'dist')
const explicitUrl = process.argv[2]
const startedAt = new Date()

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

/* ── 0. 소스 점검: 한글을 받는 입력칸은 모두 IME 안전 훅을 쓴다 ───────────────── */
const imeSources = [
  'src/student/QuestionAskForm.tsx',
  'src/student/LiveKintounCard.tsx',
  'src/admin/QuestionsPanel.tsx',
  'src/admin/PraiseEditor.tsx',
  'src/admin/HomeworkPanel.tsx',
  'src/admin/KintounPanel.tsx',
  'src/admin/AdminLogin.tsx',
]
const controlled = []
/** 글자를 받는 입력칸(텍스트·textarea)에 바깥 값(value=)을 그대로 물린 곳을 찾는다 */
const findControlledTextFields = (text) => {
  const hits = []
  for (const match of text.matchAll(/<(input|textarea)\b([\s\S]*?)(\/>|>)/g)) {
    const [, tag, body] = match
    if (tag === 'input' && /type="(number|date|month|checkbox|file|password)"/.test(body)) continue
    const attributes = body.replace(/\{[\s\S]*?\}/g, (block) => block.split('\n')[0])
    if (/(^|\s)value=\{/.test(attributes)) hits.push(`${tag} value=`)
  }
  return hits
}
for (const path of imeSources) {
  const text = readFileSync(path, 'utf8')
  check(`소스: ${path} 가 useImeField 사용`, text.includes('useImeField'))
  const hits = findControlledTextFields(text)
  check(`소스: ${path} 에 controlled 입력칸 없음`, hits.length === 0, hits.join(', '))
  if (hits.length) controlled.push(path)
}
check('소스: 한글 입력칸에 controlled value 잔여 없음', controlled.length === 0, controlled.join(', '))

/* ── 1. 검증용 데이터 ───────────────────────────────────────────────────────── */
const code = String(1000 + Math.floor(Math.random() * 8999))
const student = await run(
  supabase.from('students').insert({ name: 'IME검증', code, grade: '검증' }).select('id,name,code').single(),
)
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
await run(supabase.rpc('submit_homework', { p_session_id: session.id, p_problems: 12, p_photo_paths: [] }))

const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)
const imagePath = `${student.id}/ime-check-${Date.now()}.png`
const uploaded = await supabase.storage.from('question-images').upload(imagePath, PNG_1PX, { contentType: 'image/png' })
if (uploaded.error) throw new Error(`질문 사진 올리기 실패: ${uploaded.error.message}`)
const question = await run(
  supabase.from('study_questions').insert({ student_id: student.id, memo: 'IME 검증용 질문', image_path: imagePath }).select('id').single(),
)
console.log(`검증용 학생 ${student.name} (${code}) · 숙제 제출 1건 · 질문 1건`)

/* ── 2. 화면 띄우기 (url 이 없으면 dist 를 직접 서빙) ─────────────────────────── */
let server = null
let base = explicitUrl?.replace(/\/$/, '')
if (!base) {
  const types = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.woff2': 'font/woff2',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.json': 'application/json',
    '.webmanifest': 'application/manifest+json',
  }
  server = createServer((req, res) => {
    const url = decodeURIComponent((req.url ?? '/').split('?')[0])
    let file = join(distDir, url)
    if (!existsSync(file) || statSync(file).isDirectory()) file = join(distDir, 'index.html')
    res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' })
    res.end(readFileSync(file))
  })
  await new Promise((done) => server.listen(4179, '127.0.0.1', done))
  base = 'http://127.0.0.1:4179'
}
console.log(`대상: ${base}${explicitUrl ? '' : ' (dist 빌드)'}`)

const browser = await chromium.launch({
  executablePath: '/workspace/tmp/pw/browsers/chromium_headless_shell-1148/chrome-linux/headless_shell',
  args: ['--no-sandbox'],
})
const context = await browser.newContext({
  viewport: { width: 412, height: 900 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  userAgent:
    'Mozilla/5.0 (Linux; Android 14; SM-G991N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
})

/** 조합 중 글자가 지워지는지 계측하고, 조합을 이어서 마무리한다 */
const probeIme = async (page, selector, label, { waitMs = 1600, index = 0 } = {}) => {
  const state = await page.evaluate(
    async ({ sel, wait, idx }) => {
      const el = document.querySelectorAll(sel)[idx]
      if (!el) return { error: 'not found' }
      const desc = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')
      const writes = []
      const original = desc.set
      Object.defineProperty(el, 'value', {
        configurable: true,
        get() {
          return desc.get.call(this)
        },
        set(next) {
          writes.push({ from: desc.get.call(this), to: next })
          original.call(this, next)
        },
      })
      const dispatch = (type, data, isComposing) => {
        const event = type.startsWith('composition')
          ? new CompositionEvent(type, { data, bubbles: true })
          : new InputEvent(type, { bubbles: true, data, isComposing })
        el.dispatchEvent(event)
      }
      el.focus()
      dispatch('compositionstart', '')
      dispatch('compositionupdate', '타')
      original.call(el, '타') // IME 가 DOM 에 먼저 넣음 (input 이벤트는 아직)
      const beforeWait = el.value
      await new Promise((done) => setTimeout(done, wait)) // 1초 타이머가 1~2번 도는 구간
      const afterWait = el.value
      const focused = document.activeElement === el
      /* 조합 이어서 마무리 — 타 → 탖 → 타자 */
      dispatch('compositionupdate', '탖')
      original.call(el, '탖')
      dispatch('input', '탖', true)
      dispatch('compositionupdate', '타자')
      original.call(el, '타자')
      dispatch('input', '타자', true)
      dispatch('compositionend', '타자', false)
      await new Promise((done) => setTimeout(done, 250))
      return { beforeWait, afterWait, focused, writes, final: el.value }
    },
    { sel: selector, wait: waitMs, idx: index },
  )
  if (state.error) {
    check(`${label}: 입력칸을 찾음`, false, selector)
    return null
  }
  check(`${label}: 조합 직후 글자 유지`, state.beforeWait === '타', JSON.stringify(state.beforeWait))
  check(`${label}: 타이머가 돌아도 조합 글자 유지`, state.afterWait === '타', JSON.stringify(state.afterWait))
  check(`${label}: 조합 중 값 덮어쓰기 0회`, state.writes.length === 0, JSON.stringify(state.writes))
  check(`${label}: 조합 중 포커스 유지`, state.focused === true)
  check(`${label}: 조합 끝난 글자 확정`, state.final === '타자', JSON.stringify(state.final))
  return state
}

const clearField = async (page, selector) => {
  await page.evaluate((sel) => {
    const el = document.querySelector(sel)
    if (!el) return
    const desc = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')
    desc.set.call(el, '')
    el.dispatchEvent(new InputEvent('input', { bubbles: true }))
  }, selector)
}

try {
  /* ── 3. 관리자: 실시간 탭의 「이름으로 찾기」(1초 타이머가 도는 화면) ───────── */
  const admin = await context.newPage()
  await admin.goto(`${base}/admin`, { waitUntil: 'networkidle' })
  await admin.waitForTimeout(500)
  if (await admin.locator('input[type="password"]').count()) {
    await admin.locator('input[type="password"]').first().fill(adminPassword)
    await admin.getByRole('button', { name: '입장' }).click()
    await admin.waitForTimeout(1200)
  }
  await admin.waitForSelector('input[placeholder="이름으로 찾기"]', { timeout: 15000 })
  await probeIme(admin, 'input[placeholder="이름으로 찾기"]', '관리자 실시간 이름 찾기')
  /* 확정한 글자가 앱 상태(검색)로도 들어갔는지 — 없는 이름이면 안내 문구가 나온다 */
  await admin.waitForTimeout(400)
  const noMatch = await admin.getByText('그 이름의 학생이 없어요.').count()
  check('관리자 실시간 이름 찾기: 확정한 글자가 검색에 반영', noMatch > 0)
  await clearField(admin, 'input[placeholder="이름으로 찾기"]')

  /* ── 4. 관리자: 질문함 답변 글 ───────────────────────────────────────────── */
  await admin.getByRole('button', { name: /^질문함/ }).first().click()
  await admin.waitForTimeout(1500)
  const questionCard = admin.locator('div').filter({ hasText: 'IME 검증용 질문' }).last()
  await questionCard.getByRole('button', { name: '답변 달기' }).first().click()
  await admin.waitForSelector('textarea', { timeout: 10000 })
  await probeIme(admin, 'textarea', '관리자 질문함 답변 글')
  const counter = await admin.getByText(`2/${2000}`).count()
  check('관리자 질문함 답변 글: 글자 수 표시가 상태를 따라옴(2/2000)', counter > 0)
  /* 저장하지 않고 창을 닫는다 */
  await admin.getByRole('button', { name: '닫기' }).first().click().catch(() => {})
  await admin.keyboard.press('Escape')
  await admin.waitForTimeout(400)

  /* ── 5. 관리자: 숙제관리 칭찬 한마디 · 반려 사유 ──────────────────────────── */
  await admin.getByRole('button', { name: /^숙제관리/ }).first().click()
  await admin.waitForTimeout(1500)
  await admin.getByText('IME검증', { exact: false }).first().click()
  await admin.waitForTimeout(1200)
  const textareas = await admin.locator('textarea').count()
  check('관리자 숙제관리: 입력칸 두 개(칭찬·반려 사유)', textareas >= 2, String(textareas))
  if (textareas >= 1) await probeIme(admin, 'textarea', '관리자 숙제관리 칭찬 한마디', { index: 0 })
  if (textareas >= 2) await probeIme(admin, 'textarea', '관리자 숙제관리 반려 사유 메모', { index: 1 })
  await admin.keyboard.press('Escape')
  await admin.waitForTimeout(400)

  /* ── 6. 학생: 근두운 닉네임(1초 타이머 카드 안) · 질문 메모 ───────────────── */
  const student_page = await context.newPage()
  await student_page.goto(`${base}/`, { waitUntil: 'networkidle' })
  await student_page.waitForTimeout(500)
  for (const digit of code) {
    await student_page.getByRole('button', { name: digit, exact: true }).click()
  }
  await student_page.getByRole('button', { name: '확인', exact: true }).click()
  await student_page.waitForTimeout(1500)
  const nicknameRow = student_page.locator('div').filter({ hasText: '근두운에 보이는 내 이름' }).last()
  const nicknameButton = nicknameRow.getByRole('button', { name: '바꾸기' })
  if (await nicknameButton.count()) {
    await nicknameButton.click()
    await student_page.waitForTimeout(600)
    await probeIme(student_page, '#nickname-input', '학생 근두운 닉네임')
    await student_page.keyboard.press('Escape')
    await student_page.waitForTimeout(400)
  } else {
    check('학생 근두운 닉네임 입력칸 열기', false)
  }

  await student_page.getByRole('button', { name: /선오공에게 질문하기/ }).first().click()
  await student_page.waitForTimeout(1200)
  await probeIme(student_page, 'input[placeholder="예) 3번 문제에서 막혔어요"]', '학생 질문 한 줄 메모')
  const memoCounter = await student_page.getByText('2/200').count()
  check('학생 질문 메모: 글자 수 표시가 상태를 따라옴(2/200)', memoCounter > 0)

  /* 제한(200자)을 넘겨 넣으면 조합이 아닌 입력은 그 자리에서 잘린다 */
  const trimmed = await student_page.evaluate(async () => {
    const el = document.querySelector('input[placeholder="예) 3번 문제에서 막혔어요"]')
    const desc = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')
    desc.set.call(el, '가'.repeat(205))
    el.dispatchEvent(new InputEvent('input', { bubbles: true }))
    await new Promise((done) => setTimeout(done, 200))
    return { length: el.value.length }
  })
  check('학생 질문 메모: 200자를 넘기면 그 자리에서 자름', trimmed.length === 200, `${trimmed.length}자`)
  check('학생 질문 메모: 잘린 뒤 글자 수 표시 200/200', (await student_page.getByText('200/200').count()) > 0)
} finally {
  await browser.close()
  if (server) await new Promise((done) => server.close(done))
}

/* ── 7. 검증 데이터 정리 ───────────────────────────────────────────────────── */
await run(supabase.from('study_questions').delete().eq('id', question.id))
await supabase.storage.from('question-images').remove([imagePath])
await run(supabase.from('students').delete().eq('id', student.id))

const leftovers = await run(supabase.from('students').select('id').eq('id', student.id))
const leftoverSessions = await run(supabase.from('study_sessions').select('id').eq('student_id', student.id))
const leftoverLogs = await run(supabase.from('study_logs').select('id').eq('student_id', student.id))
const leftoverQuestions = await run(supabase.from('study_questions').select('id').eq('student_id', student.id))
const leftoverHomework = await run(supabase.from('homework_submissions').select('id').eq('student_id', student.id))
check(
  '검증 데이터 잔여 0건',
  [leftovers, leftoverSessions, leftoverLogs, leftoverQuestions, leftoverHomework].every((rows) => rows.length === 0),
  JSON.stringify({
    students: leftovers.length,
    sessions: leftoverSessions.length,
    logs: leftoverLogs.length,
    questions: leftoverQuestions.length,
    homework: leftoverHomework.length,
  }),
)
void startedAt

console.log(failed === 0 ? '\nALL IME CHECKS PASSED' : `\n${failed} FAILED`)
process.exit(failed === 0 ? 0 : 1)
