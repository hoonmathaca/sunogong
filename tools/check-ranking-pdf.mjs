/**
 * 관리자 랭킹 「📄 PDF 저장」 — A4 명예의 전당 포스터가 실제로 만들어지는지 (개발용)
 *   node tools/check-ranking-pdf.mjs [url] [저장 폴더]
 *
 * 확인하는 것 (2026-12-02 — 훈출에서 이식, 같은 날 학기별·연간·전체 누적 첫 기록일 추가)
 *   · 랭킹 화면에 `PDF 저장` 버튼이 있고, 누르면 PDF 파일이 내려받힌다
 *   · 파일 이름에 기간(이번 달 / 지난달 / 월 선택 / 학기별 / 연간 / 전체 누적)·학원 이름이 그대로 들어간다
 *   · `전체 누적`은 `2000.01.01`이 아니라 **실제 첫 기록 날짜**부터 시작한다(DB에서 가장 이른 날과 비교)
 *   · `학기별`은 오늘 기준 학기(예: 2026년 2학기)로 열리고, 학기 선택 상자로 지난 학기도 고를 수 있다
 *   · `연간`은 올해(2026년 연간)로 열린다
 *   · 내려받은 PDF 가 %PDF 로 시작하고 A4 한 장(595×842pt)이다
 *   · 화면에 `… 내려받았어요` 안내가 뜬다
 *   · 누르는 동안 세로 스크롤이 생기지 않는다(360px)
 * 화면만 읽고 PDF 만 내려받는다 — 학생·기록을 만들지도 지우지도 않는다(남는 데이터 0건).
 */
/* 헤드리스 크롬이 쓰는 라이브러리(이 환경에는 시스템에 없음) */
process.env.LD_LIBRARY_PATH = ['/workspace/work/.tools/chromelibs', process.env.LD_LIBRARY_PATH]
  .filter(Boolean)
  .join(':')

import pw from '/workspace/tmp/pw/node_modules/playwright/index.js'
import { readFileSync, mkdirSync } from 'node:fs'

const { chromium } = pw
const base = (process.argv[2] ?? 'https://sunogong.vercel.app').replace(/\/$/, '')
const outDir = (process.argv[3] ?? '/workspace/downloads').replace(/\/$/, '')
mkdirSync(outDir, { recursive: true })

const env = Object.fromEntries(
  readFileSync(new URL('../.env.local', import.meta.url), 'utf8')
    .split('\n')
    .map((line) => line.match(/^([A-Z0-9_]+)=(.*)$/))
    .filter(Boolean)
    .map((match) => [match[1], match[2].trim()]),
)
const adminPassword = env.VITE_ADMIN_PASSWORD ?? '0801'
const academyName = (env.VITE_ACADEMY_NAME ?? '').trim() || '훈수학학원'

let failed = 0
let skipped = 0
const check = (name, ok, detail = '') => {
  if (!ok) failed += 1
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`)
}
const skip = (name, why) => {
  skipped += 1
  console.log(`skip ${name} — ${why}`)
}

/** PDF 머리·A4 크기·끝맺음 확인 */
const inspectPdf = (file) => {
  const text = readFileSync(file, 'latin1')
  return {
    head: text.slice(0, 8),
    a4: text.includes('/MediaBox [0 0 595.28 841.89]'),
    onePage: /\/Type \/Pages \/Kids \[3 0 R\] \/Count 1/.test(text),
    eof: text.trimEnd().endsWith('%%EOF'),
    bytes: readFileSync(file).length,
  }
}

/** DB에서 가장 이른 하루 기록 날짜 — 화면의 `전체 누적` 시작일과 비교한다 */
const fetchFirstRecordDate = async () => {
  if (!env.VITE_SUPABASE_URL || !env.VITE_SUPABASE_ANON_KEY) return null
  try {
    const res = await fetch(`${env.VITE_SUPABASE_URL}/rest/v1/study_logs?select=date&order=date.asc&limit=1`, {
      headers: {
        apikey: env.VITE_SUPABASE_ANON_KEY,
        Authorization: `Bearer ${env.VITE_SUPABASE_ANON_KEY}`,
      },
    })
    if (!res.ok) return null
    const rows = await res.json()
    return rows?.[0]?.date ?? null
  } catch {
    return null
  }
}

/* 오늘·이번 학기·올해 (한국 시간) */
const kst = new Date(Date.now() + 9 * 3600 * 1000)
const todayStr = kst.toISOString().slice(0, 10)
const kstYear = kst.getUTCFullYear()
const kstMonth = kst.getUTCMonth() + 1
const thisMonth = `${kstYear}년 ${kstMonth}월`
const prevMonthDate = new Date(Date.UTC(kstYear, kstMonth - 2, 1))
const lastMonth = `${prevMonthDate.getUTCFullYear()}년 ${prevMonthDate.getUTCMonth() + 1}월`
let semesterYear = kstYear
let semester = 2
if (kstMonth >= 3 && kstMonth <= 8) semester = 1
else if (kstMonth <= 2) {
  semesterYear -= 1
  semester = 2
}
const thisSemester = `${semesterYear}년 ${semester}학기`
const thisYear = `${kstYear}년 연간`

let browser = null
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
    acceptDownloads: true,
    userAgent:
      'Mozilla/5.0 (Linux; Android 14; SM-P613) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  })
  const page = await context.newPage()

  await page.goto(`${base}/admin`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(900)
  if (await page.getByLabel('관리자 비밀번호').isVisible().catch(() => false)) {
    await page.getByLabel('관리자 비밀번호').fill(adminPassword)
    await page.getByRole('button', { name: '입장' }).click()
    await page.waitForTimeout(1200)
  }

  await page.getByRole('button', { name: /랭킹/ }).first().click()
  await page.getByText('🏠 숙제 공부 문제 수 TOP3', { exact: true }).first().waitFor({ state: 'visible', timeout: 20000 })
  await page.waitForTimeout(800)

  const saveButton = page.getByRole('button', { name: /PDF 저장/ })
  check('랭킹: 「📄 PDF 저장」 버튼 보임', await saveButton.isVisible().catch(() => false))
  check('랭킹: 버튼이 잠겨 있지 않음', !(await saveButton.isDisabled()))

  const mainText = async () => (await page.locator('main').innerText()).replace(/\s+/g, ' ')
  const waitCards = async () => {
    await page.getByText('🏠 숙제 공부 문제 수 TOP3', { exact: true }).first().waitFor({ state: 'visible', timeout: 20000 })
    await page.waitForTimeout(500)
  }

  /** 기간 버튼을 누르고 (필요하면 학기·연도 선택) PDF 를 내려받아 검사한다 */
  const savePdf = async (periodLabel, expectedFileName) => {
    if (periodLabel) {
      await page.getByRole('button', { name: periodLabel, exact: true }).click()
      await page.waitForTimeout(1200)
      await waitCards()
    }
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 30000 }),
      saveButton.click(),
    ])
    const file = `${outDir}/${expectedFileName}`
    await download.saveAs(file)
    const name = download.suggestedFilename()
    check(`PDF: 파일 이름 (${periodLabel ?? '이번 달'})`, name === expectedFileName, name)
    const info = inspectPdf(file)
    check(`PDF: %PDF 머리 (${periodLabel ?? '이번 달'})`, info.head === '%PDF-1.4', info.head)
    check(`PDF: A4 한 장 (${periodLabel ?? '이번 달'})`, info.a4 && info.onePage && info.eof, JSON.stringify(info))
    check(`PDF: 크기 100KB 이상 (${periodLabel ?? '이번 달'})`, info.bytes > 100_000, `${Math.round(info.bytes / 1024)}KB`)
    /* 안내 문구 */
    await page.getByText(/내려받았어요/).first().waitFor({ state: 'visible', timeout: 10000 }).catch(() => {})
    const notice = await page.getByText(/내려받았어요/).first().innerText().catch(() => '')
    check(`PDF: 안내 문구 (${periodLabel ?? '이번 달'})`, notice.includes(expectedFileName), notice)
    return { file, name }
  }

  await page.evaluate(() => window.scrollTo(0, 0))
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${outDir}/sunogong-ranking-pdf-button-360.png` })

  /* 기간 버튼 여섯 개 — 360px 한 줄에서 넘치지 않게 */
  const periodButtons = []
  for (const label of ['이번 달', '지난달', '월 선택', '학기별', '연간', '전체 누적']) {
    const button = page.getByRole('button', { name: label, exact: true })
    const box = await button.boundingBox()
    periodButtons.push({ label, box })
  }
  check(
    '랭킹: 기간 버튼 여섯 개 모두 보임',
    periodButtons.every((item) => Boolean(item.box)),
    periodButtons.map((item) => item.label).join(','),
  )
  check(
    '랭킹: 기간 버튼이 360px 안에 있음',
    periodButtons.every((item) => item.box && item.box.x >= 0 && item.box.x + item.box.width <= 360),
    JSON.stringify(periodButtons.map((item) => ({ l: item.label, x: Math.round(item.box?.x ?? -1), r: Math.round((item.box?.x ?? 0) + (item.box?.width ?? 0)) }))),
  )

  const thisFile = await savePdf(null, `${academyName}_${thisMonth.replace(/\s+/g, '_')}_랭킹.pdf`)
  await page.screenshot({ path: `${outDir}/sunogong-ranking-pdf-saved-360.png` })

  let overflow = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, body: document.body.scrollWidth }))
  check('랭킹: PDF 저장 뒤 360px 가로 넘침 없음', overflow.doc <= 360 && overflow.body <= 360, JSON.stringify(overflow))

  await savePdf('지난달', `${academyName}_${lastMonth.replace(/\s+/g, '_')}_랭킹.pdf`)

  /* 월 선택 — 달을 고르면 그 달 기간으로 (달 입력칸은 기간 버튼 아래 한 줄에 있다) */
  await page.getByRole('button', { name: '월 선택', exact: true }).click()
  await page.waitForTimeout(600)
  const monthInput = page.getByLabel('기간 달')
  check('랭킹: 월 선택 달 입력칸 보임', await monthInput.isVisible().catch(() => false))
  await monthInput.fill('2026-10')
  await page.waitForTimeout(1500)
  await waitCards()
  const pickedText = await mainText()
  check('랭킹: 고른 달 배너 (2026년 10월)', pickedText.includes('2026년 10월'), '2026년 10월')
  await savePdf(null, `${academyName}_2026년_10월_랭킹.pdf`)

  /* 전체 누적 — 실제 첫 기록 날짜부터 (2000.01.01 아님) */
  const firstRecord = await fetchFirstRecordDate()
  await page.getByRole('button', { name: '전체 누적', exact: true }).click()
  await page.waitForTimeout(1500)
  await waitCards()
  const allText = await mainText()
  check('랭킹: 「전체 누적」 배너', allText.includes('전체 누적'))
  if (firstRecord) {
    check(
      '랭킹: 전체 누적이 실제 첫 기록일부터',
      allText.includes(`${firstRecord} ~ ${todayStr}`),
      `첫 기록 ${firstRecord} · 오늘 ${todayStr}`,
    )
  } else {
    skip('랭킹: 전체 누적이 실제 첫 기록일부터', 'DB 첫 기록 날짜를 읽지 못함')
  }
  check('랭킹: 옛 2000.01.01 없음', !allText.includes('2000-01-01') && !allText.includes('2000.01.01'))
  await savePdf(null, `${academyName}_전체누적_랭킹.pdf`)

  /* 학년을 고르면 파일 이름에 학년이 붙는다 */
  const gradeSelect = page.getByLabel('학년')
  const gradeOptions = await gradeSelect.locator('option').evaluateAll((nodes) =>
    nodes.map((node) => ({ value: node.value, label: (node.textContent ?? '').trim() })),
  )
  const pick = gradeOptions.find((option) => option.label && !/전체/.test(option.label))
  if (pick) {
    await gradeSelect.selectOption(pick.value)
    await page.waitForTimeout(1000)
    await savePdf(null, `${academyName}_전체누적_${pick.label.replace(/\s+/g, '')}_랭킹.pdf`)
    await gradeSelect.selectOption('전체')
    await page.waitForTimeout(800)
  } else {
    console.log('skip 학년별 PDF — 학년 항목이 전체뿐')
  }

  /* 학기별 — 오늘 기준 학기로 열리고, 학기 선택 상자로 지난 학기도 고른다 */
  await page.getByRole('button', { name: '학기별', exact: true }).click()
  await page.waitForTimeout(1500)
  await waitCards()
  const semesterSelect = page.getByLabel('학기')
  check('랭킹: 학기 선택 상자 보임', await semesterSelect.isVisible().catch(() => false))
  const semText = await mainText()
  check('랭킹: 학기별 배너', semText.includes(thisSemester), thisSemester)
  const semesterOptions = await semesterSelect.locator('option').evaluateAll((nodes) =>
    nodes.map((node) => ({ value: node.value, label: (node.textContent ?? '').trim() })),
  )
  check('랭킹: 학기 선택 항목에 오늘 학기 있음', semesterOptions.some((option) => option.label === thisSemester), JSON.stringify(semesterOptions))
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${outDir}/sunogong-ranking-semester-360.png` })
  await savePdf(null, `${academyName}_${thisSemester.replace(/\s+/g, '_')}_랭킹.pdf`)

  /* 지난 학기가 목록에 있으면 골라서 PDF 까지 */
  const older = semesterOptions.find((option) => option.label !== thisSemester)
  if (older) {
    await semesterSelect.selectOption(older.value)
    await page.waitForTimeout(1500)
    await waitCards()
    const olderText = await mainText()
    check(`랭킹: 고른 학기 배너 (${older.label})`, olderText.includes(older.label), older.label)
    await savePdf(null, `${academyName}_${older.label.replace(/\s+/g, '_')}_랭킹.pdf`)
  } else {
    skip('랭킹: 지난 학기 PDF', '학기 선택 항목이 하나뿐')
  }

  /* 연간 — 올해 */
  await page.getByRole('button', { name: '연간', exact: true }).click()
  await page.waitForTimeout(1500)
  await waitCards()
  const yearText = await mainText()
  check('랭킹: 연간 배너', yearText.includes(thisYear), thisYear)
  check('랭킹: 연도 선택 상자 보임', await page.getByLabel('연도').isVisible().catch(() => false))
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${outDir}/sunogong-ranking-year-360.png` })
  await savePdf(null, `${academyName}_${thisYear.replace(/\s+/g, '_')}_랭킹.pdf`)

  overflow = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, body: document.body.scrollWidth }))
  check('랭킹: 연간·학기 화면 360px 가로 넘침 없음', overflow.doc <= 360 && overflow.body <= 360, JSON.stringify(overflow))

  console.log(`saved: ${thisFile.file}`)
} finally {
  if (browser) await browser.close().catch(() => {})
}

console.log(
  failed === 0
    ? `ALL RANKING PDF CHECKS PASSED${skipped > 0 ? ` (${skipped} skipped)` : ''}`
    : `${failed} FAILED`,
)
process.exit(failed === 0 ? 0 : 1)
