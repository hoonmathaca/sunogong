/**
 * 달력·오늘 공부 이력에서 드래곤볼을 쏠 때 쓰는 문구·지급 도우미 (2026-11-28).
 *
 * · 학원공부 일괄 / 숙제공부 일괄 / 학생 한 명 — 세 경우의 확인·결과 문구
 * · 지급 이력(dragonball_grants.note)에 남길 짧은 메모
 * 화면과 분리해 두어 단위 테스트로 문구를 확인한다.
 */
import { grantDragonballs, type GrantResult } from './kintoun'
import { normalizeGrantAmount, starListText } from './kintounBoard'
import type { ApiResult } from './api'
import type { SessionKind } from './kinds'
import { formatDateShort } from './time'

/** 확인·결과 문구에 쓰는 이름 */
export const SEND_KIND_LABEL: Record<SessionKind, string> = {
  academy: '🏫 학원공부',
  homework: '🏠 숙제공부',
}

/** 같은 학생이 두 번 들어가지 않게 (학원·숙제 양쪽에 있어도 한 번만) */
export function uniqueIds(ids: readonly string[]): string[] {
  return [...new Set(ids.filter((id) => typeof id === 'string' && id.length > 0))]
}

/** 일괄 쏘기 확인 — '🏫 학원공부한 12명에게 드래곤볼 1개씩 쏠까요?' */
export function bulkConfirmText(kind: SessionKind, count: number, amount: number): string {
  return `${SEND_KIND_LABEL[kind]}한 ${count}명에게 드래곤볼 ${amount}개씩 쏠까요?`
}

/** 일괄 쏘기 결과 — '🏫 학원공부 12명에게 드래곤볼 1개씩 쏘았어요!' */
export function bulkSentText(kind: SessionKind, granted: number, amount: number): string {
  if (granted <= 0) return '드래곤볼을 받을 학생이 없어요.'
  return `${SEND_KIND_LABEL[kind]} ${granted}명에게 드래곤볼 ${amount}개씩 쏘았어요!`
}

/** 개별 쏘기 결과 — '드래곤볼 1개 — 4성구 · 7성구' */
export function individualSentText(amount: number, stars?: readonly number[] | null): string {
  const got = starListText(stars)
  return got ? `드래곤볼 ${amount}개 — ${got}` : `드래곤볼 ${amount}개를 쏘았어요.`
}

/** 지급 이력 메모 — '학원공부 일괄 (11/25)' · '숙제공부 개별' */
export function sendNote(kind: SessionKind, date?: string | null, individual = false): string {
  const when = date ? ` (${formatDateShort(date)})` : ''
  return `${SEND_KIND_LABEL[kind].replace(/^[^ ]+ /, '')} ${individual ? '개별' : '일괄'}${when}`
}

export interface SendDragonballsOptions {
  kind: SessionKind
  /** 날짜(있으면 메모에 남긴다) */
  date?: string | null
  /** 한 명에게 보낼 때 그 학생 이름 (메모에 남긴다) */
  individualName?: string | null
}

/* ------------------------------------------------------------------ */
/* 숙제관리·질문함 — 카드에서 그 학생에게 바로 쏘기 (2026-12-04)        */
/* ------------------------------------------------------------------ */

/** 바로 쏘기를 부른 화면 — 지급 이력(dragonball_grants.note)에 그대로 남긴다 */
export type PanelSendNote = '숙제관리' | '질문함'

/** 그 학생이 이번에 받은 성구 — awards 에서 먼저 찾고, 없으면 마지막 지급분(stars) */
export function grantedStars(
  result: Pick<GrantResult, 'stars' | 'awards'>,
  studentId?: string | null,
): number[] {
  const award = studentId
    ? (result.awards ?? []).find((item) => item.student_id === studentId)
    : (result.awards ?? [])[0]
  const stars = award?.stars ?? result.stars ?? []
  return stars.map((star) => Math.floor(Number(star))).filter((star) => star >= 1 && star <= 7)
}

/** 바로 쏘기 결과 — '○○에게 드래곤볼 2개를 쐈어요 (3성구 · 5성구)' */
export function panelSentText(
  name: string,
  amount: number,
  stars?: readonly number[] | null,
): string {
  const who = name.trim() || '학생'
  const got = starListText(stars)
  const head = `${who}에게 드래곤볼 ${normalizeGrantAmount(amount)}개를 쐈어요`
  return got ? `${head} (${got})` : head
}

/** 숙제관리·질문함 카드에서 한 학생에게 바로 쏘기 (개수는 1~99로 맞춘다) */
export function sendStudentDragonballs(
  studentId: string,
  amount: number,
  note: PanelSendNote,
): Promise<ApiResult<GrantResult>> {
  if (!studentId) return Promise.resolve({ ok: false, error: '드래곤볼을 받을 학생이 없어요.' })
  return grantDragonballs([studentId], normalizeGrantAmount(amount), 'single', note)
}

/** 드래곤볼 지급 — 모드(all/single)와 메모를 여기서 정한다 */
export function sendDragonballs(
  studentIds: readonly string[],
  amount: number,
  options: SendDragonballsOptions,
): Promise<ApiResult<GrantResult>> {
  const ids = uniqueIds(studentIds)
  if (ids.length === 0) return Promise.resolve({ ok: false, error: '드래곤볼을 받을 학생이 없어요.' })
  const individual = ids.length === 1
  const note = individual
    ? options.individualName?.trim() || sendNote(options.kind, options.date, true)
    : sendNote(options.kind, options.date, false)
  return grantDragonballs(ids, amount, individual ? 'single' : 'all', note)
}
