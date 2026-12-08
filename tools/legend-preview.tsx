/** 검은용 등장 창만 그려 HTML 로 내보내는 미리보기 (개발용).
 *   node tools/check-legend-lines.mjs 가 이 파일을 SSR 번들로 만들어 쓴다.
 *   실제 화면과 같은 CSS·글꼴로 줄바꿈을 재기 위한 것 — 앱 코드는 건드리지 않는다. */
import { renderToString } from 'react-dom/server'
import { BlackDragonRevealModal } from '../src/student/BlackDragonRevealModal'

process.stdout.write(renderToString(<BlackDragonRevealModal open onClose={() => {}} />))
