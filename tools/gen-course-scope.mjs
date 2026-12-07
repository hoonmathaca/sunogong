/**
 * 과정별 범위 표를 앱(src/lib/curriculum.ts)에서 만들어 서버(api/ask-ai.ts)에 옮겨 적는다.
 *   node tools/gen-course-scope.mjs          # 서버 표를 새로 쓴다
 *   node tools/gen-course-scope.mjs --check  # 어긋나면 알려만 준다(고치지 않음)
 *
 * 서버 함수는 다른 모듈을 import 하지 못해(Vercel api/ 단독 배포) 표를 따로 갖는다.
 * 학기별 단원(SEMESTER_UNITS)·금지 개념(COURSE_AVOID)은 curriculum.ts 한 곳만 고치고 이 스크립트를 돌린다.
 */
import { build } from 'esbuild'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const checkOnly = process.argv.includes('--check')
const outdir = mkdtempSync(join(tmpdir(), 'sunogong-scope-'))
const bundle = join(outdir, 'curriculum.mjs')
await build({ entryPoints: ['src/lib/curriculum.ts'], bundle: true, format: 'esm', platform: 'node', outfile: bundle })
const { COURSES, courseScope } = await import(bundle)

const rows = []
for (const course of COURSES) {
  const scope = courseScope(course)
  rows.push(`  '${course}': {`)
  rows.push(`    knows: '${scope.knows.replace(/'/g, "\\'")}',`)
  rows.push(`    avoid: '${scope.avoid.replace(/'/g, "\\'")}',`)
  rows.push('  },')
}

const path = 'api/ask-ai.ts'
const source = readFileSync(path, 'utf8')
const start = source.indexOf('const COURSE_SCOPE: Record<string, CourseScope> = {')
const end = source.indexOf('\n}\n\n/** 과정에 맞는', start)
if (start < 0 || end < 0) {
  console.error('api/ask-ai.ts 에서 COURSE_SCOPE 표를 찾지 못했습니다.')
  process.exit(1)
}
const next = `${source.slice(0, start)}const COURSE_SCOPE: Record<string, CourseScope> = {\n${rows.join('\n')}\n}${source.slice(end)}`

if (next === source) {
  console.log(`서버 표가 이미 앱과 같습니다 (${COURSES.length}개 과정).`)
} else if (checkOnly) {
  console.error('서버 표가 앱과 다릅니다. `node tools/gen-course-scope.mjs` 로 맞춰 주세요.')
  process.exit(1)
} else {
  writeFileSync(path, next)
  console.log(`서버 표를 앱 기준으로 다시 썼습니다 (${COURSES.length}개 과정).`)
}
