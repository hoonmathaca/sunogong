/**
 * 한글 조합(IME) 입력 도우미 — 2026-11-29 "타자 → 탖 순간 글씨가 사라졌다 ㅏ 치면 다시 타자" 수정
 *
 * 왜 이런 일이 생기나
 *  · 조합 중인 글자는 브라우저(IME)가 입력칸 DOM 에 먼저 넣고, 앱(React) 상태에는 조금 늦게 들어온다.
 *  · 그 찰나에 다른 이유(1초 타이머·5초 새로고침·폴링 등)로 화면이 다시 그려지면, React 가 자기 상태 값으로
 *    입력칸 DOM 값을 되돌려 놓아 방금 조합한 글자(탖)가 사라진다. 다음 키(ㅏ)를 누르면 IME 가 "타자"를
 *    통째로 다시 넣어 글자가 되살아나므로, 사용자 눈에는 입력칸이 깜빡이는 것처럼 보인다.
 *
 * 이렇게 고친다
 *  · 입력칸을 React 의 controlled(`value=`) 로 두지 않는다. 처음 값만 `defaultValue` 로 주고,
 *    타이핑 중에는 브라우저가 값을 관리한다 (React 가 조합 중인 DOM 을 덮어쓸 일이 없다).
 *  · 바깥에서 값이 바뀔 때(칩 문구 넣기·지우기·다른 질문 열기)만 조합 중이 아닐 때 DOM 에 직접 써 준다.
 *  · 글자 수 제한은 조합이 끝난 뒤에 자른다 — 조합 중에 자르면 IME 조합 자체가 깨진다.
 */

/** 글자 수 제한에 맞춰 자른다. 서로게이트 쌍(이모지)은 중간에서 자르지 않는다. */
export function commitImeValue(raw: string, maxLength?: number): string {
  if (maxLength == null || maxLength < 0 || raw.length <= maxLength) return raw
  let out = raw.slice(0, maxLength)
  const last = out.charCodeAt(out.length - 1)
  if (last >= 0xd800 && last <= 0xdbff) out = out.slice(0, -1)
  return out
}

/** 조합 중에는 자르지 않고, 조합이 끝난 뒤에만 제한을 적용한다 */
export function shouldTrimNow(composing: boolean, raw: string, maxLength?: number): boolean {
  if (composing) return false
  return maxLength != null && maxLength >= 0 && raw.length > maxLength
}
