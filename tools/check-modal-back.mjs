/**
 * 안드로이드 뒤로가기 — 창(문제 수 입력·숙제 제출 등)이 떠 있으면 앱을 끄지 않고 창부터 닫는다 (2026-12-07)
 *   node tools/check-modal-back.mjs [url|local] [스크린샷 폴더]
 *
 * 배경(제보): "선오공 문제수 적는데 튕겼다" — 문제 수를 적는 창에서 뒤로가기를 두 번 누르면
 *   4자리 코드 화면으로 튕겨 나갔다(적던 숫자 사라짐). 창이 떠 있어도 뒤로가기가 '앱 종료'로 갔던 탓.
 *
 * 확인하는 것
 *   · 오늘 학원 공부 「문제 수 수정」 창 — 뒤로가기 한 번에 창만 닫히고 홈 그대로(안내 토스트 없음)
 *     2초 안에 한 번 더 누르면 이번에는 홈의 '한 번 더 누르면 종료' 안내(앱은 아직 안 나감)
 *     3번째에 코드 화면으로 나간다(예전 종료 동작 그대로)
 *   · 숙제 제출 창(타이머) — 뒤로가기 한 번에 창만 닫히고 타이머 화면 그대로(세션 살아 있음)
 *   · 창이 없을 때의 뒤로가기 두 번 종료는 예전과 같다
 *   · 가로 넘침 없음(360px)
 *
 * 검증용 학생·기록·세션은 끝나고 전부 지운다(실제 학생 데이터는 읽지도 고치지도 않는다).
 */
import pw from '/workspace/tmp/pw/node_modules/playwright/index.js'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

const { chromium } = pw
const target = (process.argv[2] ?? 'https://sunogong.vercel.app').replace(/\/$/, '')
const shotDir = (process.argv[3] ?? '/workspace/downloads').replace(/\/$/, '')
const LOCAL = target === 'local'
const BASE_URL = LOCAL ? 'http://127.0.0.1:4399' : target

const env = Object.fromEntries(
  readFileSync(new URL('../.env.local', import.meta.url), 'utf8')
    .split('\n')
    .map((line) => line.match(/^([A-Z0-9_]+)=(.*)$/))
    .filter(Boolean)
    .map((match) => [match[1], match[2].trim()]),
)
const supaBase = env.VITE_SUPABASE_URL.replace(/\/$/, '')
const anon = env.VITE_SUPABASE_ANON_KEY

async function rest(path, init = {}) {
  const res = await fetch(`${supaBase}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: anon,
      Authorization: `Bearer ${anon}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...(init.headers ?? {}),
    },
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`${res.status} ${text}`)
  return text ? JSON.parse(text) : null
}

let failed = 0
const check = (name, ok, detail = '') => {
  if (!ok) failed += 1
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`)
}

const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10)
const isoAgo = (m) => new Date(Date.now() - m * 60_000).toISOString()
const randomCode = () => String(Math.floor(1000 + Math.random() * 8999))

const studentA = (
  await rest('students', { method: 'POST', body: JSON.stringify({ name: 'ZZ뒤로가기점검', code: randomCode(), grade: '검증' }) })
)[0]
await rest('study_logs', {
  method: 'POST',
  body: JSON.stringify({
    student_id: studentA.id,
    date: today,
    minutes: 40,
    problems: 0,
    academy_minutes: 40,
    academy_problems: 0,
    homework_minutes: 0,
    homework_problems: 0,
  }),
})

const studentB = (
  await rest('students', { method: 'POST', body: JSON.stringify({ name: 'ZZ뒤로숙제점검', code: randomCode(), grade: '검증' }) })
)[0]
const hwSession = (
  await rest('study_sessions', {
    method: 'POST',
    body: JSON.stringify({
      student_id: studentB.id,
      kind: 'homework',
      status: 'running',
      started_at: isoAgo(20),
      last_heartbeat_at: new Date().toISOString(),
      date: today,
    }),
  })
)[0]

let server = null
let browser = null
try {
  if (LOCAL) {
    const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' }
    const root = new URL('../dist', import.meta.url).pathname
    server = createServer(async (req, res) => {
      const path = normalize(decodeURIComponent((req.url ?? '/').split('?')[0])).replace(/^(\.\.[/\\])+/, '')
      let file = join(root, path === '/' ? 'index.html' : path)
      try {
        const body = await readFile(file)
        res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' })
        res.end(body)
      } catch {
        try {
          const body = await readFile(join(root, 'index.html'))
          res.writeHead(200, { 'Content-Type': 'text/html' })
          res.end(body)
        } catch {
          res.writeHead(404)
          res.end('not found')
        }
      }
    })
    await new Promise((resolve) => server.listen(4399, '127.0.0.1', resolve))
  }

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
      'Mozilla/5.0 (Linux; Android 13; SM-G991N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
  })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`)
  })
  const body = async () => (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  const login = async (code) => {
    await page.goto(BASE_URL, { waitUntil: 'networkidle' })
    for (const d of code) await page.getByRole('button', { name: d, exact: true }).first().click()
    await page.getByRole('button', { name: '확인', exact: true }).first().click()
    await page.waitForTimeout(2500)
  }
  const tapDigits = async (digits) => {
    for (const d of digits) {
      await page.getByRole('button', { name: d, exact: true }).last().click()
      await page.waitForTimeout(120)
    }
  }

  /* ── A. 홈 「문제 수 수정」 창 ─────────────────────────────────── */
  await login(studentA.code)
  check('A: 홈 진입', (await body()).includes('오늘 공부한 시간'))
  await page.getByRole('button', { name: /문제 수 수정/ }).first().click()
  await page.waitForTimeout(400)
  check('A: 문제 수 창 열림', (await body()).includes('오늘 학원 공부 문제 수'))
  await tapDigits('123')
  check('A: 123 입력됨', (await body()).includes('123'))
  await page.screenshot({ path: `${shotDir}/sunogong-modal-back-1-before.png` })

  await page.goBack()
  await page.waitForTimeout(700)
  const a1 = await body()
  check('A: 뒤로가기 한 번 — 창이 닫힘', !a1.includes('오늘 학원 공부 문제 수'))
  check('A: 뒤로가기 한 번 — 앱은 그대로(홈)', a1.includes('오늘 공부한 시간') && !a1.includes('4자리 코드'))
  check('A: 뒤로가기 한 번 — 종료 안내 없음', !a1.includes('뒤로가기 한 번 더'))
  await page.screenshot({ path: `${shotDir}/sunogong-modal-back-2-closed.png` })

  await page.getByRole('button', { name: /문제 수 수정/ }).first().click()
  await page.waitForTimeout(400)
  await tapDigits('7')
  await page.goBack()
  await page.waitForTimeout(300)
  await page.goBack()
  await page.waitForTimeout(700)
  const a2 = await body()
  check('A: 창에서 뒤로가기 두 번 — 앱은 아직 안 나감', a2.includes('오늘 공부한 시간') && !a2.includes('4자리 코드'))
  check('A: 창에서 뒤로가기 두 번 — 두 번째는 종료 안내', a2.includes('뒤로가기 한 번 더'))
  await page.goBack()
  await page.waitForTimeout(800)
  const a3 = await body()
  check('A: 창이 없을 때 한 번 더 — 코드 화면으로 종료(예전 동작)', a3.includes('4자리 코드'))

  /* ── B. 숙제 제출 창(타이머) ───────────────────────────────────── */
  await login(studentB.code)
  check('B: 타이머 진입', (await body()).includes('공부하는 중'))
  await page.getByRole('button', { name: '종료', exact: true }).click()
  await page.waitForTimeout(400)
  await page.getByRole('button', { name: '마칠래요' }).click()
  await page.waitForTimeout(700)
  check('B: 숙제 제출 창 열림', (await body()).includes('숙제 공부 제출'))
  await tapDigits('45')
  await page.goBack()
  await page.waitForTimeout(700)
  const b1 = await body()
  check('B: 뒤로가기 한 번 — 제출 창만 닫힘', !b1.includes('숙제 공부 제출'))
  check('B: 뒤로가기 한 번 — 타이머 화면 그대로', b1.includes('공부하는 중') || b1.includes('일시정지'))
  check('B: 뒤로가기 한 번 — 코드 화면 아님', !b1.includes('4자리 코드'))
  await page.screenshot({ path: `${shotDir}/sunogong-modal-back-3-timer.png` })

  const sess = await rest(`study_sessions?select=id,status&id=eq.${hwSession.id}`)
  check('B: 세션이 서버에 그대로 살아 있음', ['running', 'paused'].includes(sess[0]?.status), sess[0]?.status ?? 'none')
  check('B: 세션·기록을 앱이 지우지 않음', sess.length === 1)

  const scroll = await page.evaluate(() => ({
    doc: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
  }))
  check('가로 넘침 없음(360)', scroll.doc <= 360 && scroll.body <= 360, JSON.stringify(scroll))
  check('화면 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '))
} catch (error) {
  failed += 1
  console.log('FAIL 실행 중 오류:', error?.message ?? error)
} finally {
  if (browser) await browser.close()
  if (server) await new Promise((resolve) => server.close(resolve))
  for (const student of [studentA, studentB]) {
    await rest(`homework_submissions?student_id=eq.${student.id}`, { method: 'DELETE' })
    await rest(`study_sessions?student_id=eq.${student.id}`, { method: 'DELETE' })
    await rest(`study_logs?student_id=eq.${student.id}`, { method: 'DELETE' })
    await rest(`students?id=eq.${student.id}`, { method: 'DELETE' })
  }
  console.log(failed === 0 ? 'ALL MODAL-BACK CHECKS PASSED' : `${failed} FAILED`)
}
