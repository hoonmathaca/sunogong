"""중2-2 시험 범위 점검용 문제 사진 4장 만들기 (2026-12-09, 일회용)

  python3 .scratch/make-exam-fixtures.py
  → tools/fixtures/exam-pyth-m2-2.png / exam-parallel-m2-2.png
    exam-chance-m2-2.png / exam-aux-m2-2.png
"""
import os

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONT = os.path.join(ROOT, '.assets_fonts', 'Pretendard-Bold.otf')
OUT = os.path.join(ROOT, 'tools', 'fixtures')

NAVY = (18, 41, 107)
GRAY = (120, 133, 160)
INK = (30, 30, 30)
LINE = (60, 60, 60)

body = ImageFont.truetype(FONT, 30)
title = ImageFont.truetype(FONT, 30)
label = ImageFont.truetype(FONT, 26)


def canvas(h=700):
    img = Image.new('RGB', (900, h), 'white')
    return img, ImageDraw.Draw(img)


def header(d):
    d.text((50, 45), '수학 문제', font=title, fill=GRAY)


def dashed(d, p1, p2, dash=12, gap=9, width=2, fill=LINE):
    (x1, y1), (x2, y2) = p1, p2
    dist = ((x2 - x1) ** 2 + (y2 - y1) ** 2) ** 0.5
    n = max(1, int(dist // (dash + gap)))
    for i in range(n + 1):
        s = i * (dash + gap) / dist
        e = min(1.0, (i * (dash + gap) + dash) / dist)
        d.line([(x1 + (x2 - x1) * s, y1 + (y2 - y1) * s), (x1 + (x2 - x1) * e, y1 + (y2 - y1) * e)], fill=fill, width=width)


def right_angle(d, corner, p1, p2, size=16):
    (cx, cy), (ax, ay), (bx, by) = corner, p1, p2
    def unit(p, q):
        dx, dy = q[0] - p[0], q[1] - p[1]
        n = (dx * dx + dy * dy) ** 0.5
        return dx / n, dy / n
    ux1, uy1 = unit(corner, p1)
    ux2, uy2 = unit(corner, p2)
    a = (cx + ux1 * size, cy + uy1 * size)
    b = (cx + ux2 * size, cy + uy2 * size)
    c = (cx + ux1 * size + ux2 * size, cy + uy1 * size + uy2 * size)
    d.line([a, c], fill=LINE, width=2)
    d.line([b, c], fill=LINE, width=2)


# 1) 피타고라스 — 이등변삼각형의 높이와 넓이
img, d = canvas(760)
header(d)
lines = [
    '△ABC에서 AB = AC = 13 cm, BC = 10 cm이고,',
    '점 A에서 BC에 내린 수선의 발을 H라 하자.',
    '(1) AH의 길이를 구하시오.',
    '(2) △ABC의 넓이를 구하시오.',
]
for i, line in enumerate(lines):
    d.text((50, 105 + i * 46), line, font=body, fill=INK)
A, B, C, H = (450, 380), (300, 660), (600, 660), (450, 660)
d.line([A, B], fill=LINE, width=3)
d.line([B, C], fill=LINE, width=3)
d.line([A, C], fill=LINE, width=3)
dashed(d, A, H)
right_angle(d, H, A, B)
d.text((A[0] - 6, A[1] - 42), 'A', font=label, fill=INK)
d.text((B[0] - 30, B[1] - 18), 'B', font=label, fill=INK)
d.text((C[0] + 8, C[1] - 18), 'C', font=label, fill=INK)
d.text((H[0] - 8, H[1] + 6), 'H', font=label, fill=INK)
img.save(os.path.join(OUT, 'exam-pyth-m2-2.png'))

# 2) 평행선과 선분의 길이의 비 — 사다리꼴
img, d = canvas(760)
header(d)
lines = [
    '사다리꼴 ABCD에서 AD ∥ BC이고 AD = 4 cm, BC = 10 cm다.',
    '변 AB 위에 AE : EB = 1 : 2인 점 E를 잡고, E를 지나',
    'AD에 평행한 직선이 DC와 만나는 점을 F라 하자.',
    'EF의 길이를 구하시오.',
]
for i, line in enumerate(lines):
    d.text((50, 105 + i * 46), line, font=body, fill=INK)
A, Dd, B, C = (300, 400), (600, 400), (240, 640), (660, 640)
E = (A[0] + (B[0] - A[0]) / 3, A[1] + (B[1] - A[1]) / 3)
F = (Dd[0] + (C[0] - Dd[0]) / 3, Dd[1] + (C[1] - Dd[1]) / 3)
for p, q in [(A, Dd), (Dd, C), (C, B), (B, A), (E, F)]:
    d.line([p, q], fill=LINE, width=3)
d.text((A[0] - 32, A[1] - 18), 'A', font=label, fill=INK)
d.text((Dd[0] + 8, Dd[1] - 18), 'D', font=label, fill=INK)
d.text((B[0] - 34, B[1] - 10), 'B', font=label, fill=INK)
d.text((C[0] + 8, C[1] - 10), 'C', font=label, fill=INK)
d.text((E[0] - 34, E[1] - 8), 'E', font=label, fill=INK)
d.text((F[0] + 6, F[1] - 8), 'F', font=label, fill=INK)
d.text((430, 372), '4 cm', font=label, fill=INK)
d.text((430, 648), '10 cm', font=label, fill=INK)
img.save(os.path.join(OUT, 'exam-parallel-m2-2.png'))

# 3) 경우의 수와 확률 — 카드로 두 자리 수
img, d = canvas(700)
header(d)
lines = [
    '1, 2, 3, 4가 적힌 카드 4장에서 2장을 뽑아 왼쪽부터',
    '차례로 놓아 두 자리 자연수를 만든다.',
    '(1) 만들 수 있는 두 자리 자연수의 개수를 구하시오.',
    '(2) 만든 수가 30보다 작을 확률을 구하시오.',
]
for i, line in enumerate(lines):
    d.text((50, 105 + i * 46), line, font=body, fill=INK)
for i, ch in enumerate('1234'):
    x = 250 + i * 110
    d.rectangle([x, 420, x + 70, 500], outline=LINE, width=3)
    d.text((x + 22, 432), ch, font=body, fill=INK)
img.save(os.path.join(OUT, 'exam-chance-m2-2.png'))

# 4) 보조선 — ∠B = 2∠C
img, d = canvas(760)
header(d)
lines = [
    '△ABC에서 ∠B = 2∠C이고 AB = 4 cm, BC = 5 cm다.',
    'AC의 길이를 구하시오.',
]
for i, line in enumerate(lines):
    d.text((50, 105 + i * 46), line, font=body, fill=INK)
A, B, C = (330, 360), (250, 660), (640, 660)
d.line([A, B], fill=LINE, width=3)
d.line([B, C], fill=LINE, width=3)
d.line([A, C], fill=LINE, width=3)
d.text((A[0] - 6, A[1] - 42), 'A', font=label, fill=INK)
d.text((B[0] - 34, B[1] - 10), 'B', font=label, fill=INK)
d.text((C[0] + 8, C[1] - 10), 'C', font=label, fill=INK)
d.text((240, 500), '4 cm', font=label, fill=INK)
d.text((430, 668), '5 cm', font=label, fill=INK)
img.save(os.path.join(OUT, 'exam-aux-m2-2.png'))

print('done')
