/* 3D world renderer for Player 2 Has Joined.
   The game logic (G, scenes, dialogue, minigames) is unchanged; this draws G.map + G.ents in 3D.
   Coordinates: 2D px (x,y) -> 3D (x*K, height, y*K). 1 tile (16px) = 0.8 m. */
import * as THREE from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {GTAOPass} from 'three/addons/postprocessing/GTAOPass.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
/*CHARS*/

const K = 1 / 20, TILE = 16 * K, WALL_H = 2.7;
const stage = document.getElementById('stage');
const cvs = document.getElementById('cv');
const MOBILE = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
const R = new THREE.WebGLRenderer({antialias: !MOBILE, powerPreference: 'high-performance'});
R.setPixelRatio(1);
if (MOBILE) R.setSize(1280, 768, false); else R.setSize(1600, 960, false);
R.shadowMap.enabled = true; R.shadowMap.type = MOBILE ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.0;
R.outputColorSpace = THREE.SRGBColorSpace;
Object.assign(R.domElement.style, {position: 'absolute', inset: '0', width: '100%', height: '100%', borderRadius: '6px', display: 'none', imageRendering: 'auto'});
stage.insertBefore(R.domElement, cvs);

const scene = new THREE.Scene();
const ROOMENV = (() => { try { const pm = new THREE.PMREMGenerator(R); return pm.fromScene(new RoomEnvironment(R), .04).texture; } catch (err) { return null; } })(); // soft studio reflections for indoor PBR furniture/floors
const cam = new THREE.PerspectiveCamera(36, 1920 / 1152, .1, 200);
const comp = new EffectComposer(R, new THREE.WebGLRenderTarget(MOBILE ? 1280 : 1600, MOBILE ? 768 : 960, {type: THREE.HalfFloatType, samples: MOBILE ? 0 : 4}));
comp.addPass(new RenderPass(scene, cam));
let ao = null; if (!MOBILE) { try { ao = new GTAOPass(scene, cam, 1600, 960); ao.updateGtaoMaterial({radius: .45, distanceExponent: 1.5, thickness: 1, scale: 1.1, samples: 12}); ao.blendIntensity = .85; comp.addPass(ao); } catch (err) { ao = null; } } // soft contact shadows on computers
const bloom = new UnrealBloomPass(new THREE.Vector2(MOBILE ? 480 : 800, MOBILE ? 288 : 480), .35, .5, .9);
comp.addPass(bloom); comp.addPass(new OutputPass());

/* ---------- helpers ---------- */
const MATS = {};
const M = (c, o = {}) => { const k = c + JSON.stringify(o); return MATS[k] || (MATS[k] = new THREE.MeshStandardMaterial(Object.assign({color: c, roughness: .75}, o))); };
const EM = (c, i = 1) => M(c, {emissive: c, emissiveIntensity: i});
const RB = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 3, r == null ? Math.min(w, h, d) * .18 : r);
const CYL = (r1, r2, h, s = 20) => new THREE.CylinderGeometry(r1, r2, h, s);
const SPH = (r, a = 20, b = 14) => new THREE.SphereGeometry(r, a, b);
function mesh(g, m, x = 0, y = 0, z = 0, p) { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; if (p) p.add(o); return o; }
function grp(p, x = 0, y = 0, z = 0) { const g = new THREE.Group(); g.position.set(x, y, z); if (p) p.add(g); return g; }
function parseCol(s) { // css color -> {c:THREE.Color, a}
  const c = new THREE.Color(); let a = 1;
  const m = /rgba?\(([^)]+)\)/.exec(s);
  if (m) { const p = m[1].split(',').map(v => parseFloat(v)); c.setRGB(p[0] / 255, p[1] / 255, p[2] / 255, THREE.SRGBColorSpace); if (p.length > 3) a = p[3]; }
  else { const h = /hsla?\(([^)]+)\)/.exec(s); if (h) { const p = h[1].split(',').map(v => parseFloat(v)); c.setHSL((p[0] % 360) / 360, p[1] / 100, p[2] / 100, THREE.SRGBColorSpace); if (p.length > 3) a = p[3]; } else c.set(s); }
  return {c, a};
}
const lum = c => .2126 * c.r + .7152 * c.g + .0722 * c.b;

/* ---------- lights ---------- */
const hemi = new THREE.HemisphereLight('#ffffff', '#302020', 1); scene.add(hemi);
const sun = new THREE.DirectionalLight('#ffffff', 1); sun.castShadow = true; sun.shadow.mapSize.set(MOBILE ? 1024 : 2048, MOBILE ? 1024 : 2048);
Object.assign(sun.shadow.camera, {left: -16, right: 16, top: 12, bottom: -12, near: 1, far: 60}); sun.shadow.bias = -.0004; sun.shadow.normalBias = .03;
scene.add(sun); scene.add(sun.target);
const PL = []; for (let i = 0; i < 8; i++) { const l = new THREE.PointLight('#fff', 0, 10, 1.8); if (i === 0 && !MOBILE) { l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -.001; l.shadow.normalBias = .03; } scene.add(l); PL.push(l); }

/* ---------- world state ---------- */
let world = null, curScene = null, curMapSig = '';
const ground = {cv: document.createElement('canvas')}; ground.cv.width = 1920; ground.cv.height = 1152; ground.cx = ground.cv.getContext('2d');
ground.tex = new THREE.CanvasTexture(ground.cv); ground.tex.colorSpace = THREE.SRGBColorSpace; ground.tex.anisotropy = 8;
const charCache = new Map(); // entity -> view
const propCache = new Map();

function isWall(c) { return c === '#' || c === '=' || c === 'W'; }
function walkable(c) { return c && !isWall(c) && c !== 'x'; }

function buildWorld() {
  if (world) { scene.remove(world); world.traverse(o => { if (o.geometry && !o.userData.shared) o.geometry.dispose(); }); }
  charCache.clear(); propCache.clear(); FX.reset();
  world = new THREE.Group(); scene.add(world);
  const m = G.map, th = G.scene.theme || {};
  const outdoor = !isWall(m[17][0]) && !isWall(m[17][29]) || G.sceneName === 'fire';
  world.userData.outdoor = outdoor;
  // ground plane with the painted tile map as texture
  const gp = new THREE.Mesh(new THREE.PlaneGeometry(30 * TILE, 18 * TILE), new THREE.MeshStandardMaterial({map: ground.tex, roughness: .85}));
  gp.rotation.x = -Math.PI / 2; gp.position.set(15 * TILE, 0, 9 * TILE); gp.receiveShadow = true; world.add(gp);
  if (!outdoor && buildFloor(m, th)) gp.visible = false;
  scene.environment = outdoor ? null : ROOMENV;
  // surrounding ground (outdoors) so the world doesn't end in a void
  if (outdoor) {
    const base = th.grass || '#3f7f3a';
    const far = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), M(base, {roughness: 1}));
    far.rotation.x = -Math.PI / 2; far.position.set(12, -.02, 7); far.receiveShadow = true; world.add(far);
  }
  // walls
  const wtx = !outdoor && texOf('beige_wall_001_diff', [1, 3]); const wallMat = wtx ? new THREE.MeshStandardMaterial({map: wtx, color: th.wall || '#c9b28f', roughness: .9, normalMap: texOf('beige_wall_001_nor', [1, 3], false)}) : M(th.wall || '#c9b28f', {roughness: .9}), topMat = M(th.top || '#2a1f2e', {roughness: .9});
  const boxG = new THREE.BoxGeometry(TILE, 1, TILE);
  for (let y = 0; y < 18; y++) for (let x = 0; x < 30; x++) {
    const c = m[y][x]; if (!isWall(c)) continue;
    const north = y > 0 ? m[y - 1][x] : '#';
    const cut = walkable(north); // a wall with floor above it faces away from camera: draw it low
    const h = cut ? .35 : WALL_H;
    const b = mesh(boxG, c === '#' ? (cut ? topMat : wallMat) : wallMat, (x + .5) * TILE, h / 2, (y + .5) * TILE, world); b.scale.y = h;
    b.userData.shared = true;
    const cap = mesh(boxG, topMat, (x + .5) * TILE, h + .02, (y + .5) * TILE, world); cap.scale.y = .04; cap.userData.shared = true;
    // wainscot strip on visible wall faces
    if (!cut && y < 17 && walkable(m[y + 1][x])) {
      const ws = mesh(RB(TILE, .9, .05, .01), M(th.top || '#3a2a22', {roughness: .8}), (x + .5) * TILE, .45, (y + 1) * TILE + .025, world);
      const rail = mesh(RB(TILE, .06, .07, .01), M('#e8dccb'), (x + .5) * TILE, .92, (y + 1) * TILE + .03, world);
      if (c === 'W') addWindow(x, y, th);
    }
  }
  // fences
  for (let y = 0; y < 18; y++) for (let x = 0; x < 30; x++) if (m[y][x] === 'F') {
    const X = (x + .5) * TILE, Z = (y + .5) * TILE, wood = M('#7a5636');
    mesh(RB(.1, .9, .1, .02), wood, X - TILE / 2 + .05, .45, Z, world);
    for (const hy of [.35, .7]) mesh(RB(TILE, .08, .05, .015), wood, X, hy, Z, world);
  }
  // water surface
  const water = []; for (let y = 0; y < 18; y++) for (let x = 0; x < 30; x++) if (m[y][x] === 'w') water.push([x, y]);
  if (water.length) {
    const minY = Math.min(...water.map(w => w[1])), maxY = Math.max(...water.map(w => w[1]));
    const wm = new THREE.Mesh(new THREE.PlaneGeometry(900, (maxY - minY + 1) * TILE + 450), new THREE.MeshStandardMaterial({color: th.water || '#2d6fa3', roughness: .08, metalness: .25, transparent: true, opacity: .88}));
    wm.rotation.x = -Math.PI / 2; wm.position.set(12, .03, minY * TILE + ((maxY - minY + 1) * TILE + 450) / 2); world.add(wm); world.userData.water = wm;
  }
  // grass tufts for depth
  const tufts = [];
  for (let y = 0; y < 18; y++) for (let x = 0; x < 30; x++) if (m[y][x] === 'g') for (let i = 0; i < 5; i++) {
    const h = hash(x * 31 + i, y * 17 - i); tufts.push([(x + hash(x + i * 7, y) ) * TILE, (y + h) * TILE, .6 + hash(y + i, x) * .8]);
  }
  if (tufts.length) {
    const tg = new THREE.ConeGeometry(.035, .22, 4); tg.translate(0, .11, 0);
    const im = new THREE.InstancedMesh(tg, M(th.grass ? new THREE.Color(th.grass).offsetHSL(0, 0, .06).getStyle() : '#4e8f45', {roughness: 1}), tufts.length * 3);
    const d = new THREE.Object3D(); let n = 0;
    for (const [X, Z, s] of tufts) for (let k = 0; k < 3; k++) { d.position.set(X + (k - 1) * .035, 0, Z + (k % 2) * .03); d.rotation.set((k - 1) * .3, k, (k - 1) * .25); d.scale.setScalar(s); d.updateMatrix(); im.setMatrixAt(n++, d.matrix); }
    im.receiveShadow = true; world.add(im);
  }
  // scene dressing
  const D = DRESS[G.sceneName]; if (D) D(world, th);
  // sky / fog
  world.userData.th = th;
}

function addWindow(x, y, th) {
  const X = (x + .5) * TILE, Z = (y + 1) * TILE + .02;
  const night = th.win === 'night' || th.win === 'storm';
  mesh(RB(.66, .96, .06, .02), M('#5b4030'), X, 1.55, Z, world);
  const wv = WINDOWVIEW[G.sceneName] && bgTex(WINDOWVIEW[G.sceneName]); let pm;
  if (wv) { const t = wv.clone(); t.needsUpdate = true; t.repeat.set(.16, .5); t.offset.set((x * .029) % .84, .22); pm = new THREE.MeshBasicMaterial({map: t, toneMapped: false, color: night ? '#c8d0ff' : '#ffffff'}); }
  else pm = M(night ? '#1a2346' : '#bfe6ff', {emissive: night ? '#2a3a70' : '#cfeeff', emissiveIntensity: night ? .5 : 1.1, roughness: .1});
  const pane = mesh(new THREE.PlaneGeometry(.56, .86), pm, X, 1.55, Z + .035, world);
  mesh(RB(.03, .86, .02, .005), M('#5b4030'), X, 1.55, Z + .05, world); mesh(RB(.56, .03, .02, .005), M('#5b4030'), X, 1.55, Z + .05, world);
  mesh(RB(.74, .05, .12, .02), M('#e8dccb'), X, 1.08, Z + .04, world);
  const cur = M(th.curtain || '#8a3a4a', {roughness: 1});
  for (const s of [-1, 1]) { const c = mesh(RB(.16, 1.15, .05, .02), cur, X + s * .38, 1.5, Z + .06, world); }
}

/* ---------- 3D props ---------- */
const wood = () => M('#6b3f26'), dark = () => M('#3e2716');
function onFloor(e) { return new THREE.Vector3(e.x * K, 0, e.y * K); }
const PROP = {
  table(e, g) { // long dinner table
    const w = e.w * K, d = 1.2; const top = mesh(RB(w, .08, d, .02), wood(), 0, .74, -e.h * K / 2, g);
    mesh(RB(w - .1, .01, d - .2, .005), M('#f3ead8'), 0, .785, -e.h * K / 2, g);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) mesh(RB(.08, .72, .08, .02), dark(), sx * (w / 2 - .12), .36, -e.h * K / 2 + sz * (d / 2 - .12), g);
    for (let i = 0; i < 7; i++) { const px = -w / 2 + .45 + i * (w - .9) / 6, pz = -e.h * K / 2 + (i % 2 ? .32 : -.32);
      mesh(CYL(.12, .1, .02, 24), M('#ffffff', {roughness: .3}), px, .8, pz, g); mesh(SPH(.06, 12, 8), M(['#c96', '#8b4', '#d84', '#a63'][i % 4]), px, .82, pz, g).scale.y = .5; }
    mesh(CYL(.04, .05, .25, 12), M('#f4ecd8'), -.2, .92, -e.h * K / 2, g); mesh(CYL(.04, .05, .25, 12), M('#f4ecd8'), .2, .92, -e.h * K / 2, g);
    g.userData.flames = [flame(g, -.2, 1.07, -e.h * K / 2, .5), flame(g, .2, 1.07, -e.h * K / 2, .5)];
    mesh(RB(.5, .12, .3, .05), M('#b44'), 0, .84, -e.h * K / 2, g);
  },
  chair(e, g) { // dining chair; up=1 means its back is to the north (facing south)
    const f = e.up ? -1 : 1; mesh(RB(.42, .06, .42, .02), wood(), 0, .45, 0, g);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) mesh(RB(.05, .45, .05, .01), dark(), sx * .17, .22, sz * .17, g);
    mesh(RB(.42, .5, .05, .02), wood(), 0, .72, f * -.19, g);
  },
  shelf(e, g) { mesh(RB(1.3, 1.9, .35, .03), M('#5a3a22'), 0, .95, -.1, g);
    for (let r = 0; r < 4; r++) { mesh(RB(1.2, .04, .3, .01), dark(), 0, .3 + r * .45, -.05, g);
      for (let i = 0; i < 9; i++) { const h = hash(e.x + i, r + e.y); if (h > .85) continue; const bh = .22 + h * .14; mesh(RB(.09, bh, .22, .01), M(['#8a2a2a', '#2a5a8a', '#3a7a3a', '#c9a043', '#6a3a8a', '#d0c0a0'][(h * 6) | 0]), -.5 + i * .12, .32 + r * .45 + bh / 2, -.03, g); } } },
  side(e, g) { const w = (e.w || 40) * K; mesh(RB(w, .85, .45, .03), M('#5a3a22'), 0, .425, -.1, g);
    for (const s of [-1, 1]) mesh(RB(w / 2 - .08, .55, .02, .01), dark(), s * w / 4, .4, .13, g);
    mesh(SPH(.12), M('#e8e0d0', {roughness: .3}), -w / 4, 1.0, -.1, g); mesh(CYL(.08, .1, .3), M('#4a6a8a', {roughness: .3}), w / 4, 1.0, -.1, g); },
  lamp(e, g) { mesh(CYL(.15, .18, .04), M('#2a2420'), 0, .02, 0, g); mesh(CYL(.02, .02, 1.4), M('#2a2420'), 0, .72, 0, g);
    mesh(CYL(.18, .26, .34, 24), EM('#f1dcb0', .9), 0, 1.5, 0, g); g.userData.light = {y: 1.45, c: '#ffcf90', i: 3, d: 5}; },
  painting(e, g) { const c = e.c || ['#4a9fd6', '#2f7a3a']; g.position.z = 2 * TILE + .03; const fr = mesh(RB(1.1, .72, .05, .02), M('#b8902a', {metalness: .5, roughness: .4}), 0, 1.7, 0, g);
    mesh(new THREE.PlaneGeometry(.95, .35), M(c[0]), 0, 1.78, .03, g); mesh(new THREE.PlaneGeometry(.95, .22), M(c[1]), 0, 1.5, .03, g); },
  stool(e, g) { mesh(CYL(.02, .02, .7), M('#2a2a2a', {metalness: .6, roughness: .3}), 0, .35, 0, g); mesh(CYL(.18, .16, .08, 20), M('#a83232', {roughness: .5}), 0, .72, 0, g); mesh(new THREE.TorusGeometry(.13, .012, 6, 20), M('#2a2a2a', {metalness: .6}), 0, .3, 0, g).rotation.x = Math.PI / 2; },
  booth(e, g) { const w = (e.w || 48) * K; mesh(RB(w, .45, .5, .05), M('#6a2a3a', {roughness: .6}), 0, .22, -.25, g); mesh(RB(w, .7, .15, .05), M('#8a3a4a', {roughness: .6}), 0, .7, -.48, g);
    mesh(RB(w - .4, .06, .6, .02), M('#5a4030'), 0, .75, .25, g); mesh(CYL(.05, .05, .72), M('#222'), 0, .36, .25, g); mesh(CYL(.05, .06, .1, 12), EM('#ffdd88', 1.4), 0, .82, .25, g); g.userData.light = {y: 1, c: '#ffb070', i: 1.2, d: 2.5}; },
  neon(e, g) { const s = textSprite(e.text || '♥', '#ff5ac8', 64); s.position.set(0, 2.1, 2 * TILE + .05 - e.y * K); s.scale.set(2.6, .65, 1); g.add(s); g.userData.light = {y: 2, c: '#ff5ac8', i: 3, d: 6}; g.userData.neon = s; },
  fireplace2(e, g) { PROP.fireplace(e, g, true); },
  fireplace(e, g, xmas) { const w = e.w * K; mesh(RB(w, 1.25, .6, .04), M('#7c6a62', {roughness: .95}), 0, .62, -.3, g);
    for (let i = 0; i < 7; i++) mesh(RB(.3, .14, .02, .02), M('#6a5a52'), -w / 2 + .3 + (i % 4) * (w - .6) / 3, .25 + Math.floor(i / 4) * .55 + (i % 2) * .2, .01, g);
    mesh(RB(w + .2, .1, .75, .02), M('#5a4a44'), 0, 1.28, -.28, g);
    mesh(RB(w * .55, .7, .1, .02), M('#140c0c'), 0, .4, .0, g);
    for (let i = 0; i < 3; i++) mesh(CYL(.05, .05, .5, 8), M('#4a2a18'), (i - 1) * .12, .1, .08, g).rotation.z = Math.PI / 2 + (i - 1) * .3;
    g.userData.flames = [0, 1, 2, 3, 4].map(i => flame(g, -.2 + i * .1, .14, .12, .9 + (i % 2) * .3));
    g.userData.light = {y: .5, z: .5, c: '#ff9a4a', i: 9, d: 9, flicker: 1, shadow: 1};
    if (xmas) ['#a82a2a', '#2a6a3a', '#e8e0d0'].forEach((c, i) => { const s = mesh(RB(.18, .34, .06, .04), M(c, {roughness: 1}), -.35 + i * .35, 1.05, .08, g); mesh(RB(.2, .08, .07, .03), M('#ffffff', {roughness: 1}), -.35 + i * .35, 1.2, .085, g); });
  },
  armchair(e, g) { const c = M('#7a3a3a', {roughness: .9}); mesh(RB(.8, .4, .75, .12), c, 0, .25, 0, g); mesh(RB(.8, .6, .2, .08), c, 0, .7, -.3, g); for (const s of [-1, 1]) mesh(RB(.16, .35, .72, .07), M('#5a2a2a'), s * .35, .55, 0, g); },
  cocoa(e, g) { mesh(RB(.5, .45, .4, .05), M('#6b3f26'), 0, .22, 0, g); mesh(CYL(.06, .05, .1, 16), M('#ffffff', {roughness: .3}), 0, .5, 0, g); },
  dogbed(e, g) { mesh(new THREE.TorusGeometry(.42, .14, 12, 28), M('#4a6a8a', {roughness: 1}), 0, .12, 0, g).rotation.x = Math.PI / 2; mesh(CYL(.4, .4, .08, 28), M('#6a8aaa', {roughness: 1}), 0, .05, 0, g); },
  counterK(e, g) { const w = e.w * K; mesh(RB(w, .88, .6, .02), M('#6a4a36'), 0, .44, -.25, g); mesh(RB(w + .05, .05, .64, .01), M('#d8d2c8', {roughness: .3}), 0, .9, -.25, g);
    for (let i = 0; i < Math.floor(w / .6); i++) mesh(RB(.5, .7, .02, .01), M('#4a3426'), -w / 2 + .32 + i * .6, .42, .06, g);
    mesh(RB(.5, .03, .4, .01), M('#888', {metalness: .8, roughness: .3}), -w / 2 + .6, .93, -.25, g); mesh(CYL(.1, .1, .2, 16), M('#c33'), w / 2 - .8, 1.02, -.25, g); },
  // --- non-FP props, identified by draw function name ---
  drawBar(e, g) { const w = e.w * K; mesh(RB(w, 1.05, .6, .03), M('#4a2a22'), 0, .52, -.1, g); mesh(RB(w + .1, .06, .75, .02), M('#7a4a38', {roughness: .35}), 0, 1.08, -.1, g);
    mesh(RB(w, .06, .06, .02), M('#c9a043', {metalness: .8, roughness: .3}), 0, .2, .25, g);
    const sh = grp(g, 0, 0, -1.6); mesh(RB(w * .9, .05, .3), dark(), 0, 1.5, 0, sh); mesh(RB(w * .9, .05, .3), dark(), 0, 1.95, 0, sh);
    for (let i = 0; i < 18; i++) { const h = hash(i, 3); mesh(CYL(.04, .05, .28 + h * .1, 10), M(['#3a7a3a', '#8a5a2a', '#c9d8e0', '#6a2a4a'][i % 4], {roughness: .15, transparent: true, opacity: .9}), -w * .42 + i * w * .05, 1.68 + (i % 2) * .45, 0, sh); }
    g.userData.light = {y: 1.8, z: -.5, c: '#ffc080', i: 3, d: 6}; },
  drawCouch(e, g) { const w = e.w * K, c = M('#5a6a8a', {roughness: .95}); mesh(RB(w, .42, .85, .12), c, 0, .25, 0, g); mesh(RB(w, .55, .25, .1), c, 0, .65, .3, g);
    for (const s of [-1, 1]) mesh(RB(.22, .55, .85, .1), M('#4a5a78', {roughness: .95}), s * (w / 2 - .11), .4, 0, g);
    for (let i = 0; i < 3; i++) mesh(RB(w / 3 - .12, .14, .6, .07), M('#6c7da0', {roughness: .95}), -w / 3 + i * w / 3, .5, -.05, g); },
  drawBox(e, g) { const v = grp(g); g.userData.box = v; },
  drawRound(e, g) { mesh(CYL(.72, .72, .05, 32), M('#fbf7ef', {roughness: .7}), 0, .74, 0, g); mesh(CYL(.73, .78, .55, 32, 1), M('#f2ece0', {roughness: .9, side: THREE.DoubleSide}), 0, .47, 0, g);
    mesh(CYL(.08, .1, .2, 16), M('#cfe8f0', {roughness: .1, transparent: true, opacity: .7}), 0, .87, 0, g); for (let i = 0; i < 5; i++) mesh(SPH(.05, 10, 8), M(['#f49ac1', '#fff', '#ffd1dc'][i % 3]), Math.cos(i) * .06, 1.0, Math.sin(i) * .06, g);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; const ch = grp(g, Math.cos(a) * 1.0, 0, Math.sin(a) * 1.0); ch.rotation.y = -a - Math.PI / 2; mesh(RB(.38, .05, .38, .02), M('#e8dcc0'), 0, .45, 0, ch); mesh(RB(.38, .5, .04, .02), M('#e8dcc0'), 0, .72, -.17, ch); for (const sx of [-1, 1]) for (const sz of [-1, 1]) mesh(RB(.035, .45, .035, .01), M('#c8b890'), sx * .15, .22, sz * .15, ch); }
    g.userData.light = {y: 1.1, c: '#ffd8a0', i: .8, d: 2.5}; },
  drawChair(e, g) { // porch adirondack chair facing the fire
    const c = M('#3d4a5a'); const s = grp(g); s.userData.face = 1;
    mesh(RB(.55, .07, .55, .02), c, 0, .38, 0, s); mesh(RB(.55, .7, .07, .02), c, 0, .72, -.3, s).rotation.x = -.25;
    for (const sx of [-1, 1]) { mesh(RB(.08, .05, .6, .02), c, sx * .32, .6, -.02, s); for (const sz of [-1, 1]) mesh(RB(.06, .38, .06, .01), M('#22272e'), sx * .25, .19, sz * .22, s); }
    g.userData.faceFire = s; },
  drawItem(e, g) { const v = grp(g); const k = e.id; const S = grp(v, 0, .55, 0); S.scale.setScalar(1.6);
    if (k === 'bouquet') { for (let i = 0; i < 4; i++) mesh(CYL(.008, .008, .3, 5), M('#3f7a3a'), Math.sin(i) * .02, -.1, Math.cos(i) * .02, S); mesh(CYL(.045, .03, .06, 10), M('#f4efe6'), 0, -.08, 0, S);
      for (let i = 0; i < 9; i++) { const a = i * 2.4, r = i ? .06 : 0; mesh(SPH(.045, 10, 8), M(['#f49ac1', '#ffffff', '#ffd1dc', '#f7b6cf'][i % 4], {roughness: .8}), Math.cos(a) * r, .08 + (i ? 0 : .02), Math.sin(a) * r, S); } }
    else if (k === 'lip') { mesh(CYL(.03, .03, .1, 14), M('#d8b25a', {metalness: .9, roughness: .25}), 0, 0, 0, S); const tip = mesh(CYL(.022, .022, .07, 14), M('#c2185b', {roughness: .3}), 0, .08, 0, S); mesh(SPH(.022, 10, 6), M('#c2185b', {roughness: .3}), 0, .115, 0, S).scale.y = .7; }
    else { mesh(RB(.16, .2, .01, .01), M('#f6e7ef'), 0, 0, 0, S); for (let i = 0; i < 4; i++) mesh(RB(.012, .14, .012, .004), M('#3a3036', {metalness: .6, roughness: .3}), -.05 + i * .033, 0, .012, S); }
    // golden sparkle beacon so items read from across the lawn
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(.12, .3, 2.4, 16, 1, true), new THREE.MeshBasicMaterial({color: '#ffe39a', transparent: true, opacity: .22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide})); beam.position.y = 1.2; v.add(beam);
    const ring = new THREE.Mesh(new THREE.RingGeometry(.25, .34, 32), new THREE.MeshBasicMaterial({color: '#fff0a0', transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false})); ring.rotation.x = -Math.PI / 2; ring.position.y = .03; v.add(ring);
    g.userData.item = v; g.userData.itemSpin = S; g.userData.beam = [beam, ring]; g.userData.light = {y: .6, c: '#fff0a0', i: 1.2, d: 2.5}; },
  drawTree(e, g) { // christmas tree
    for (let i = 0; i < 4; i++) mesh(new THREE.ConeGeometry(.75 - i * .15, .8, 16), M('#1f5a35', {roughness: .9}), 0, .7 + i * .45, 0, g);
    mesh(CYL(.08, .1, .4), M('#5a3a22'), 0, .2, 0, g);
    const bulbs = []; for (let i = 0; i < 30; i++) { const h = i / 30, a = i * 2.4, r = .7 * (1 - h) + .05; bulbs.push(mesh(SPH(.035, 8, 6), EM(['#ff5050', '#ffd040', '#50a0ff', '#60ff90'][i % 4], 2), Math.cos(a) * r, .45 + h * 1.9, Math.sin(a) * r, g)); }
    mesh(new THREE.OctahedronGeometry(.12), EM('#ffe070', 2.5), 0, 2.45, 0, g); g.userData.light = {y: 1.4, z: .5, c: '#ffd890', i: 2.5, d: 5}; g.userData.twinkle = bulbs; },
  drawGift(e, g) { mesh(RB(.45, .35, .45, .03), M('#2a8a8a'), 0, .175, 0, g); mesh(RB(.47, .36, .08, .01), M('#f3d0ff'), 0, .18, 0, g); mesh(RB(.08, .36, .47, .01), M('#f3d0ff'), 0, .18, 0, g);
    mesh(new THREE.TorusGeometry(.07, .025, 8, 16), M('#f3d0ff'), -.05, .38, 0, g).rotation.y = .6; mesh(new THREE.TorusGeometry(.07, .025, 8, 16), M('#f3d0ff'), .05, .38, 0, g).rotation.y = -.6; },
  gasFire(e, g) { const w = e.w * K; mesh(RB(w, .48, .8, .05), M('#7a7a74', {roughness: .7}), 0, .24, -.1, g); mesh(RB(w + .06, .05, .86, .02), M('#93938c', {roughness: .5}), 0, .49, -.1, g);
    mesh(RB(w * .7, .03, .4, .01), M('#9fd8ff', {emissive: '#4aa8ff', emissiveIntensity: .6, roughness: .2}), 0, .51, -.1, g);
    g.userData.flames = Array.from({length: 11}, (_, i) => flame(g, -w * .32 + i * w * .064, .5, -.1 + (i % 2 ? .07 : -.07), 1.1));
    g.userData.light = {y: .9, z: .1, c: '#ff8a3a', i: 14, d: 11, flicker: 1.2, shadow: 1}; },
  hay(e, g) { mesh(RB(1.0, .55, .6, .08), M('#d9b24a', {roughness: 1}), 0, .28, 0, g); for (const s of [-1, 1]) mesh(RB(.03, .56, .62, .01), M('#a8822a'), s * .2, .28, 0, g); },
  barrel(e, g) { mesh(CYL(.28, .28, .75, 20), M('#7a5030'), 0, .375, 0, g); mesh(CYL(.31, .31, .9, 20), M('#7a5030'), 0, .45, 0, g).scale.set(1, 1, 1); for (const y of [.15, .75]) mesh(new THREE.TorusGeometry(.3, .02, 6, 24), M('#3a3a3a', {metalness: .6}), 0, y, 0, g).rotation.x = Math.PI / 2; },
  pumpkin(e, g) { for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; mesh(SPH(.14, 14, 10), M('#e07a20', {roughness: .7}), Math.cos(a) * .08, .16, Math.sin(a) * .08, g).scale.set(.7, 1, .7); } mesh(CYL(.025, .03, .1, 6), M('#4a5a22'), 0, .32, 0, g); },
  joustList(e, g) { // the tilt: a long wooden barrier with red/blue cloth, striped pavilions at each end, pennant poles
    const wood = M('#7a5232', {roughness: .9}), dark = M('#4e3320', {roughness: .9});
    const x0 = 2.2 - g.position.x, x1 = 21.8 - g.position.x, zc = 3.45 - g.position.z, len = x1 - x0;
    for (let x = x0; x <= x1 + .01; x += 1.4) { mesh(RB(.16, 1.25, .16, .02), dark, x, .62, zc); }
    mesh(RB(len, .12, .12, .02), wood, (x0 + x1) / 2, 1.2, zc); mesh(RB(len, .1, .1, .02), wood, (x0 + x1) / 2, .55, zc);
    const n = Math.round(len / 1.4);
    for (let i = 0; i < n; i++) { const cx = x0 + .7 + i * 1.4; const cl = mesh(RB(1.3, .6, .03, .01), M(i % 2 ? '#2e6fb0' : '#b8322a', {roughness: 1}), cx, .88, zc + .09);
      const cr = mesh(RB(.5, .5, .035, .01), M('#e8c64a', {roughness: .6, metalness: .3}), cx, .88, zc + .11); cr.rotation.z = Math.PI / 4; cr.scale.set(.5, .5, 1); }
    for (const [x, ca, cb] of [[x0 - 1.2, '#b8322a', '#f3e6c8'], [x1 + 1.2, '#2e6fb0', '#f3e6c8']]) { const p = grp(g, x, 0, zc - .6);
      for (let k = 0; k < 12; k++) { const a0 = k / 12 * Math.PI * 2; const seg = mesh(new THREE.CylinderGeometry(1.3, 1.3, 1.9, 3, 1, true, a0, Math.PI * 2 / 12), M(k % 2 ? ca : cb, {roughness: 1, side: THREE.DoubleSide}), 0, .95, 0, p); }
      mesh(new THREE.ConeGeometry(1.5, 1.2, 12), M(ca, {roughness: 1}), 0, 2.5, 0, p);
      mesh(new THREE.CylinderGeometry(.03, .03, .8, 6), dark, 0, 3.4, 0, p); const fl = mesh(new THREE.PlaneGeometry(.6, .32), M(cb, {side: THREE.DoubleSide, roughness: 1}), .3, 3.65, 0, p); fl.userData.flag = 1; }
    for (const x of [x0 + 3, (x0 + x1) / 2, x1 - 3]) { mesh(new THREE.CylinderGeometry(.05, .06, 4.2, 8), dark, x, 2.1, zc - 1.3);
      for (let k = 0; k < 2; k++) { const b = mesh(RB(.55, 1.1, .02, .01), M(k ? '#2e6fb0' : '#b8322a', {roughness: 1}), x + (k ? .32 : -.32), 3.4, zc - 1.3); b.userData.flag = 1; } }
  },
  tent(e, g) { const w = e.w * K; const cA = e.tentA || '#7a2e5a', cB = e.tentB || '#f1e2c0';
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) mesh(CYL(.04, .04, 2.1, 8), M('#6b4a2a'), sx * w / 2, 1.05, sz * .6 - .3, g);
    for (let i = 0; i < 6; i++) { const st = mesh(RB(w / 6, .05, 1.5, .01), M(i % 2 ? cA : cB, {roughness: 1}), -w / 2 + w / 12 + i * w / 6, 2.2, -.3, g); st.rotation.x = 0; }
    const roof = mesh(new THREE.ConeGeometry(w * .62, .7, 4), M(cA, {roughness: 1}), 0, 2.55, -.3, g); roof.rotation.y = Math.PI / 4; roof.scale.z = .6;
    mesh(RB(w * .9, .8, .5, .03), M('#8a6a42'), 0, .4, .1, g);
    if (e.tentText) { const s = textSprite(e.tentText, '#3a1a10', 44, cB); s.position.set(0, 1.95, .35); s.scale.set(w * .8, .26, 1); g.add(s); } },
  ring(e, g) { const w = e.w * K, d = 1.8; const post = M('#6b4a2a'), rope = M('#e8d8a8');
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) mesh(CYL(.05, .05, 1, 8), post, sx * w / 2, .5, -d / 2 + sz * d / 2, g);
    for (const y of [.5, .85]) { mesh(RB(w, .03, .03, .01), rope, 0, y, -d, g); mesh(RB(w, .03, .03, .01), rope, 0, y, 0, g); mesh(RB(.03, .03, d, .01), rope, -w / 2, y, -d / 2, g); mesh(RB(.03, .03, d, .01), rope, w / 2, y, -d / 2, g); }
    const s = textSprite('DUELING RING', '#4a2a14', 40, '#f1e2c0'); s.position.set(0, 1.5, -d); s.scale.set(1.6, .3, 1); g.add(s); },
  arch(e, g) { // round greenery hoop with trailing willow strands and white flowers (from the wedding photos)
    const R = 1.5, cy = 1.55; mesh(new THREE.TorusGeometry(R, .03, 8, 64), M('#5a4632'), 0, cy, 0, g);
    for (const s of [-1, 1]) mesh(RB(.5, .06, .3, .02), M('#5a4632'), s * .9, .03, 0, g);
    const lg = new THREE.SphereGeometry(.07, 6, 4); lg.scale(1, .45, .3);
    const pts = []; for (let i = 0; i < 520; i++) { const a = hash(i, 1) * Math.PI * 2, r = R + (hash(i, 2) - .5) * .22; const dense = Math.sin(a) > -.2 ? 1 : hash(i, 5) < .55; if (!dense) continue; pts.push([Math.cos(a) * r, cy + Math.sin(a) * r, (hash(i, 3) - .5) * .22, hash(i, 4) * 6]); }
    for (let k = 0; k < 22; k++) { const x = -R * .85 + k / 21 * R * 1.7, top = cy + Math.sqrt(Math.max(0, R * R - x * x)), len = .5 + hash(k, 7) * 1.3; for (let j = 0; j < 14; j++) { const t = j / 13; pts.push([x + Math.sin(t * 4 + k) * .04, top - t * len, .08 + (hash(k, j) - .5) * .1, hash(k, j + 9) * 6]); } }
    const im = new THREE.InstancedMesh(lg, new THREE.MeshStandardMaterial({color: '#ffffff', roughness: .85}), pts.length); const d = new THREE.Object3D(), col = new THREE.Color();
    pts.forEach((p, i) => { d.position.set(p[0], p[1], p[2]); d.rotation.set(p[3], p[3] * 1.7, p[3] * .6); d.scale.setScalar(.8 + (p[3] % 1) * .6); d.updateMatrix(); im.setMatrixAt(i, d.matrix); im.setColorAt(i, col.set(['#3f6b3a', '#56814a', '#2f5530', '#7a9a5e'][i % 4])); });
    im.castShadow = true; g.add(im);
    const fl = M('#fbfaf4', {roughness: .7}), fl2 = M('#f1ecd9', {roughness: .7});
    for (const [cx, cyy, n] of [[-R * .82, cy - R * .5, 16], [R * .6, cy + R * .75, 12], [-R * .2, .25, 10], [R * .9, .3, 9]]) for (let i = 0; i < n; i++) mesh(SPH(.055 + hash(i, n) * .04, 10, 8), i % 3 ? fl : fl2, cx + (hash(i, 11) - .5) * .4, cyy + (hash(i, 12) - .5) * .35, .06 + (hash(i, 13) - .5) * .15, g);
  },
  plant(e, g) { mesh(CYL(.16, .12, .3, 16), M('#8a4b2a'), 0, .15, 0, g); for (let i = 0; i < 7; i++) { const a = i * 2.4; const l = mesh(SPH(.16, 10, 8), M('#2f7a3a', {roughness: .9}), Math.cos(a) * .12, .45 + (i % 3) * .14, Math.sin(a) * .12, g); l.scale.set(1, .6, 1); } },
  tv(e, g) { const w = e.w * K; mesh(RB(w, .45, .4, .03), M('#3b2b22'), 0, .225, -.1, g); mesh(RB(w * .78, .62, .05, .02), M('#111', {roughness: .3}), 0, .82, -.15, g);
    const scr = mesh(new THREE.PlaneGeometry(w * .72, .54), new THREE.MeshBasicMaterial({color: '#234'}), 0, .82, -.12, g); g.userData.screen = scr; g.userData.light = {y: .9, z: .6, c: '#8aa8ff', i: 2, d: 5}; },
  pizza(e, g) { mesh(RB(.5, .05, .5, .01), M('#c9a26b'), 0, .03, 0, g); mesh(CYL(.2, .2, .02, 16), M('#e0a040'), 0, .06, 0, g); },
  toilet(e, g, gross) { mesh(RB(.4, .42, .5, .12), M(gross ? '#c8ccb0' : '#f4f8fa', {roughness: .2}), 0, .21, 0, g); mesh(RB(.42, .5, .2, .06), M(gross ? '#c8ccb0' : '#f4f8fa', {roughness: .2}), 0, .62, -.2, g);
    if (gross) for (let i = 0; i < 4; i++) mesh(CYL(.08 + hash(i, 1) * .06, .08, .01, 10), M('#6b5'), (hash(i, 5) - .5) * 1.2, .005, (hash(i, 7) - .2) * .6, g); },
  laundry(e, g) { for (let i = 0; i < 6; i++) { const m2 = mesh(SPH(.18, 10, 8), M(['#577', '#a55', '#eee', '#335'][i % 4], {roughness: 1}), (hash(i, 1) - .5) * .7, .08, (hash(i, 2) - .5) * .5, g); m2.scale.set(1.3, .35, 1); } },
  photo(e, g) { mesh(RB(.3, .22, .03, .01), M('#d9c08f'), 0, 1.0, 0, g); },
};
function flame(p, x, y, z, s = 1) {
  const f = new THREE.Mesh(FLAMEG, Math.random() < .4 ? FLAME2 : FLAME1); f.position.set(x, y, z); f.scale.setScalar(s); f.userData.s = s; f.userData.ph = Math.random() * 6; p.add(f); return f;
}
const FLAMEG = (() => { const p = []; for (let i = 0; i <= 14; i++) { const v = i / 14; p.push(new THREE.Vector2(.07 * Math.sin(Math.PI * Math.pow(v, .7)) * (1 - v * .5), v * .32)); } return new THREE.LatheGeometry(p, 14); })();
const FLAME1 = new THREE.MeshBasicMaterial({color: '#ff9a3a', transparent: true, opacity: .75, blending: THREE.AdditiveBlending, depthWrite: false});
const FLAME2 = new THREE.MeshBasicMaterial({color: '#ffe08a', transparent: true, opacity: .75, blending: THREE.AdditiveBlending, depthWrite: false});
function textSprite(text, color, px = 48, bg) {
  const c = document.createElement('canvas'); const g = c.getContext('2d'); g.font = `bold ${px}px "Trebuchet MS",Verdana`; const w = Math.ceil(g.measureText(text).width) + px; c.width = w; c.height = px * 1.6;
  const g2 = c.getContext('2d'); if (bg) { g2.fillStyle = bg; g2.beginPath(); g2.roundRect(0, 0, w, c.height, px * .3); g2.fill(); }
  g2.font = `bold ${px}px "Trebuchet MS",Verdana`; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.fillStyle = color; if (!bg) { g2.shadowColor = color; g2.shadowBlur = px * .4; }
  g2.fillText(text, w / 2, c.height / 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({map: t, transparent: true, depthWrite: false, toneMapped: !!bg}));
  return m;
}
/* trees */
function tree(e, g) {
  const kind = e.tree, s = e.ts || 1;
  if (kind === 'pine') { const c1 = e.tx ? '#1c4a2c' : '#215a34'; mesh(CYL(.12, .18, .8, 8), M('#4a3020'), 0, .4, 0, g);
    for (let i = 0; i < 4; i++) mesh(new THREE.ConeGeometry(1.1 - i * .22, 1.2, 14), M(i % 2 ? c1 : '#2a6a3e', {roughness: .9}), 0, 1.1 + i * .62, 0, g); }
  else if (kind === 'bush') { for (let i = 0; i < 5; i++) mesh(SPH(.35, 14, 10), M(typeof e.tx === 'string' && e.tx[0] === '#' ? e.tx : '#2f7a36', {roughness: .9}), Math.cos(i * 1.3) * .3, .32 + (i % 2) * .15, Math.sin(i * 1.3) * .2, g); }
  else { const fall = e.tx === 'fall'; mesh(CYL(.16, .24, 1.6, 10), M('#5a3a22'), 0, .8, 0, g);
    const cols = fall ? ['#c0602a', '#e09a3a', '#d9b04a', '#a8452e'] : ['#2f7a36', '#3a8a40', '#2a6a30'];
    for (let i = 0; i < 9; i++) { const a = i * 2.1, r = i ? .6 : 0; const b = mesh(SPH(.62, 16, 12), M(cols[i % cols.length], {roughness: .9}), Math.cos(a) * r, 2.1 + (i % 3) * .35, Math.sin(a) * r * .8, g); b.scale.setScalar(.8 + hash(i, 3) * .4); } }
  g.scale.setScalar(s * 1.15);
}

/* billboard fallback: draw the 2D sprite into its own texture */
function billboard(e, g) {
  const bw = Math.max(64, e.w + 40), bh = 96, c = document.createElement('canvas'); c.width = bw * 3; c.height = bh * 3;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(bw * K, bh * K), new THREE.MeshStandardMaterial({map: t, transparent: true, alphaTest: .4, side: THREE.DoubleSide, roughness: .9}));
  m.position.set(0, bh * K / 2 - 8 * K, 0); m.castShadow = true; g.add(m);
  g.userData.bb = {c, t, bw, bh, m};
}
function drawBillboard(e, bb) {
  const ctx = bb.c.getContext('2d'); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, bb.c.width, bb.c.height);
  ctx.setTransform(3, 0, 0, 3, (-e.x + bb.bw / 2) * 3, (-e.y + bb.bh - 8) * 3); ctx.imageSmoothingEnabled = false;
  const old = window.__swapCx(ctx); try { e.draw(e); } catch (err) {} window.__swapCx(old);
  bb.t.needsUpdate = true;
}

function kindOf(e) {
  if (e.fk) return e.fk; if (e.tree) return 'tree';
  const n = e.draw && e.draw.name; if (n && PROP[n]) return n;
  const id = e.id || '';
  if (id === 'fire' && G.sceneName === 'fire') return 'gasFire';
  if (id === 'fire') return 'fireplace';
  if (id === 'fp') return 'fireplace2';
  if (/^plant/.test(id)) return 'plant';
  if (id === 'tv') return 'tv'; if (id === 'pizza') return 'pizza'; if (id === 'laundry') return 'laundry'; if (id === 'gross') return 'gross';
  if (id === 'toiletA') return 'toiletA'; if (id === 'toiletB') return 'toiletB';
  if (/^hay/.test(id)) return 'hay'; if (/^bar\d/.test(id)) return 'barrel'; if (/^pk\d/.test(id)) return 'pumpkin';
  if (id === 'ears' || id === 'turkey') return 'tent';
  if (id === 'ring') return 'ring'; if (id === 'arch') return 'arch'; if (id === 'photo') return 'photo';
  if (id === 'tree' && G.sceneName === 'xmas') return 'drawTree'; if (id === 'gift') return 'drawGift';
  if (id === 'table') return 'table';
  if (id === 'arena') return 'joustList';
  if (id === 'seat' || id === 'k1' || id === 'k2') return 'none';
  if (/^(pins|bouquet|lip)$/.test(id)) return 'drawItem';
  if (/^t\d$/.test(id) && G.sceneName === 'wedding') return 'drawRound';
  if (/^chair\d/.test(id)) return 'drawChair';
  if (/^box\d/.test(id)) return 'drawBox';
  return 'bb';
}
function makeProp(e) {
  const g = grp(world); g.position.copy(onFloor(e)); const k = kindOf(e);
  g.userData.kind = k;
  if (k === 'none') return g;
  if (PHPROP[k] && PHT && phReady) { try { if (PHPROP[k](e, g)) return g; } catch (err) { console.warn('ph prop', k, err); } }
  if (k === 'tree') tree(e, g);
  else if (k === 'toiletA') PROP.toilet(e, g, true); else if (k === 'toiletB') PROP.toilet(e, g, false);
  else if (k === 'gross') billboard(e, g);
  else if (k === 'tent') { if (!e.tentText) { e.tentText = e.id === 'ears' ? 'ELF EARS' : 'BBQ'; e.tentA = e.id === 'ears' ? '#7a2e5a' : '#2e5a7a'; } PROP.tent(e, g); }
  else if (PROP[k]) PROP[k](e, g); else billboard(e, g);
  return g;
}
function boxView(e, g) { // furniture boxes in the lake house: cardboard box, or the built piece
  const v = g.userData.box; const state = e.built ? (e.built.name || 'built') : 'box';
  if (v.userData.state === state) return; v.userData.state = state; while (v.children.length) v.remove(v.children[0]);
  if (!e.built) { const w = e.w * K; mesh(RB(w, .7, .8, .03), M('#c9a26b', {roughness: 1}), 0, .35, -.2, v); mesh(RB(.06, .71, .81, .005), M('#8a6a3e'), 0, .35, -.2, v); const s = textSprite('THIS SIDE UP', '#333', 30, '#c9a26b'); s.position.set(0, .4, .21); s.scale.set(1.1, .16, 1); v.add(s); }
  else if (state === 'tableBuilt') { mesh(RB(1.6, .06, .9, .02), M('#6a7a6a'), 0, .74, -.2, v); for (const sx of [-1, 1]) for (const sz of [-1, 1]) mesh(RB(.06, .72, .06, .01), M('#4f5d4f'), sx * .7, .36, -.2 + sz * .35, v); }
  else { const fr = M('#7a5536'); for (const sx of [-1, 1]) for (const sz of [-1, 1]) mesh(RB(.08, 1.8, .08, .01), fr, sx * .9, .9, -.4 + sz * .45, v);
    mesh(RB(1.9, .2, 1, .04), M('#3c5d7c', {roughness: 1}), 0, .45, -.4, v); mesh(RB(1.9, .2, 1, .04), M('#7c3c5d', {roughness: 1}), 0, 1.45, -.4, v);
    for (let i = 0; i < 4; i++) mesh(RB(.3, .04, .04, .01), fr, .7, .4 + i * .32, .12, v); }
}

/* ---------- CC0 furniture (Poly Haven models) + PBR floors/walls ---------- */
const PHT = {}; let phReady = false;
(async () => { await 0; const L = new GLTFLoader(); const src = window.__PH || {};
  for (const k in src) { try { const b64 = src[k].split(',')[1], bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      const gl = await L.parseAsync(u.buffer, ''); const s = gl.scene; s.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; if (o.material) { o.material.envMapIntensity = .6; } } });
      const bb = new THREE.Box3().setFromObject(s); PHT[k] = {s, size: bb.getSize(new THREE.Vector3()), min: bb.min.clone(), ctr: bb.getCenter(new THREE.Vector3())}; } catch (err) { console.warn('ph load', k, err); } }
  phReady = true; lastSig = ''; })();
// place a model: fit 'w' (x width), 'h' (height) or 'd' (depth) to v metres; centred on x/z, base on y
function ph(name, parent, fit, v, x = 0, y = 0, z = 0, ry = 0) { const t = PHT[name]; if (!t) return null;
  const o = t.s.clone(true); const s = v / (fit === 'h' ? t.size.y : fit === 'd' ? t.size.z : t.size.x);
  const w = new THREE.Group(); o.scale.setScalar(s); o.position.set(-t.ctr.x * s, -t.min.y * s, -t.ctr.z * s); w.add(o); w.position.set(x, y, z); w.rotation.y = ry; parent.add(w); return w; }
const PHPROP = {
  shelf: (e, g) => ph('wooden_bookshelf_worn', g, 'h', 1.95, 0, 0, -.12),
  side: (e, g) => { const o = ph('ClassicConsole_01', g, 'w', Math.min(1.8, (e.w || 40) * K), 0, 0, -.12); if (o) { const b = new THREE.Box3().setFromObject(o); ph('potted_plant_04', g, 'h', .5, -.45, b.max.y - g.position.y, -.12); mesh(SPH(.1, 16, 12), M('#e8e0d0', {roughness: .25}), .4, b.max.y - g.position.y + .1, -.12, g); } return o; },
  painting: (e, g) => { g.position.z = 2 * TILE + .02; const o = ph('fancy_picture_frame_01', g, 'w', 1.0, 0, 1.25, .06); return o; },
  plant: (e, g) => ph('potted_plant_04', g, 'h', 1.15, 0, 0, 0),
  armchair: (e, g) => ph('ArmChair_01', g, 'w', .9, 0, 0, 0, e.x > 240 ? -.5 : .5),
  drawCouch: (e, g) => { const w = Math.min(2.4, e.w * K * .55), south = G.sceneName === 'lake'; const o = ph(south ? 'Sofa_01' : 'sofa_02', g, 'w', w, 0, 0, 0, south ? 0 : Math.PI);
    if (o) { const b = new THREE.Box3().setFromObject(o); ph('throw_pillows_01', g, 'w', w * .55, 0, (b.max.y - b.min.y) * .42, south ? -.15 : .15, south ? 0 : Math.PI); } return o; },
  chair: (e, g) => ph('dining_chair_02', g, 'h', 1.0, 0, 0, 0, e.up ? 0 : Math.PI),
};
const FLOORTEX = {house: 'herringbone_parquet', condo: 'laminate_floor_02', lake: 'plank_flooring_02', xmas: 'wood_floor_worn', bar: 'dark_wooden_planks'};
const TEXC = {};
function texOf(name, rep, srgb = true) { const k = name + rep; if (TEXC[k]) return TEXC[k]; const src = window.__TEX && window.__TEX[name]; if (!src) return null;
  const t = new THREE.TextureLoader().load(src); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); t.anisotropy = MOBILE ? 4 : 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return TEXC[k] = t; }
function rugTex(th) { // soft wool rug: low-contrast field with a quiet vine pattern and thin borders
  return canvasTex(1024, 704, (c, w, h) => { const base = new THREE.Color(th.rug || '#6e2836'), dk = base.clone().multiplyScalar(.72).getStyle(), lt = base.clone().lerp(new THREE.Color('#e6d6b8'), .28).getStyle(), cream = base.clone().lerp(new THREE.Color('#efe3c8'), .7).getStyle();
    c.fillStyle = base.getStyle(); c.fillRect(0, 0, w, h);
    c.strokeStyle = dk; c.lineWidth = 56; c.strokeRect(28, 28, w - 56, h - 56); c.strokeStyle = cream; c.lineWidth = 5; c.strokeRect(62, 62, w - 124, h - 124); c.strokeStyle = lt; c.lineWidth = 3; c.strokeRect(16, 16, w - 32, h - 32);
    c.globalAlpha = .35; c.strokeStyle = lt; c.lineWidth = 4; for (let y = 120; y < h - 100; y += 64) { c.beginPath(); for (let x = 100; x < w - 100; x += 8) { const yy = y + Math.sin(x / 40 + y) * 10; x === 100 ? c.moveTo(x, yy) : c.lineTo(x, yy); } c.stroke(); for (let x = 130; x < w - 120; x += 80) { c.beginPath(); c.ellipse(x, y + Math.sin(x / 40 + y) * 10 - 9, 7, 14, .6, 0, 7); c.fillStyle = lt; c.fill(); } }
    c.globalAlpha = .5; c.fillStyle = dk; c.beginPath(); c.ellipse(w / 2, h / 2, 150, 95, 0, 0, 7); c.fill(); c.strokeStyle = cream; c.lineWidth = 4; c.beginPath(); c.ellipse(w / 2, h / 2, 132, 80, 0, 0, 7); c.stroke(); c.globalAlpha = 1;
    const id = c.getImageData(0, 0, w, h), d = id.data; for (let i = 0; i < d.length; i += 4) { const px = (i / 4) % w, py = (i / 4 / w) | 0; const n = (Math.random() - .5) * 18 + ((px + py) % 3 === 0 ? -7 : 3); d[i] += n; d[i + 1] += n; d[i + 2] += n; } c.putImageData(id, 0, 0); }); }
function buildFloor(m, th) { // returns true if it replaced the painted ground
  const ft = FLOORTEX[G.sceneName]; const map = ft && texOf(ft + '_diff', [10, 6]); if (!map) return false;
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(30 * TILE, 18 * TILE), new THREE.MeshStandardMaterial({map, normalMap: texOf(ft + '_nor', [10, 6], false), normalScale: new THREE.Vector2(.6, .6), roughness: G.sceneName === 'bar' ? .35 : .55, color: ({lake: '#d2c2b0', house: '#e8dcd0', xmas: '#e6d8cc'})[G.sceneName] || '#ffffff'}));
  fl.rotation.x = -Math.PI / 2; fl.position.set(15 * TILE, 0, 9 * TILE); fl.receiveShadow = true; world.add(fl);
  // rug rectangles
  let x0 = 99, y0 = 99, x1 = -1, y1 = -1; for (let y = 0; y < 18; y++) for (let x = 0; x < 30; x++) if (m[y][x] === ',') { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  if (x1 >= 0) { const W0 = (x1 - x0 + 1) * TILE, D0 = (y1 - y0 + 1) * TILE, w = Math.min(W0 * .8, G.sceneName === 'house' ? 11 : 5.2), d = Math.min(D0 * .8, G.sceneName === 'house' ? 4.6 : 3.6); x0 += (W0 - w) / 2 / TILE; y0 += (D0 - d) / 2 / TILE; const rug = new THREE.Mesh(RB(w, .025, d, .012), new THREE.MeshStandardMaterial({map: rugTex(th), roughness: 1})); rug.position.set((x0 * TILE + w / 2), .013, y0 * TILE + d / 2); rug.receiveShadow = true; world.add(rug);
    const fr = M('#e9dcc0', {roughness: 1}); for (const s of [-1, 1]) for (let i = 0; i < 40; i++) mesh(RB(.012, .006, .08, .002), fr, x0 * TILE + w / 2 + s * (w / 2 + .03), .006, y0 * TILE + (i + .5) * d / 40, world).rotation.y = Math.PI / 2; }
  // bar dance floor: glowing tiles
  let L0 = [99, 99, -1, -1]; for (let y = 0; y < 18; y++) for (let x = 0; x < 30; x++) if (m[y][x] === 'L') { L0 = [Math.min(L0[0], x), Math.min(L0[1], y), Math.max(L0[2], x), Math.max(L0[3], y)]; }
  if (L0[2] >= 0) { const tiles = []; for (let y = L0[1]; y <= L0[3]; y++) for (let x = L0[0]; x <= L0[2]; x++) { const t = new THREE.Mesh(new THREE.BoxGeometry(TILE * .96, .03, TILE * .96), new THREE.MeshStandardMaterial({color: '#111', emissive: '#ff3aa0', emissiveIntensity: .0, roughness: .2})); t.position.set((x + .5) * TILE, .015, (y + .5) * TILE); world.add(t); tiles.push(t); } world.userData.danceTiles = tiles; }
  return true;
}
function updDanceFloor(t) { const T = world && world.userData.danceTiles; if (!T) return; const cols = ['#ff3aa0', '#3ad1ff', '#ffd23a', '#7a3aff', '#3aff8a'];
  T.forEach((m, i) => { const ph_ = Math.floor(t * 2.2) + i * 7; const on = (ph_ * 2654435761 >>> 0) % 3 !== 0; m.material.emissive.set(cols[(ph_ + i) % 5]); m.material.emissiveIntensity = on ? .9 : .08; }); }
/* ---------- characters ---------- */
const TPL = {}; let tplVer = 0;
(async () => { for (const k of ['tess', 'matt', 'eve', 'cute']) { try { if (window.__GLB && window.__GLB[k]) { TPL[k] = await loadGlbChar(THREE, GLTFLoader, SkeletonUtils, window.__GLB[k], k === 'matt' ? {slim: {tops: .28, bottoms: .15, 'body_00_skin': .55}} : k === 'eve' ? {earfix: {mat: 'Face_00_SKIN', x0: .084, xmax: .133, yc: 1.44}} : {}); tplVer++; } } catch (err) { console.warn('model load failed', k, err); } } })();
function lookId(e) { for (const k in LOOKS) if (LOOKS[k] === e.look) return k; return e.id || 'friend'; }
function variantFor(lid, L) {
  const male = !L.long;
  const H = lid.startsWith('matt') ? 1.88 : lid.startsWith('tess') ? 1.63 : male ? 1.78 : 1.66;
  if (male) {
    const isM = lid.startsWith('matt'); const hair = isM ? '#d9bf85' : L.hair;
    const top = lid === 'mattSuit' ? '#2b2b33' : (L.vest || L.shirt);
    return {tpl: 'matt', v: {height: H, hide: ['catear', 'onepiece'], recolor: {hair, tops: isM && lid !== 'mattSuit' ? '#151518' : top, bottoms: isM && lid !== 'mattSuit' ? '#3f6496' : (L.pants || '#24262c'), shoes: isM && lid !== 'mattSuit' ? '#1a1a1c' : undefined}, flat: ['tops', 'bottoms', 'shoes'], scale: {skin: .82}}};
  }
  if (lid.startsWith('hannah') || lid.startsWith('myley')) { // their own models (Matt: Hannah dark-haired, Tess's height; Myley blonde, Matt's height)
    const isH = lid.startsWith('hannah'), bride = /Bride/.test(lid);
    return {tpl: isH ? 'eve' : 'cute', v: {height: isH ? 1.63 : 1.88, hide: ['glasses', 'catear'],
      recolor: {hair: isH ? '#2b1d18' : '#e8c77c', tops: L.shirt, onepiece: L.shirt, bottoms: L.skirt || L.pants || '#2a2a33', shoes: bride ? '#f3efe8' : '#2a2a2e', body_00: L.skin},
      flat: ['tops', 'onepiece', 'bottoms', 'body_00', 'shoes']}};
  }
  const hair = lid.startsWith('tess') ? '#f0b080' : L.hair;
  const top = L.bodice && L.shirt ? L.bodice : L.shirt, bottom = L.skirt || L.pants || '#3d4a6b';
  const legs = L.skirt ? '#e9cdb5' : (L.pants || '#3d4a6b');
  return {tpl: 'tess', v: {height: H, recolor: {hair, clotha: top, clothb: bottom, body: legs, clothcandw: L.skirt ? '#efe6da' : '#cdbfae'}}};
}
const GOWN = {}; // wedding dresses from Matt's photos: Myley white satin A-line, Hannah beaded lace mermaid + long veil, bridesmaids sage green
function gownMat(kind) { if (GOWN[kind]) return GOWN[kind];
  if (kind === 'lace') { const t = canvasTex(128, 128, (c, w) => { c.fillStyle = '#efe6d6'; c.fillRect(0, 0, w, w); for (let i = 0; i < 260; i++) { const x = Math.random() * w, y = Math.random() * w; c.fillStyle = Math.random() < .5 ? '#fffaf0' : '#d9ccb6'; c.beginPath(); c.arc(x, y, .8 + Math.random() * 1.6, 0, 7); c.fill(); } c.strokeStyle = 'rgba(255,255,255,.7)'; for (let i = 0; i < 10; i++) { c.beginPath(); c.arc(Math.random() * w, Math.random() * w, 6 + Math.random() * 8, 0, 5); c.stroke(); } }, [6, 4]);
    return GOWN[kind] = new THREE.MeshStandardMaterial({map: t, roughness: .55, metalness: .05, side: THREE.DoubleSide}); }
  if (kind === 'satin') return GOWN[kind] = new THREE.MeshStandardMaterial({color: '#fbfaf6', roughness: .3, metalness: .05, side: THREE.DoubleSide});
  return GOWN[kind] = new THREE.MeshStandardMaterial({color: '#9db59a', roughness: .65, side: THREE.DoubleSide}); }
function addGown(view, kind, h) {
  const k = h / 1.65; const prof = kind === 'lace' ? [[.0, .40], [.06, .30], [.3, .19], [.55, .17], [.85, .175], [1.0, .14], [1.1, .135], [1.18, .13], [1.26, .125]]
    : kind === 'satin' ? [[0, .42], [.05, .41], [.4, .32], [.8, .2], [1.0, .145], [1.1, .135], [1.18, .13], [1.26, .125]]
    : [[0, .36], [.05, .355], [.45, .27], [.85, .18], [1.0, .145], [1.1, .135], [1.16, .128]];
  const pts = prof.map(([y, r]) => new THREE.Vector2(r * k, y * k));
  const gw = new THREE.Group(), pv = new THREE.Group(); pv.position.y = 1.15 * k; gw.add(pv); // gown rides on the body (bob, sway, tilt); pv swings the hem from the waist
  const sk = new THREE.Mesh(new THREE.LatheGeometry(pts, 36), gownMat(kind)); sk.position.y = -1.15 * k; sk.castShadow = true; sk.receiveShadow = true; pv.add(sk);
  const holder = view.glb && view.v.root.children[0]; if (holder) { const hs = holder.scale.x; gw.scale.setScalar(1 / hs); gw.position.y = -holder.position.y / hs; holder.add(gw); } else view.g.add(gw);
  view.gown = {gw, pv, sk, holder, prz: 0, ppx: 0, sz: 0, sx: 0};
  if (kind === 'lace') { // long sheer veil and a short train
    const vg = new THREE.PlaneGeometry(.3 * k, 1.55 * k, 6, 12); const a = vg.attributes.position; for (let i = 0; i < a.count; i++) { const y = a.getY(i) / k, x = a.getX(i) / k; a.setZ(i, -(.13 + (1 - (y + .775) / 1.55) * .25) * k - x * x * .8 * k); a.setX(i, x * (1 + (1 - (y + .775) / 1.55) * 1.4) * k); } vg.computeVertexNormals();
    const veil = new THREE.Mesh(vg, new THREE.MeshStandardMaterial({color: '#ffffff', transparent: true, opacity: .45, roughness: .8, side: THREE.DoubleSide, depthWrite: false})); veil.position.set(0, .8 * k, -.02); gw.add(veil);
    const tr = new THREE.Mesh(new THREE.CircleGeometry(.5 * k, 24, Math.PI, Math.PI), gownMat(kind)); tr.rotation.x = -Math.PI / 2; tr.position.set(0, .012, -.15 * k); tr.scale.set(.8, 1.3, 1); view.g.add(tr); }
}
// anime ink outline: an inverted-hull copy of each skinned mesh, pushed out along its normals and drawn back-faces only
const OUTMAT = {}; function outlineMat(w) { const k = w.toFixed(5); if (OUTMAT[k]) return OUTMAT[k]; const m = new THREE.MeshBasicMaterial({color: '#24161a', side: THREE.BackSide});
  m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed += normalize(normal) * ' + w.toFixed(5) + ';'); }; m.customProgramCacheKey = () => 'ol' + k; return OUTMAT[k] = m; }
function addOutline(v) { const holder = v.root.children[0]; const w = .0055 / (holder ? holder.scale.x : 1); const list = [];
  const skipM = m => !m || m.visible === false || m.transparent || /EYE|FACE|Brow|Lash|Mouth|Highlight|MATCAP/i.test(m.name || '');
  v.root.traverse(o => { if (!o.isSkinnedMesh || o.userData.outline) return; const ms = Array.isArray(o.material) ? o.material : [o.material]; if (ms.every(skipM)) return; list.push(o); });
  const NOM = OUTMAT.none || (OUTMAT.none = new THREE.MeshBasicMaterial({visible: false}));
  for (const o of list) { const ol = new THREE.SkinnedMesh(o.geometry, Array.isArray(o.material) ? o.material.map(m => skipM(m) ? NOM : outlineMat(w)) : outlineMat(w)); ol.userData.outline = true; ol.bind(o.skeleton, o.bindMatrix); ol.position.copy(o.position); ol.quaternion.copy(o.quaternion); ol.scale.copy(o.scale); ol.frustumCulled = false; ol.castShadow = false; ol.receiveShadow = false; ol.visible = o.visible; o.parent.add(ol); } }
function addElfEars(v, skin) { // pointed costume ears on the head bone
  const head = v.bones['mixamorigHead'] || v.bones['DEF-spine006']; if (!head) return;
  v.root.updateMatrixWorld(true); const s = 1 / head.getWorldScale(tmpV).x;
  const isM = !!v.bones['mixamorigHead'];
  const mat = new THREE.MeshToonMaterial({color: skin});
  for (const side of [-1, 1]) {
    const ear = new THREE.Group(); ear.scale.setScalar(s); head.add(ear);
    ear.position.set(side * .075 * s, (isM ? .085 : .09) * s, (isM ? -.005 : -.01) * s);
    const c = new THREE.Mesh(new THREE.ConeGeometry(.024, .115, 10), mat); c.scale.z = .45; c.userData.elfEar = 1; c.castShadow = true;
    c.rotation.z = -side * .95; c.rotation.x = -.3; c.position.set(side * .055, .04, -.01); ear.add(c);
  }
}
function makeCharView(e) {
  const g = grp(world); const lid = lookId(e);
  const L = Object.assign({}, e.look);
  const vf = variantFor(lid, L);
  let v, glb = false;
  if (TPL[vf.tpl]) { v = TPL[vf.tpl].spawn(vf.v); glb = true; }
  else { if (lid.startsWith('matt')) { L.shades = false; L.shoulder = false; } v = makeChar(THREE, L); v.root.scale.setScalar(vf.v.height / 1.66); }
  g.add(v.root);
  if (L.ears && glb) addElfEars(v, L.skin || '#f0c8a8');
  if (glb && !MOBILE) try { addOutline(v); } catch (err) { console.warn('outline', err); }
  const out = {g, v, lid, glb, ver: tplVer, last: new THREE.Vector3(), yaw: 0, sword: null, sponge: null}; if (L.gown) addGown(out, L.gown, vf.v.height);
  const sh = new THREE.Mesh(new THREE.CircleGeometry(.28, 24), new THREE.MeshBasicMaterial({color: '#000', transparent: true, opacity: .25, depthWrite: false})); sh.rotation.x = -Math.PI / 2; sh.position.y = .01; g.add(sh);
  return out;
}
function makeDogView(e) {
  const g = grp(world); g.scale.setScalar(1.15); const C = M('#7a4a2a', {roughness: .7}), D2 = M('#4a2c18'), TAN = M('#c89060');
  const body = grp(g, 0, 0, 0);
  mesh(new THREE.CapsuleGeometry(.2, .45, 6, 16), C, 0, .45, 0, body).rotation.z = Math.PI / 2;
  const legs = []; for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const l = grp(body, sx * .25, .38, sz * .12); mesh(new THREE.CapsuleGeometry(.055, .25, 4, 10), D2, 0, -.18, 0, l); legs.push(l); }
  const head = grp(body, .45, .6, 0); mesh(SPH(.17, 18, 14), C, 0, 0, 0, head).scale.set(1.1, .95, 1.15); mesh(SPH(.1, 14, 10), TAN, .14, -.05, 0, head).scale.set(1.1, .8, 1);
  mesh(SPH(.03, 8, 6), M('#120a06'), .25, -.02, 0, head);
  for (const s of [-1, 1]) { mesh(SPH(.022, 8, 6), M('#120a06', {roughness: .2}), .12, .06, s * .08, head); const ear = mesh(SPH(.06, 8, 6), D2, -.02, .14, s * .11, head); ear.scale.set(.6, 1, .4); }
  const tail = grp(body, -.45, .55, 0); mesh(new THREE.CapsuleGeometry(.03, .18, 4, 8), C, -.08, .06, 0, tail).rotation.z = 1;
  const sh = new THREE.Mesh(new THREE.CircleGeometry(.4, 24), new THREE.MeshBasicMaterial({color: '#000', transparent: true, opacity: .25, depthWrite: false})); sh.rotation.x = -Math.PI / 2; sh.position.y = .01; sh.scale.set(1.5, 1, 1); g.add(sh);
  return {g, dog: {body, legs, head, tail}, last: new THREE.Vector3(), yaw: 0};
}
const DIRYAW = {down: 0, up: Math.PI, left: -Math.PI / 2, right: Math.PI / 2};
function updChar(e, view, dt, t) {
  const p = onFloor(e); const moved = p.distanceTo(view.last) / Math.max(dt, 1e-3); view.last.copy(p);
  view.g.position.copy(p);
  let target = DIRYAW[e.dir] ?? 0;
  let d = target - view.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; view.yaw += d * Math.min(1, dt * 12);
  if (view.dog) { view.g.rotation.y = view.yaw - Math.PI / 2; const w = moved > .2 ? 1 : 0; view.dog.legs.forEach((l, i) => l.rotation.z = w * Math.sin(t * 12 + (i % 2) * Math.PI) * .5); view.dog.tail.rotation.x = Math.sin(t * 14) * .5; view.dog.head.rotation.z = Math.sin(t * 1.3) * .08; return; }
  view.g.rotation.y = view.yaw;
  const sit = !!e.sit; view.v.setPose(sit ? 'sit' : e.dance && view.glb ? 'kpop' : 'stand');
  if (sit) view.g.position.y = 0;
  view.v.update(t, dt, sit ? 0 : (moved > .25 ? 1 : 0));
  // props in hand
  const hand = view.glb ? (view.v.bones['mixamorigRightHand'] || view.v.bones['DEF-handR']) : (view.v.rig && view.v.rig.arms[1].wrist);
  if (hand && e.item === 'sword' && !view.sword) { view.sword = new THREE.Group(); const s = 1 / hand.getWorldScale(tmpV).x; view.sword.scale.setScalar(s); hand.add(view.sword); mesh(RB(.04, .9, .015, .005), M('#d8d8e0', {metalness: .9, roughness: .2}), 0, .5, 0, view.sword); mesh(RB(.2, .03, .04, .01), M('#7a5a2a'), 0, .05, 0, view.sword); }
  if (view.sword) view.sword.visible = e.item === 'sword';
  if (hand && e.item === 'sponge' && !view.sponge) { view.sponge = new THREE.Group(); view.sponge.scale.setScalar(1 / hand.getWorldScale(tmpV).x); hand.add(view.sponge); mesh(RB(.12, .07, .08, .02), M('#f5d33a', {roughness: 1}), 0, .08, .03, view.sponge); }
  if (view.sponge) view.sponge.visible = e.item === 'sponge';
  if (view.gown) { const G_ = view.gown, h = G_.holder, d = Math.max(dt, 1e-3); // skirt follows the hips with a little lag, and flares on the beat when dancing
    const rz = h ? h.rotation.z : 0, px = h ? h.position.x : 0; const drz = (rz - G_.prz) / d, dpx = (px - G_.ppx) / d; G_.prz = rz; G_.ppx = px;
    const k1 = Math.min(1, dt * 6); G_.sz += (-drz * .35 - dpx * 1.2 - G_.sz) * k1; G_.sx += ((moved > .25 ? -.06 : 0) - G_.sx) * k1;
    G_.pv.rotation.z = Math.max(-.25, Math.min(.25, G_.sz)); G_.pv.rotation.x = G_.sx;
    const dance = e.dance && !sit && moved <= .25, bt = t * 2.2, f = dance ? Math.abs(Math.sin(bt * Math.PI)) : 0;
    G_.sk.scale.set(1 + f * .09, 1, .82 * (1 + f * .09)); G_.sk.rotation.y = dance ? Math.sin(bt * Math.PI / 2) * .35 : G_.sk.rotation.y * .9; }
}

/* ---------- particles ---------- */
const FX = (() => {
  const N = 260; const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), size = new Float32Array(N);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const tex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.3, 'rgba(255,255,255,.6)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const mat = new THREE.PointsMaterial({size: .12, map: tex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending});
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; scene.add(pts);
  let P = [];
  const spawn = {
    dust: () => ({x: Math.random() * 24, y: .3 + Math.random() * 2.2, z: Math.random() * 14.4, vx: (Math.random() - .5) * .05, vy: .02 + Math.random() * .04, vz: 0, l: 4 + Math.random() * 4, c: [.9, .85, .7], a: .25}),
    fireflies: () => ({x: Math.random() * 24, y: .3 + Math.random() * 1.2, z: 6 + Math.random() * 8, vx: 0, vy: 0, vz: 0, l: 5 + Math.random() * 5, c: [.8, 1, .4], a: 1, ff: Math.random() * 6}),
    embers: () => { const f = G.scene.emberAt || {x: 240, y: 150}; return {x: f.x * K + (Math.random() - .5) * .8, y: .6, z: f.y * K + .3 + (Math.random() - .5) * .3, vx: (Math.random() - .5) * .2, vy: .6 + Math.random() * .6, vz: 0, l: 1.2 + Math.random(), c: [1, .55, .2], a: 1}; },
    snow: () => ({x: Math.random() * 30 - 3, y: 6, z: Math.random() * 18, vx: -.1, vy: -.6 - Math.random() * .4, vz: 0, l: 12, c: [1, 1, 1], a: .9}),
    leaves: () => ({x: Math.random() * 28 - 2, y: 5 + Math.random() * 2, z: Math.random() * 16, vx: .4 + Math.random() * .4, vy: -.5 - Math.random() * .4, vz: .1, l: 14, c: [[.75, .38, .16], [.88, .6, .23], [.54, .23, .1], [.85, .69, .29]][Math.random() * 4 | 0], a: 1, leaf: Math.random() * 6}),
  };
  const counts = {dust: 50, fireflies: 40, embers: 30, snow: 120, leaves: 40};
  return {
    reset() { P = []; },
    update(dt, t) {
      const types = (G.scene && G.scene.particles) || [];
      for (const ty of types) { const sp = spawn[ty]; if (!sp) continue; let have = 0; for (const p of P) if (p.t === ty) have++; for (let i = 0; i < 3 && have < counts[ty]; i++, have++) { const p = sp(); p.t = ty; p.l0 = p.l; P.push(p); } }
      for (const p of P) { if (p.t === 'fireflies') { p.vx += (Math.random() - .5) * dt * 1.2; p.vy += (Math.random() - .5) * dt * .6; p.vz += (Math.random() - .5) * dt * 1.2; p.vx *= .98; p.vy *= .98; p.vz *= .98; }
        if (p.t === 'leaves') { p.x += Math.sin(t * 2 + p.leaf) * dt * .4; }
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.l -= dt; }
      P = P.filter(p => p.l > 0 && p.y > -.1 && types.includes(p.t));
      for (let i = 0; i < N; i++) { const p = P[i]; if (!p) { pos[i * 3 + 1] = -99; continue; } pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
        let a = p.a * Math.min(1, p.l, (p.l0 - p.l) * 2); if (p.t === 'fireflies') a *= .5 + .5 * Math.sin(t * 3 + p.ff);
        col[i * 3] = p.c[0] * a; col[i * 3 + 1] = p.c[1] * a; col[i * 3 + 2] = p.c[2] * a; }
      geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
      const types0 = types[0]; mat.size = types.includes('leaves') ? .1 : types.includes('snow') ? .07 : .12;
    }
  };
})();

/* ---------- per-scene dressing ---------- */
const DRESS = {
  fire(w, th) { // lake beyond the porch, distant pines, string lights over the deck
    for (let i = 0; i < 30; i++) { const x = -20 + i * 2.2 + hash(i, 1) * 1.5, z = -6 - hash(i, 2) * 6; const g = grp(w, x, 0, z); tree({tree: 'pine', ts: 1.4 + hash(i, 3) * 1.2, tx: 1}, g); }
    const bulbs = []; for (let i = 0; i <= 28; i++) { const t = i / 28, x = 2 + t * 20, y = 2.9 - Math.sin(t * Math.PI) * .6; bulbs.push(mesh(SPH(.05, 8, 6), EM('#ffd890', 2.2), x, y, 3.4, w)); }
    w.userData.moon = true;
  },
  wedding(w) { for (let r = 0; r < 3; r++) for (let i = 0; i <= 40; i++) { const x = i * .6, y = 3.1 - Math.sin(i / 40 * Math.PI) * .5 + r * .05; mesh(SPH(.045, 8, 6), EM('#fff4c8', 1.6), x, y, 1.2 + r * 1.3 + Math.sin(i / 3 + r) * .3, w); } },
  faire(w) { for (let i = 0; i < 40; i++) { const x = i * .6 + .2, z = .4; const fl = mesh(new THREE.ConeGeometry(.12, .25, 3), M(['#c0392b', '#f1c40f', '#2e6fb0', '#7a2e5a'][i % 4], {side: THREE.DoubleSide, roughness: 1}), x, 3.0 - Math.sin(i / 39 * Math.PI) * .4, z, w); fl.rotation.x = Math.PI; }
    for (let i = 0; i < 18; i++) { const g = grp(w, -6 + i * 2.2, 0, -5 - hash(i, 9) * 4); tree({tree: i % 3 ? 'oak' : 'pine', ts: 1.3, tx: 'fall'}, g); } },
  lake(w) { for (const x of [5.4, 9.4, 14.6, 18.6]) ph('fancy_picture_frame_01', w, 'w', .7, x, 1.35, 2 * TILE + .06); ph('potted_plant_04', w, 'h', 1.2, 1.3, 0, 2.3); ph('potted_plant_04', w, 'h', 1.2, 22.7, 0, 2.3); ph('ArmChair_01', w, 'w', .9, 9.2, 0, 4.4, .5); },
  bar(w) { for (let i = 0; i < 7; i++) ph('bar_chair_round_01', w, 'h', .8, .9 + i * 1.05, 0, 4.15, 0); },
  condo(w) { ph('potted_plant_04', w, 'h', 1.1, 22.6, 0, 3.0); ph('coffee_table_round_01', w, 'w', .8, 16.6, 0, 9.6); },
  xmas(w) { ph('coffee_table_round_01', w, 'w', .8, 5.6, 0, 7.2); },
  house(w) { ph('potted_plant_04', w, 'h', 1.1, 1.4, 0, 11.5); ph('potted_plant_04', w, 'h', 1.1, 22.6, 0, 11.5); },
};

/* ---------- painted panoramas (CC0 Poly Haven photos, stylized) ---------- */
const BGMAP = {fire: 'lake_night', faire: 'faire_day', wedding: () => G.f.dusk || G.f.jacket ? 'wedding_dusk' : 'wedding_day'};
const BGTEX = {};
const bgKey = () => { const v = BGMAP[G.sceneName]; return typeof v === 'function' ? v() : v; };
// strip = painted panorama slice on a sphere band; yaw = direction it faces (0 = south/+z, PI = north/-z)
const BGDEF = {
  lake_night: {span: .42 * Math.PI * 2, top: .35 * Math.PI, bot: -.06 * Math.PI, yaw: 0, zen: '#181f4c', fog: '#7a4f86', fogN: 30, fogF: 420},
  faire_day: {span: .42 * Math.PI * 2, top: .122 * Math.PI, bot: -.022 * Math.PI, yaw: Math.PI, zen: '#2879e5', fog: '#b9a868', fogN: 30, fogF: 130},
  wedding_day: {span: .42 * Math.PI * 2, top: .22 * Math.PI, bot: -.06 * Math.PI, yaw: Math.PI, zen: '#468ce1', fog: '#6f8a62', fogN: 30, fogF: 130},
  wedding_dusk: {span: .42 * Math.PI * 2, top: .22 * Math.PI, bot: -.06 * Math.PI, yaw: Math.PI, zen: '#28326f', fog: '#3e3350', fogN: 28, fogF: 120},
};
const WINDOWVIEW = {xmas: 'xmas_window', house: 'dinner_window', lake: 'wedding_day'};
function bgTex(key) { if (!window.__BG || !window.__BG[key]) return null; if (!BGTEX[key]) { const t = new THREE.TextureLoader().load(window.__BG[key]); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (key.endsWith('_env')) t.mapping = THREE.EquirectangularReflectionMapping; BGTEX[key] = t; } return BGTEX[key]; }
const backdrop = new THREE.Group(); scene.add(backdrop); let backdropKey = '';
function setBackdrop(key) {
  if (key === backdropKey) return; backdropKey = key; backdrop.clear(); if (!key) return;
  const d = BGDEF[key], tex = bgTex(key); if (!d || !tex) return;
  const cols = 64, rows = 24, Rr = 150, pos = [], uv = [], idx = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) { const u = i / cols, v = j / rows; const ph = (.5 - u) * d.span, th = d.top + (d.bot - d.top) * v;
    pos.push(Rr * Math.cos(th) * Math.sin(ph + d.yaw), Rr * Math.sin(th), Rr * Math.cos(th) * Math.cos(ph + d.yaw)); uv.push(u, 1 - v); }
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = j * (cols + 1) + i, b = a + 1, c = a + cols + 1, e = c + 1; idx.push(a, c, b, b, c, e); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({map: tex, side: THREE.DoubleSide, fog: false, depthWrite: false, toneMapped: false}));
  m.renderOrder = -10; m.frustumCulled = false; backdrop.add(m);
}
/* ---------- frame ---------- */
const tmpV = new THREE.Vector3();
let camPos = new THREE.Vector3(12, 8, 18), camLook = new THREE.Vector3(12, 0, 8);
function project(x, y, h) { tmpV.set(x * K, h, y * K).project(cam); return [(tmpV.x * .5 + .5) * 1920, (-tmpV.y * .5 + .5) * 1152, tmpV.z]; }

function sceneLook() {
  const L = G.scene.light || {}; const th = G.scene.theme || {};
  const amb = parseCol(L.ambient || '#ffffff').c; const bright = lum(amb); // 0..1
  const outdoor = world.userData.outdoor;
  hemi.color.copy(amb).lerp(new THREE.Color('#ffffff'), .25); hemi.groundColor.set(outdoor ? (th.grass || '#304030') : (th.floor || '#3a2a22'));
  hemi.intensity = outdoor ? .7 + bright * 1.2 : 1.6 + bright * 1.0;
  sun.color.copy(bright > .6 ? new THREE.Color('#fff2dc') : new THREE.Color('#8fa8ff'));
  sun.intensity = outdoor ? (bright > .6 ? 2.6 : .7) : (bright > .6 ? 1.3 : .6);
  const bgc = outdoor ? (bright > .6 ? new THREE.Color('#9fd0ff') : new THREE.Color('#0a1030')) : new THREE.Color('#0d0912');
  if (G.sceneName === 'wedding' && G.f.dusk) bgc.set(G.f.jacket ? '#2a2550' : '#d08a7a');
  const bk = bgKey(); setBackdrop(bk || ''); const env = bk && bgTex(bk + '_env');
  if (bk && BGDEF[bk]) { const d = BGDEF[bk]; scene.background = new THREE.Color(d.zen); scene.fog = new THREE.Fog(new THREE.Color(d.fog), d.fogN, d.fogF);
    const wm = world.userData.water; if (wm && env && wm.material.envMap !== env) { wm.material.envMap = env; wm.material.envMapIntensity = 1.5; wm.material.color.set('#1a2040'); wm.material.roughness = .12; wm.material.metalness = .6; wm.material.needsUpdate = true; } }
  else { scene.background = bgc; scene.backgroundIntensity = 1; scene.fog = new THREE.Fog(bgc, 22, outdoor ? 60 : 40); }
  bloom.strength = bright > .6 ? .18 : .45;
  R.toneMappingExposure = bright > .6 ? 1.0 : 1.1;
}

function updLights(t) {
  const L = G.scene.light || {}; const ls = (L.lights ? L.lights() : []);
  const extra = [];
  for (const [e, g] of propCache) if (g.userData.light && !e.hidden && g.visible) { const l = g.userData.light; extra.push({x3: g.position.x, y3: l.y, z3: g.position.z + (l.z || 0), c: l.c, i: l.i, d: l.d, flicker: l.flicker, shadow: l.shadow}); }
  const list = extra.sort((a, b) => (b.shadow ? 1 : 0) - (a.shadow ? 1 : 0) || b.i - a.i);
  // 2D scene lights that aren't already represented by a prop: use the biggest few
  const big = ls.filter(l => l.r >= 60 && l.glow !== false).slice(0, 3);
  for (const l of big) { const {c, a} = parseCol(l.c); if (list.some(o => Math.hypot(o.x3 - l.x * K, o.z3 - l.y * K) < 1.5)) continue; list.push({x3: l.x * K, y3: 1.8, z3: l.y * K + .4, col: c, i: a * 7, d: l.r * K * 1.4, flicker: l.flicker}); }
  for (let i = 0; i < PL.length; i++) { const p = PL[i], l = list[i];
    if (!l) { p.intensity = 0; continue; }
    p.position.set(l.x3, l.y3, l.z3); if (l.col) p.color.copy(l.col); else p.color.set(l.c);
    const fl = l.flicker ? 1 + Math.sin(t * 9 * l.flicker + i) * .07 + Math.sin(t * 23.7 + i * 3) * .05 : 1;
    p.intensity = l.i * fl; p.distance = l.d; p.castShadow = !MOBILE && !!l.shadow && i === 0; }
  // windows glow at night as soft lights
}

function updCamera(dt) {
  const p = G.player; const tx = (G.camTarget ? G.camTarget.x : p.x) * K, tz = (G.camTarget ? G.camTarget.y : p.y) * K;
  const dlg = typeof D !== 'undefined' && D.open; const cxw = Math.max(5, Math.min(24 - 5, tx)), czw = Math.max(3, Math.min(dlg ? 13.2 : 11.1, tz + (dlg ? 1.1 : 0)));
  const want = new THREE.Vector3(cxw, 6.4, czw + 6.2), look = new THREE.Vector3(cxw, .7, czw - .3);
  let kk = 4, fov = 36;
  if (world && !world.userData.outdoor) { want.set(cxw, 4.5, czw + 6.4); look.set(cxw, .95, czw - 2.4); fov = 42; } // indoors: lower, more cinematic three-quarter view
  const bdk = bgKey(), bdd = bdk && BGDEF[bdk];
  if (bdd && bdd.yaw === Math.PI && G.sceneName !== 'fire') { // outdoor scenes with a painted backdrop to the north: lower, more cinematic angle
    const since = G.t - (world.userData.t0 ?? (world.userData.t0 = G.t));
    const oz = Math.max(3, Math.min(14, tz + (dlg ? .8 : 0))); want.set(cxw, 5.2, oz + 10); look.set(cxw, 2.0, oz - 10); fov = 50;
    if (since < 5) { want.set(12, 2.0, 15.2); look.set(12, 3.6, 0); kk = 8; fov = 58; } }
  if (G.sceneName === 'fire') { const since = G.t - (world.userData.t0 ?? (world.userData.t0 = G.t));
    if (G.f.sat && dlg) { want.set(10.85, 1.25, 7.0); look.set(10.85, 1.05, 14); kk = 1.6; fov = 50; }           // over the fire, onto Matt & Tess with the lake behind them
    else if (!G.f.sat && since < 5) { want.set(12, 3.6, 2.4); look.set(12, 5.5, 26); kk = 8; fov = 58; } }    // establishing shot over the party to the lake
  if (G.f.kpopShow) { const k = G.f.kpopShow; want.set(k.x * K, 1.7, k.y * K + 4.6); look.set(k.x * K, 1.0, k.y * K - 1); kk = 3; fov = 42; }
  let snap = false;
  if (window.__cine) { const c = window.__cine, el = performance.now() / 1000 - c.t0; let i = 0, s0 = 0; while (i < c.shots.length - 1 && el > s0 + c.shots[i].d) { s0 += c.shots[i].d; i++; }
    const sh = c.shots[i], u = Math.min(1, (el - s0) / sh.d), e = u * u * (3 - 2 * u), L3 = (a, b) => [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, a[2] + (b[2] - a[2]) * e];
    want.set(...L3(sh.a, sh.b)); look.set(...L3(sh.la, sh.lb)); fov = sh.fov || 40; snap = c.shot !== i; c.shot = i; }
  if (window.__camOverride) { const o = window.__camOverride; want.set(...o.pos); look.set(...o.look); kk = 50; fov = o.fov || 30; }
  const k = snap ? 1 : window.__cine ? Math.min(1, dt * 30) : Math.min(1, dt * kk); camPos.lerp(want, k); camLook.lerp(look, k);
  if (snap) cam.fov = fov;
  if (Math.abs(cam.fov - fov) > .05) { cam.fov += (fov - cam.fov) * k; cam.updateProjectionMatrix(); }
  cam.position.copy(camPos); cam.lookAt(camLook); backdrop.position.copy(camPos);
  sun.position.set(camLook.x - 8, 14, camLook.z - 6); sun.target.position.copy(camLook);
}

function overlay() {
  const mc = cvs.getContext('2d'); mc.setTransform(1, 0, 0, 1, 0, 0); mc.clearRect(0, 0, 1920, 1152);
  // talk indicator
  if (G.mode === 'walk' && !G.lock && !D.open) { const e = nearTalk(); if (e) { const h = e.kind === 'person' ? 2.25 : 1.3; const [sx, sy] = project(e.x, e.y, h); const b = Math.sin(G.t * 6) * 6;
      mc.fillStyle = '#fff'; mc.beginPath(); mc.roundRect(sx - 18, sy - 44 + b, 36, 40, 8); mc.fill(); mc.fillStyle = '#7b3fa3'; mc.fillRect(sx - 4, sy - 37 + b, 8, 17); mc.fillRect(sx - 4, sy - 16 + b, 8, 7); } }
  // speech bubbles
  for (const bub of G.bubbles) { const e = bub.e; const h = (e.sit ? 1.6 : 2.2) * (e === G.player || (e.id || '').startsWith('matt') ? 1.1 : 1); const [sx, sy] = project(e.x, e.y, h);
    mc.font = '26px "Trebuchet MS",Verdana'; const w = Math.min(520, mc.measureText(bub.text).width + 30); const x = Math.max(8, Math.min(1920 - w - 8, sx - w / 2)), y = sy - 70;
    mc.globalAlpha = Math.min(1, bub.life * 3); mc.fillStyle = bub.small ? 'rgba(255,230,245,.96)' : 'rgba(255,255,255,.96)'; mc.beginPath(); mc.roundRect(x, y, w, 46, 14); mc.fill();
    mc.beginPath(); mc.moveTo(sx - 10, y + 45); mc.lineTo(sx + 10, y + 45); mc.lineTo(sx, y + 60); mc.fill(); mc.fillStyle = '#222'; mc.fillText(bub.text, x + 15, y + 32, w - 24); mc.globalAlpha = 1; }
  if (G.sceneName === 'fire' && G.f.clock) { mc.fillStyle = 'rgba(0,0,0,.6)'; mc.beginPath(); mc.roundRect(1580, 1000, 300, 100, 16); mc.fill(); mc.fillStyle = '#ff6'; mc.font = 'bold 64px monospace'; mc.fillText(G.f.clock, 1620, 1075); }
  if (G.flash > 0) { mc.fillStyle = `rgba(255,255,255,${G.flash * .6})`; mc.fillRect(0, 0, 1920, 1152); }
  mc.drawImage(VIG, 0, 0, 1920, 1152);
  if (window.__cine) { const c = window.__cine, now = performance.now() / 1000, inn = Math.min(1, (now - c.t0) / .5), out = c.out ? Math.max(0, 1 - (now - c.out) / .35) : 1, bh = 150 * inn * out;
    mc.fillStyle = '#000'; mc.fillRect(0, 0, 1920, bh); mc.fillRect(0, 1152 - bh, 1920, bh); }
}

/* ---------- bathroom-cleaning minigame in 3D (2D mini coords: 480x288, 1/60 m per px) ---------- */
const KC = 1 / 60;
let CW = null; // {g, view, proxy, stains:[], sparks:[]}
function canvasTex(w, h, fn, rep) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); } return t; }
function buildClean() {
  const g = new THREE.Group(); scene.add(g);
  // floor: small hex-ish penny tile look -> classic white/grey checker with grout and subtle sheen
  const floorT = canvasTex(256, 256, (c, w) => { c.fillStyle = '#9aa3a8'; c.fillRect(0, 0, w, w); const n = 4, s = w / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const v = (x + y) % 2 ? 232 : 206; const gr = c.createLinearGradient(x * s, y * s, x * s + s, y * s + s); gr.addColorStop(0, `rgb(${v + 8},${v + 10},${v + 12})`); gr.addColorStop(1, `rgb(${v - 10},${v - 6},${v - 4})`); c.fillStyle = gr; c.fillRect(x * s + 2, y * s + 2, s - 4, s - 4); } }, [16, 10]);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 5.4), new THREE.MeshStandardMaterial({map: floorT, roughness: .28, metalness: .05})); floor.rotation.x = -Math.PI / 2; floor.position.set(4, 0, 2.75); floor.receiveShadow = true; g.add(floor);
  // walls: subway tile wainscot + soft sage paint above, back wall and both sides
  const subT = rep => canvasTex(256, 128, (c, w, h) => { c.fillStyle = '#c9d2d6'; c.fillRect(0, 0, w, h); for (let r = 0; r < 4; r++) for (let k = -1; k < 4; k++) { const x = k * 64 + (r % 2) * 32, y = r * 32; const gr = c.createLinearGradient(0, y, 0, y + 32); gr.addColorStop(0, '#fbfdfd'); gr.addColorStop(1, '#e4ecef'); c.fillStyle = gr; c.fillRect(x + 2, y + 2, 60, 28); } }, rep);
  const paint = M('#a9bfae', {roughness: .9}), trim = M('#f3f1ec', {roughness: .5});
  const wall = (w, x, z, ry) => { const p = grp(g, x, 0, z); p.rotation.y = ry;
    const tile = new THREE.Mesh(new THREE.PlaneGeometry(w, 1.25), new THREE.MeshStandardMaterial({map: subT([w * 2.2, 5]), roughness: .22})); tile.position.y = .625; tile.receiveShadow = true; p.add(tile);
    mesh(new THREE.PlaneGeometry(w, 1.6), paint, 0, 2.05, 0, p).castShadow = false; mesh(RB(w, .07, .05, .01), trim, 0, 1.27, .02, p); mesh(RB(w, .12, .04, .01), M('#8d989e'), 0, .06, .02, p); return p; };
  wall(8.4, 4, .62, 0); wall(5, -.2, 3.1, Math.PI / 2); wall(5, 8.2, 3.1, -Math.PI / 2);
  const white = M('#f6f8f9', {roughness: .18}), chrome = M('#e8eef2', {metalness: 1, roughness: .12}), wood = M('#8a5a3a', {roughness: .6});
  // clawfoot tub (left)
  const tub = grp(g, 1.5, 0, 1.15);
  const tb = mesh(new THREE.CapsuleGeometry(.36, 1.3, 8, 24), white, 0, .48, 0, tub); tb.rotation.z = Math.PI / 2; tb.scale.set(1, 1, 1.15);
  const water = mesh(new THREE.CapsuleGeometry(.31, 1.25, 6, 20), M('#9fd3ea', {roughness: .05, metalness: .2, transparent: true, opacity: .85}), 0, .55, 0, tub); water.rotation.z = Math.PI / 2; water.scale.set(1, .25, 1.05);
  mesh(RB(1.9, .05, .78, .02), white, 0, .66, 0, tub).visible = false;
  for (const sx of [-.6, .6]) for (const sz of [-.25, .25]) mesh(SPH(.06, 10, 8), M('#c7a24a', {metalness: .9, roughness: .3}), sx, .08, sz, tub);
  mesh(CYL(.02, .02, .45, 10), chrome, -.82, .95, -.2, tub); const sp = mesh(CYL(.02, .02, .18, 10), chrome, -.74, 1.16, -.2, tub); sp.rotation.z = Math.PI / 2;
  // shower curtain rail + curtain
  mesh(CYL(.015, .015, 2.1, 8), chrome, 0, 2.2, .42, tub).rotation.z = Math.PI / 2;
  const curT = canvasTex(256, 64, (c, w, h) => { for (let x = 0; x < w; x++) { const v = 200 + 40 * Math.sin(x / 6); c.fillStyle = `rgb(${v * .55},${v * .78},${v * .86})`; c.fillRect(x, 0, 1, h); } });
  const cur = mesh(new THREE.PlaneGeometry(.55, 1.5, 12, 1), new THREE.MeshStandardMaterial({map: curT, roughness: .8, side: THREE.DoubleSide}), -.85, 1.45, .42, tub);
  { const a = cur.geometry.attributes.position; for (let i = 0; i < a.count; i++) a.setZ(i, Math.sin(a.getX(i) * 40) * .04); a.needsUpdate = true; cur.geometry.computeVertexNormals(); }
  // vanity + sink + mirror (center)
  const van = grp(g, 4, 0, .95);
  mesh(RB(1.1, .8, .55, .03), wood, 0, .4, 0, van); mesh(RB(1.18, .06, .6, .02), M('#e9e4dc', {roughness: .25}), 0, .83, 0, van);
  for (const s of [-1, 1]) { mesh(RB(.5, .62, .02, .01), M('#7a4c30', {roughness: .55}), s * .27, .4, .28, van); mesh(SPH(.022, 8, 6), chrome, s * .07, .45, .3, van); }
  const bowl = mesh(CYL(.2, .15, .1, 24), white, 0, .9, .02, van); mesh(CYL(.015, .015, .22, 8), chrome, 0, .98, -.17, van); const sp2 = mesh(CYL(.013, .013, .12, 8), chrome, 0, 1.08, -.12, van); sp2.rotation.x = Math.PI / 2;
  const mir = mesh(RB(.8, 1.0, .03, .01), M('#cfe6f2', {metalness: .9, roughness: .06, envMapIntensity: 1}), 0, 1.75, -.27, van); mesh(RB(.88, 1.08, .02, .02), M('#c7a24a', {metalness: .8, roughness: .3}), 0, 1.75, -.29, van);
  for (const s of [-1, 1]) { mesh(SPH(.07, 14, 10), EM('#ffe6b0', 1.6), s * .55, 2.05, -.2, van); mesh(CYL(.015, .015, .14, 6), chrome, s * .55, 2.05, -.25, van).rotation.x = Math.PI / 2; }
  // little props: soap, toothbrush cup, plant
  mesh(RB(.1, .05, .06, .02), M('#f2a7b8'), .38, .88, .05, van); mesh(CYL(.04, .035, .1, 12), M('#88c0c8', {roughness: .3}), -.4, .91, -.05, van);
  const plant = grp(g, 7.6, 0, 1.1); mesh(CYL(.16, .12, .32, 16), M('#e7dccb'), 0, .16, 0, plant); for (let i = 0; i < 9; i++) { const l = mesh(new THREE.ConeGeometry(.06, .7, 6), M('#3f7a4a', {roughness: .8}), 0, .55, 0, plant); l.rotation.set(Math.sin(i * 2.4) * .5, i * .7, Math.cos(i * 2.4) * .5); }
  // toilet (right)
  const toi = grp(g, 6.2, 0, 1.0);
  mesh(RB(.5, .55, .2, .05), white, 0, .95, -.2, toi); mesh(RB(.54, .06, .24, .02), white, 0, 1.24, -.2, toi); mesh(RB(.08, .03, .03, .01), chrome, .18, 1.12, -.08, toi);
  const bw = mesh(CYL(.21, .16, .4, 24), white, 0, .2, .12, toi); bw.scale.z = 1.25; const seat = mesh(new THREE.TorusGeometry(.19, .035, 10, 24), white, 0, .42, .14, toi); seat.rotation.x = Math.PI / 2; seat.scale.y = 1.25;
  // towel ring + towel on side wall, bath mat, framed print
  const tw = grp(g, 2.9, 0, .7); mesh(new THREE.TorusGeometry(.12, .012, 8, 20), chrome, 0, 1.45, 0, tw); mesh(RB(.32, .62, .05, .02), M('#e8b9a6', {roughness: 1}), 0, 1.13, .02, tw);
  mesh(RB(1.1, .015, .6, .01), M('#6f9fb0', {roughness: 1}), 1.5, .008, 1.95, g);
  const pr = grp(g, 5.3, 1.85, .64); mesh(RB(.5, .62, .03, .01), M('#3a2a20'), 0, 0, 0, pr); mesh(new THREE.PlaneGeometry(.42, .54), M('#e9c98a', {roughness: 1}), 0, 0, .02, pr);
  // ceiling light
  const L = new THREE.PointLight('#fff3df', 9, 12, 1.6); L.position.set(4, 3.2, 2.8); L.castShadow = !MOBILE; L.shadow.mapSize.set(1024, 1024); L.shadow.bias = -.002; g.add(L);
  const L2 = new THREE.PointLight('#ffe2b0', 2.5, 4, 2); L2.position.set(4, 2.1, 1.1); g.add(L2);
  // stains: soft blotch textures on the floor
  const blot = k => canvasTex(128, 128, (c, w) => { const col = k < .5 ? [122, 106, 58] : [91, 122, 58]; for (let i = 0; i < 9; i++) { const x = 64 + (Math.random() - .5) * 50, y = 64 + (Math.random() - .5) * 50, r = 18 + Math.random() * 26; const gr = c.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(${col},.85)`); gr.addColorStop(1, `rgba(${col},0)`); c.fillStyle = gr; c.fillRect(0, 0, w, w); } });
  const BL = [blot(.2), blot(.8)];
  const stains = G.mini.spots.map(s => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({map: BL[s.k < .5 ? 0 : 1], transparent: true, depthWrite: false, roughness: .9, polygonOffset: true, polygonOffsetFactor: -2}));
    m.rotation.x = -Math.PI / 2; m.rotation.z = s.k * 6; m.position.set(s.x * KC, .006, s.y * KC); m.scale.setScalar(s.r * KC * 3.2); m.receiveShadow = true; g.add(m); return m; });
  // sparkle pool
  const sparkM = new THREE.MeshBasicMaterial({color: '#ffffff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false});
  const sparks = []; for (let i = 0; i < 60; i++) { const m = new THREE.Mesh(new THREE.OctahedronGeometry(.035), sparkM.clone()); m.visible = false; g.add(m); sparks.push(m); }
  const proxy = {kind: 'person', look: LOOKS.matt, id: 'matt', x: 0, y: 0, dir: 'up', item: 'sponge'};
  const view = makeCharView(proxy); g.add(view.g);
  return {g, view, proxy, stains, sparks, t0: G.t};
}
function endClean() { if (!CW) return; scene.remove(CW.g); CW = null; if (world) world.visible = true; backdrop.visible = true; }
function frameClean(dt) {
  const m = G.mini; if (!CW) { CW = buildClean(); camPos.set(4, 6.5, 10); camLook.set(4, 0, 2.6); }
  if (world) world.visible = false; backdrop.visible = false;
  R.domElement.style.display = 'block'; cvs.style.background = 'transparent';
  const t = G.t, p = m.p, px = CW.proxy;
  px.x = p.x / 3; px.y = p.y / 3; px.dir = p.dir;
  updChar(px, CW.view, dt, t);
  m.spots.forEach((s, i) => { const o = CW.stains[i]; o.visible = s.hp > 0; o.material.opacity = Math.max(.2, s.hp); });
  CW.sparks.forEach((o, i) => { const q = G.parts[(i / 5) | 0]; if (!q) { o.visible = false; return; } const a = (i % 5) * 1.26 + q.l * 2, r = (1 - q.l) * .45; o.visible = true; o.position.set(q.x * KC + Math.cos(a) * r, .15 + (1 - q.l) * .6, q.y * KC + Math.sin(a) * r); o.rotation.y = t * 5; o.material.opacity = q.l; });
  // lighting: bright, clean bathroom
  scene.background = new THREE.Color('#1a1d22'); scene.fog = null;
  hemi.color.set('#ffffff'); hemi.groundColor.set('#b8c4c8'); hemi.intensity = 1.5; sun.color.set('#fff4e6'); sun.intensity = 1.1; for (const l of PL) l.intensity = 0;
  bloom.strength = m.done ? .5 + Math.min(.6, m.sparkle) : .2; R.toneMappingExposure = 1.05;
  // camera: three-quarter view of the room, drifting gently toward Matt
  const want = new THREE.Vector3(4 + (p.x * KC - 4) * .25, 5.0, 8.4), look = new THREE.Vector3(4 + (p.x * KC - 4) * .3, .2, 2.7);
  if (m.done) { want.set(p.x * KC, 2.2, p.y * KC + 3.2); look.set(p.x * KC, 1.2, p.y * KC - .4); }
  const k = Math.min(1, dt * (m.done ? 2 : 3)); camPos.lerp(want, k); camLook.lerp(look, k);
  const fov = m.done ? 40 : 42; if (Math.abs(cam.fov - fov) > .05) { cam.fov += (fov - cam.fov) * k; cam.updateProjectionMatrix(); }
  cam.position.copy(camPos); cam.lookAt(camLook);
  sun.position.set(6, 9, 7); sun.target.position.set(4, 0, 2.6); sun.target.updateMatrixWorld();
  comp.render();
  // HUD
  const mc = cvs.getContext('2d'); mc.setTransform(1, 0, 0, 1, 0, 0); mc.clearRect(0, 0, 1920, 1152);
  const left = m.spots.filter(s => s.hp > 0).length;
  mc.fillStyle = 'rgba(20,30,40,.62)'; mc.beginPath(); mc.roundRect(40, 1030, 420, 84, 20); mc.fill(); mc.fillStyle = '#fff'; mc.font = 'bold 44px "Trebuchet MS",Verdana'; mc.fillText('🧽 Stains left: ' + left, 70, 1088);
  if (m.done) { mc.fillStyle = `rgba(255,255,255,${Math.min(.35, m.sparkle * .5)})`; mc.fillRect(0, 0, 1920, 1152); mc.textAlign = 'center'; mc.font = 'bold 110px "Trebuchet MS",Verdana'; mc.lineWidth = 12; mc.strokeStyle = 'rgba(30,60,100,.8)'; mc.strokeText('✨ SPOTLESS ✨', 960, 300); mc.fillStyle = '#fff'; mc.fillText('✨ SPOTLESS ✨', 960, 300); mc.textAlign = 'left'; }
  mc.drawImage(VIG, 0, 0, 1920, 1152);
}
const ray = new THREE.Raycaster(), FLOORPL = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
function pickClean(e) { if (!CW) return null; const r = cvs.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), cam); const v = new THREE.Vector3(); if (!ray.ray.intersectPlane(FLOORPL, v)) return null; return [v.x / KC, v.z / KC]; }

let lastSig = '';
const R3 = window.R3 = {
  three: THREE, scene, cam, renderer: R,
  active() { return !!(G.scene && (!G.mini || G.mini.r3 === 'clean') && G.map && G.map[0] && G.map[0][0] !== 'x' && !window.__NO3D); },
  pick(e) { return G.mini && G.mini.r3 === 'clean' ? pickClean(e) : null; },
  frame(dt) {
    if (G.mini && G.mini.r3 === 'clean') { if (world) frameClean(dt); else G.mini.r3 = null; return; }
    if (CW) endClean();
    const sig = G.sceneName + ':' + G.map.map(r => r.join('')).join('');
    if (sig !== lastSig || !world) { lastSig = sig; buildWorld(); camPos.set(G.player.x * K, 8, G.player.y * K + 8); camLook.set(G.player.x * K, 0, G.player.y * K); }
    R.domElement.style.display = 'block'; cvs.style.background = 'transparent';
    const t = G.t;
    // ground texture: reuse the 2D tile painter
    const old = window.__swapCx(ground.cx); ground.cx.setTransform(4, 0, 0, 4, 0, 0); ground.cx.imageSmoothingEnabled = false;
    const th = G.scene.theme || {}; for (let y = 0; y < 18; y++) for (let x = 0; x < 30; x++) { const c = G.map[y][x]; drawTile(isWall(c) ? (th.floor ? '.' : 'k') : c === 'F' ? 'g' : c, x, y, th); }
    window.__swapCx(old); ground.tex.needsUpdate = true;
    sceneLook();
    // props
    const live = new Set();
    for (const e of G.ents) { if (e.kind === 'person' || e.kind === 'dog') continue; live.add(e);
      let g = propCache.get(e); if (!g) { g = makeProp(e); propCache.set(e, g); }
      g.visible = !e.hidden; g.position.x = e.x * K; g.position.z = e.y * K;
      const u = g.userData;
      if (u.bb) drawBillboard(e, u.bb), u.bb.m.lookAt(cam.position.x, u.bb.m.getWorldPosition(tmpV).y, cam.position.z);
      if (u.flames) u.flames.forEach((f, i) => { const s = f.userData.s * (.75 + .35 * Math.abs(Math.sin(t * (6 + i % 4) + f.userData.ph))); f.scale.set(f.userData.s, s, f.userData.s); f.rotation.z = Math.sin(t * 3 + i * 1.7) * .12; });
      if (u.box) boxView(e, g);
      if (u.item) { const k = e.id; u.item.visible = !(G.f['has_' + k] || G.f['gave_' + k]); u.itemSpin.position.y = .55 + Math.sin(t * 3) * .06; u.itemSpin.rotation.y = t * 1.5; const on = !!G.f.duties; u.beam[0].visible = u.beam[1].visible = on; u.beam[0].material.opacity = .16 + .08 * Math.sin(t * 4); u.beam[1].scale.setScalar(1 + .15 * Math.sin(t * 4)); g.userData.light.i = u.item.visible ? 1.2 : 0; }
      if (u.faceFire) { const f = G.ents.find(o => o.id === 'fire'); if (f) u.faceFire.rotation.y = Math.atan2(f.x - e.x, f.y - 6 - e.y); }
      if (u.screen) u.screen.material.color.setHSL(G.f.frank ? (t * .55) % 1 : .6, G.f.frank ? .6 : .3, G.f.frank ? .55 : .2);
      if (u.neon) u.neon.material.opacity = .75 + .25 * Math.sin(t * 9);
      if (u.twinkle) u.twinkle.forEach((b, i) => b.visible = Math.sin(t * 3 + i) > -.6);
    }
    for (const [e, g] of propCache) if (!live.has(e)) { world.remove(g); propCache.delete(e); }
    // characters
    const people = G.ents.filter(e => e.kind === 'person' || e.kind === 'dog').concat([G.player]);
    const liveC = new Set(people);
    for (const e of people) { let v = charCache.get(e); if (!v || (e.kind !== 'dog' && (v.lookRef !== e.look || (!v.glb && v.ver !== tplVer)))) { if (v) world.remove(v.g); v = e.kind === 'dog' ? makeDogView(e) : makeCharView(e); v.lookRef = e.look; charCache.set(e, v); v.last.copy(onFloor(e)); }
      v.g.visible = !e.hidden; updChar(e, v, dt, t); }
    for (const [e, v] of charCache) if (!liveC.has(e)) { world.remove(v.g); charCache.delete(e); }
    if (world.userData.water) world.userData.water.material.color.offsetHSL(0, 0, 0);
    if (ao) ao.enabled = !world.userData.outdoor; updDanceFloor(t); updLights(t); FX.update(dt, t); updCamera(dt);
    comp.render(); overlay();
  },
  hide() { R.domElement.style.display = 'none'; cvs.style.background = ''; },
};
window.dispatchEvent(new Event('r3ready'));
