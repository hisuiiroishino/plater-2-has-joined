/* Character builder for Player 2 Has Joined (3D).
   makeChar(THREE, look) returns {root, rig, setPose(name), update(t,dt,moving)}
   look: {skin, hair, hairHi, long, shoulder, shirt, sleeves, pants, skirt, bodice, vest, shades, eyes, shoes, female}
   Units: ~1 unit = 1 meter. Character origin is at the feet. Faces +Z. */
export function makeChar(THREE, L) {
  const mats = {};
  const std = (c, o = {}) => {
    const k = c + JSON.stringify(o);
    return mats[k] || (mats[k] = new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: .7 }, o)));
  };
  const add = (parent, geo, mat, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  };
  const grp = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
  const SPH = (r, w = 24, h = 16) => new THREE.SphereGeometry(r, w, h);
  // smooth tapered limb from joint (origin) down to -len
  const taper = (r1, r2, len) => {
    const pts = [];
    for (let i = 0; i <= 6; i++) { const a = Math.PI / 2 * (1 - i / 6); pts.push(new THREE.Vector2(r2 * Math.cos(a), -len - r2 * Math.sin(a) + len)); }
    pts.length = 0;
    const N = 14;
    for (let i = 0; i <= N; i++) { // bottom cap
      const a = -Math.PI / 2 + (i / N) * (Math.PI / 2); pts.push(new THREE.Vector2(r2 * Math.cos(a), -len + r2 * Math.sin(a)));
    }
    for (let i = 1; i <= 8; i++) { const v = i / 8; pts.push(new THREE.Vector2(r2 + (r1 - r2) * v + Math.sin(v * Math.PI) * (r1 - r2) * .25, -len + len * v)); }
    for (let i = 1; i <= N; i++) { const a = (i / N) * (Math.PI / 2); pts.push(new THREE.Vector2(r1 * Math.cos(a), r1 * Math.sin(a))); }
    return new THREE.LatheGeometry(pts, 20);
  };
  const lathe = (prof, seg = 28) => new THREE.LatheGeometry(prof.map(p => new THREE.Vector2(p[0], p[1])), seg);

  const fem = L.long || L.female;
  const skin = std(L.skin, { roughness: .55 });
  const shirtC = L.shirt, sleeveC = L.sleeves || L.shirt;
  const legC = L.skirt ? L.skin : L.pants;
  const root = new THREE.Group();
  const body = grp(root, 0, 0, 0);          // bob/lean
  const hips = grp(body, 0, .92, 0);

  /* legs */
  const legs = [];
  for (const s of [-1, 1]) {
    const hip = grp(hips, s * .085, -.02, 0);
    add(hip, taper(.07, .052, .42), std(L.skirt ? L.skin : legC, L.skirt ? { roughness: .55 } : {}), 0, 0, 0);
    const knee = grp(hip, 0, -.42, 0);
    add(knee, taper(.052, .04, .42), std(L.skirt ? L.skin : legC, L.skirt ? { roughness: .55 } : {}), 0, 0, 0);
    const ankle = grp(knee, 0, -.44, 0);
    const shoe = add(ankle, SPH(.06), std(L.shoes || '#2a2420', { roughness: .5 }), 0, -.01, .05); shoe.scale.set(.9, .55, 1.65);
    legs.push({ hip, knee });
  }
  /* pelvis */
  add(hips, SPH(.15), std(L.skirt ? L.skirt : L.pants), 0, .03, 0).scale.set(.98, .62, .7);
  if (L.skirt) { // flared skirt
    add(hips, lathe([[.13, .14], [.16, .06], [.2, -.1], [.25, -.3], [.24, -.33], [0, -.33]], 32), std(L.skirt, { side: THREE.DoubleSide }), 0, 0, 0);
  }

  /* torso */
  const chest = grp(hips, 0, .06, 0);
  const torsoProf = fem
    ? [[0, -.02], [.14, -.02], [.125, .1], [.115, .16], [.135, .27], [.145, .34], [.14, .4], [.11, .45], [.055, .48], [0, .485]]
    : [[0, -.02], [.145, -.02], [.14, .1], [.145, .2], [.16, .3], [.17, .38], [.16, .43], [.12, .47], [.06, .5], [0, .505]];
  const torso = add(chest, lathe(torsoProf, 32), std(shirtC), 0, 0, 0); torso.scale.set(1, 1, .68);
  if (L.bodice) { const b = add(chest, lathe([[0, 0], [.13, 0], [.12, .12], [.14, .26], [.13, .3], [0, .3]], 32), std(L.bodice), 0, .02, 0); b.scale.set(1.04, 1, .74); }
  if (L.vest) { const v = add(chest, lathe(torsoProf.slice(0, 8).map(p => [p[0] + .008, p[1]]).concat([[0, .41]]), 32), std(L.vest), 0, 0, -.004); v.scale.set(1.02, 1.01, .7); }
  const neck = add(chest, new THREE.CylinderGeometry(.045, .055, .09, 16), skin, 0, .5, 0);

  /* arms */
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = grp(chest, s * (fem ? .155 : .175), .41, 0);
    sh.rotation.z = s * .1;
    add(sh, SPH(.05), std(sleeveC), 0, 0, 0);
    add(sh, taper(.05, .04, .27), std(L.vest && !L.sleeves ? shirtC : sleeveC), 0, 0, 0);
    const elbow = grp(sh, 0, -.27, 0);
    add(elbow, taper(.038, .03, .24), L.sleeves || L.vest ? std(sleeveC) : skin, 0, 0, 0);
    const wrist = grp(elbow, 0, -.25, 0);
    const hand = add(wrist, SPH(.042), skin, 0, -.035, 0); hand.scale.set(.75, 1.15, .95);
    add(wrist, SPH(.017), skin, s * -.028, -.02, .022);
    arms.push({ sh, elbow, wrist, s });
  }

  /* head */
  const headPivot = grp(chest, 0, .53, 0);
  const head = grp(headPivot, 0, .125, 0); head.scale.setScalar(1.13);
  const skull = add(head, SPH(.118, 32, 24), skin, 0, 0, 0); skull.scale.set(.95, 1.08, 1);
  const jaw = add(head, SPH(.09, 28, 18), skin, 0, -.05, .022); jaw.scale.set(.95, .85, .9);
  for (const s of [-1, 1]) add(head, SPH(.026), skin, s * .11, -.005, -.005).scale.set(.5, 1, .8); // ears
  // eyes
  const eyeWhite = std('#f7f3ee', { roughness: .3 }), iris = std(L.eyes || '#4a3424', { roughness: .25 }), pupil = new THREE.MeshBasicMaterial({ color: '#0d0a0a' });
  const blinkers = [];
  for (const s of [-1, 1]) {
    const e = grp(head, s * .044, .008, .1);
    const w = add(e, SPH(.022), eyeWhite); w.scale.set(1.15, 1, .5);
    const ir = add(e, SPH(.015), iris, 0, -.001, .008); ir.scale.set(1, 1.1, .5);
    add(e, SPH(.008), pupil, 0, -.001, .014).scale.set(1, 1, .4);
    add(e, SPH(.004), new THREE.MeshBasicMaterial({ color: '#ffffff' }), .005, .006, .017);
    const lid = add(e, SPH(.024, 20, 10), skin, 0, .002, .001); lid.scale.set(1.15, 1, .55); lid.visible = false;
    // brow
    const br = add(head, new THREE.CapsuleGeometry(.006, .03, 4, 8), std(L.hair), s * .046, .048, .108);
    br.rotation.z = Math.PI / 2 + s * (fem ? .12 : .05);
    if (fem) { const lash = add(e, new THREE.CapsuleGeometry(.003, .028, 3, 6), pupil, s * .004, .016, .009); lash.rotation.z = Math.PI / 2 - s * .15; }
    blinkers.push(lid);
  }
  const nose = add(head, SPH(.018), skin, 0, -.028, .118); nose.scale.set(.8, 1, .9);
  const mouth = add(head, new THREE.TorusGeometry(.022, .0045, 6, 16, Math.PI * .8), std(fem ? '#b5545a' : '#9a5a50'), 0, -.062, .1);
  mouth.rotation.z = Math.PI + Math.PI * .1;
  for (const s of [-1, 1]) { const bl = add(head, SPH(.02), new THREE.MeshBasicMaterial({ color: '#ff8f8f', transparent: true, opacity: fem ? .28 : .12, depthWrite: false }), s * .07, -.035, .088); bl.scale.set(1.2, .7, .3); bl.castShadow = false; }

  /* hair */
  const hm = std(L.hair, { roughness: .45, side: THREE.DoubleSide });
  const hh = std(L.hairHi || L.hair, { roughness: .4, side: THREE.DoubleSide });
  // hair: smooth shells, not strands
  const cap = add(head, new THREE.SphereGeometry(.132, 40, 24, 0, Math.PI * 2, 0, Math.PI * .5), hm, 0, .008, -.012);
  cap.scale.set(1, 1.1, 1.04); cap.rotation.x = -.32;
  const bang = add(head, new THREE.SphereGeometry(.142, 32, 16, Math.PI * .5 - Math.PI * (L.long ? .42 : .36), Math.PI * (L.long ? .7 : .72), 0, Math.PI * .33), hh, 0, .012, -.002);
  bang.scale.set(1, 1.08, 1.04); bang.rotation.z = L.long ? .18 : -.05; bang.rotation.x = -.05;
  const strands = [];
  const LEN = L.long ? .44 : L.shoulder ? .2 : 0;
  if (LEN) {
    const prof = [[.118, .06], [.134, .02], [.138, -.04], [.136, -.1]];
    for (let i = 1; i <= 8; i++) { const v = i / 8; prof.push([.136 + v * (L.long ? .025 : .03) + Math.sin(v * Math.PI) * .01, -.1 - v * LEN]); }
    prof.push([.11, -.1 - LEN - .01]);
    const shell = add(head, new THREE.LatheGeometry(prof.map(p => new THREE.Vector2(p[0], p[1])), 40, Math.PI * .27, Math.PI * 1.46), hm, 0, 0, -.012);
    shell.scale.set(1, 1, .92);
    const inner = add(head, new THREE.LatheGeometry(prof.map(p => new THREE.Vector2(p[0] - .012, p[1])), 40, Math.PI * .27, Math.PI * 1.46), std(L.hair, { roughness: .6, side: THREE.BackSide }), 0, 0, -.012);
    inner.scale.set(1, 1, .92);
    const g = grp(head, 0, 0, 0); g.add(shell); g.add(inner); g.userData.base = 0; strands.push(g);
  } else {
    const back = add(head, new THREE.SphereGeometry(.133, 32, 18, Math.PI * .55, Math.PI * .9, Math.PI * .25, Math.PI * .45), hm, 0, 0, -.008); back.scale.set(1, 1.08, 1.02);
  }
  if (L.shades) { // mirrored aviators
    const lensM = std('#a8b8c8', { metalness: 1, roughness: .08 });
    const frameM = std('#c8a860', { metalness: 1, roughness: .3 });
    for (const s of [-1, 1]) { const lz = add(head, SPH(.028), lensM, s * .045, .0, .118); lz.scale.set(1.15, .95, .25); }
    const br = add(head, new THREE.CylinderGeometry(.003, .003, .04, 6), frameM, 0, .018, .12); br.rotation.z = Math.PI / 2;
    for (const s of [-1, 1]) { const arm = add(head, new THREE.CylinderGeometry(.003, .003, .11, 6), frameM, s * .09, .01, .07); arm.rotation.x = Math.PI / 2; }
  }

  root.traverse(o => { if (o.isMesh && o.material.transparent) o.castShadow = false; });

  /* animation */
  const rig = { body, hips, chest, legs, arms, headPivot, head, strands };
  let pose = 'stand', blinkT = 2 + Math.random() * 3, phase = Math.random() * 10;
  const api = {
    root, rig,
    setPose(p) { pose = p; },
    update(t, dt, speed = 0) {
      phase += dt * (speed > 0 ? 9 : 1);
      // reset
      for (const l of legs) { l.hip.rotation.set(0, 0, 0); l.knee.rotation.set(0, 0, 0); }
      for (const a of arms) { a.sh.rotation.set(0, 0, a.s * .1); a.elbow.rotation.set(0, 0, 0); }
      body.position.y = 0; hips.position.y = .92; chest.rotation.set(0, 0, 0);
      if (pose === 'sit') {
        hips.position.y = .5;
        for (const l of legs) { l.hip.rotation.x = -1.5; l.knee.rotation.x = 1.45; }
        for (const a of arms) { a.sh.rotation.x = -.35; a.elbow.rotation.x = -.9; a.sh.rotation.z = a.s * .18; }
        chest.rotation.x = .05 + Math.sin(t * 1.3 + phase) * .01;
      } else if (speed > 0) {
        const p = phase, sw = Math.sin(p);
        legs[0].hip.rotation.x = sw * .55; legs[1].hip.rotation.x = -sw * .55;
        legs[0].knee.rotation.x = Math.max(0, -Math.cos(p)) * .8; legs[1].knee.rotation.x = Math.max(0, Math.cos(p)) * .8;
        arms[0].sh.rotation.x = -sw * .45; arms[1].sh.rotation.x = sw * .45;
        for (const a of arms) a.elbow.rotation.x = -.35;
        body.position.y = Math.abs(Math.cos(p)) * .03;
        chest.rotation.y = sw * .08;
      } else {
        const b = Math.sin(t * 1.6 + phase);
        chest.rotation.x = b * .012; arms.forEach(a => { a.sh.rotation.z = a.s * (.1 + b * .015); a.elbow.rotation.x = -.12; });
        headPivot.rotation.y = Math.sin(t * .37 + phase) * .12; headPivot.rotation.x = Math.sin(t * .23 + phase) * .04;
      }
      for (const s of strands) s.rotation.x = s.userData.base + (speed > 0 ? Math.sin(phase * 2) * .02 - .03 : Math.sin(t * 1.2 + phase) * .008);
      blinkT -= dt; const closed = blinkT < .12;
      for (const b of blinkers) b.visible = closed;
      if (blinkT < 0) blinkT = 2 + Math.random() * 4;
    },
  };
  api.update(0, 0, 0);
  return api;
}
