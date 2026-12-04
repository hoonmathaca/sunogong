/**
 * 선오공 랭킹 → A4 세로 **포스터 PDF**.
 *
 * 학원 게시판에 인쇄해 걸 수 있도록 A4 한 장에 맞춘 포스터를 캔버스에 그리고,
 * 그 그림을 그대로 1페이지 PDF(JPEG 임베드)로 묶는다. 라이브러리를 쓰지 않는 이유:
 *   - 추가 의존성(jsPDF·html2canvas)이 번들을 키우고, html2canvas 는 기기·글씨체에 따라 결과가 달라진다.
 *   - 캔버스는 좌표를 직접 잡으므로 이름·기록이 겹치거나 잘리지 않게 폭을 재서 줄임표를 붙일 수 있다.
 *   - 모바일 크롬에서도 `<a download>` 로 바로 내려받힌다(브라우저 인쇄 대화상자를 거치지 않는다).
 *
 * 제목·파일명은 **지금 고른 기간(이번 달 / 지난달 / 월 선택 / 학기별 / 연간 / 전체 누적)** 과 학년 필터를 그대로 따른다.
 * 학원 이름은 이 파일에 박지 않고 `academy.ts`(VITE_ACADEMY_NAME)에서 가져온다 — 다른 학원 배포에도 그대로 쓴다.
 */

import { ACADEMY_NAME, APP_NAME } from './academy'
import { displayNickname } from './kintounBoard'

/* ------------------------------------------------------------------ */
/* 입력 타입                                                            */
/* ------------------------------------------------------------------ */

/** 포스터 카드 한 줄 — 화면 랭킹의 1~3위(동점이면 그 이상)와 같은 값. */
export interface PosterEntry {
  rank: number;
  name: string;
  grade?: string | null;
  nickname?: string | null;
  /** 이미 사람이 읽는 문자열로 만든 기록(예: `12시간 30분`, `15일`, `231개`). */
  value: string;
  /** 이름 아래 작게 붙는 덧붙임(예: 드래곤볼 보유 현황). */
  note?: string | null;
}

export type PosterTone = 'streak' | 'total' | 'academy' | 'homework' | 'dragon' | 'problems' | 'note';

export interface PosterSection {
  title: string;
  subtitle?: string;
  tone: PosterTone;
  entries: PosterEntry[];
  /** TOP3 대신 글로 적는 칸(규칙 안내) — 있으면 `entries` 대신 이 줄들을 그린다. */
  lines?: string[];
}

export interface PosterInput {
  /** 제목에 들어가는 기간 — `2026년 11월`, `2026년 2학기`, `2026년 연간`, `전체 누적`. */
  periodLabel: string;
  /** `전체 학년` 또는 `중2` 같은 학년 표기. */
  gradeLabel: string;
  /** 기간 시작·끝(YYYY-MM-DD). 배너 아래 작은 글씨. */
  rangeStart: string;
  rangeEnd: string;
  /** 랭킹 대상 학생 수(학년 필터 적용 후). */
  studentCount: number;
  /** `2026년 11월 29일` — 아래 각인. */
  issuedAt: string;
  /** 학원 이름 — 비우면 `academy.ts`의 기본값(VITE_ACADEMY_NAME). */
  academyName?: string;
  sections: PosterSection[];
}

/* ------------------------------------------------------------------ */
/* A4 좌표(96dpi 논리 픽셀) — 794 × 1123                                */
/* ------------------------------------------------------------------ */

const PAGE_W = 794;
const PAGE_H = 1123;
const MARGIN = 30;
const CONTENT_W = PAGE_W - MARGIN * 2; // 734
const BANNER_H = 152;
const BANNER_Y = 26;
const CONTENT_TOP = BANNER_Y + BANNER_H + 20; // 198
const FOOTER_Y = PAGE_H - 44; // 1079
const CONTENT_BOTTOM = FOOTER_Y - 14; // 1065
const COL_GAP = 14;
const ROW_GAP = 12;
const CARD_W = (CONTENT_W - COL_GAP) / 2; // 360
/** 카드 줄 수(2열)는 부문 수에 따라 정해진다 — 지금은 6부문 → 3줄. */

const NAVY = '#12296B';
const NAVY_DEEP = '#0C1B4A';
const GOLD = '#F3C766';
const GOLD_DEEP = '#D9A21B';
const INK = '#111827';
const MUTED = '#94A3B8';

const FONT_STACK = "'NanumSquareRound', 'Malgun Gothic', 'Apple SD Gothic Neo', 'Noto Sans KR', system-ui, sans-serif";

const TONES: Record<PosterTone, { strip: string; accent: string; title: string; value: string }> = {
  streak: { strip: '#FEF6E4', accent: '#D9A21B', title: '#7C5508', value: '#8A5E0A' },
  total: { strip: '#EDF1FB', accent: '#12296B', title: '#12296B', value: '#12296B' },
  academy: { strip: '#EDF4FF', accent: '#1D4A9B', title: '#1D4A9B', value: '#1D4A9B' },
  homework: { strip: '#FFF1F0', accent: '#E0453E', title: '#BE3A32', value: '#BE3A32' },
  dragon: { strip: '#FFF5E3', accent: '#E8890C', title: '#9A5704', value: '#9A5704' },
  problems: { strip: '#F1F5F9', accent: '#475569', title: '#334155', value: '#1F2937' },
  note: { strip: '#F1F5F9', accent: '#64748B', title: '#334155', value: '#1F2937' },
};

/* ------------------------------------------------------------------ */
/* 캔버스 도우미                                                        */
/* ------------------------------------------------------------------ */

function setFont(ctx: CanvasRenderingContext2D, weight: number, size: number): void {
  ctx.font = `${weight} ${size}px ${FONT_STACK}`;
}

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.max(0, Math.min(r, Math.min(w, h) / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/** 폭을 넘으면 줄임표 — 이름이 길어도 기록 값과 겹치지 않는다. */
function ellipsize(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (maxWidth <= 0) return '';
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) cut = cut.slice(0, -1);
  return `${cut}…`;
}

/** 폭을 넘으면 줄을 나누는 도우미 — 글자 단위로 재서 넘치지 않게 한다 */
/** 마침표·쉼표 같은 글자는 줄 첫 칸에 오지 않게 한다(한국어 줄바꿈 관례) */
const NO_LINE_START = '.,·、)]}」』”’!?:;%'

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  let current = '';
  for (const ch of text) {
    if (ch === '\n') {
      lines.push(current);
      current = '';
      continue;
    }
    const next = current + ch;
    if (current && ctx.measureText(next).width > maxWidth && !NO_LINE_START.includes(ch)) {
      lines.push(current);
      current = ch;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawSpaced(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  spacing: number,
): number {
  let cursor = x;
  for (const ch of text) {
    ctx.fillText(ch, cursor, y);
    cursor += ctx.measureText(ch).width + spacing;
  }
  return cursor - spacing - x;
}

/** 금색 트로피 — 이모지 대신 직접 그린다(기기 글씨체에 상관없이 똑같이 인쇄된다). */
function drawTrophy(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  const w = size;
  const cx = x + w / 2;
  const cupW = w * 0.5;
  const cupTop = y + w * 0.14;
  const cupLeft = cx - cupW / 2;
  const cupRight = cx + cupW / 2;

  ctx.save();
  // 컵
  const cupGradient = ctx.createLinearGradient(x, cupTop, x + w, cupTop + w * 0.4);
  cupGradient.addColorStop(0, '#FFD98A');
  cupGradient.addColorStop(0.55, GOLD);
  cupGradient.addColorStop(1, '#C98A12');
  ctx.beginPath();
  ctx.moveTo(cupLeft, cupTop);
  ctx.lineTo(cupRight, cupTop);
  ctx.quadraticCurveTo(cupRight - w * 0.02, cupTop + w * 0.3, cx, cupTop + w * 0.44);
  ctx.quadraticCurveTo(cupLeft + w * 0.02, cupTop + w * 0.3, cupLeft, cupTop);
  ctx.closePath();
  ctx.fillStyle = cupGradient;
  ctx.fill();

  // 손잡이
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = w * 0.055;
  ctx.lineCap = 'round';
  const handleY = cupTop + w * 0.04;
  ctx.beginPath();
  ctx.moveTo(cupLeft + w * 0.01, handleY);
  ctx.bezierCurveTo(x + w * 0.02, handleY + w * 0.02, x + w * 0.02, handleY + w * 0.19, cupLeft + w * 0.03, handleY + w * 0.17);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cupRight - w * 0.01, handleY);
  ctx.bezierCurveTo(x + w * 0.98, handleY + w * 0.02, x + w * 0.98, handleY + w * 0.19, cupRight - w * 0.03, handleY + w * 0.17);
  ctx.stroke();

  // 줄기·받침
  ctx.fillStyle = GOLD_DEEP;
  ctx.fillRect(cx - w * 0.032, cupTop + w * 0.42, w * 0.064, w * 0.16);
  ctx.fillStyle = GOLD;
  roundRectPath(ctx, cx - w * 0.19, cupTop + w * 0.57, w * 0.38, w * 0.075, w * 0.03);
  ctx.fill();
  ctx.fillStyle = GOLD_DEEP;
  roundRectPath(ctx, cx - w * 0.24, cupTop + w * 0.645, w * 0.48, w * 0.06, w * 0.028);
  ctx.fill();

  // 별
  ctx.fillStyle = '#FFF6DA';
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const radius = i % 2 === 0 ? w * 0.085 : w * 0.034;
    const px = cx + Math.cos(angle) * radius;
    const py = cupTop + w * 0.18 + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawMedal(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, rank: number): void {
  const palette: Record<number, [string, string, string]> = {
    1: ['#FFE39A', '#F0B429', '#8A5B06'],
    2: ['#F4F7FB', '#BCC7D6', '#4B5563'],
    3: ['#FFD3B4', '#D1834A', '#6B3A16'],
  };
  const [light, mid, dark] = palette[rank] ?? ['#EEF2F7', '#CBD5E1', '#475569'];
  const gradient = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  gradient.addColorStop(0, light);
  gradient.addColorStop(0.55, mid);
  gradient.addColorStop(1, dark);
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = gradient;
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.stroke();
  setFont(ctx, 800, r * 1.05);
  ctx.fillStyle = rank === 2 ? '#334155' : '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(rank), cx, cy + 0.6);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

/* ------------------------------------------------------------------ */
/* 카드 줄 배치 — 순수 함수(단위 테스트용)                               */
/* ------------------------------------------------------------------ */

/** 한 카드에 들어가는 줄 높이의 하한 — 이보다 작으면 이름과 기록이 겹친다. */
export const POSTER_MIN_ROW_H = 30

export interface PosterRowPlan {
  /** 이름을 실을 인원 */
  shown: number
  /** 자리를 넘겨 `…외 N명`으로 적을 인원 */
  hidden: number
  /** 한 줄 높이 */
  rowH: number
  /** 위에서부터 첫 줄까지의 여백(남는 공간을 위아래로 나눈다) */
  topGap: number
}

/**
 * 카드 영역 높이에 맞춰 몇 명까지 싣고 몇 명을 접을지 정한다.
 * 월초처럼 같은 기록(동점)이 수십 명일 때 글씨가 겹치는 것을 막는다(2026-12-02).
 */
export function posterRowPlan(entryCount: number, area: number): PosterRowPlan {
  const count = Math.max(0, Math.floor(entryCount || 0))
  const height = Math.max(0, area || 0)
  const maxRows = Math.max(1, Math.floor(height / POSTER_MIN_ROW_H))
  /* 동점이 많으면 마지막 줄을 `…외 N명` 안내에 내주고 한 명을 덜 싣는다 */
  const shown = count > maxRows ? Math.max(1, maxRows - 1) : count
  /* 접는 인원은 **싣지 못한 사람 수** 그대로 — 예전에는 `count - maxRows` 라 한 명이 빠져 보였다(2026-12-04) */
  const hidden = Math.max(0, count - shown)
  const slots = shown + (hidden > 0 ? 1 : 0)
  const rowH = height / Math.max(1, slots)
  return { shown, hidden, rowH, topGap: Math.max(0, (height - rowH * slots) / 2) }
}

/* ------------------------------------------------------------------ */
/* 포스터 그리기                                                        */
/* ------------------------------------------------------------------ */

function drawBanner(ctx: CanvasRenderingContext2D, input: PosterInput): void {
  const x = MARGIN;
  const y = BANNER_Y;
  const w = CONTENT_W;
  const h = BANNER_H;

  const gradient = ctx.createLinearGradient(x, y, x + w, y + h);
  gradient.addColorStop(0, NAVY);
  gradient.addColorStop(1, NAVY_DEEP);
  roundRectPath(ctx, x, y, w, h, 20);
  ctx.fillStyle = gradient;
  ctx.fill();

  // 옅은 장식 원
  ctx.save();
  roundRectPath(ctx, x, y, w, h, 20);
  ctx.clip();
  ctx.strokeStyle = 'rgba(243,199,102,0.16)';
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.arc(x + w - 40, y + 10, 118, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x + w - 40, y + 10, 74, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // 학원 이름 — 선오공 설정(academy.ts)에서 그대로
  setFont(ctx, 700, 12);
  ctx.fillStyle = GOLD;
  const labelWidth = drawSpaced(ctx, academyNameOf(input), x + 24, y + 34, 2.6);
  ctx.fillStyle = 'rgba(243,199,102,0.55)';
  roundRectPath(ctx, x + 24 + labelWidth + 10, y + 27, 120, 1.6, 1);
  ctx.fill();

  // 제목 — `2026년 11월 명예의 전당` / `2026년 2학기 명예의 전당` / `2026년 연간 명예의 전당`
  setFont(ctx, 800, 34);
  ctx.fillStyle = '#FFFFFF';
  const title = `${input.periodLabel} 명예의 전당`;
  ctx.fillText(ellipsize(ctx, title, w - 190), x + 24, y + 84);

  // 부제
  setFont(ctx, 700, 11.5);
  ctx.fillStyle = 'rgba(243,199,102,0.92)';
  drawSpaced(ctx, `${APP_NAME} 랭킹`, x + 24, y + 110, 1.4);

  setFont(ctx, 400, 11);
  ctx.fillStyle = 'rgba(255,255,255,0.62)';
  const dotted = (dateStr: string) => dateStr.replace(/-(\d{2})-(\d{2})$/, '.$1.$2');
  const meta = `${input.gradeLabel} · ${input.studentCount}명 · ${dotted(input.rangeStart)} ~ ${dotted(input.rangeEnd)}`;
  ctx.fillText(ellipsize(ctx, meta, w - 210), x + 24, y + 132);

  drawTrophy(ctx, x + w - 128, y + 30, 82);
}

function drawSectionCard(
  ctx: CanvasRenderingContext2D,
  section: PosterSection,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const tone = TONES[section.tone];
  const radius = 14;

  // 카드 바탕 + 테두리
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = '#E6EBF3';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // 머리띠(둥근 위쪽 모서리만)
  ctx.save();
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.clip();
  ctx.fillStyle = tone.strip;
  ctx.fillRect(x, y, w, 33);
  ctx.fillStyle = tone.accent;
  ctx.fillRect(x + radius, y + 33, w - radius * 2, 1.6);
  ctx.restore();

  // 제목
  setFont(ctx, 800, 14.5);
  ctx.fillStyle = tone.title;
  ctx.fillText(ellipsize(ctx, section.title, w - 104), x + 16, y + 22);

  // 부제(오른쪽)
  if (section.subtitle) {
    setFont(ctx, 400, 9.5);
    ctx.fillStyle = MUTED;
    ctx.textAlign = 'right';
    ctx.fillText(ellipsize(ctx, section.subtitle, w * 0.38), x + w - 13, y + 21.5);
    ctx.textAlign = 'left';
  }

  const top = y + 43;
  const bottom = y + h - 10;

  /* 안내 칸 — TOP3 대신 규칙을 글로 적는다(연속 일수 세는 법) */
  if (section.lines && section.lines.length > 0) {
    const area = bottom - top;
    const lineHeight = 15;
    setFont(ctx, 400, 11);
    const wrapped: string[] = [];
    for (const line of section.lines) wrapped.push(...wrapText(ctx, line, w - 32));
    const maxLines = Math.max(1, Math.floor(area / lineHeight));
    const shownLines = wrapped.slice(0, maxLines);
    const startY = top + Math.max(0, (area - shownLines.length * lineHeight) / 2) + 10;
    setFont(ctx, 400, 11);
    ctx.fillStyle = '#475569';
    shownLines.forEach((line, index) => {
      ctx.fillText(line, x + 16, startY + index * lineHeight);
    });
    return;
  }

  if (section.entries.length === 0) {
    setFont(ctx, 400, 11.5);
    ctx.fillStyle = '#B6C0CE';
    ctx.textAlign = 'center';
    ctx.fillText('아직 기록이 없어요', x + w / 2, y + h / 2 + 12);
    ctx.textAlign = 'left';
    return;
  }

  const area = bottom - top;
  /* 줄 높이가 너무 작아지면(월초 동점이 수십 명) 들어가는 만큼만 싣고 `…외 N명`으로 적는다 */
  const plan = posterRowPlan(section.entries.length, area);
  const shown = plan.hidden > 0 ? section.entries.slice(0, plan.shown) : section.entries;
  const rowH = plan.rowH;
  const startY = top + plan.topGap;

  shown.forEach((entry, index) => {
    const cy = startY + rowH * index + rowH / 2;
    if (entry.rank === 1) {
      ctx.save();
      roundRectPath(ctx, x + 8, cy - rowH / 2 + 1.5, w - 16, rowH - 3, 9);
      ctx.fillStyle = TONES[section.tone].strip;
      ctx.globalAlpha = 0.55;
      ctx.fill();
      ctx.restore();
    }
    drawMedal(ctx, x + 30, cy, 11.2, entry.rank);

    // 이름 + 학년 + 닉네임
    setFont(ctx, 800, 15);
    const nameWidthLimit = w - 132;
    const nameText = ellipsize(ctx, entry.name, nameWidthLimit);
    const nameWidth = ctx.measureText(nameText).width;
    const hasNote = Boolean(entry.note);
    const nameBaseline = hasNote ? cy - 2 : cy + 5.5;
    ctx.fillStyle = INK;
    ctx.fillText(nameText, x + 48, nameBaseline);

    let metaX = x + 48 + nameWidth + 5;
    setFont(ctx, 400, 10);
    const metaParts: string[] = [];
    if (entry.grade) metaParts.push(entry.grade);
    if (entry.nickname) metaParts.push(`‘${entry.nickname}’`);
    if (metaParts.length > 0) {
      const meta = metaParts.join(' · ');
      ctx.fillStyle = '#9AA6B5';
      ctx.fillText(ellipsize(ctx, meta, x + w - 122 - metaX), metaX, nameBaseline);
    }

    // 기록 값
    setFont(ctx, 800, 15.5);
    ctx.fillStyle = tone.value;
    ctx.textAlign = 'right';
    const valueText = ellipsize(ctx, entry.value, 110);
    ctx.fillText(valueText, x + w - 14, cy + 5.5);
    ctx.textAlign = 'left';

    // 덧붙임
    if (hasNote) {
      setFont(ctx, 400, 9.5);
      ctx.fillStyle = '#A28A5C';
      ctx.fillText(ellipsize(ctx, entry.note ?? '', w - 64), x + 48, cy + 10.5);
    }
  });

  // 자리를 넘긴 동점 인원 — 이름을 다 싣지 못했을 때만
  if (plan.hidden > 0) {
    const cy = startY + rowH * shown.length + rowH / 2;
    setFont(ctx, 700, 11);
    ctx.fillStyle = '#9AA6B5';
    ctx.textAlign = 'center';
    ctx.fillText(`…외 ${plan.hidden}명 (같은 기록)`, x + w / 2, cy + 4);
    ctx.textAlign = 'left';
  }
}

function drawFooter(ctx: CanvasRenderingContext2D, input: PosterInput): void {
  ctx.strokeStyle = '#E6EBF3';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(MARGIN, FOOTER_Y);
  ctx.lineTo(PAGE_W - MARGIN, FOOTER_Y);
  ctx.stroke();

  setFont(ctx, 400, 9.5);
  ctx.fillStyle = MUTED;
  ctx.fillText(`${APP_NAME} 랭킹 · 동점은 같은 순위 · 기록이 없는 학생은 빠집니다`, MARGIN, FOOTER_Y + 20);

  setFont(ctx, 700, 10);
  ctx.fillStyle = '#64748B';
  ctx.textAlign = 'right';
  ctx.fillText(`${academyNameOf(input)} · ${input.issuedAt} 발행`, PAGE_W - MARGIN, FOOTER_Y + 20);
  ctx.textAlign = 'left';
}

function drawPoster(ctx: CanvasRenderingContext2D, input: PosterInput): void {
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);

  // 위쪽 옅은 경계 — 인쇄해 걸었을 때 종이 위·아래가 살아난다.
  ctx.fillStyle = NAVY;
  ctx.fillRect(0, 0, PAGE_W, 5);
  ctx.fillStyle = GOLD;
  roundRectPath(ctx, PAGE_W / 2 - 150, 0, 300, 5, 2.5);
  ctx.fill();
  ctx.fillStyle = NAVY;
  ctx.fillRect(0, PAGE_H - 5, PAGE_W, 5);

  drawBanner(ctx, input);

  const sections = input.sections.slice(0, 8);
  // 드래곤볼은 '지금 보유'라 기간과 상관없이 나온다 — 기간 기록이 하나도 없으면 안내 한 장으로.
  const periodEntries = sections
    .filter((section) => section.tone !== 'dragon')
    .reduce((sum, section) => sum + section.entries.length, 0);

  // 기록이 하나도 없는 달 — 빈 카드 8장 대신 한 장짜리 안내. 벽에 붙여 놓아도 이상하지 않게.
  if (periodEntries === 0) {
    const boxH = 260;
    const boxY = CONTENT_TOP + (CONTENT_BOTTOM - CONTENT_TOP - boxH) / 2;
    roundRectPath(ctx, MARGIN, boxY, CONTENT_W, boxH, 18);
    ctx.fillStyle = '#F8FAFC';
    ctx.fill();
    ctx.strokeStyle = '#E6EBF3';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    setFont(ctx, 800, 22);
    ctx.fillStyle = '#334155';
    ctx.textAlign = 'center';
    ctx.fillText(`${input.periodLabel}에는 아직 기록이 없어요`, PAGE_W / 2, boxY + 120);
    setFont(ctx, 400, 12.5);
    ctx.fillStyle = '#94A3B8';
    ctx.fillText(`${APP_NAME}에 공부 기록이 쌓이면 이 자리에 TOP3가 나옵니다`, PAGE_W / 2, boxY + 152);
    ctx.textAlign = 'left';
    drawFooter(ctx, input);
    return;
  }

  sections.forEach((section, index) => {
    const rows = Math.max(1, Math.ceil(sections.length / 2));
    const cardH = (CONTENT_BOTTOM - CONTENT_TOP - ROW_GAP * (rows - 1)) / rows;
    const row = Math.floor(index / 2);
    const col = index % 2;
    drawSectionCard(
      ctx,
      section,
      MARGIN + col * (CARD_W + COL_GAP),
      CONTENT_TOP + row * (cardH + ROW_GAP),
      CARD_W,
      cardH,
    );
  });

  drawFooter(ctx, input);
}

/* ------------------------------------------------------------------ */
/* PDF 조립 — 1페이지, 페이지 전체가 그림 한 장                          */
/* ------------------------------------------------------------------ */

const A4_PT_W = 595.28;
const A4_PT_H = 841.89;

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** JPEG 한 장을 A4 한 페이지에 꽉 채운 PDF. */
export function buildA4PdfFromJpeg(jpeg: Uint8Array, pixelWidth: number, pixelHeight: number): Blob {
  const encoder = new TextEncoder();
  const parts: BlobPart[] = [];
  let offset = 0;
  const pushText = (text: string) => {
    const bytes = encoder.encode(text);
    parts.push(bytes);
    offset += bytes.length;
  };
  const pushBytes = (bytes: Uint8Array) => {
    parts.push(bytes as unknown as BlobPart);
    offset += bytes.length;
  };

  pushText('%PDF-1.4\n');
  const offsets: number[] = [];
  const writeObject = (num: number, head: string, stream?: Uint8Array) => {
    offsets[num] = offset;
    pushText(`${num} 0 obj\n${head}\n`);
    if (stream) {
      pushText('stream\n');
      pushBytes(stream);
      pushText('\nendstream\n');
    }
    pushText('endobj\n');
  };

  writeObject(1, '<< /Type /Catalog /Pages 2 0 R >>');
  writeObject(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  writeObject(
    3,
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4_PT_W} ${A4_PT_H}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`,
  );
  writeObject(
    4,
    `<< /Type /XObject /Subtype /Image /Width ${pixelWidth} /Height ${pixelHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>`,
    jpeg,
  );
  const content = `q\n${A4_PT_W} 0 0 ${A4_PT_H} 0 0 cm\n/Im0 Do\nQ\n`;
  writeObject(5, `<< /Length ${encoder.encode(content).length} >>`, encoder.encode(content));

  const xrefOffset = offset;
  pushText('xref\n0 6\n');
  pushText('0000000000 65535 f \n');
  for (let i = 1; i <= 5; i += 1) {
    pushText(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  pushText(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  return new Blob(parts, { type: 'application/pdf' });
}

/* ------------------------------------------------------------------ */
/* 바깥에서 쓰는 함수                                                    */
/* ------------------------------------------------------------------ */

/** 학원 이름 — 넘겨받은 값이 없으면 `academy.ts` 기본값 */
export function academyNameOf(input: Pick<PosterInput, 'academyName'>): string {
  const name = String(input.academyName ?? '').trim();
  return name || ACADEMY_NAME;
}

/** 파일명 — `학원이름_2026년_11월_랭킹.pdf`, `학원이름_2026년_2학기_랭킹.pdf`, `학원이름_2026년_연간_랭킹.pdf`
 *  (학년을 고르면 `_중2` 가 붙는다). */
export function rankingPosterFilename(academyName: string, periodLabel: string, gradeLabel: string): string {
  const period = periodLabel === '전체 누적' ? '전체누적' : periodLabel.replace(/\s+/g, '_');
  const grade = gradeLabel && gradeLabel !== '전체 학년' ? `_${gradeLabel.replace(/\s+/g, '')}` : '';
  const name = String(academyName ?? '').trim() || ACADEMY_NAME;
  /* 파일 이름에 쓸 수 없는 글자만 지운다(학원 이름에 `/` 가 들어가도 저장이 막히지 않게) */
  const safeName = name.replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, '_');
  return `${safeName}_${period}${grade}_랭킹.pdf`;
}

/** 웹폰트(나눔스퀘어 라운드)가 준비된 뒤 그린다 — 안 기다리면 시스템 글씨체로 그려진다. */
async function ensureFonts(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  try {
    await Promise.all([
      document.fonts.load("800 34px 'NanumSquareRound'"),
      document.fonts.load("700 14px 'NanumSquareRound'"),
      document.fonts.load("400 12px 'NanumSquareRound'"),
    ]);
    await document.fonts.ready;
  } catch {
    /* 글씨체를 못 받으면 시스템 글씨체로 그린다 */
  }
}

/**
 * 포스터에 적는 학생 표기 — 실명 대신 **학년 + 닉네임**만 (2026-12-02 원장님 요청).
 *   학년 `중1` · 닉네임 `하늘`  → `중1 하늘`
 *   학년 `중1` · 닉네임 없음    → `중1 수련생`
 *   학년 없음                   → `수련생`
 */
export function posterStudentLabel(student: { grade?: string | null; nickname?: string | null }): string {
  const grade = String(student.grade ?? '').trim();
  const nickname = displayNickname(student.nickname)
  if (!grade) return nickname;
  return `${grade} ${nickname}`;
}

/** A4 1장 포스터를 그려 PDF Blob 으로. 실패하면 Error 를 던진다. */
export async function createRankingPosterPdf(input: PosterInput): Promise<{ blob: Blob; filename: string }> {
  await ensureFonts();
  // 2배(≈192dpi)로 그린다 — 인쇄해도 글씨가 살아 있고, 휴대폰 브라우저 메모리에도 무리가 없다.
  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(PAGE_W * scale);
  canvas.height = Math.round(PAGE_H * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('이 브라우저에서는 PDF를 만들 수 없어요. 크롬에서 다시 시도해 주세요.');
  ctx.scale(scale, scale);
  drawPoster(ctx, input);

  const jpeg = dataUrlToBytes(canvas.toDataURL('image/jpeg', 0.92));
  const pixelWidth = canvas.width;
  const pixelHeight = canvas.height;
  // 다 쓴 캔버스는 바로 비워 휴대폰 메모리를 돌려준다.
  canvas.width = 0;
  canvas.height = 0;
  return {
    blob: buildA4PdfFromJpeg(jpeg, pixelWidth, pixelHeight),
    filename: rankingPosterFilename(academyNameOf(input), input.periodLabel, input.gradeLabel),
  };
}

/** 포스터 PDF 를 만들어 곧바로 내려받는다(모바일 크롬도 한 번에 저장). */
export async function downloadRankingPoster(input: PosterInput): Promise<string> {
  const { blob, filename } = await createRankingPosterPdf(input);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 15_000);
  return filename;
}
