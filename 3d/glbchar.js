/* Loads a rigged anime GLB (Rigify DEF-* bones) and animates it procedurally:
   stand / walk / sit, by aiming limb bones in the character's own space.
   loadGlbChar(THREE, GLTFLoader, SkeletonUtils, url, opts) -> Promise<template>
   template.spawn() -> {root, update(t, dt, speed), setPose(p), bones} */
function recolorTex(THREE, tex, hex) {
  const img = tex.image, w = img.width, h = img.height; const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, w, h), p = d.data; let mn = 1, mx = 0;
  for (let i = 0; i < p.length; i += 16) { if (p[i + 3] < 10) continue; const l = (p[i] * .3 + p[i + 1] * .59 + p[i + 2] * .11) / 255; if (l < mn) mn = l; if (l > mx) mx = l; }
  const col = new THREE.Color(hex).convertLinearToSRGB(), r = col.r, gg = col.g, b = col.b, span = Math.max(.05, mx - mn);
  for (let i = 0; i < p.length; i += 4) { const l = ((p[i] * .3 + p[i + 1] * .59 + p[i + 2] * .11) / 255 - mn) / span; const k = .55 + .7 * l;
    p[i] = Math.min(255, r * k * 255); p[i + 1] = Math.min(255, gg * k * 255); p[i + 2] = Math.min(255, b * k * 255); }
  g.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = tex.flipY; t.wrapS = tex.wrapS; t.wrapT = tex.wrapT; return t;
}
export async function loadGlbChar(THREE, GLTFLoader, SkeletonUtils, url, opts = {}) {
  let gltf;
  if (typeof url === 'string' && url.startsWith('data:')) { const b64 = url.slice(url.indexOf(',') + 1); const bin = atob(b64); const buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i); gltf = await new GLTFLoader().parseAsync(buf.buffer, ''); }
  else gltf = await new GLTFLoader().loadAsync(url);
  const src = gltf.scene;
  const P = gltf.parser, J = P.json;
  const emis = new Map(); // material -> emissive texture (unlit toon exports keep color there)
  for (const [obj, a] of P.associations) if (obj.isMaterial && a.materials != null) { const md = J.materials[a.materials]; const ti = md && md.emissiveTexture && !(md.pbrMetallicRoughness && md.pbrMetallicRoughness.baseColorTexture) ? md.emissiveTexture.index : null; if (ti != null) emis.set(obj, await P.getDependency('texture', ti)); }
  // toon materials so the characters take scene lighting but keep the anime look
  const grad = (() => { const d = new Uint8Array([90, 160, 255]); const t = new THREE.DataTexture(d, 3, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
  src.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const nm = mats.map(m => {
      const map = m.map || m.emissiveMap || emis.get(m) || null;
      const name = (m.name || '').toLowerCase();
      const t = new THREE.MeshToonMaterial({map, gradientMap: grad, transparent: m.transparent, alphaTest: m.alphaTest || (m.transparent ? 0 : .5), side: m.side, name: m.name});
      if (map) map.colorSpace = THREE.SRGBColorSpace;
      if (!map) t.color.copy(m.color && (m.color.r + m.color.g + m.color.b) > 0 ? m.color : (m.emissive || new THREE.Color('#888')));
      else if (m.map && m.color && (m.color.r + m.color.g + m.color.b) > .05 && !opts.ignoreFactor) t.color.copy(m.color);
      return t;
    });
    o.material = Array.isArray(o.material) ? nm : nm[0];
  });
  // round off pointed (elf) ears baked into a face mesh: opts.earfix = {mat, x0, xmax, yc}
  if (opts.earfix) { const f = opts.earfix; src.traverse(o => { if (!o.isMesh) return; const mn = (Array.isArray(o.material) ? o.material[0] : o.material).name; if (!mn.includes(f.mat)) return;
    const P = o.geometry.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), ax = Math.abs(x); if (ax <= f.x0) continue; const t = Math.min(1, (ax - f.x0) / (f.xmax - f.x0)), y = P.getY(i);
      P.setX(i, Math.sign(x) * (f.x0 + (ax - f.x0) * .28)); P.setY(i, y - t * (y - f.yc) * .75); }
    P.needsUpdate = true; o.geometry.computeVertexNormals(); }); }
  // tighter fit: pull clothing vertices toward their bone's axis (bind pose), e.g. opts.slim = {tops: .25}
  if (opts.slim) { src.updateMatrixWorld(true); src.traverse(o => {
    if (!o.isSkinnedMesh) return; const mn = (Array.isArray(o.material) ? o.material[0] : o.material).name.toLowerCase();
    const key = Object.keys(opts.slim).find(k => mn.includes(k)); if (!key) return; const amt = opts.slim[key];
    const sk = o.skeleton, bp = sk.boneInverses.map(m => new THREE.Vector3().setFromMatrixPosition(m.clone().invert()));
    const kid = sk.bones.map(b => { const c = b.children.find(ch => sk.bones.includes(ch)); return c ? sk.bones.indexOf(c) : -1; });
    const g = o.geometry, pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
    const v = new THREE.Vector3(), A = new THREE.Vector3(), Bv = new THREE.Vector3(), c = new THREE.Vector3(), seg = new THREE.Line3();
    const bm = o.bindMatrix.clone(), bmi = bm.clone().invert();
    for (let i = 0; i < pos.count; i++) {
      let j = si.getX(i), w = sw.getX(i); for (const [a, b] of [[si.getY(i), sw.getY(i)], [si.getZ(i), sw.getZ(i)], [si.getW(i), sw.getW(i)]]) if (b > w) { w = b; j = a; }
      if (/neck|head|hand|foot|toe/i.test(sk.bones[j].name) || kid[j] < 0) continue;
      v.fromBufferAttribute(pos, i).applyMatrix4(bm); A.copy(bp[j]); Bv.copy(bp[kid[j]]);
      seg.set(A, Bv).closestPointToPoint(v, true, c); v.lerp(c, amt).applyMatrix4(bmi); pos.setXYZ(i, v.x, v.y, v.z);
    }
    pos.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere();
  }); }
  const VCACHE = new Map();
  function variantMat(m, vo) {
    const name = (m.name || '').toLowerCase();
    const find = o => o && Object.keys(o).find(k => o[k] != null && name.includes(k.toLowerCase()));
    const rc = find(vo.recolor), sc = find(vo.scale), hide = vo.hide && vo.hide.some(h => name.includes(h)), flat = vo.flat && vo.flat.some(k => name.includes(k));
    if (!rc && !sc && !hide) return m;
    const key = m.uuid + '|' + (rc ? vo.recolor[rc] : '') + '|' + (sc ? vo.scale[sc] : '') + '|' + hide + '|' + flat;
    if (VCACHE.has(key)) return VCACHE.get(key);
    const t = m.clone();
    if (rc) { if (flat || !m.map) { t.map = null; t.color.set(vo.recolor[rc]); } else { t.map = recolorTex(THREE, m.map, vo.recolor[rc]); t.color.set('#ffffff'); } }
    if (sc) t.color.multiplyScalar(vo.scale[sc]);
    if (hide) t.visible = false;
    VCACHE.set(key, t); return t;
  }
  // measure height and feet offset in rest pose
  src.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(src, true);
  const h0 = box.max.y - box.min.y;
  return {
    height: h0,
    spawn(vo = {}) {
      vo = Object.assign({}, opts, vo);
      const root = new THREE.Group();
      const inst = SkeletonUtils.clone(src);
      inst.traverse(o => { if (!o.isMesh) return; const one = m => variantMat(m, vo); o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material); });
      const holder = new THREE.Group(); holder.add(inst); root.add(holder);
      const s = (vo.height || 1.65) / h0; holder.scale.setScalar(s); holder.position.y = -box.min.y * s;
      if (opts.yaw) holder.rotation.y = opts.yaw;
      const B = {}; inst.traverse(o => { if (o.isBone || o.type === 'Bone' || /^DEF-/.test(o.name)) { const n = o.name.replace(/_\d+$/, '').replace(/[.:]/g, ''); if (!B[n]) B[n] = o; } });
      const rest = new Map(); for (const k in B) rest.set(B[k], B[k].quaternion.clone());
      const restY = holder.position.y;
      let pose = 'stand', phase = Math.random() * 10, wb = 0;
      const qW = new THREE.Quaternion(), qP = new THREE.Quaternion(), qR = new THREE.Quaternion(), v = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), rootQ = new THREE.Quaternion();
      function aim(name, dir) { // point bone's +Y along dir (character space)
        const b = B[name.replace(/[.:]/g, '')]; if (!b) return;
        b.updateMatrixWorld(true);
        b.getWorldQuaternion(qW);
        const cur = Y.clone().applyQuaternion(qW).normalize();
        const want = dir.clone().normalize().applyQuaternion(rootQ);
        qR.setFromUnitVectors(cur, want);
        const nw = qR.multiply(qW);
        b.parent.getWorldQuaternion(qP);
        b.quaternion.copy(qP.invert().multiply(nw));
        b.updateMatrixWorld(true);
      }
      const mix = !!B['mixamorigHips'];
      const LIMB = mix ? {
        leg: s => ['mixamorig' + s + 'UpLeg', 'mixamorig' + s + 'Leg', 'mixamorig' + s + 'Foot'],
        arm: s => ['mixamorig' + s + 'Arm', 'mixamorig' + s + 'ForeArm', 'mixamorig' + s + 'Hand'],
      } : {
        leg: s => ['DEF-thigh' + s[0], 'DEF-shin' + s[0], 'DEF-foot' + s[0]],
        arm: s => ['DEF-upper_arm' + s[0], 'DEF-forearm' + s[0], 'DEF-hand' + s[0]],
      };
      function chain(kind, side, dirA, dirB, dirC) { const [a, b, c] = LIMB[kind](side); aim(a, dirA); aim(a + '001', dirA); if (dirB) { aim(b, dirB); aim(b + '001', dirB); } if (dirC) aim(c, dirC); }
      const HEAD = B['mixamorigHead'] || B['DEF-spine006'];
      const HIPS = B['mixamorigHips'] || B['DEF-spine'], CHEST = B['mixamorigSpine2'] || B['DEF-spine003'];
      const V = (x, y, z) => new THREE.Vector3(x, y, z);
      const api = {
        root, bones: B,
        setPose(p) { pose = p; },
        update(t, dt, speed = 0) {
          for (const [b, q] of rest) b.quaternion.copy(q);
          holder.position.y = restY; holder.position.x = 0; holder.rotation.z = 0;
          root.updateMatrixWorld(true);
          root.getWorldQuaternion(rootQ);
          phase += dt * (speed > 0 ? 8.5 : wb > .05 ? 8.5 * wb : 1);
          const br = Math.sin(t * 1.7 + phase);
          if (pose === 'sit') {
            holder.position.y = restY - (vo.sitDrop || .42) * (vo.height || 1.65) / 1.65;
            for (const s of [-1, 1]) { const SD = s < 0 ? 'Left' : 'Right', x = s < 0 ? 1 : -1;
              chain('leg', SD, V(x * .12, -.12, 1), V(x * .04, -1, .08), V(0, -.3, 1));
              chain('arm', SD, V(x * .25, -1, .3), V(-x * .25, -.35, 1), V(-x * .2, -.3, 1)); }
          } else if (pose === 'kpop' && speed <= 0) { // synced idol-style choreography: 4 moves x 8 counts, 2 beats/s
            const bt = t * 2.2, cnt = Math.floor(bt) % 8, mv = Math.floor(bt / 8) % 4, P = Math.PI, sb = Math.sin(bt * P), dip = Math.abs(sb);
            holder.position.y = restY - dip * .035; holder.rotation.z = Math.sin(bt * P / 2) * .07; holder.rotation.x = 0;
            const side = cnt < 4 ? 1 : -1;
            for (const s of [-1, 1]) { const SD = s < 0 ? 'Left' : 'Right', x = s < 0 ? 1 : -1;
              const kick = mv === 3 && ((cnt % 2 === 0) === (x > 0)) ? .35 * dip : 0;
              chain('leg', SD, V(x * .14 + side * .05, -1, kick), V(x * .1, -1, .12 * dip - kick * .3), V(0, -.35, 1));
              let ua, fa;
              if (mv === 0) { const w = Math.sin(bt * P + (x > 0 ? 0 : P / 2)); ua = V(x, w * .55, .25); fa = V(x, Math.sin(bt * P + (x > 0 ? 1 : P / 2 + 1)) * .9, .35); }           // arm waves
              else if (mv === 1) { if (x === -side) { ua = V(x * .55, .85, .45); fa = V(x * .5, .9, .55); } else { ua = V(x * .8, -.55, -.15); fa = V(-x * .7, .15, .35); } } // point to the sky, hand on hip
              else if (mv === 2) { const up = cnt >= 2; ua = up ? V(x * .45, .85, .25) : V(x * .3, -.2, 1); fa = up ? V(-x * .85, .45, .3) : V(-x * .8, .5, .4); }             // heart hands overhead
              else { ua = V(x * .35, -.25 + dip * .3, 1); fa = V(-x * .45, .35 + dip * .4, .8); }                                                                              // bounce & clap
              chain('arm', SD, ua, fa, null); }
            if (HEAD) HEAD.rotation.z += Math.sin(bt * P / 2) * .12;
          } else { // walk <-> idle, blended so starts and stops ease in and out
            wb += ((speed > 0 ? 1 : 0) - wb) * Math.min(1, dt * 7); const w = wb * wb * (3 - 2 * wb);
            const sw = Math.sin(phase), cw = Math.cos(phase), L = (a, b) => a.lerp(b, w);
            if (HIPS) { HIPS.rotation.y += sw * .13 * w; HIPS.rotation.z += sw * .035 * w; }
            if (CHEST) { CHEST.rotation.y -= sw * .19 * w; CHEST.rotation.x += .05 * w; }
            if (HIPS || CHEST) root.updateMatrixWorld(true);
            for (const s of [-1, 1]) { const SD = s < 0 ? 'Left' : 'Right', x = s < 0 ? 1 : -1, ph = s < 0 ? sw : -sw;
              const lift = Math.max(0, s < 0 ? cw : -cw), back = Math.max(0, -ph); // knee lifts while that leg swings forward
              chain('leg', SD, L(V(x * .07, -1, 0), V(x * .08, -1, ph * .55 + lift * .3)), L(V(x * .06, -1, -.02), V(x * .05, -1, ph * .25 - lift * 1.05 - .04)), L(V(0, -.35, 1), V(0, -.35 + lift * .3 - back * .25, 1)));
              chain('arm', SD, L(V(x * (.26 + br * .01), -1, .02), V(x * .21, -1, -ph * .42)), L(V(x * .14, -1, .25), V(x * .1, -1, -ph * .3 + .5 + back * .35)), null); }
            holder.position.y = restY + (Math.abs(cw) * .032 - .014) * w; holder.position.x = sw * .012 * w;
          }
          if (HEAD) { const b = HEAD; b.rotation.y += Math.sin(t * .37 + phase) * .08 * (speed > 0 ? .3 : 1); }
        },
      };
      api.update(0, 0, 0);
      return api;
    },
  };
}
