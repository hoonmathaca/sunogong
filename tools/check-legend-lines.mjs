/**
 * 검은용 등장 창의 전설 줄바꿈 — 360·390·1024px 확인 (개발용)
 *   node tools/check-legend-lines.mjs [스크린샷 폴더]
 *
 * 확인하는 것 (2026-12-08 원장님 지시)
 *   · 다섯 줄이 어절에서 끊긴 그대로 나오고, 줄마다 한 줄 안에 들어간다(접힘 없음)
 *   · `해.` 처럼 한 어절만 남는 외톨이 줄이 없다
 *   · 글자가 잘리거나 창을 넘지 않는다
 * 실제 CSS(dist)·글꼴(public/fonts)로 등장 창만 그려 잰다 — 앱 코드·데이터는 건드리지 않는다.
 */
process.env.LD_LIBRARY_PATH = ['/workspace/work/.tools/chromelibs', process.env.LD_LIBRARY_PATH]
  .filter(Boolean)
  .join(':')

import { createServer } from 'node:http'
import { readFile, readdir, mkdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import pw from '/workspace/tmp/pw/node_modules/playwright/index.js'

const { chromium } = pw
const repo = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')
const dist = path.join(repo, 'dist')
const outDir = (process.argv[2] ?? '/workspace/downloads').replace(/\/$/, '')
const buildDir = path.join(repo, '.tmp', 'legend-build')

let failed = 0
const check = (name, ok, detail = '') => {
  if (!ok) failed += 1
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`)
}

const node = process.execPath
const vite = path.join(repo, 'node_modules', 'vite', 'bin', 'vite.js')

/* 1) 등장 창만 SSR 로 그린 HTML */
await mkdir(buildDir, { recursive: true })
const build = spawnSync(node, [vite, 'build', '--ssr', 'tools/legend-preview.tsx', '--outDir', '.tmp/legend-build'], {
  cwd: repo,
  encoding: 'utf8',
})
if (build.status !== 0) {
  console.error(build.stdout, build.stderr)
  process.exit(2)
}
const modalHtml = spawnSync(node, [path.join(buildDir, 'legend-preview.js')], { cwd: repo, encoding: 'utf8' }).stdout

/* 2) dist 를 정적으로 서비스하고 /preview.html 은 그린 창을 준다 (CSS·글꼴 경로가 그대로 맞는다) */
const cssFile = (await readdir(path.join(dist, 'assets'))).filter((f) => /^index-.*\.css$/.test(f)).pop()
const pageHtml = `<!doctype html><html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="/assets/${cssFile}">
<style>html,body{margin:0;background:#fff}</style></head>
<body><div id="root">${modalHtml}</div></body></html>`

const types = { '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.js': 'text/javascript', '.png': 'image/png', '.svg': 'image/svg+xml' }
const server = createServer(async (req, res) => {
  const url = decodeURIComponent((req.url ?? '/').split('?')[0])
  if (url === '/preview.html' || url === '/') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end(pageHtml)
    return
  }
  const file = path.join(dist, url)
  if (!file.startsWith(dist) || !existsSync(file)) {
    res.writeHead(404).end('not found')
    return
  }
  res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' })
  res.end(await readFile(file))
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const port = server.address().port

let browser = null
try {
  browser = await chromium.launch({
    executablePath:
      process.env.PW_CHROME ?? '/workspace/tmp/pw/browsers/chromium_headless_shell-1148/chrome-linux/headless_shell',
    args: ['--no-sandbox'],
  })

  const measure = async (width, height, tag) => {
    const context = await browser.newContext({
      viewport: { width, height },
      deviceScaleFactor: 2,
      isMobile: width < 700,
      hasTouch: true,
    })
    const page = await context.newPage()
    await page.goto(`http://127.0.0.1:${port}/preview.html`, { waitUntil: 'networkidle' })
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(400)

    const info = await page.evaluate(() => {
      const block = document.querySelector('[data-black-dragon-legend]')
      if (!block) return null
      const spans = [...block.querySelectorAll('span')]
      const lines = spans.map((el) => {
        const rects = [...el.getClientRects()]
        const cs = getComputedStyle(block)
        return {
          text: (el.textContent ?? '').trim(),
          rects: rects.length,
          w: +Math.max(...rects.map((r) => r.width), 0).toFixed(1),
          clipped: el.scrollWidth > el.clientWidth + 1,
          fontSize: cs.fontSize,
          lineHeight: cs.lineHeight,
        }
      })
      const box = block.getBoundingClientRect()
      const dialog = document.querySelector('[role="dialog"]').getBoundingClientRect()
      return {
        lines,
        block: { w: +box.width.toFixed(1), h: +box.height.toFixed(1), x: +box.x.toFixed(1) },
        dialog: { w: +dialog.width.toFixed(1), x: +dialog.x.toFixed(1), scrollW: document.querySelector('[role="dialog"]').scrollWidth },
        doc: { w: document.documentElement.scrollWidth, vw: window.innerWidth },
      }
    })
    if (!info) {
      check(`${tag}: 전설 칸 있음`, false)
      await context.close()
      return
    }
    console.log(JSON.stringify({ tag, ...info }, null, 2))

    const texts = info.lines.map((l) => l.text)
    check(`${tag}: 다섯 줄`, info.lines.length === 5, `${info.lines.length}`)
    check(`${tag}: 줄마다 접힘 없음(한 줄)`, info.lines.every((l) => l.rects === 1), info.lines.map((l) => l.rects).join(','))
    check(`${tag}: 외톨이 줄 없음`, texts.every((t) => t.split(' ').length >= 2), texts[texts.length - 1] ?? '')
    check(`${tag}: 글자 잘림 없음`, info.lines.every((l) => l.clipped === false))
    check(`${tag}: 창 안에 들어감`, info.lines.every((l) => l.w <= info.block.w + 0.5), `${info.lines.map((l) => l.w).join('/')} ≤ ${info.block.w}`)
    check(`${tag}: 가로 넘침 없음`, info.doc.w <= info.doc.vw && info.dialog.scrollW <= Math.ceil(info.dialog.w) + 1,
      `doc ${info.doc.w}/${info.doc.vw}, dialog ${info.dialog.scrollW}/${info.dialog.w}`)
    check(`${tag}: 글자·줄간격`, info.lines.every((l) => l.fontSize === info.lines[0].fontSize && l.lineHeight === info.lines[0].lineHeight),
      `${info.lines[0].fontSize} / ${info.lines[0].lineHeight}`)

    const dialog = page.locator('[role="dialog"]')
    await dialog.screenshot({ path: `${outDir}/sunogong-legend-${tag}-dialog.png` })
    const legend = page.locator('[data-black-dragon-legend]')
    await legend.screenshot({ path: `${outDir}/sunogong-legend-${tag}.png` })
    await page.screenshot({ path: `${outDir}/sunogong-legend-${tag}-full.png` })
    await context.close()
  }

  await measure(360, 780, '360')
  await measure(390, 844, '390')
  await measure(1024, 800, '1024')
} catch (error) {
  failed += 1
  console.error('오류:', error?.message ?? error)
} finally {
  if (browser) await browser.close()
  server.close()
}

console.log(failed === 0 ? 'ALL OK' : `${failed} FAILED`)
process.exit(failed === 0 ? 0 : 1)
