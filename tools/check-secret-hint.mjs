/**
 * ??? 전설 힌트 — 실서비스 360px·1024px 확인 (개발용)
 *   node tools/check-secret-hint.mjs [url] [학생코드] [스크린샷 폴더]
 *
 * 확인하는 것 (2026-12-08 원장님 지시)
 *   · 일반용 7색 그리드 아래에 점선 회색 박스 전설 카드가 보인다 (`???` / 전설 4문장 + 상품 줄)
 *   · `???` 는 자기 줄, 전설은 그 아래 순서 그대로
 *   · 360px 에서 글자가 잘리거나 박스가 화면을 넘지 않는다
 *   · 화면 어디에도 `검은용`·`블랙`·`시크릿`·확률 숫자가 없다
 * 화면만 읽는다 — 학생·세션·기록을 만들지도 지우지도 않는다(남는 데이터 0건).
 */
/* 헤드리스 크롬이 쓰는 라이브러리(이 환경에는 시스템에 없음) */
process.env.LD_LIBRARY_PATH = ['/workspace/work/.tools/chromelibs', process.env.LD_LIBRARY_PATH]
  .filter(Boolean)
  .join(':')

import pw from '/workspace/tmp/pw/node_modules/playwright/index.js'

const { chromium } = pw
const base = (process.argv[2] ?? 'https://sunogong.vercel.app').replace(/\/$/, '')
const studentCode = process.argv[3] ?? ''
const shotDir = (process.argv[4] ?? '/workspace/downloads').replace(/\/$/, '')

if (!/^\d{4}$/.test(studentCode)) {
  console.error('학생 4자리 코드를 인자로 주세요: node tools/check-secret-hint.mjs <url> <코드> [스크린샷 폴더]')
  process.exit(2)
}

let failed = 0
const check = (name, ok, detail = '') => {
  if (!ok) failed += 1
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`)
}

const LINE1 = '훈수학에는 아주 슬픈 전설이 있어…'
const LINE2 = '어둠 속에서 태어나 색깔을 받지 못한 블랙드래곤(검용)이 숨어 지내고 있었다는 거지.'
const LINE3 = '이 드래곤은 아무도 없는 밤이 되면 이 자리 저 자리 옮겨 다닌다고 해.'
const LINE4 = '블랙드래곤을 찾아오면 한 달 자유좌석 이용권을 준대!'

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

    /* 같은 코드를 쓰는 친구가 있으면 첫 번째 학생을 고른다 */
    if (await page.getByText('같은 코드를 쓰는 친구가 있어요').isVisible().catch(() => false)) {
      const candidates = page.locator('main button, button').filter({ hasNotText: '코드 다시 입력' })
      await candidates.first().click()
      await page.waitForTimeout(2000)
    }
    await page.waitForTimeout(500)

    const hint = page.locator('[data-secret-hint]')
    const visible = await hint.isVisible().catch(() => false)
    check(`${tag}: 전설 힌트 보임`, visible)
    if (!visible) {
      await page.screenshot({ path: `${shotDir}/sunogong-secret-hint-${tag}-fail.png`, fullPage: false })
      await page.close()
      return
    }

    await hint.scrollIntoViewIfNeeded()
    await page.waitForTimeout(400)

    const info = await hint.evaluate((box) => {
      const spans = [...box.querySelectorAll('span')]
      const marks = spans.find((el) => (el.textContent ?? '').trim() === '???')
      const body = spans.find((el) => (el.textContent ?? '').includes('전설'))
      const lines = (el) => {
        if (!el) return 0
        /* 안쪽 `block` 문단마다 실제로 그려진 줄 수(사각형 개수)를 더한다 */
        const blocks = [...el.querySelectorAll('span.block')]
        const targets = blocks.length > 0 ? blocks : [el]
        return targets.reduce((sum, node) => {
          const range = document.createRange()
          range.selectNodeContents(node)
          const tops = new Set([...range.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top)))
          return sum + tops.size
        }, 0)
      }
      const rect = box.getBoundingClientRect()
      return {
        box: { x: +rect.x.toFixed(1), y: +rect.y.toFixed(1), w: +rect.width.toFixed(1), h: +rect.height.toFixed(1) },
        markText: (marks?.textContent ?? '').trim(),
        bodyText: (body?.textContent ?? '').replace(/\s+/g, ' ').trim(),
        bodyLines: lines(body),
        markBottom: marks ? +marks.getBoundingClientRect().bottom.toFixed(1) : null,
        bodyTop: body ? +body.getBoundingClientRect().top.toFixed(1) : null,
        textClipped: spans.some((el) => el.scrollWidth > el.clientWidth + 1),
        aligned: box.alignItems ?? getComputedStyle(box).alignItems,
        borderStyle: getComputedStyle(box).borderTopStyle,
      }
    })

    const pageText = await page.evaluate(() => document.body.innerText)
    const overflow = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, body: document.body.scrollWidth }))
    const viewport = page.viewportSize()

    console.log(JSON.stringify({ tag, ...info, overflow, viewport }, null, 2))

    check(`${tag}: ??? 가 자기 줄`, info.markText === '???' && info.markBottom <= info.bodyTop + 1, `${info.markBottom} / ${info.bodyTop}`)
    check(
      `${tag}: 전설 문구가 순서대로`,
      [LINE1, LINE2, LINE3, LINE4].every((line) => info.bodyText.includes(line)) &&
        info.bodyText.indexOf(LINE1) < info.bodyText.indexOf(LINE2) &&
        info.bodyText.indexOf(LINE2) < info.bodyText.indexOf(LINE3) &&
        info.bodyText.indexOf(LINE3) < info.bodyText.indexOf(LINE4),
    )
    check(`${tag}: 점선 테두리`, info.borderStyle === 'dashed', info.borderStyle)
    check(`${tag}: 전설은 7줄 이내 (${info.bodyLines}줄)`, info.bodyLines > 0 && info.bodyLines <= 7, info.bodyLines)
    check(`${tag}: 글자 잘림 없음`, info.textClipped === false)
    check(`${tag}: 박스가 화면 안`, info.box.x >= 0 && info.box.x + info.box.w <= viewport.width + 0.5, JSON.stringify(info.box))
    check(`${tag}: 가로 넘침 없음`, overflow.doc <= viewport.width && overflow.body <= viewport.width, JSON.stringify(overflow))
    check(`${tag}: 시크릿쿠폰·확률 문구 없음`, !/시크릿|1\s*\/\s*3|1\s*\/\s*1,?000|0\.0{2,}1/.test(pageText))
    check(`${tag}: 검은용 보유 칸·교환 버튼 없음`, !/검은용\s*\d+\s*마리|검은용\s*→/.test(pageText))
    check(`${tag}: 자유좌석은 전설 카드 한 곳에만`, (pageText.match(/자유좌석/g) ?? []).length === 1, (pageText.match(/자유좌석/g) ?? []).length)

    const card = page.locator('section').filter({ hasText: '내 일반용' }).first()
    await page.screenshot({ path: `${shotDir}/sunogong-secret-hint-${tag}-full.png`, fullPage: false })
    if ((await card.count()) > 0) await card.screenshot({ path: `${shotDir}/sunogong-secret-hint-${tag}-card.png` })
    await hint.screenshot({ path: `${shotDir}/sunogong-secret-hint-${tag}.png` })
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

  /* 1024px — 컴퓨터 화면은 앱이 막으므로(「스마트폰 또는 태블릿에서만」) 태블릿 기기로 연다 */
  const wide = await browser.newContext({
    viewport: { width: 1024, height: 800 },
    isMobile: true,
    hasTouch: true,
    userAgent:
      'Mozilla/5.0 (Linux; Android 14; SM-P613) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  })
  await measure(wide, '1024')
  await wide.close()
} catch (error) {
  failed += 1
  console.error('오류:', error?.message ?? error)
} finally {
  if (browser) await browser.close()
}

console.log(failed === 0 ? 'ALL OK' : `${failed} FAILED`)
process.exit(failed === 0 ? 0 : 1)
