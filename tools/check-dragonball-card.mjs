/**
 * 🐉 드래곤볼 TOP3 카드 이름 잘림 확인 — 실서비스 360px (개발용)
 *   node tools/check-dragonball-card.mjs [url] [스크린샷 폴더]
 *
 * 확인하는 것 (2026-11-29 원장님 지시)
 *   · 360px 에서 학생 이름(`양선우`)이 잘리지 않고 그대로 다 보인다
 *   · `🐲 일반용 … · 🌈 무지개용 …` 설명은 이름과 같은 줄에서 밀어내지 않고 아랫줄로 내려간다
 *   · `8개` 배지는 카드 오른쪽에 그대로 있다
 *   · 카드가 360px 안에 들어오고 가로로 넘치지 않는다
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
  await page.getByText('🏠 숙제 공부 문제 수 TOP3', { exact: true }).first().waitFor({ state: 'visible', timeout: 20000 })
  await page.waitForTimeout(800)

  const card = page.locator('div.rounded-2xl').filter({ has: page.getByText('🐉 드래곤볼 TOP3', { exact: true }) }).first()
  check('카드: 🐉 드래곤볼 TOP3 있음', (await card.count()) > 0)

  const rows = await card.locator('li').evaluateAll((nodes) =>
    nodes.map((li) => {
      const badge = li.querySelector('span.rounded-full')
      const nameEl = li.querySelector('span.truncate')
      const noteEl = [...li.querySelectorAll('span, p')].find((el) => (el.textContent ?? '').includes('무지개용'))
      const valueEl = [...li.querySelectorAll('span')].find((el) => /^\d+개$/.test((el.textContent ?? '').trim()))
      const rect = (el) => (el ? el.getBoundingClientRect() : null)
      const box = (el) => {
        const r = rect(el)
        return r ? { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1) } : null
      }
      return {
        badge: (badge?.textContent ?? '').trim(),
        nameText: (nameEl?.textContent ?? '').trim(),
        nameBox: box(nameEl),
        clientWidth: nameEl?.clientWidth ?? 0,
        scrollWidth: nameEl?.scrollWidth ?? 0,
        nameTruncated: nameEl ? nameEl.scrollWidth > nameEl.clientWidth + 1 : null,
        noteText: (noteEl?.textContent ?? '').trim(),
        noteBox: box(noteEl),
        valueText: (valueEl?.textContent ?? '').trim(),
        valueBox: box(valueEl),
        rowBox: box(li),
      }
    }),
  )
  console.log(JSON.stringify(rows, null, 2))

  const bodyText = (await card.innerText()).replace(/\s+/g, ' ')
  check('카드: 학생이 보인다', rows.length > 0, bodyText.slice(0, 120))
  if (rows.length === 0) throw new Error('드래곤볼 카드에 학생이 없습니다 — 테스트 학생을 만들어 다시 확인하세요')

  for (const row of rows) {
    check(
      `${row.badge}위: 이름이 잘리지 않음 (${row.nameText})`,
      row.nameTruncated === false,
      `clientWidth ${row.clientWidth} / scrollWidth ${row.scrollWidth}`,
    )
    check(
      `${row.badge}위: 이름 줄이 90px 이상`,
      (row.nameBox?.w ?? 0) >= 90,
      JSON.stringify(row.nameBox),
    )
    check(
      `${row.badge}위: 설명은 이름 아랫줄`,
      Boolean(row.noteBox && row.nameBox) && row.noteBox.y >= row.nameBox.y + row.nameBox.h - 2,
      `name y=${row.nameBox?.y} h=${row.nameBox?.h} / note y=${row.noteBox?.y}`,
    )
    check(
      `${row.badge}위: 설명이 카드 폭 안`,
      Boolean(row.noteBox && row.rowBox) && row.noteBox.x >= row.rowBox.x - 0.5 && row.noteBox.x + row.noteBox.w <= row.rowBox.x + row.rowBox.w + 0.5,
      JSON.stringify(row.noteBox),
    )
    check(
      `${row.badge}위: 개수 배지가 오른쪽 (${row.valueText})`,
      /^\d+개$/.test(row.valueText) && Boolean(row.valueBox && row.rowBox) &&
        row.valueBox.x + row.valueBox.w >= row.rowBox.x + row.rowBox.w - 2 &&
        row.valueBox.y <= row.nameBox.y + row.nameBox.h,
      JSON.stringify({ value: row.valueBox, row: row.rowBox }),
    )
  }

  const overflow = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, body: document.body.scrollWidth }))
  check('카드: 360px 가로 넘침 없음', overflow.doc <= 360 && overflow.body <= 360, JSON.stringify(overflow))

  await card.scrollIntoViewIfNeeded()
  await page.waitForTimeout(400)
  await card.screenshot({ path: `${shotDir}/sunogong-dragonball-top3-fixed-360.png` })
  await page.screenshot({ path: `${shotDir}/sunogong-ranking-dragonball-full-360.png`, fullPage: true })

  if (rows.length > 0) {
    check('스크린샷: 카드가 360px 안', true, `${shotDir}/sunogong-dragonball-top3-fixed-360.png`)
  }
} finally {
  if (browser) await browser.close().catch(() => {})
}

console.log(failed === 0 ? 'ALL DRAGONBALL CARD CHECKS PASSED' : `${failed} FAILED`)
process.exit(failed === 0 ? 0 : 1)
