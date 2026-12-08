/**
 * ??? 칸 — 실서비스 360px·1024px 확인 (개발용)
 *   node tools/check-secret-hint.mjs [url] [학생코드] [스크린샷 폴더]
 *
 * 확인하는 것 (2026-12-08 원장님 지시)
 *   · 일반용 7색 그리드 아래 점선 회색 박스에 `???` 만 보인다 — 전설 문구는 홈에 없다
 *   · 전설 세 줄은 검은용이 나온 순간의 등장 창에서만 보여 준다 (등장 창은 SSR 스모크가 확인)
 *   · 360px 에서 박스가 화면을 넘지 않고 글자가 잘리지 않는다
 *   · 화면 어디에도 `검은용`·`블랙`·`시크릿`·전설 문구·확률 숫자가 없다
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

const LEGEND = [
  '훈수학에는 아주 슬픈 전설이 있어…',
  '어둠 속에서 태어나 색깔을 받지 못한 블랙드래곤(검용)이 숨어 지내고 있었다는 거지.',
  '이 드래곤은 아무도 없는 밤이 되면 이 자리 저 자리 옮겨 다닌다고 해.',
]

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
    check(`${tag}: ??? 칸 보임`, visible)
    if (!visible) {
      await page.screenshot({ path: `${shotDir}/sunogong-secret-hint-${tag}-fail.png`, fullPage: false })
      await page.close()
      return
    }

    await hint.scrollIntoViewIfNeeded()
    await page.waitForTimeout(400)

    const info = await hint.evaluate((box) => {
      const rect = box.getBoundingClientRect()
      const spans = [...box.querySelectorAll('span')]
      return {
        box: { x: +rect.x.toFixed(1), y: +rect.y.toFixed(1), w: +rect.width.toFixed(1), h: +rect.height.toFixed(1) },
        text: (box.textContent ?? '').replace(/\s+/g, ' ').trim(),
        markText: (spans.find((el) => (el.textContent ?? '').trim() === '???')?.textContent ?? '').trim(),
        childCount: box.children.length,
        textClipped: spans.some((el) => el.scrollWidth > el.clientWidth + 1),
        borderStyle: getComputedStyle(box).borderTopStyle,
      }
    })

    const pageText = await page.evaluate(() => document.body.innerText)
    const overflow = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, body: document.body.scrollWidth }))
    const viewport = page.viewportSize()

    console.log(JSON.stringify({ tag, ...info, overflow, viewport }, null, 2))

    check(`${tag}: 칸 안에는 ??? 만`, info.text === '???' && info.markText === '???', JSON.stringify(info.text))
    check(`${tag}: 점선 테두리`, info.borderStyle === 'dashed', info.borderStyle)
    check(`${tag}: 전설 문구는 홈에 없음`, LEGEND.every((line) => !pageText.includes(line)))
    check(`${tag}: 검은용·블랙·시크릿·확률 숫자 없음`, !/검은용|블랙드래곤|시크릿|1\s*\/\s*3|1\s*\/\s*1,?000|0\.0{2}1/.test(pageText))
    check(`${tag}: 글자 잘림 없음`, info.textClipped === false)
    check(`${tag}: 박스가 화면 안`, info.box.x >= 0 && info.box.x + info.box.w <= viewport.width + 0.5, JSON.stringify(info.box))
    check(`${tag}: 가로 넘침 없음`, overflow.doc <= viewport.width && overflow.body <= viewport.width, JSON.stringify(overflow))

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
