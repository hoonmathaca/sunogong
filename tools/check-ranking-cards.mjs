/**
 * 랭킹 TOP3 카드 정리 — 실서비스 360px 화면 확인 (개발용)
 *   node tools/check-ranking-cards.mjs [url] [스크린샷 폴더]
 *
 * 확인하는 것 (2026-11-29 원장님 지시)
 *   · `이미지로 저장` 버튼이 없다 (훈출 PDF 사용으로 제거)
 *   · `새로고침` 버튼·기간 선택 6개(`이번 달`·`지난달`·`월 선택`·`학기별`·`연간`·`전체 누적`)·학년 선택은 그대로다
 *   · `푼 숙제 TOP3`(학원+숙제 합계) 카드가 없다
 *   · `🏫 학원 푼 숙제 TOP3` 카드가 없다
 *   · `🏠 숙제 공부 문제 수 TOP3` 카드가 하나 있고 부제가 `숙제 공부에서 푼 문제` 다
 *   · 공부시간 카드 3개(`전체 공부시간`·`🏫 학원 공부`·`🏠 숙제 공부`)는 그대로다
 *   · 360px 에서 가로로 넘치지 않는다 + 랭킹 화면 스크린샷
 * 화면만 읽는다 — 학생·세션·기록을 만들지도 지우지도 않는다(남는 데이터 0건).
 */
/* 헤드리스 크롬이 쓰는 라이브러리(이 환경에는 시스템에 없음) */
process.env.LD_LIBRARY_PATH = ['/workspace/work/.tools/chromelibs', process.env.LD_LIBRARY_PATH]
  .filter(Boolean)
  .join(':')

import pw from '/workspace/tmp/pw/node_modules/playwright/index.js'
import { readFileSync } from 'node:fs'

const { chromium } = pw
const base = (process.argv[2] ?? 'https://sunogong.vercel.app').replace(/\/$/, '')
const shotDir = (process.argv[3] ?? '/workspace/downloads').replace(/\/$/, '')

const env = Object.fromEntries(
  readFileSync(new URL('../.env.local', import.meta.url), 'utf8')
    .split('\n')
    .map((line) => line.match(/^([A-Z0-9_]+)=(.*)$/))
    .filter(Boolean)
    .map((match) => [match[1], match[2].trim()]),
)
const adminPassword = env.VITE_ADMIN_PASSWORD ?? '0801'

let failed = 0
const check = (name, ok, detail = '') => {
  if (!ok) failed += 1
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`)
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
  /* 랭킹은 기록을 불러온 뒤 카드를 그린다 */
  await page.getByText('🏠 숙제 공부 문제 수 TOP3', { exact: true }).first().waitFor({ state: 'visible', timeout: 20000 })
  await page.waitForTimeout(800)

  const main = (await page.locator('main').innerText()).replace(/\s+/g, ' ')
  const problemCardTitles = await page
    .locator('h3', { hasText: /문제 수 TOP3/ })
    .evaluateAll((nodes) => nodes.map((node) => (node.textContent ?? '').trim()))

  check('랭킹: 「🏠 숙제 공부 문제 수 TOP3」 카드 하나', problemCardTitles.length === 1 && problemCardTitles[0] === '🏠 숙제 공부 문제 수 TOP3', JSON.stringify(problemCardTitles))
  check('랭킹: 부제 「숙제 공부에서 푼 문제」', main.includes('숙제 공부에서 푼 문제'))
  check('랭킹: 「푼 숙제 TOP3」 카드 없음', !main.includes('푼 숙제 TOP3'))
  check(
    '랭킹: 「🏫 학원 푼 숙제 TOP3」·부제 「학원 공부에서 푼 숙제」 없음',
    !main.includes('🏫 학원 푼 숙제 TOP3') && !main.includes('학원 공부에서 푼 숙제'),
  )
  check(
    '랭킹: 공부시간 카드 3개 그대로',
    ['전체 공부시간 TOP3', '🏫 학원 공부 TOP3', '🏠 숙제 공부 TOP3'].every((title) => main.includes(title)),
  )
  check('랭킹: 연속 공부·드래곤볼 카드 그대로', main.includes('연속 공부 TOP3') && main.includes('🐉 드래곤볼 TOP3'))
  check(
    '랭킹: 기간 설명에 문제 카드가 하나임을 반영',
    main.includes('공부시간은 전체 / 🏫 학원 / 🏠 숙제로 따로') || main.includes('매달 1일에 이번 달 기준'),
    main.slice(0, 160),
  )

  check(
    '랭킹: 옛 「이미지로 저장」 버튼 없음',
    !main.includes('이미지로 저장') && (await page.getByRole('button', { name: /이미지로 저장/ }).count()) === 0,
  )
  check('랭킹: 「새로고침」 버튼 그대로', await page.getByRole('button', { name: '새로고침' }).isVisible().catch(() => false))
  check(
    '랭킹: 기간 선택 6개 그대로',
    ['이번 달', '지난달', '월 선택', '학기별', '연간', '전체 누적'].every((label) => main.includes(label)),
  )
  check('랭킹: 학년 선택 그대로', await page.getByLabel('학년').isVisible().catch(() => false))

  const overflow = await page.evaluate(() => ({
    doc: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
  }))
  check('랭킹: 360px 가로 넘침 없음', overflow.doc <= 360 && overflow.body <= 360, JSON.stringify(overflow))

  /* 상단(기간·새로고침) 레이아웃 — 저장 버튼이 빠진 첫 화면 */
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${shotDir}/sunogong-ranking-no-save-btn-360.png` })

  /* 문제 수 카드가 화면 안에 들어오도록 스크롤한 뒤, 랭킹 전체를 한 장으로 */
  await page.getByText('🏠 숙제 공부 문제 수 TOP3', { exact: true }).first().scrollIntoViewIfNeeded()
  await page.waitForTimeout(500)
  await page.screenshot({ path: `${shotDir}/sunogong-ranking-cleaned-360.png`, fullPage: true })
  await page.screenshot({ path: `${shotDir}/sunogong-ranking-problem-card-360.png` })

  const cardBox = await page.locator('h3', { hasText: '🏠 숙제 공부 문제 수 TOP3' }).first().boundingBox()
  check('랭킹: 문제 수 카드가 360px 안', Boolean(cardBox) && cardBox.x >= 0 && cardBox.x + cardBox.width <= 360, JSON.stringify(cardBox))
} finally {
  if (browser) await browser.close().catch(() => {})
}

console.log(failed === 0 ? 'ALL RANKING CARD CHECKS PASSED' : `${failed} FAILED`)
process.exit(failed === 0 ? 0 : 1)
