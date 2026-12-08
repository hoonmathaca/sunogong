/**
 * 내 일반용 박스 교환 버튼 — 실서비스 360px 확인 (개발용)
 *   node tools/check-exchange-buttons.mjs [url] [학생코드] [스크린샷 폴더]
 *
 * 확인하는 것 (2026-12-08 원장님 지시)
 *   · 두 버튼 순서: 왼쪽 `1,000P 교환권`, 오른쪽 `무지개용` — 같은 줄
 *   · 세 버튼(1,000P 교환권·무지개용·10,000P 교환권)의 높이·모서리가 같다
 *   · 아래 `10,000P 교환권` 은 박스 폭 전체를 채운다 (위 두 버튼 폭의 합 + 사이 간격)
 *   · 문구 형식: 사탕교환권 · 일반용 뽑기 · 1,000P 교환권 · 무지개용 · 10,000P 교환권 (보상 이름 + 재료)
 *   · 360px 에서 카드가 화면을 넘지 않는다
 * 화면만 읽는다 — 학생·세션·기록을 만들지도 지우지도 않는다(남는 데이터 0건).
 */
process.env.LD_LIBRARY_PATH = ['/workspace/work/.tools/chromelibs', process.env.LD_LIBRARY_PATH]
  .filter(Boolean)
  .join(':')

import pw from '/workspace/tmp/pw/node_modules/playwright/index.js'

const { chromium } = pw
const base = (process.argv[2] ?? 'https://sunogong.vercel.app').replace(/\/$/, '')
const studentCode = process.argv[3] ?? ''
const shotDir = (process.argv[4] ?? '/workspace/downloads').replace(/\/$/, '')

if (!/^\d{4}$/.test(studentCode)) {
  console.error('학생 4자리 코드를 인자로 주세요: node tools/check-exchange-buttons.mjs <url> <코드> [스크린샷 폴더]')
  process.exit(2)
}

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

  const measure = async (context, tag) => {
    const page = await context.newPage()
    await page.goto(`${base}/`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(700)
    await page.keyboard.type(studentCode, { delay: 60 })
    await page.keyboard.press('Enter')
    await page.waitForTimeout(2000)

    if (await page.getByText('같은 코드를 쓰는 친구가 있어요').isVisible().catch(() => false)) {
      const candidates = page.locator('main button, button').filter({ hasNotText: '코드 다시 입력' })
      await candidates.first().click()
      await page.waitForTimeout(2000)
    }
    await page.waitForTimeout(500)

    const point = page.getByRole('button', { name: /^1,000P 교환권/ }).first()
    const rainbow = page.getByRole('button', { name: /^무지개용 일반용 7종 하나씩/ }).first()
    const big = page.getByRole('button', { name: /^10,000P 교환권/ }).first()

    check(`${tag}: 1,000P·무지개용·10,000P 버튼이 모두 보임`,
      (await point.count()) > 0 && (await rainbow.count()) > 0 && (await big.count()) > 0)

    if ((await big.count()) === 0) {
      await page.screenshot({ path: `${shotDir}/sunogong-exchange-${tag}-fail.png` })
      await page.close()
      return
    }

    await big.scrollIntoViewIfNeeded()
    await page.waitForTimeout(400)

    const info = await page.evaluate(() => {
      const norm = (s) => (s ?? '').replace(/\s+/g, ' ').trim()
      /* 제목은 버튼 첫 span — 제목+설명이 붙어 있어서 textContent 로는 가릴 수 없다 */
      const titleOf = (b) => norm(b.querySelector('span')?.textContent)
      const pick = (label) => [...document.querySelectorAll('button')].find((b) => titleOf(b) === label)
      const box = (el) => {
        const r = el.getBoundingClientRect()
        const cs = getComputedStyle(el)
        return {
          x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1),
          right: +r.right.toFixed(1),
          radius: cs.borderTopLeftRadius,
          minHeight: cs.minHeight,
          font: cs.fontSize,
        }
      }
      const pointEl = pick('1,000P 교환권')
      const rainbowEl = pick('무지개용')
      const bigEl = pick('10,000P 교환권')
      const grid = pointEl?.parentElement
      const panel = grid?.closest('div.rounded-2xl')
      return {
        point: pointEl ? box(pointEl) : null,
        rainbow: rainbowEl ? box(rainbowEl) : null,
        big: bigEl ? box(bigEl) : null,
        grid: grid ? box(grid) : null,
        panel: panel ? box(panel) : null,
        doc: { w: document.documentElement.scrollWidth, vw: window.innerWidth },
      }
    })
    console.log(JSON.stringify({ tag, ...info }, null, 2))

    /* 다섯 버튼이 같은 형식(보상 이름 + 재료)으로 읽히는지 — 제목만 모아 본다 */
    const titles = await page.evaluate(() => {
      const norm = (s) => (s ?? '').replace(/\s+/g, ' ').trim()
      const out = {}
      for (const b of document.querySelectorAll('button')) {
        const spans = [...b.querySelectorAll('span')]
        const title = norm(spans[0]?.textContent)
        const sub = norm(spans[1]?.textContent)
        if (['사탕교환권', '일반용 뽑기', '1,000P 교환권', '무지개용', '10,000P 교환권'].includes(title)) out[title] = sub
      }
      return out
    })
    console.log(JSON.stringify({ tag, titles }, null, 2))
    const wantTitles = ['사탕교환권', '일반용 뽑기', '1,000P 교환권', '무지개용', '10,000P 교환권']
    check(`${tag}: 다섯 버튼 문구`, wantTitles.every((t) => t in titles), Object.keys(titles).join(' · '))
    check(`${tag}: 재료 설명 짝`, titles['일반용 뽑기'] === '1~7성구 하나씩' && titles['사탕교환권'] === '성구 2개 → 1장'
      && titles['1,000P 교환권'] === '일반용 1마리' && titles['무지개용'] === '일반용 7종 하나씩'
      && titles['10,000P 교환권'] === '무지개용 1마리', JSON.stringify(titles))
    check(`${tag}: 옛 문구(무지개용 → 10,000P) 없음`, !(await page.evaluate(() => document.body.innerText)).includes('무지개용 → 10,000P'))

    const { point: p, rainbow: r, big: b, grid, panel, doc } = info
    const near = (a, c, tol = 1.5) => Math.abs(a - c) <= tol

    check(`${tag}: 왼쪽이 1,000P`, p && r && p.x < r.x, p && r ? `p.x=${p.x} r.x=${r.x}` : '')
    check(`${tag}: 두 버튼 같은 줄`, p && r && near(p.y, r.y), p && r ? `p.y=${p.y} r.y=${r.y}` : '')
    check(`${tag}: 두 버튼 폭 같음`, p && r && near(p.w, r.w), p && r ? `${p.w} / ${r.w}` : '')
    check(`${tag}: 세 버튼 높이 같음 (${p?.h})`,
      p && r && b && near(p.h, b.h) && near(r.h, b.h), r && b ? `1,000P=${p.h} 무지개=${r.h} 10,000P=${b.h}` : '')
    check(`${tag}: 세 버튼 모서리 같음 (${p?.radius})`,
      p && r && b && p.radius === b.radius && r.radius === b.radius, b ? `10,000P=${b.radius}` : '')
    check(`${tag}: 세 버튼 최소 높이 52px`, [p, r, b].every((x) => x && x.minHeight === '52px'), b?.minHeight)
    check(`${tag}: 10,000P 는 위 두 버튼 폭의 합 + 간격`,
      p && r && b && grid && near(b.w, grid.w) && near(p.w + r.w + (grid.w - p.w - r.w), b.w),
      b && p && r ? `10,000P=${b.w} 두 버튼 합=${+(p.w + r.w).toFixed(1)} (틈 ${+(b.w - p.w - r.w).toFixed(1)})` : '')
    check(`${tag}: 10,000P 는 박스 안쪽 폭 전체`, b && panel && b.w <= panel.w && b.w >= panel.w - 21,
      b && panel ? `버튼 ${b.w} / 박스 ${panel.w}` : '')
    check(`${tag}: 10,000P 왼쪽 정렬`, b && p && near(b.x, p.x), b && p ? `${b.x} / ${p.x}` : '')
    check(`${tag}: 가로 넘침 없음`, doc.w <= doc.vw, `${doc.w} / ${doc.vw}`)

    const card = page.locator('section').filter({ hasText: '내 일반용' }).first()
    await page.screenshot({ path: `${shotDir}/sunogong-exchange-${tag}-full.png`, fullPage: false })
    if ((await card.count()) > 0) await card.screenshot({ path: `${shotDir}/sunogong-exchange-${tag}-card.png` })
    if (panel) {
      const box = await page.evaluate(() => {
        const norm = (s) => (s ?? '').replace(/\s+/g, ' ').trim()
        const el = [...document.querySelectorAll('button')].find((x) => norm(x.querySelector('span')?.textContent) === '10,000P 교환권')
        const panel = el?.closest('div.rounded-2xl')
        if (!panel) return null
        const rr = panel.getBoundingClientRect()
        return { x: rr.x, y: rr.y, width: rr.width, height: rr.height }
      })
      if (box) await page.screenshot({ path: `${shotDir}/sunogong-exchange-${tag}-buttons.png`, clip: box })
    }
    await page.close()
  }

  const mobile = await browser.newContext({
    viewport: { width: 360, height: 780 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    userAgent:
      'Mozilla/5.0 (Linux; Android 14; SM-P613) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  })
  await measure(mobile, '360')
  await mobile.close()
} catch (error) {
  failed += 1
  console.error('오류:', error?.message ?? error)
} finally {
  if (browser) await browser.close()
}

console.log(failed === 0 ? 'ALL OK' : `${failed} FAILED`)
process.exit(failed === 0 ? 0 : 1)
