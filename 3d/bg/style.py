import cv2, numpy as np, sys
src = cv2.imread('/mnt/project-files/tess-game/3d/bg/src/lakeside_night.jpg')
W, H = 8192, 4096
S = 2
im = cv2.resize(src, (W, H), interpolation=cv2.INTER_AREA)
hz = int(H * .5)  # horizon row
rng = np.random.default_rng(7)
f = im.astype(np.float32) / 255
lum = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255
# ---- sky gradient: anime night palette by elevation, modulated by smoothed photo light ----
yy = np.linspace(0, 1, H)[:, None]  # 0 top, .5 horizon
e = np.clip(yy / .5, 0, 1) ** 2.2  # 0 at zenith, 1 at horizon
stops = [(0, (54, 16, 8)), (.45, (110, 34, 28)), (.75, (150, 60, 92)), (.9, (140, 90, 200)), (1, (120, 170, 255))]  # BGR: navy->violet->pink->warm
def grad(t):
    out = np.zeros(t.shape + (3,), np.float32)
    for (a, ca), (b, cb) in zip(stops, stops[1:]):
        m = (t >= a) & (t <= b); k = ((t - a) / (b - a))[..., None]
        out = np.where(m[..., None], np.array(ca) * (1 - k) + np.array(cb) * k, out)
    return out / 255
sky = np.repeat(grad(e), W, axis=1)
# horizon glow where the photo glows (town light / twilight), smoothed big
glow = cv2.GaussianBlur(lum, (0, 0), 40*S)
gl = np.clip((glow - .25) * 1.6, 0, .8)[..., None] * np.exp(-((yy - .5) / .07) ** 2)[..., None]
sky = sky + gl * np.array([.25, .55, 1.0]) * .9
# milky way: mid-scale structure
mw = cv2.GaussianBlur(lum, (0, 0), 6*S) - cv2.GaussianBlur(lum, (0, 0), 50*S)
mw = np.clip(mw * 6, 0, 1)
mwc = cv2.GaussianBlur(mw, (0, 0), 3*S)[..., None]
upper = np.clip((.40 - yy) / .08, 0, 1)[..., None]
sky = sky + upper * (mwc * np.array([1.0, .6, .8]) * 1.3 + cv2.GaussianBlur(mw, (0, 0), 18*S)[..., None] * np.array([.9, .4, .5]) * .5)
# stars: crisp dots from photo point sources
th = lum - cv2.medianBlur((lum * 255).astype(np.uint8), 11).astype(np.float32) / 255
pts = np.argwhere((th > .16) & (yy[:, 0][:, None] < .46).repeat(W, 1))
vals = th[pts[:, 0], pts[:, 1]]; pts = pts[np.argsort(-vals)[:7000]]
canvas = np.zeros((H, W, 3), np.float32)
for (y, x) in pts:
    b = float(min(1, th[y, x] * 2.5)); r = 2 if b < .5 else 3
    col = (1, .95, .9) if rng.random() < .7 else ((1, .8, .7) if rng.random() < .5 else (.8, .9, 1))
    cv2.circle(canvas, (int(x), int(y)), r, tuple(c * b for c in col), -1, cv2.LINE_AA)
    if b > .95 and rng.random() < .1:  # anime sparkle
        L = int(12 + 20 * rng.random())
        cv2.line(canvas, (int(x) - L, int(y)), (int(x) + L, int(y)), (b * .8,) * 3, 1, cv2.LINE_AA)
        cv2.line(canvas, (int(x), int(y) - L), (int(x), int(y) + L), (b * .8,) * 3, 1, cv2.LINE_AA)
for i in range(14000):
    y = int(H * .46 * rng.random() ** 1.3); x = int(rng.uniform(0, W)); b = rng.uniform(.15, .5)
    cv2.circle(canvas, (x, y), 1, (b, b, b * 1.05), -1, cv2.LINE_AA)
sky = sky + canvas + cv2.GaussianBlur(canvas, (0, 0), 3*S) * 1.5
# ---- land: distant hills from the photo as flat silhouettes, plus Michigan pine treeline ----
land = np.zeros((H, W), np.float32)
# photo hills: pixels near horizon darker than smoothed sky
band = slice(hz - 240, hz + 6)
sm = cv2.GaussianBlur(lum, (0, 0), 25*S)
hill = ((lum < sm * .75) & (np.arange(H)[:, None] > hz - 240) & (np.arange(H)[:, None] < hz + 8)).astype(np.uint8)
hill = cv2.morphologyEx(hill, cv2.MORPH_CLOSE, np.ones((17, 17), np.uint8)); hill = cv2.morphologyEx(hill, cv2.MORPH_OPEN, np.ones((9, 9), np.uint8))
# keep hill shape per column as a profile (topmost hill pixel)
prof = np.full(W, hz, np.float32)
for x in range(W):
    c = np.where(hill[hz - 240:hz + 8, x])[0]
    if len(c): prof[x] = hz - 240 + c[0]
prof = cv2.medianBlur(prof.astype(np.float32)[None], 5)[0]
from scipy.ndimage import median_filter
prof = median_filter(prof, 81)
prof = np.minimum(cv2.GaussianBlur(prof[None], (0, 0), 14)[0], hz)
far = np.zeros((H, W), np.uint8)
for x in range(W): far[int(prof[x]):hz + 2, x] = 1
# pine treeline on the far shore
trees = np.zeros((H, W), np.uint8)
x = 0
while x < W:
    h = rng.uniform(20, 68); w = h * rng.uniform(.32, .45); base = hz + 2
    pts_ = []
    for k in range(4):  # stacked tiers
        ty = base - h * (k / 4); tw = w * (1 - k / 4.5)
        pts_ = np.array([[x - tw, ty], [x + tw, ty], [x, ty - h * .42]], np.int32)
        cv2.fillPoly(trees, [pts_], 1, cv2.LINE_AA)
    x += int(rng.uniform(8, 22))
silF = (far | trees).astype(np.float32)
silF = cv2.GaussianBlur(silF, (0, 0), 1.2)[..., None]
farcol = np.array([.20, .09, .07])[None, None] + np.exp(-((yy - .49) / .02) ** 2)[..., None] * gl * .25
img = sky * (1 - silF) + farcol * silF
# cabin lights on the far shore
for i in range(80):
    xx = int(rng.uniform(0, W)); yv = int(hz - rng.uniform(0, 6))
    if silF[yv, xx, 0] > .5:
        cv2.circle(img, (xx, yv), 2, (.55, .8, 1.0), -1, cv2.LINE_AA)
# ---- below horizon: stylized lake reflecting the sky ----
top = img[:hz]
refl = cv2.flip(top, 0)
refl = cv2.GaussianBlur(refl, (0, 0), 8)
k = np.linspace(.8, .25, H - hz)[:, None, None]
water = np.array([.30, .16, .08])[None, None] * (1 - k) + refl[:H - hz] * k
# shimmer streaks
for i in range(1800):
    y = int(rng.uniform(0, (H - hz) * .5)); xx = int(rng.uniform(0, W)); L = int(rng.uniform(12, 80))
    c = top[max(0, hz - 1 - y), xx] * .35
    cv2.line(water, (xx - L, y), (xx + L, y), tuple(float(v) for v in water[y, xx] + c), 1, cv2.LINE_AA)
img = np.concatenate([top, water], 0)
img = np.clip(img, 0, 1)
out = (img * 255).astype(np.uint8)
u0, u1, v0, v1 = .20, .62, .15, .56
strip = out[int(v0*H):int(v1*H), int(u0*W):int(u1*W)]
cv2.imwrite('/mnt/project-files/tess-game/3d/bg/lake_night_full.jpg', cv2.resize(out, (4096, 2048), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_JPEG_QUALITY, 90])
cv2.imwrite('/mnt/project-files/tess-game/3d/bg/lake_night.jpg', strip, [cv2.IMWRITE_JPEG_QUALITY, 82])
uc = (u0 + u1) / 2; env = np.roll(cv2.resize(out, (1024, 512), interpolation=cv2.INTER_AREA), int(round((.75 - uc) * 1024)), axis=1)
cv2.imwrite('/mnt/project-files/tess-game/3d/bg/lake_night_env.jpg', env, [cv2.IMWRITE_JPEG_QUALITY, 80])
cv2.imwrite('/tmp/bg/prev.jpg', cv2.resize(strip, (1400, int(1400 * strip.shape[0] / strip.shape[1]))), [cv2.IMWRITE_JPEG_QUALITY, 88])
print('ok', strip.shape)
