/**
 * 관리자 랭킹 「📄 PDF 저장」 — A4 명예의 전당 포스터가 실제로 만들어지는지 (개발용)
 *   node tools/check-ranking-pdf.mjs [url] [저장 폴더]
 *
 * 확인하는 것 (2026-12-02 — 훈출에서 이식)
 *   · 랭킹 화면에 `PDF 저장` 버튼이 있고, 누르면 PDF 파일이 내려받힌다
 *   · 파일 이름에 기간(이번 달 / 지난달 / 전체 누적)·학원 이름이 그대로 들어간다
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
const check = (name, ok, detail = '') => {
  if (!ok) failed += 1
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`)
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

  /** 기간 버튼을 누르고 PDF 를 내려받아 검사한다 */
  const savePdf = async (periodLabel, expectedFileName) => {
    if (periodLabel) {
      await page.getByRole('button', { name: periodLabel, exact: true }).click()
      await page.waitForTimeout(1200)
      await page.getByText('🏠 숙제 공부 문제 수 TOP3', { exact: true }).first().waitFor({ state: 'visible', timeout: 20000 })
      await page.waitForTimeout(500)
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

  const now = new Date()
  /* 한국 시간 기준 이번 달·지난달 이름 */
  const kst = new Date(now.getTime() + 9 * 3600 * 1000)
  const thisMonth = `${kst.getUTCFullYear()}년 ${kst.getUTCMonth() + 1}월`
  const prev = new Date(Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth() - 1, 1))
  const lastMonth = `${prev.getUTCFullYear()}년 ${prev.getUTCMonth() + 1}월`

  await page.evaluate(() => window.scrollTo(0, 0))
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${outDir}/sunogong-ranking-pdf-button-360.png` })

  const thisFile = await savePdf(null, `${academyName}_${thisMonth.replace(/\s+/g, '_')}_랭킹.pdf`)
  /* 안내 문구가 있는 화면 */
  await page.screenshot({ path: `${outDir}/sunogong-ranking-pdf-saved-360.png` })

  const overflow = await page.evaluate(() => ({
    doc: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
  }))
  check('랭킹: PDF 저장 뒤 360px 가로 넘침 없음', overflow.doc <= 360 && overflow.body <= 360, JSON.stringify(overflow))

  await savePdf('지난달', `${academyName}_${lastMonth.replace(/\s+/g, '_')}_랭킹.pdf`)
  await savePdf('전체 누적', `${academyName}_전체누적_랭킹.pdf`)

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
  } else {
    console.log('skip 학년별 PDF — 학년 항목이 전체뿐')
  }

  console.log(`saved: ${thisFile.file}`)
} finally {
  if (browser) await browser.close().catch(() => {})
}

console.log(failed === 0 ? 'ALL RANKING PDF CHECKS PASSED' : `${failed} FAILED`)
process.exit(failed === 0 ? 0 : 1)
