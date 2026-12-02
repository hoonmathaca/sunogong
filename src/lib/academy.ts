/**
 * 학원 이름 — 화면·PDF 어디에도 이름을 박아 두지 않고 이 한 곳에서만 가져온다.
 *
 * 선오공을 다른 학원에도 나눠 주는 방향(2026-11-29 원장님 구상)에 맞춰,
 * 다른 학원에 배포할 때는 Vercel 환경변수 `VITE_ACADEMY_NAME` 만 바꾸면
 * 화면·관리자·A4 포스터의 학원 이름이 함께 바뀐다. 값이 비어 있으면 훈수학학원.
 */
export const ACADEMY_NAME = (import.meta.env.VITE_ACADEMY_NAME ?? '').trim() || '훈수학학원'

/** 앱 이름 — 4자리 코드로 들어오는 학습 기록 앱 */
export const APP_NAME = '선오공'
