# Paint a Victorian Kirkbride-style state hospital (yellow brick, spires) into the wedding backdrop, cel style.
import cv2, numpy as np, sys
path, mode = sys.argv[1], sys.argv[2]
img = cv2.imread(path); H, W = img.shape[:2]
lay = np.zeros((H, W, 3), np.uint8); mask = np.zeros((H, W), np.uint8)
day = mode == 'day'
WALL = (150, 205, 232) if day else (125, 130, 185); WALLS = (115, 165, 200) if day else (95, 90, 140)
ROOF = (95, 85, 92) if day else (70, 45, 60); TRIM = (225, 240, 248) if day else (170, 170, 215)
WIN = (70, 55, 50) if day else (110, 205, 255); INK = (50, 40, 45) if day else (40, 25, 35)
g = int(H * .80); cx = W // 2; s = H / 1133
def P(pts, col):
    p = np.array(pts, np.int32); cv2.fillPoly(lay, [p], col, cv2.LINE_AA); cv2.fillPoly(mask, [p], 255, cv2.LINE_AA); cv2.polylines(lay, [p], True, INK, max(2, int(2 * s)), cv2.LINE_AA)
def block(x0, x1, top, roofh, floors, shade=False):
    P([(x0, g), (x1, g), (x1, top), (x0, top)], WALLS if shade else WALL)
    # cornice
    cv2.rectangle(lay, (x0 - 4, top - int(6 * s)), (x1 + 4, top), TRIM, -1)
    P([(x0 - 6, top - int(5 * s)), (x1 + 6, top - int(5 * s)), (x1 - int(roofh * .6), top - roofh), (x0 + int(roofh * .6), top - roofh)], ROOF)
    fh = (g - top) / floors; ww = max(8, int(13 * s)); step = int(34 * s)
    for f in range(floors):
        y1 = int(top + fh * f + fh * .25); y2 = int(top + fh * (f + 1) - fh * .12)
        for x in range(x0 + step // 2 + 4, x1 - ww, step):
            cv2.rectangle(lay, (x, y1 + ww // 2), (x + ww, y2), WIN, -1); cv2.ellipse(lay, (x + ww // 2, y1 + ww // 2), (ww // 2, ww // 2), 0, 180, 360, WIN, -1)
            cv2.rectangle(lay, (x - 2, y2), (x + ww + 2, y2 + 3), TRIM, -1)
def spire(x, base, w, h, body=0):
    if body: P([(x - w // 2, base), (x + w // 2, base), (x + w // 2, base - body), (x - w // 2, base - body)], WALL)
    P([(x - w // 2 - 4, base - body), (x + w // 2 + 4, base - body), (x, base - body - h)], ROOF)
    cv2.line(lay, (x, base - body - h), (x, base - body - h - int(18 * s)), INK, 2, cv2.LINE_AA)
# wings stepping back (drawn far to near)
sec = int(230 * s)
for k in (3, 2, 1):
    for side in (-1, 1):
        x0 = cx + side * (int(150 * s) + (k - 1) * sec); x1 = x0 + side * sec
        top = g - int((175 - k * 8) * s)
        a, b = sorted((x0, x1)); block(a, b, top, int(55 * s), 3, shade=(k % 2 == 0))
        spire(x1 - side * int(14 * s), top - int(5 * s), int(34 * s), int(95 * s), int(30 * s))
        spire(x0 + side * int(10 * s), top - int(5 * s), int(26 * s), int(70 * s), int(18 * s))
# central pavilion + tower
block(cx - int(160 * s), cx + int(160 * s), g - int(215 * s), int(70 * s), 4)
for side in (-1, 1): spire(cx + side * int(140 * s), g - int(220 * s), int(40 * s), int(120 * s), int(40 * s))
P([(cx - int(45 * s), g - int(215 * s)), (cx + int(45 * s), g - int(215 * s)), (cx + int(45 * s), g - int(330 * s)), (cx - int(45 * s), g - int(330 * s))], WALL)
for y in (g - int(300 * s), g - int(265 * s)): cv2.rectangle(lay, (cx - int(10 * s), y), (cx + int(10 * s), y + int(24 * s)), WIN, -1)
spire(cx, g - int(330 * s), int(110 * s), int(150 * s))
# rim light on top edges
m = mask.astype(np.float32) / 255
rim = np.clip(m - np.roll(m, int(4 * s), axis=0), 0, 1)[..., None]
lf = lay.astype(np.float32) / 255
lf = lf + rim * ((np.array((200, 235, 255)) if day else np.array((170, 190, 255))) / 255 - lf) * .6
# haze toward the sky colour at that height
sky = cv2.GaussianBlur(img, (0, 0), 25).astype(np.float32) / 255
lf = lf * .82 + sky * .18
mm = cv2.GaussianBlur(m, (0, 0), .8)[..., None]
out = img.astype(np.float32) / 255 * (1 - mm) + lf * mm
# window glow at dusk
if not day:
    gl = ((lay == np.array(WIN, np.uint8)).all(-1)).astype(np.float32)
    out = out + cv2.GaussianBlur(gl, (0, 0), 6)[..., None] * np.array((.10, .35, .55)) * .8
# lawn trees in front of the building edges (big dark round crowns) to seat it in the scene
rng = np.random.default_rng(3)
for x in list(rng.uniform(.18, .30, 3)) + list(rng.uniform(.70, .82, 3)):
    X = int(x * W); r = int(rng.uniform(60, 95) * s); Y = g - int(r * 1.1)
    col = np.array((60, 95, 70) if day else (55, 40, 55), np.float32) / 255
    tm = np.zeros((H, W), np.uint8)
    for j in range(7): cv2.circle(tm, (X + int(rng.uniform(-r, r) * .6), Y + int(rng.uniform(-r, r) * .5)), int(r * rng.uniform(.5, .8)), 255, -1, cv2.LINE_AA)
    cv2.rectangle(tm, (X - int(8 * s), Y), (X + int(8 * s), g), 255, -1)
    t = cv2.GaussianBlur(tm.astype(np.float32) / 255, (0, 0), 1)[..., None]
    trim_ = np.clip(t[..., 0] - np.roll(t[..., 0], int(5 * s), 0), 0, 1)[..., None]
    out = out * (1 - t) + (col + trim_ * .25) * t
cv2.imwrite(path, (np.clip(out, 0, 1) * 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 84])
cv2.imwrite('/tmp/bg/asy_' + mode + '.jpg', cv2.resize((np.clip(out, 0, 1) * 255).astype(np.uint8), (1400, int(1400 * H / W))))
print('ok')
