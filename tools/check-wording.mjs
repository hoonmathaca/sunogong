/**
 * 문구 점검 — 통합 앱 이름 「훈출」 (2026-11-27) · 관리자 「푼 숙제」 (2026-11-28)
 *   node tools/check-wording.mjs [dist 디렉터리]
 *
 * 확인하는 것
 *   · src 의 .ts/.tsx 어디에도 옛 표기 「출훈」 이 없다
 *   · 빌드 결과(dist/assets/*.js)에도 「출훈」 이 없다
 *   · 대신 「훈출」 안내 문구가 들어 있다(훈출에서 하원하면 자동으로 마무리돼요)
 *   · 관리자 화면(src/admin)에는 「푼 문제」·「N문제」·「문제수」 없이 「숙제」로 통일돼 있다
 *     (2026-11-29 예외 — 랭킹 「🏠 숙제 공부 문제 수 TOP3」·「숙제 공부에서 푼 문제」 카드 한 곳만)
 *   · 학생 화면의 「지난번 푼 문제 수」 는 그대로 남아 있다 (원장님 지시)
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, extname } from 'node:path'

let failed = 0
const check = (name, ok, detail = '') => {
  if (!ok) failed += 1
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`)
}

const walk = (dir, out = []) => {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry)
    if (statSync(path).isDirectory()) walk(path, out)
    else out.push(path)
  }
  return out
}

const srcFiles = walk('src').filter((path) => ['.ts', '.tsx'].includes(extname(path)))
const srcHits = srcFiles.filter((path) => readFileSync(path, 'utf8').includes('출훈'))
check('src 에 옛 표기(출훈) 없음', srcHits.length === 0, srcHits.join(', '))

const srcText = srcFiles.map((path) => readFileSync(path, 'utf8')).join('\n')
check('src 에 「훈출」 안내 있음', srcText.includes('훈출(등·하원)') && srcText.includes('훈출에서 하원하면 자동으로 마무리돼요'))

/* 2026-11-28 — 관리자 문구는 「푼 숙제」, 학생 화면은 「지난번 푼 문제 수」 그대로 */
const adminFiles = srcFiles.filter((path) => path.includes('/admin/'))
const adminText = adminFiles.map((path) => readFileSync(path, 'utf8')).join('\n')
const studentText = srcFiles
  .filter((path) => path.includes('/student/'))
  .map((path) => readFileSync(path, 'utf8'))
  .join('\n')
/* 2026-11-29 — 랭킹 문제 카드는 원장님 지시로 「🏠 숙제 공부 문제 수 TOP3」·「숙제 공부에서 푼 문제」 하나만 예외 */
const RANKING_PROBLEM_WORDS = ['🏠 숙제 공부 문제 수 TOP3', '숙제 공부에서 푼 문제']
const adminTextNoRankingCard = RANKING_PROBLEM_WORDS.reduce((text, allowed) => text.split(allowed).join(''), adminText)
check('관리자 화면에 「푼 문제」 없음(랭킹 문제 수 카드만 예외)', !adminTextNoRankingCard.includes('푼 문제'))
check('관리자 화면에 「푼 숙제」 있음', adminText.includes('푼 숙제'))
check(
  '랭킹 문제 카드 「🏠 숙제 공부 문제 수 TOP3」·「숙제 공부에서 푼 문제」 있음',
  adminText.includes('🏠 숙제 공부 문제 수 TOP3') && adminText.includes('숙제 공부에서 푼 문제'),
)
check(
  '랭킹 옛 문제 카드(「푼 숙제 TOP3」·「🏫 학원 푼 숙제 TOP3」) 없음',
  !adminText.includes('푼 숙제 TOP3') && !adminText.includes('🏫 학원 푼 숙제 TOP3'),
)
check('학생 화면 「지난번 푼 문제 수」 그대로', studentText.includes('지난번 푼 문제 수'))
/* 2026-11-29 — 랭킹 「이미지로 저장」 버튼 제거 (훈출 PDF 사용) */
check('관리자 화면에 옛 「이미지로 저장」 버튼 없음', !adminText.includes('이미지로 저장'))

/* 2026-12-02 — 관리자 랭킹 A4 포스터 PDF (훈출에서 이식) */
check('관리자 랭킹에 「📄 PDF 저장」 버튼 있음', adminText.includes('📄 PDF 저장') && adminText.includes('PDF 만드는 중'))
check('관리자 랭킹 PDF 안내 문구', adminText.includes('A4 1장 포스터로 내려받아요'))
const posterPath = 'src/lib/rankingPoster.ts'
const posterText = readFileSync(posterPath, 'utf8')
check('포스터 모듈에 학원 이름 하드코딩 없음', !posterText.includes('훈수학학원'))
check('포스터 모듈은 academy.ts 설정을 쓴다', posterText.includes("from './academy'") && posterText.includes('academyNameOf'))
const academyNameFiles = srcFiles.filter((path) => readFileSync(path, 'utf8').includes('훈수학학원'))
check(
  '학원 이름은 academy.ts 한 곳에만',
  academyNameFiles.length === 1 && academyNameFiles[0] === 'src/lib/academy.ts',
  academyNameFiles.join(', '),
)

/* 2026-11-28 — 관리자 화면의 개수 표기도 「숙제」로 통일 (예전 「문제 417개」·「15문제」·「문제수」가 남지 않게)
   주석(/** *\/·//)은 화면에 안 나오므로 빼고 본다. */
const stripComments = (text) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
const countProblemFiles = adminFiles
  .filter((path) => !path.endsWith('QuestionsPanel.tsx')) // 질문에 올린 「문제 사진」은 그대로 둔다
  .filter((path) => /\d\s*문제|\}문제|문제\s*\{|문제수|문제\s+\$\{/.test(stripComments(readFileSync(path, 'utf8'))))
check('관리자 화면에 「N문제」·「문제수」 표기 없음', countProblemFiles.length === 0, countProblemFiles.join(', '))

const distDir = process.argv[2] ?? 'dist'
const assetsDir = join(distDir, 'assets')
let bundleHits = []
let bundleText = ''
try {
  const bundles = readdirSync(assetsDir).filter((name) => name.endsWith('.js'))
  for (const name of bundles) {
    const text = readFileSync(join(assetsDir, name), 'utf8')
    bundleText += text
    if (text.includes('출훈')) bundleHits.push(name)
  }
  check(`빌드 결과에 옛 표기(출훈) 없음 (${bundles.length}개 번들)`, bundleHits.length === 0, bundleHits.join(', '))
  check('빌드 결과에 「훈출」 안내 있음', bundleText.includes('훈출(등·하원)') && bundleText.includes('훈출에서 하원하면 자동으로 마무리돼요'))
  check('빌드 결과에 관리자 「푼 숙제」 있음', bundleText.includes('푼 숙제'))
  check(
    '빌드 결과에 랭킹 「🏠 숙제 공부 문제 수 TOP3」·「숙제 공부에서 푼 문제」 있음',
    bundleText.includes('🏠 숙제 공부 문제 수 TOP3') && bundleText.includes('숙제 공부에서 푼 문제'),
  )
  check(
    '빌드 결과에 옛 문제 카드(「푼 숙제 TOP3」·「🏫 학원 푼 숙제 TOP3」) 없음',
    !bundleText.includes('푼 숙제 TOP3') && !bundleText.includes('🏫 학원 푼 숙제 TOP3'),
  )
  check('빌드 결과에 학생 「지난번 푼 문제 수」 있음', bundleText.includes('지난번 푼 문제 수'))
  check('빌드 결과에 옛 「이미지로 저장」 없음', !bundleText.includes('이미지로 저장') && !bundleText.includes('html2canvas'))
  check('빌드 결과에 랭킹 「📄 PDF 저장」 있음', bundleText.includes('📄 PDF 저장'))
  check(
    '빌드 결과에 A4 PDF 조립 코드 있음(라이브러리 없이)',
    bundleText.includes('DCTDecode') && bundleText.includes('%%EOF') && !bundleText.includes('jspdf'),
  )
} catch (error) {
  check('빌드 결과 확인', false, error instanceof Error ? error.message : String(error))
}

console.log(failed === 0 ? 'ALL WORDING CHECKS PASSED' : `${failed} FAILED`)
process.exit(failed === 0 ? 0 : 1)
