#!/usr/bin/env python3
"""原创美术生成器：按参照包的**帧尺寸**生成我们自己的水墨风 PNG。

约束（对应 docs/参照地图坐标.md 第 5 节）：
  * 尺寸逐张对齐参照帧，像素数一致；
  * 全部由本脚本用几何图形程序化绘制，不读取、不采样、不叠印参照包的任何像素；
  * 只依赖 Python 标准库（zlib + struct）写 PNG，零第三方依赖。

产物（assets/ref-art/）：
  city/city-0..6.png          100×100   7 个势力城池外观
  ground/theme-1..4.png       800×230 / 800×255 / 800×204 / 800×210  4 套底图
  ground/fg-1..4.png          1400×215 / 1400×215 / 1400×220 / 1400×215  4 套前景
  fog.png                     1077×111  雾层

用法: python3 tools/gen-ref-art.py
"""
import math
import os
import struct
import zlib

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'ref-art')

PAPER = (242, 236, 224)
INK = (30, 26, 23)
INK_MID = (74, 68, 61)
INK_SOFT = (140, 132, 120)

# 势力配色完全沿用 config.js 的 FACTION_COLORS / FACTION_TINTS（自创）
FACTION = [
    ('#1e1a17', (30, 26, 23), (74, 68, 61)),
    ('#a5352c', (165, 53, 44), (199, 100, 90)),
    ('#8a6a24', (138, 106, 36), (184, 154, 86)),
    ('#3f6b4a', (63, 107, 74), (107, 150, 120)),
    ('#4a4a72', (74, 74, 114), (122, 122, 168)),
    ('#6b4a86', (107, 74, 134), (150, 112, 178)),
    ('#2c5459', (44, 84, 89), (86, 128, 134)),
]

THEMES = {
    1: {'name': '山峦', 'sky': (236, 230, 216), 'far': (176, 170, 158), 'mid': (120, 116, 107), 'near': (58, 54, 49)},
    2: {'name': '关隘', 'sky': (231, 224, 208), 'far': (168, 160, 146), 'mid': (108, 100, 88), 'near': (52, 46, 40)},
    3: {'name': '河洛', 'sky': (233, 232, 220), 'far': (156, 164, 158), 'mid': (104, 116, 112), 'near': (54, 62, 60)},
    4: {'name': '荒原', 'sky': (238, 228, 206), 'far': (178, 162, 134), 'mid': (122, 108, 84), 'near': (62, 54, 42)},
}

GROUND_SIZE = {1: (800, 230), 2: (800, 255), 3: (800, 204), 4: (800, 210)}
FG_SIZE = {1: (1400, 215), 2: (1400, 215), 3: (1400, 220), 4: (1400, 215)}


class Rnd:
    """固定种子 LCG，保证每次生成结果一致。"""

    def __init__(self, seed):
        self.s = seed & 0x7fffffff

    def next(self):
        self.s = (1103515245 * self.s + 12345) & 0x7fffffff
        return self.s / 0x7fffffff

    def between(self, a, b):
        return a + (b - a) * self.next()


class Canvas:
    def __init__(self, w, h):
        self.w, self.h = w, h
        self.px = bytearray(w * h * 4)

    def _blend(self, x, y, rgba):
        if x < 0 or y < 0 or x >= self.w or y >= self.h:
            return
        r, g, b, a = rgba
        if a <= 0:
            return
        i = (y * self.w + x) * 4
        p = self.px
        if a >= 255:
            p[i:i + 4] = bytes((r, g, b, 255))
            return
        inv = 255 - a
        p[i] = (p[i] * inv + r * a) // 255
        p[i + 1] = (p[i + 1] * inv + g * a) // 255
        p[i + 2] = (p[i + 2] * inv + b * a) // 255
        p[i + 3] = min(255, p[i + 3] + a)

    def rect(self, x, y, w, h, rgba):
        for yy in range(int(y), int(y + h)):
            for xx in range(int(x), int(x + w)):
                self._blend(xx, yy, rgba)

    def ellipse(self, cx, cy, rx, ry, rgba):
        for yy in range(int(cy - ry), int(cy + ry) + 1):
            for xx in range(int(cx - rx), int(cx + rx) + 1):
                dx = (xx - cx) / max(rx, 0.001)
                dy = (yy - cy) / max(ry, 0.001)
                if dx * dx + dy * dy <= 1.0:
                    self._blend(xx, yy, rgba)

    def line(self, x0, y0, x1, y1, width, rgba):
        steps = int(max(abs(x1 - x0), abs(y1 - y0)) * 2) + 1
        for i in range(steps + 1):
            t = i / steps
            x = x0 + (x1 - x0) * t
            y = y0 + (y1 - y0) * t
            r = width / 2.0
            for yy in range(int(y - r), int(y + r) + 1):
                for xx in range(int(x - r), int(x + r) + 1):
                    if (xx - x) ** 2 + (yy - y) ** 2 <= r * r:
                        self._blend(xx, yy, rgba)

    def poly(self, pts, rgba):
        if not pts:
            return
        ys = [p[1] for p in pts]
        for y in range(int(min(ys)), int(max(ys)) + 1):
            xs = []
            for i in range(len(pts)):
                x0, y0 = pts[i]
                x1, y1 = pts[(i + 1) % len(pts)]
                if (y0 <= y < y1) or (y1 <= y < y0):
                    t = (y - y0) / (y1 - y0)
                    xs.append(x0 + (x1 - x0) * t)
            xs.sort()
            for i in range(0, len(xs) - 1, 2):
                for x in range(int(xs[i]), int(xs[i + 1]) + 1):
                    self._blend(x, y, rgba)

    def grain(self, rnd, amount=10):
        for y in range(self.h):
            for x in range(self.w):
                i = (y * self.w + x) * 4
                if self.px[i + 3] == 0:
                    continue
                d = int((rnd.next() - 0.5) * amount)
                for k in range(3):
                    self.px[i + k] = max(0, min(255, self.px[i + k] + d))

    def save(self, path):
        raw = bytearray()
        stride = self.w * 4
        for y in range(self.h):
            raw.append(0)
            raw += self.px[y * stride:(y + 1) * stride]
        comp = zlib.compress(bytes(raw), 9)

        def chunk(tag, data):
            return (struct.pack('>I', len(data)) + tag + data +
                    struct.pack('>I', zlib.crc32(tag + data) & 0xffffffff))

        png = (b'\x89PNG\r\n\x1a\n'
               + chunk(b'IHDR', struct.pack('>IIBBBBB', self.w, self.h, 8, 6, 0, 0, 0))
               + chunk(b'IDAT', comp)
               + chunk(b'IEND', b''))
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, 'wb') as f:
            f.write(png)
        return len(png)


def ridge(canvas, rnd, base_y, height, color, ragged, alpha):
    """一条起伏的山脊剪影。"""
    pts = [(-10, canvas.h + 10)]
    x = -10
    y = base_y
    while x < canvas.w + 10:
        step = rnd.between(18, 52)
        y = max(base_y - height, min(base_y + 18, y + rnd.between(-ragged, ragged)))
        pts.append((x, y))
        x += step
    pts.append((canvas.w + 10, canvas.h + 10))
    canvas.poly(pts, (color[0], color[1], color[2], alpha))


def city_frame(idx):
    """100×100 的城池外观：7 个势力各一种墙型/旗色，全部原创几何。"""
    w = h = 100
    c = Canvas(w, h)
    main, tint = FACTION[idx][1], FACTION[idx][2]
    rnd = Rnd(1000 + idx * 37)

    # 地基与投影
    c.ellipse(50, 84, 38, 9, (40, 36, 32, 46))
    c.ellipse(50, 82, 34, 7, (PAPER[0], PAPER[1], PAPER[2], 210))

    wall_h = 22 + idx % 3 * 3
    top = 80 - wall_h
    # 城墙主体（墨线 + 淡彩）
    c.rect(20, top, 60, wall_h, (main[0], main[1], main[2], 58))
    c.rect(20, top, 60, 3, (main[0], main[1], main[2], 190))
    c.line(20, top, 20, 80, 2.2, (INK[0], INK[1], INK[2], 200))
    c.line(80, top, 80, 80, 2.2, (INK[0], INK[1], INK[2], 200))
    c.line(20, 80, 80, 80, 2.2, (INK[0], INK[1], INK[2], 200))

    # 垛口
    for i in range(5):
        x = 22 + i * 12
        c.rect(x, top - 5, 7, 6, (main[0], main[1], main[2], 210))
        c.rect(x, top - 5, 7, 1.6, (INK[0], INK[1], INK[2], 210))

    # 城门（拱洞）
    c.rect(43, top + 8, 14, wall_h - 8, (32, 28, 25, 235))
    c.ellipse(50, top + 8, 7, 7, (32, 28, 25, 235))
    c.rect(41, top + 7, 18, 2, (INK[0], INK[1], INK[2], 160))

    # 角楼 / 内城：按势力变化
    if idx in (0, 3, 5):
        c.rect(24, top - 13, 10, 14, (main[0], main[1], main[2], 200))
        c.line(24, top - 13, 34, top - 13, 1.8, (INK[0], INK[1], INK[2], 210))
        c.rect(66, top - 13, 10, 14, (main[0], main[1], main[2], 200))
        c.line(66, top - 13, 76, top - 13, 1.8, (INK[0], INK[1], INK[2], 210))
    if idx in (1, 4, 6):
        # 中央塔楼
        c.rect(44, top - 18, 12, 19, (tint[0], tint[1], tint[2], 220))
        c.line(44, top - 18, 56, top - 18, 2, (INK[0], INK[1], INK[2], 220))
        # 翘檐
        c.line(40, top - 18, 60, top - 18, 2.4, (INK[0], INK[1], INK[2], 220))
        c.line(40, top - 18, 36, top - 22, 1.6, (INK[0], INK[1], INK[2], 200))
        c.line(60, top - 18, 64, top - 22, 1.6, (INK[0], INK[1], INK[2], 200))
    if idx in (2,):
        # 双阙
        c.rect(26, top - 20, 8, 21, (tint[0], tint[1], tint[2], 220))
        c.rect(66, top - 20, 8, 21, (tint[0], tint[1], tint[2], 220))
        c.line(22, top - 20, 38, top - 20, 2, (INK[0], INK[1], INK[2], 220))
        c.line(62, top - 20, 78, top - 20, 2, (INK[0], INK[1], INK[2], 220))

    # 旗杆与旗
    px = 74 if idx % 2 == 0 else 26
    c.line(px, top - 6, px, top - 26, 1.8, (INK[0], INK[1], INK[2], 230))
    if idx % 2 == 0:
        c.poly([(px, top - 26), (px + 16, top - 22), (px, top - 18)], (tint[0], tint[1], tint[2], 240))
    else:
        c.poly([(px, top - 26), (px - 16, top - 22), (px, top - 18)], (tint[0], tint[1], tint[2], 240))

    # 墙面皴擦
    for i in range(7):
        x0 = rnd.between(22, 78)
        y0 = rnd.between(top + 3, 78)
        c.line(x0, y0, x0 + rnd.between(-5, 5), y0 + rnd.between(2, 6), 1.1,
               (INK[0], INK[1], INK[2], 46))
    c.grain(rnd, 8)
    return c


def ground(theme, w, h):
    c = Canvas(w, h)
    t = THEMES[theme]
    rnd = Rnd(7000 + theme * 131)
    # 天空竖向渐变
    for y in range(h):
        k = y / max(1, h - 1)
        col = tuple(int(t['sky'][i] * (1 - k * 0.22) + t['far'][i] * (k * 0.22)) for i in range(3))
        c.rect(0, y, w, 1, (col[0], col[1], col[2], 255))
    # 远山
    ridge(c, rnd, h * 0.56, h * 0.30, t['far'], 16, 150)
    ridge(c, rnd, h * 0.68, h * 0.24, t['mid'], 20, 170)
    if theme == 2:
        # 关隘：中间留出缺口，两侧陡崖（多点折线，避免死板三角形）
        for side in (-1, 1):
            cx = w / 2 + side * w * 0.22
            c.poly([(cx - 110, h), (cx - 78, h * 0.52), (cx - 62, h * 0.29),
                    (cx - 30, h * 0.40), (cx - 12, h * 0.62), (cx + 10, h)],
                   (t['near'][0], t['near'][1], t['near'][2], 205))
            for k in range(7):
                y0 = rnd.between(h * 0.42, h * 0.95)
                c.line(cx - rnd.between(4, 54), y0, cx + rnd.between(0, 8), y0 + rnd.between(8, 26), 1.2,
                       (PAPER[0], PAPER[1], PAPER[2], 40))
        c.rect(w / 2 - 34, h * 0.46, 68, h * 0.54, (t['near'][0], t['near'][1], t['near'][2], 225))
        c.rect(w / 2 - 16, h * 0.60, 32, h * 0.40, (PAPER[0], PAPER[1], PAPER[2], 60))
        c.line(w / 2 - 40, h * 0.46, w / 2 + 40, h * 0.46, 3, (INK[0], INK[1], INK[2], 190))
        # 关楼翘檐
        c.line(w / 2 - 46, h * 0.46, w / 2 + 46, h * 0.46, 4, (INK[0], INK[1], INK[2], 210))
        c.line(w / 2 - 46, h * 0.46, w / 2 - 56, h * 0.40, 2, (INK[0], INK[1], INK[2], 190))
        c.line(w / 2 + 46, h * 0.46, w / 2 + 56, h * 0.40, 2, (INK[0], INK[1], INK[2], 190))
    elif theme == 3:
        # 河洛：水带 + 断续波纹（避免机械直线）
        c.rect(0, h * 0.70, w, h * 0.30, (t['mid'][0], t['mid'][1], t['mid'][2], 80))
        c.rect(0, h * 0.70, w, h * 0.06, (255, 255, 255, 34))
        for i in range(13):
            y = h * 0.72 + i * (h * 0.021)
            x = -rnd.between(0, 90)
            while x < w:
                ln = rnd.between(26, 120)
                c.line(x, y, x + ln, y, 1.1,
                       (255, 255, 255, int(rnd.between(18, 48))))
                x += ln + rnd.between(16, 90)
        for i in range(5):
            y = rnd.between(h * 0.74, h * 0.97)
            c.line(rnd.between(0, w * 0.5), y, rnd.between(w * 0.5, w), y, 2.2,
                   (t['near'][0], t['near'][1], t['near'][2], 26))
    elif theme == 4:
        # 荒原：低缓丘陵 + 枯草
        ridge(c, rnd, h * 0.80, h * 0.12, t['near'], 10, 190)
        for i in range(90):
            x = rnd.between(0, w)
            y = rnd.between(h * 0.78, h - 2)
            c.line(x, y, x + rnd.between(-3, 3), y - rnd.between(3, 9), 0.9,
                   (t['near'][0], t['near'][1], t['near'][2], 90))
    else:
        ridge(c, rnd, h * 0.84, h * 0.26, t['near'], 26, 210)
        for i in range(24):
            x = rnd.between(0, w)
            y = rnd.between(h * 0.62, h * 0.9)
            c.line(x, y, x + rnd.between(-8, 8), y - rnd.between(10, 34), 1.1,
                   (INK[0], INK[1], INK[2], 70))
    # 纸纹与压角
    c.rect(0, 0, w, 3, (255, 255, 255, 26))
    c.rect(0, h - 4, w, 4, (INK[0], INK[1], INK[2], 30))
    c.grain(rnd, 7)
    return c


def foreground(theme, w, h):
    c = Canvas(w, h)
    t = THEMES[theme]
    rnd = Rnd(9100 + theme * 77)
    # 底部渐隐的墨块
    for y in range(h):
        a = int(200 * (y / h) ** 2.2)
        c.rect(0, y, w, 1, (t['near'][0], t['near'][1], t['near'][2], a))
    # 树/岩/旗剪影，沿横向均匀但不规则
    x = -20
    while x < w + 20:
        kind = rnd.next()
        base = h - rnd.between(2, 16)
        if kind < 0.5:
            th = rnd.between(26, 78)
            c.line(x, base, x + rnd.between(-4, 4), base - th, rnd.between(2.0, 4.2),
                   (t['near'][0], t['near'][1], t['near'][2], 235))
            for k in range(3):
                yy = base - th + k * th / 3.2
                c.line(x, yy, x + rnd.between(-18, 18), yy - rnd.between(4, 12), 1.4,
                       (t['near'][0], t['near'][1], t['near'][2], 220))
        elif kind < 0.8:
            rad = rnd.between(12, 30)
            c.ellipse(x, base, rad, rad * 0.7, (t['near'][0], t['near'][1], t['near'][2], 210))
        else:
            c.rect(x - 1, base - rnd.between(40, 90), 2, rnd.between(40, 90),
                   (t['near'][0], t['near'][1], t['near'][2], 230))
        x += rnd.between(46, 120)
    c.grain(rnd, 6)
    return c


def fog(w, h):
    c = Canvas(w, h)
    rnd = Rnd(4242)
    for i in range(26):
        cx = rnd.between(-40, w + 40)
        cy = rnd.between(h * 0.2, h * 0.9)
        rx = rnd.between(70, 220)
        ry = rnd.between(10, 26)
        c.ellipse(cx, cy, rx, ry, (250, 249, 244, int(rnd.between(12, 34))))
    # 顶部与底部淡出
    for y in range(h):
        k = abs(y - h / 2) / (h / 2)
        if k > 0.55:
            c.rect(0, y, w, 1, (255, 255, 255, int((k - 0.55) * 60)))
    return c


def main():
    total = 0
    for i in range(7):
        total += city_frame(i).save(os.path.join(OUT, 'city', 'city-%d.png' % i))
    for th, (w, h) in GROUND_SIZE.items():
        total += ground(th, w, h).save(os.path.join(OUT, 'ground', 'theme-%d.png' % th))
    for th, (w, h) in FG_SIZE.items():
        total += foreground(th, w, h).save(os.path.join(OUT, 'ground', 'fg-%d.png' % th))
    total += fog(1077, 111).save(os.path.join(OUT, 'fog.png'))
    print('assets ->', os.path.abspath(OUT), total, 'bytes')


if __name__ == '__main__':
    main()
