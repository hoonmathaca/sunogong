/**
 * 랭킹 TOP3 카드 정리 — 실서비스 360px 화면 확인 (개발용)
 *   node tools/check-ranking-cards.mjs [url] [스크린샷 폴더]
 *
 * 확인하는 것 (2026-11-29 원장님 지시 · 2026-12-04 연속 랭킹 분리 반영)
 *   · `이미지로 저장` 버튼이 없다 (훈출 PDF 사용으로 제거)
 *   · `새로고침` 버튼·기간 선택 6개(`이번 달`·`지난달`·`월 선택`·`학기별`·`연간`·`전체 누적`)·학년 선택은 그대로다
 *   · 연속 랭킹이 `🔥 연속 학원 공부 TOP3`(평일만) / `🔥 연속 숙제 공부 TOP3`(모든 요일) 두 카드로 나뉘고,
 *     옛 통합 `연속 공부 TOP3` 카드는 없다
 *   · 두 카드의 부제·안내 줄이 각각 `평일만`·`모든 요일` 을 말한다
 *   · **카드에 뜬 값이 Supabase 기록으로 따로 계산한 값과 같다** — 이번 달·지난달 둘 다
 *     (지난달은 주말 학원 기록이 있어 `평일만`과 `모든 요일` 의 값이 실제로 달라진다)
 *   · `푼 숙제 TOP3`(학원+숙제 합계) 카드가 없다
 *   · `🏫 학원 푼 숙제 TOP3` 카드가 없다
 *   · `🏠 숙제 공부 문제 수 TOP3` 카드가 하나 있고 부제가 `숙제 공부에서 푼 문제` 다
 *   · 공부시간 카드 3개(`전체 공부시간`·`🏫 학원 공부`·`🏠 숙제 공부`)는 그대로다
 *   · 360px 에서 가로로 넘치지 않는다 + 랭킹 화면 스크린샷
 * 화면만 읽고 DB 는 읽기만 한다 — 학생·세션·기록을 만들지도 지우지도 않는다(남는 데이터 0건).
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

/* ---------------- DB 기대값 — 화면과 따로 계산해 비교한다 ---------------- */

/** Supabase REST 읽기 (anon 키, 읽기만) */
const supabaseGet = async (path) => {
  const res = await fetch(`${env.VITE_SUPABASE_URL}/rest/v1/${path}`, {
    headers: { apikey: env.VITE_SUPABASE_ANON_KEY, Authorization: `Bearer ${env.VITE_SUPABASE_ANON_KEY}` },
  })
  if (!res.ok) throw new Error(`${path} → ${res.status}`)
  return res.json()
}

const isWeekendDate = (date) => {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay()
  return day === 0 || day === 6
}

/** 그 종류(학원/숙제)로 기록이 있는 날인지 — 앱의 hasScopedLog 와 같은 규칙 */
const hasKind = (log, kind) => {
  if (kind === 'academy') {
    const academy = Math.max(0, log.academy_minutes ?? 0) + Math.max(0, log.academy_problems ?? 0)
    const homework = Math.max(0, log.homework_minutes ?? 0) + Math.max(0, log.homework_problems ?? 0)
    if (academy > 0) return true
    /* 종류 값이 없는 예전 기록·합계만 고친 기록은 학원 공부로 본다 */
    return homework === 0 && (log.minutes ?? 0) > 0
  }
  return Math.max(0, log.homework_minutes ?? 0) + Math.max(0, log.homework_problems ?? 0) > 0
}

const nextCountedDay = (date, weekdaysOnly) => {
  let next = new Date(Date.parse(`${date}T00:00:00Z`) + 86400_000)
  if (weekdaysOnly) {
    while (next.getUTCDay() === 0 || next.getUTCDay() === 6) next = new Date(next.getTime() + 86400_000)
  }
  return next.toISOString().slice(0, 10)
}

/** 기간 안에서 가장 길게 이어진 연속 일수 — 앱의 longestStreakInRange 와 같은 규칙 */
const longestStreak = (dates, start, end, weekdaysOnly) => {
  const set = new Set(dates.filter((date) => date >= start && date <= end))
  set.forEach((date) => {
    if (weekdaysOnly && isWeekendDate(date)) set.delete(date)
  })
  if (set.size === 0) return 0
  const sorted = [...set].sort()
  let best = 1
  let run = 1
  for (let i = 1; i < sorted.length; i += 1) {
    if (nextCountedDay(sorted[i - 1], weekdaysOnly) === sorted[i]) run += 1
    else run = 1
    best = Math.max(best, run)
  }
  return best
}

/** 화면과 같은 규칙의 TOP3(동점은 같은 순위라 3위 동점자는 함께) */
const rankTop = (rows) => {
  const sorted = rows
    .filter((row) => row.value > 0)
    .sort((a, b) => (b.value - a.value) || (b.days - a.days) || a.name.localeCompare(b.name, 'ko'))
  const out = []
  let rank = 0
  let prev = Number.NaN
  sorted.forEach((row, index) => {
    if (row.value !== prev) {
      rank = index + 1
      prev = row.value
    }
    if (rank <= 3) out.push({ name: row.name, value: row.value, rank })
  })
  return out
}

/** 기간 안 학생별 연속 일수 — 학원(평일만/모든 요일) · 숙제(모든 요일) */
const expectedStreaks = (students, logs, start, end) => {
  const byStudent = new Map()
  for (const log of logs) {
    if (log.date < start || log.date > end) continue
    const list = byStudent.get(log.student_id) ?? []
    list.push(log)
    byStudent.set(log.student_id, list)
  }
  return students.map((student) => {
    const own = byStudent.get(student.id) ?? []
    const academy = own.filter((log) => hasKind(log, 'academy')).map((log) => log.date)
    const homework = own.filter((log) => hasKind(log, 'homework')).map((log) => log.date)
    return {
      name: student.name,
      academyWeekday: longestStreak(academy, start, end, true),
      academyEveryDay: longestStreak(academy, start, end, false),
      academyDays: new Set(academy).size,
      homework: longestStreak(homework, start, end, false),
      homeworkDays: new Set(homework).size,
    }
  })
}

/** 화면의 랭킹 카드 한 장을 { 이름, 값 } 목록으로 읽는다 */
const readRankingCard = async (page, title) => {
  const card = page.locator('div.rounded-2xl', { has: page.locator('h3', { hasText: title }) }).first()
  await card.waitFor({ state: 'visible', timeout: 20000 })
  return card.locator('ol > li').evaluateAll((items) =>
    items.map((li) => {
      const nameNode = li.querySelector('span.min-w-0')
      return {
        name: (nameNode?.childNodes[0]?.textContent ?? '').trim(),
        valueText: (li.querySelector('span.tabular')?.textContent ?? '').trim(),
      }
    }),
  )
}

/** 화면 값과 기대값이 같은지 — { 같음, 설명 } */
const compareStreak = (shown, expected) => {
  const shownValues = shown.map((row) => Number.parseInt(row.valueText.replace(/[^0-9]/g, ''), 10))
  const expectedValues = expected.map((row) => row.value)
  const sameValues = shownValues.length === expectedValues.length && shownValues.every((value, i) => value === expectedValues[i])
  const sameNames = shown.length === expected.length && shown.every((row, i) => row.name === expected[i].name)
  const detail = `화면 ${shown.map((row, i) => `${row.name} ${row.valueText}`).join(', ') || '없음'} / 기대 ${expected.map((row) => `${row.name} ${row.value}일`).join(', ') || '없음'}`
  return { ok: sameValues && sameNames, detail }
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

  /* 2026-12-04 — 연속 랭킹을 학원(평일만)·숙제(모든 요일)로 나눔 */
  const streakTitles = await page
    .locator('h3', { hasText: /연속 .* 공부 TOP3/ })
    .evaluateAll((nodes) => nodes.map((node) => (node.textContent ?? '').trim()))
  check(
    '랭킹: 연속 카드 두 개(학원·숙제)',
    streakTitles.length === 2 &&
      streakTitles[0] === '🔥 연속 학원 공부 TOP3' &&
      streakTitles[1] === '🔥 연속 숙제 공부 TOP3',
    JSON.stringify(streakTitles),
  )
  check('랭킹: 옛 통합 「연속 공부 TOP3」 카드 없음', !main.includes('연속 공부 TOP3'))
  check(
    '랭킹: 연속 학원 부제 「평일만」',
    main.includes('기간 내 최장 · 평일만') || main.includes('역대 최장 · 평일만'),
  )
  check(
    '랭킹: 연속 숙제 부제 「모든 요일」',
    main.includes('기간 내 최장 · 모든 요일') || main.includes('역대 최장 · 모든 요일'),
  )
  check('랭킹: 연속 학원 안내 줄(평일·금→월)', main.includes('학원 공부한 평일(월~금)만 세요') && main.includes('금요일 다음 월요일'))
  check('랭킹: 연속 숙제 안내 줄(토·일 포함)', main.includes('숙제 공부한 날을 토·일 포함 모든 요일로 세요'))
  check('랭킹: 랭킹 설명에 두 연속', main.includes('🔥 연속 학원 공부(평일만 · 주말 제외)') && main.includes('🔥 연속 숙제 공부(모든 요일)'))
  check('랭킹: 🐉 드래곤볼 카드 그대로', main.includes('🐉 드래곤볼 TOP3'))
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

  /* 연속 랭킹 카드의 값이 DB 기록으로 따로 계산한 값과 같은지 — 이번 달·지난달 */
  const kst = new Date(Date.now() + 9 * 3600 * 1000)
  const todayStr = kst.toISOString().slice(0, 10)
  const thisMonthStart = `${todayStr.slice(0, 7)}-01`
  const prevDate = new Date(Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth() - 1, 1))
  const prevStart = `${prevDate.getUTCFullYear()}-${String(prevDate.getUTCMonth() + 1).padStart(2, '0')}-01`
  const prevEndDate = new Date(Date.UTC(prevDate.getUTCFullYear(), prevDate.getUTCMonth() + 1, 0))
  const prevEnd = `${prevEndDate.getUTCFullYear()}-${String(prevEndDate.getUTCMonth() + 1).padStart(2, '0')}-${String(prevEndDate.getUTCDate()).padStart(2, '0')}`

  const dbStudents = await supabaseGet('students?select=id,name,grade')
  const dbLogs = await supabaseGet(
    'study_logs?select=student_id,date,minutes,academy_minutes,academy_problems,homework_minutes,homework_problems',
  )

  const checkStreakPeriod = async (label, start, end) => {
    if (label) {
      await page.getByRole('button', { name: label, exact: true }).click()
      await page.getByText('🏠 숙제 공부 문제 수 TOP3', { exact: true }).first().waitFor({ state: 'visible', timeout: 20000 })
      await page.waitForTimeout(1200)
    }
    const rows = expectedStreaks(dbStudents, dbLogs, start, end)
    const academyExpected = rankTop(rows.map((row) => ({ name: row.name, value: row.academyWeekday, days: row.academyDays })))
    const academyEveryDay = rankTop(rows.map((row) => ({ name: row.name, value: row.academyEveryDay, days: row.academyDays })))
    const homeworkExpected = rankTop(rows.map((row) => ({ name: row.name, value: row.homework, days: row.homeworkDays })))

    const shownAcademy = await readRankingCard(page, '🔥 연속 학원 공부 TOP3')
    const shownHomework = await readRankingCard(page, '🔥 연속 숙제 공부 TOP3')
    const academyCompare = compareStreak(shownAcademy, academyExpected)
    const homeworkCompare = compareStreak(shownHomework, homeworkExpected)
    check(
      `연속 학원 공부 값 = DB(평일만) (${start}~${end})`,
      academyCompare.ok,
      academyCompare.detail,
    )
    check(
      `연속 숙제 공부 값 = DB(모든 요일) (${start}~${end})`,
      homeworkCompare.ok,
      homeworkCompare.detail,
    )
    if (JSON.stringify(academyEveryDay) !== JSON.stringify(academyExpected)) {
      const shownValues = shownAcademy.map((row) => Number.parseInt(row.valueText.replace(/[^0-9]/g, ''), 10))
      const everyDayValues = academyEveryDay.map((row) => row.value)
      check(
        `연속 학원 공부가 「모든 요일」 과 다름 (${start}~${end})`,
        JSON.stringify(shownValues) !== JSON.stringify(everyDayValues),
        `평일만 ${JSON.stringify(academyExpected.map((row) => row.value))} / 모든 요일 ${JSON.stringify(everyDayValues)}`,
      )
    } else {
      console.log(`skip 연속 학원 공부 「모든 요일」 구분 — ${start}~${end} 는 두 값이 같음`)
    }
  }

  await page.evaluate(() => window.scrollTo(0, 0))
  await checkStreakPeriod(null, thisMonthStart, todayStr)
  await page.getByText('🏠 숙제 공부 문제 수 TOP3', { exact: true }).first().waitFor({ state: 'visible', timeout: 20000 })
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${shotDir}/sunogong-ranking-streak-360.png`, fullPage: true })
  await checkStreakPeriod('지난달', prevStart, prevEnd)
  await page.evaluate(() => window.scrollTo(0, 0))
  await checkStreakPeriod('전체 누적', '2000-01-01', todayStr)
} finally {
  if (browser) await browser.close().catch(() => {})
}

console.log(failed === 0 ? 'ALL RANKING CARD CHECKS PASSED' : `${failed} FAILED`)
process.exit(failed === 0 ? 0 : 1)
