# Anime-style backdrop: procedural painted sky + cel-shaded land shapes taken from a real photo panorama.
import cv2, numpy as np, sys
name, out, u0, u1, v0, v1, style = sys.argv[1], sys.argv[2], *map(float, sys.argv[3:7]), sys.argv[7]
rng = np.random.default_rng(11)
src = cv2.imread(f'/mnt/project-files/tess-game/3d/bg/src/{name}.jpg')
H, W = src.shape[:2]
im = src[int(v0 * H):int(v1 * H), int(u0 * W):int(u1 * W)]
w = 3400; h = int(im.shape[0] * w / im.shape[1]); im = cv2.resize(im, (w, h), interpolation=cv2.INTER_AREA)
f = im.astype(np.float32) / 255; b, g, r = f[..., 0], f[..., 1], f[..., 2]
gray = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255
yy = np.linspace(0, 1, h)[:, None]
# ---- land mask: whatever is not sky; sky = bright, bluish/neutral, smooth, connected to the top
texv = cv2.GaussianBlur(np.abs(cv2.Laplacian(gray, cv2.CV_32F, ksize=3)), (0, 0), 3)
skyp = ((gray > .45) & (b >= r - .06) & (texv < .035)) | (gray > .82)
skyp = cv2.morphologyEx(skyp.astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
n, lab = cv2.connectedComponents(skyp)
top_ids = set(np.unique(lab[:max(4, h // 20)])) - {0}
sky = np.isin(lab, list(top_ids)).astype(np.uint8)
sky = cv2.morphologyEx(sky, cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8))
land = 1 - sky
# keep only land below the topmost profile so floating bits in the sky are dropped
land = cv2.morphologyEx(land, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
landF = cv2.GaussianBlur(land.astype(np.float32), (0, 0), 1.0)
# ---- palettes
P = dict(
 faire=dict(sky=[(0, (230, 120, 40)), (.55, (250, 180, 90)), (1, (255, 236, 200))], cloud=((255, 255, 255), (250, 225, 215), (215, 175, 175)),
            land=[(45, 50, 140), (40, 105, 220), (60, 170, 250), (150, 232, 255)], hue_keep=.35, cover=.85, rim=(170, 235, 255), sun=None),
 wedding_day=dict(sky=[(0, (225, 140, 70)), (.6, (245, 200, 150)), (1, (230, 235, 255))], cloud=((255, 255, 255), (245, 225, 235), (210, 180, 205)),
            land=[(50, 50, 40), (50, 100, 70), (80, 150, 110), (150, 215, 190)], hue_keep=.35, cover=.75, rim=(200, 240, 255), sun=None),
 wedding_dusk=dict(sky=[(0, (110, 50, 40)), (.35, (150, 70, 110)), (.7, (150, 130, 245)), (1, (150, 215, 255))], cloud=((190, 200, 255), (170, 130, 235), (120, 70, 140)),
            land=[(45, 25, 30), (60, 35, 50), (80, 55, 80), (110, 120, 170)], hue_keep=.1, cover=.65, rim=(140, 200, 255), sun='glow'),
 snownight=dict(sky=[(0, (70, 25, 15)), (.6, (120, 55, 35)), (1, (170, 110, 80))], cloud=((150, 120, 110), (120, 90, 80), (90, 60, 55)),
            land=[(60, 30, 25), (110, 65, 50), (190, 150, 130), (255, 240, 235)], hue_keep=.0, cover=.25, rim=(255, 230, 210), sun=None),
 winternight=dict(sky=[(0, (60, 22, 12)), (.6, (105, 45, 30)), (1, (150, 90, 70))], cloud=((150, 120, 110), (120, 90, 80), (90, 60, 55)),
            land=[(35, 22, 25), (55, 38, 40), (80, 60, 62), (120, 100, 105)], hue_keep=.0, cover=.0, rim=(200, 170, 150), sun=None),
 dusting=dict(sky=[(0, (60, 22, 12)), (.6, (105, 45, 30)), (1, (150, 90, 70))], cloud=((150, 120, 110), (120, 90, 80), (90, 60, 55)),
            land=[(35, 22, 25), (55, 38, 40), (80, 60, 62), (120, 100, 105)], hue_keep=.0, cover=.0, rim=(245, 235, 230), sun=None),
)[style]
def ramp(t, stops):
    out = np.zeros(t.shape + (3,), np.float32)
    for (a, ca), (bb, cb) in zip(stops, stops[1:]):
        m = (t >= a) & (t <= bb); k = ((t - a) / (bb - a + 1e-6))[..., None]
        out = np.where(m[..., None], np.array(ca, np.float32) * (1 - k) + np.array(cb, np.float32) * k, out)
    return out / 255
# horizon row ~ where land starts on average
prof = np.argmax(land > 0, axis=0); prof[land.max(0) == 0] = h - 1
hz = max(.2, float(np.median(prof)) / h)
land = land * (yy > hz - .3).astype(np.uint8); landF = cv2.GaussianBlur(land.astype(np.float32), (0, 0), 1.0)
# ---- sky gradient
t = np.clip(yy / max(hz, .2), 0, 1) ** 1.3
skyc = np.repeat(ramp(t, P['sky']), w, 1)
if P['sun'] == 'glow':
    gx = np.linspace(0, 1, w)[None]; skyc += (np.exp(-((gx - .75) / .18) ** 2) * np.exp(-((yy - hz) / .12) ** 2))[..., None] * np.array([.10, .35, .55])
# ---- anime clouds (fbm, banded shading, crisp edges)
def fbm(hh, ww, oct=6, base=6):
    a = np.zeros((hh, ww), np.float32); amp = 1; s = 0
    for o in range(oct):
        gh = base * 2 ** o // 2 + 2; gw = max(3, int(gh * ww / hh / 3.5) + 2)
        n_ = cv2.resize(rng.random((gh, gw)).astype(np.float32), (ww, hh), interpolation=cv2.INTER_CUBIC); a += n_ * amp; s += amp; amp *= .5
    return a / s
cw, ch = w // 2, h // 2
d = fbm(ch, cw); d = cv2.resize(d, (w, h), interpolation=cv2.INTER_CUBIC)
band = np.clip(1 - np.abs(yy - hz * .55) / (hz * .45), 0, 1) ** .7  # clouds live in the middle sky
dens = (d - (1 - P['cover'] * .6)) * 4 * band
cm = cv2.GaussianBlur(np.clip(dens * 5, 0, 1), (0, 0), 1.5)  # crisp edge
dsm = cv2.GaussianBlur(dens, (0, 0), 6); light = dsm - np.roll(dsm, 14, axis=0)  # lit from above
c0, c1, c2 = [np.array(c, np.float32) / 255 for c in P['cloud']]
shade = np.where(light[..., None] > .02, c0, np.where(light[..., None] > -.02, c1, c2))
shade = cv2.GaussianBlur(shade, (0, 0), 1.2)
skyc = skyc * (1 - cm[..., None]) + shade * cm[..., None]
# ---- land: cel bands from photo luminance, partial hue from photo
lum = cv2.GaussianBlur(gray, (0, 0), 1.2)
sm3 = cv2.resize(im, (w // 3, h // 3), interpolation=cv2.INTER_AREA)
sm3 = cv2.edgePreservingFilter(sm3, flags=cv2.RECURS_FILTER, sigma_s=25, sigma_r=.3); sm3 = cv2.bilateralFilter(sm3, 9, 40, 9)
lsm = cv2.resize(sm3, (w, h), interpolation=cv2.INTER_CUBIC)
ll = cv2.cvtColor(lsm, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255
lo, hi = np.percentile(ll[land > 0], 5), np.percentile(ll[land > 0], 97)
ln = np.clip((ll - lo) / (hi - lo + 1e-6), 0, 1)
ln = cv2.GaussianBlur(ln, (0, 0), 4); bands = cv2.medianBlur(np.digitize(ln, [.16, .42, .72]).astype(np.uint8), 11)
pal = np.array(P['land'], np.float32) / 255
landc = pal[bands]
# hue variety from photo (keeps autumn reds/golds/greens)
hsv = cv2.cvtColor(lsm, cv2.COLOR_BGR2HSV).astype(np.float32)
hsv[..., 1] = np.clip(hsv[..., 1] * 1.8, 0, 255); hsv[..., 2] = np.clip(115 + bands.astype(np.float32) * 45, 0, 255)
photo_c = cv2.cvtColor(hsv.astype(np.uint8), cv2.COLOR_HSV2BGR).astype(np.float32) / 255
landc = landc * (1 - P['hue_keep']) + photo_c * P['hue_keep']
# rim light on top edges of land
er = cv2.erode(land, np.ones((1, 1), np.uint8)); top_edge = land - np.roll(land, 6, axis=0).clip(0, 1) * land
rim = cv2.GaussianBlur(np.clip(land.astype(np.float32) - np.roll(land, 5, axis=0).astype(np.float32), 0, 1), (0, 0), 1.5)[..., None]
landc = landc + rim * (np.array(P['rim'], np.float32) / 255 - landc) * .7
# atmospheric perspective: lighten land near the horizon toward the sky color
haze = np.clip(1 - (yy - hz + .08) / .2, 0, 1)[..., None] * .22
landc = landc * (1 - haze) + skyc * haze
# ink lines
ed = cv2.Canny((ln * 255).astype(np.uint8), 50, 120).astype(np.float32) / 255
landc *= 1 - cv2.GaussianBlur(ed, (0, 0), .7)[..., None] * .25
img = skyc * (1 - landF[..., None]) + landc * landF[..., None]
if style == 'dusting':  # first light snow: thin white on top edges, patchy thin ground cover, a few flakes
    rim2 = cv2.GaussianBlur(np.clip(land.astype(np.float32) - np.roll(land, 3, axis=0).astype(np.float32), 0, 1), (0, 0), 1)[..., None]
    gnd = (yy > hz + .32)[..., None] * cv2.GaussianBlur((rng.random((h // 16, w // 16)) > .45).astype(np.float32), (0, 0), 1.2)[..., None].repeat(1, 0) if False else None
    frost = cv2.GaussianBlur(((ln - np.roll(ln, 5, axis=0)) > .04).astype(np.float32) * land, (0, 0), .8)[..., None]
    img = img * (1 - rim2 * .8) + np.array((.96, .93, .92)) * rim2 * .8
    img = img * (1 - frost * .45) + np.array((.92, .88, .86)) * frost * .45
    gm = np.clip((yy - (hz + .30)) / .03, 0, 1)[..., None] * (.55 + .1 * cv2.resize(rng.random((h // 40 + 1, w // 40 + 1)).astype(np.float32), (w, h))[..., None])
    img = img * (1 - gm) + np.array((.78, .72, .70)) * gm
    for i in range(500):
        x, y = int(rng.uniform(0, w)), int(rng.uniform(0, h)); cv2.circle(img, (x, y), int(rng.choice([1, 2])), (1, .97, .95), -1, cv2.LINE_AA)
if style in ('winternight', 'dusting'):  # stars
    for i in range(900 if style == 'winternight' else 400):
        x, y = int(rng.uniform(0, w)), int(rng.uniform(0, h * hz)); cv2.circle(img, (x, y), int(rng.choice([1, 1, 2])), (1, .97, .9), -1, cv2.LINE_AA)
if style == 'snownight':  # falling snow
    for i in range(2500):
        x, y = int(rng.uniform(0, w)), int(rng.uniform(0, h)); rr = rng.choice([1, 1, 2, 3])
        cv2.circle(img, (x, y), int(rr), (1, .97, .95), -1, cv2.LINE_AA)
img = np.clip(img, 0, 1)
o = (img * 255).astype(np.uint8)
cv2.imwrite(f'/mnt/project-files/tess-game/3d/bg/{out}.jpg', o, [cv2.IMWRITE_JPEG_QUALITY, 82])
cv2.imwrite(f'/tmp/bg/p_{out}.jpg', cv2.resize(o, (1400, int(1400 * h / w))), [cv2.IMWRITE_JPEG_QUALITY, 85])
print('ok', out, o.shape, 'hz', round(hz, 3))
