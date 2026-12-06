/**
 * 아이폰 HEIC 사진 표시 — 실서비스 화면 확인 (관리자 숙제관리)
 *   node tools/check-heic-photo.mjs [url] [screenshot-dir] [제출 id]
 * 확인하는 것
 *   · 2026-12-06 유이레 학생의 숙제 제출(사진 4장, 모두 .heic)을 관리자에서 연다
 *   · 사진 4장이 엑박 없이 실제 픽셀로 그려지는지 (naturalWidth > 0 · blob: 주소 = JPEG 로 바꾼 것)
 *   · 크게 보기(PhotoPager)에서 첫 장·다음 장 모두 그려지는지
 *   · heic2any 조각을 실제로 내려받는지
 * 읽기만 합니다(승인·반려·사진 변경 없음).
 */
/* 헤드리스 크롬이 쓰는 라이브러리(이 환경에는 시스템에 없음) */
process.env.LD_LIBRARY_PATH = ['/workspace/work/.tools/chromelibs', process.env.LD_LIBRARY_PATH]
  .filter(Boolean)
  .join(':')

import pw from '/workspace/tmp/pw/node_modules/playwright/index.js'
import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'node:fs'

const { chromium } = pw
const base = (process.argv[2] ?? 'https://sunogong.vercel.app').replace(/\/$/, '')
const shotDir = (process.argv[3] ?? '/workspace/downloads').replace(/\/$/, '')
const submissionId = process.argv[4] ?? 'db9ffab0-62f9-48ae-9184-71d559c319b1'

const env = Object.fromEntries(
  readFileSync(new URL('../.env.local', import.meta.url), 'utf8')
    .split('\n')
    .map((line) => line.match(/^([A-Z0-9_]+)=(.*)$/))
    .filter(Boolean)
    .map((match) => [match[1], match[2].trim()]),
)
const adminPassword = env.VITE_ADMIN_PASSWORD ?? '0801'

/* 기대값은 DB 에서 읽기만 한다 (학생 이름·날짜·사진 장수) */
const supabase = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY, {
  auth: { persistSession: false },
})
const { data: submission } = await supabase
  .from('homework_submissions')
  .select('id,date,photo_paths,students(name)')
  .eq('id', submissionId)
  .maybeSingle()
if (!submission) {
  console.error('제출을 찾지 못했어요:', submissionId)
  process.exit(1)
}
const studentName = submission.students?.name ?? ''
const muchim = `${submission.date.slice(5, 7)}/${submission.date.slice(8, 10)}`
const photoPaths = submission.photo_paths ?? []
console.log(`대상: ${studentName} · ${submission.date} · 사진 ${photoPaths.length}장 (${photoPaths.map((p) => p.split('.').pop()).join(', ')})`)

let failed = 0
const check = (name, ok, detail = '') => {
  if (!ok) failed += 1
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`)
}

const browser = await chromium.launch({
  args: ['--no-sandbox'],
  executablePath:
    process.env.PW_CHROME ?? '/workspace/tmp/pw/browsers/chromium_headless_shell-1148/chrome-linux/headless_shell',
})
const context = await browser.newContext({ viewport: { width: 1280, height: 1000 }, locale: 'ko-KR' })
const page = await context.newPage()
const pageErrors = []
page.on('pageerror', (error) => pageErrors.push(String(error)))
const heicChunk = []
page.on('request', (request) => {
  if (request.url().includes('/assets/heic2any-')) heicChunk.push(request.url())
})

await page.goto(`${base}/admin`, { waitUntil: 'networkidle' })
await page.fill('input[aria-label="관리자 비밀번호"]', adminPassword)
await page.click('button:has-text("입장")')
await page.waitForSelector('text=숙제관리', { timeout: 30000 })
await page.click('text=숙제관리')
await page.waitForTimeout(1500)

const card = page.locator('li', { hasText: studentName }).filter({ hasText: muchim }).first()
check(`${studentName} ${muchim} 제출 카드`, (await card.count()) > 0)
if ((await card.count()) === 0) {
  await page.screenshot({ path: `${shotDir}/sunogong-heic-no-card.png`, fullPage: true })
  await browser.close()
  process.exit(1)
}
await card.locator('button').first().click()
await page.waitForTimeout(600)

const gridSelector = 'div.mt-1\\.5.grid.grid-cols-3 img'
await page
  .waitForFunction(
    (expected) => {
      const imgs = Array.from(document.querySelectorAll('div.grid.grid-cols-3 img'))
      return imgs.length >= expected && imgs.every((img) => img.complete && img.naturalWidth > 0)
    },
    photoPaths.length,
    { timeout: 90000 },
  )
  .catch(() => undefined)

const thumbs = await page.evaluate(() =>
  Array.from(document.querySelectorAll('div.grid.grid-cols-3 img')).map((img) => ({
    blob: img.currentSrc.startsWith('blob:'),
    w: img.naturalWidth,
    h: img.naturalHeight,
  })),
)
check(
  `숙제 사진 ${photoPaths.length}장 모두 그려짐`,
  thumbs.length === photoPaths.length && thumbs.every((thumb) => thumb.w > 0),
  JSON.stringify(thumbs),
)
check('바꾼 JPEG(blob:) 주소로 그려짐', thumbs.every((thumb) => thumb.blob))
check('heic2any 조각을 내려받음', heicChunk.length > 0, heicChunk[0]?.split('/').pop() ?? '없음')
check('화면 오류 없음', pageErrors.length === 0, pageErrors[0] ?? '')
await page.screenshot({ path: `${shotDir}/sunogong-heic-fix-modal.png` })
void gridSelector

/* 크게 보기 — 첫 장, 다음 장 */
if (photoPaths.length > 0) {
  await page.locator('div.grid.grid-cols-3 button').first().click()
  await page.waitForSelector('[aria-label="숙제 사진 크게 보기"]', { timeout: 10000 })
  const readPager = () =>
    page.evaluate(() => {
      const img = document.querySelector('[aria-label="숙제 사진 크게 보기"] img')
      return img ? { blob: img.currentSrc.startsWith('blob:'), w: img.naturalWidth, h: img.naturalHeight } : null
    })
  await page
    .waitForFunction(
      () => {
        const img = document.querySelector('[aria-label="숙제 사진 크게 보기"] img')
        return Boolean(img && img.complete && img.naturalWidth > 0)
      },
      null,
      { timeout: 30000 },
    )
    .catch(() => undefined)
  const first = await readPager()
  check('크게 보기 — 1번 사진 그려짐', Boolean(first && first.w > 0), JSON.stringify(first))
  await page.screenshot({ path: `${shotDir}/sunogong-heic-fix-pager.png` })

  if (photoPaths.length > 1) {
    await page.keyboard.press('ArrowRight')
    await page
      .waitForFunction(
        () => {
          const img = document.querySelector('[aria-label="숙제 사진 크게 보기"] img')
          return Boolean(img && img.complete && img.naturalWidth > 0)
        },
        null,
        { timeout: 30000 },
      )
      .catch(() => undefined)
    const second = await readPager()
    check('크게 보기 — 2번 사진 그려짐', Boolean(second && second.w > 0 && second.h > 0), JSON.stringify(second))
  }
}

await browser.close()
console.log(failed === 0 ? '\nALL OK' : `\n${failed} FAILED`)
process.exit(failed === 0 ? 0 : 1)
