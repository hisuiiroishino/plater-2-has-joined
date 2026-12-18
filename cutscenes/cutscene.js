/* Anime cutscene player: painted frames with camera moves, letterbox, light FX and subtitles.
   CUT.play(name) -> Promise. Images come from window.__CUT[name] (data URL) or cutscenes/gen/<name>.jpg. */
(function () {
  const SCENES = {
    dinner: {img: 'dinner', fx: 'candle', shots: [
      {a: [.5, .5, 1.0], b: [.5, .52, 1.12], d: 4200, t: ''},
      {a: [.72, .38, 1.55], b: [.68, .36, 1.7], d: 3600, t: 'I tried to scare her off by being the biggest nerd alive.'},
      {a: [.3, .42, 1.6], b: [.3, .4, 1.85], d: 3800, t: 'It did not work. She loved it.'},
    ]},
    beachfire: {img: 'fire', fx: 'embers', shots: [
      {a: [.62, .3, 1.35], b: [.5, .45, 1.0], d: 5200, t: ''},
      {a: [.22, .42, 1.7], b: [.26, .4, 1.9], d: 3800, t: 'Another night talking until the stars moved.'},
      {a: [.42, .4, 1.5], b: [.4, .42, 1.25], d: 4200, t: ''},
    ]},
    joust: {img: 'joust', fx: 'dust', shots: [
      {a: [.75, .45, 1.7], b: [.8, .45, 1.95], d: 2600, t: '', hit: 1900},
      {a: [.8, .45, 2.1], b: [.76, .48, 1.55], d: 1500, t: '', shake: 1},
      {a: [.2, .35, 1.9], b: [.24, .34, 2.15], d: 2600, t: 'Tess. Absolutely. Screaming.'},
      {a: [.5, .5, 1.15], b: [.5, .5, 1.0], d: 3400, t: ''},
    ]},
    dance: {img: 'dance', fx: 'sparkle', beat: 1, shots: [
      {a: [.5, .2, 1.6], b: [.5, .5, 1.0], d: 4200, t: ''},
      {a: [.2, .4, 1.9], b: [.26, .38, 1.9], d: 2200, t: ''},
      {a: [.78, .4, 1.9], b: [.72, .38, 1.9], d: 2200, t: ''},
      {a: [.5, .36, 1.8], b: [.5, .5, 1.05], d: 3600, t: ''},
    ]},
  };
  const IMG = {};
  function load(n) {
    if (IMG[n]) return IMG[n];
    const im = new Image();
    im.src = (window.__CUT && __CUT[n]) || ('../cutscenes/gen/' + n + '.jpg');
    IMG[n] = new Promise(r => { im.onload = () => r(im); im.onerror = () => r(null); });
    return IMG[n];
  }
  const ease = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  const lerp = (a, b, t) => a + (b - a) * t;

  function play(name, opts) {
    opts = opts || {};
    const sc = SCENES[name]; if (!sc) return Promise.resolve();
    return load(sc.img).then(im => new Promise(done => {
      if (!im) return done();
      const cv = document.createElement('canvas');
      cv.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:9999;background:#000;opacity:0;transition:opacity .6s';
      document.body.appendChild(cv);
      const x = cv.getContext('2d');
      let W, H, dpr = Math.min(2, devicePixelRatio || 1);
      const fit = () => { W = cv.width = innerWidth * dpr; H = cv.height = innerHeight * dpr; };
      fit(); addEventListener('resize', fit);
      requestAnimationFrame(() => cv.style.opacity = 1);
      const parts = [];
      const total = sc.shots.reduce((s, h) => s + h.d, 0);
      let t0 = performance.now(), skipTo = -1, ended = false, flash = 0, lastHit = -1;
      const starts = []; { let s = 0; for (const h of sc.shots) { starts.push(s); s += h.d; } }
      const skip = e => { e && e.preventDefault(); const el = performance.now() - t0;
        const i = starts.findIndex((s, k) => el < s + sc.shots[k].d);
        if (i < 0 || i === sc.shots.length - 1) finish(); else t0 = performance.now() - starts[i + 1]; };
      const key = e => { e.stopImmediatePropagation(); if (e.repeat) return; if (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') skip(e); };
      cv.addEventListener('pointerdown', skip); addEventListener('keydown', key, true);
      function finish() {
        if (ended) return; ended = true; cv.style.opacity = 0;
        removeEventListener('keydown', key, true);
        setTimeout(() => { cv.remove(); removeEventListener('resize', fit); done(); }, 650);
      }
      function spawn() {
        const f = sc.fx;
        if (f === 'embers' && Math.random() < .5) parts.push({x: .78 + Math.random() * .2, y: 1.02, vx: (Math.random() - .6) * .02, vy: -.08 - Math.random() * .1, r: 1 + Math.random() * 2.5, life: 1, c: '255,170,70'});
        if (f === 'sparkle' && Math.random() < .35) parts.push({x: Math.random(), y: Math.random() * .8, vx: 0, vy: -.01, r: 1 + Math.random() * 3, life: 1, c: '255,240,200', tw: 1});
        if (f === 'dust' && Math.random() < .4) parts.push({x: .55 + Math.random() * .45, y: .7 + Math.random() * .3, vx: .03 + Math.random() * .05, vy: -.02, r: 1.5 + Math.random() * 3, life: 1, c: '235,200,140', soft: 1});
        if (f === 'candle' && Math.random() < .12) parts.push({x: Math.random(), y: .95, vx: 0, vy: -.03, r: 1 + Math.random() * 1.5, life: 1, c: '255,210,140'});
      }
      let prev = performance.now();
      function frame(now) {
        if (ended && cv.style.opacity === '0' && !cv.isConnected) return;
        const dt = Math.min(.05, (now - prev) / 1000); prev = now;
        const el = now - t0;
        if (el >= total && !ended) finish();
        let i = starts.findIndex((s, k) => el < s + sc.shots[k].d); if (i < 0) i = sc.shots.length - 1;
        const sh = sc.shots[i], lt = Math.min(1, (el - starts[i]) / sh.d), e = ease(lt);
        if (sh.hit && el - starts[i] > sh.hit && lastHit !== i) { lastHit = i; flash = 1; }
        if (sh.shake && lastHit !== i + 100) { lastHit = i + 100; flash = .8; }
        const fx = lerp(sh.a[0], sh.b[0], e), fy = lerp(sh.a[1], sh.b[1], e), z = lerp(sh.a[2], sh.b[2], e) * (sc.beat ? 1 + .012 * Math.max(0, Math.sin(el / 1000 * Math.PI * 2 * 1.1)) : 1);
        // cover-fit image, then zoom about focus point
        const s0 = Math.max(W / im.width, H / im.height) * z;
        const iw = im.width * s0, ih = im.height * s0;
        let ox = W / 2 - fx * iw, oy = H / 2 - fy * ih;
        ox = Math.min(0, Math.max(W - iw, ox)); oy = Math.min(0, Math.max(H - ih, oy));
        let jx = 0, jy = 0; if (sh.shake) { const k = Math.max(0, 1 - lt * 2.5) * 14 * dpr; jx = (Math.random() - .5) * k; jy = (Math.random() - .5) * k; }
        x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
        x.drawImage(im, ox + jx, oy + jy, iw, ih);
        // cross-dissolve at shot boundaries
        const into = el - starts[i]; if (into < 260 && i > 0) { x.fillStyle = `rgba(0,0,0,${(1 - into / 260) * .55})`; x.fillRect(0, 0, W, H); }
        // light: candle flicker / fire glow
        if (sc.fx === 'candle' || sc.fx === 'embers') { const fl = .08 + .05 * Math.sin(now / 90) * Math.sin(now / 37); const g = x.createRadialGradient(W * (sc.fx === 'embers' ? .95 : .5), H, 0, W * .5, H, W * .9); g.addColorStop(0, `rgba(255,150,60,${fl + .08})`); g.addColorStop(1, 'rgba(255,150,60,0)'); x.globalCompositeOperation = 'screen'; x.fillStyle = g; x.fillRect(0, 0, W, H); x.globalCompositeOperation = 'source-over'; }
        // particles
        spawn(); spawn();
        for (let k = parts.length - 1; k >= 0; k--) { const p = parts[k]; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt * (p.soft ? .5 : .35); if (p.life <= 0) { parts.splice(k, 1); continue; }
          const a = p.tw ? p.life * (.5 + .5 * Math.sin(now / 120 + k)) : p.life;
          x.globalCompositeOperation = p.soft ? 'source-over' : 'lighter';
          x.fillStyle = `rgba(${p.c},${(p.soft ? .14 : .9) * a})`; x.beginPath(); x.arc(p.x * W, p.y * H, p.r * dpr * (p.soft ? 3 : 1), 0, 7); x.fill();
          if (p.tw) { x.fillRect(p.x * W - p.r * 3 * dpr, p.y * H - .5 * dpr, p.r * 6 * dpr, dpr); x.fillRect(p.x * W - .5 * dpr, p.y * H - p.r * 3 * dpr, dpr, p.r * 6 * dpr); } }
        x.globalCompositeOperation = 'source-over';
        // impact flash + speed lines
        if (flash > 0) { x.fillStyle = `rgba(255,250,235,${flash * .85})`; x.fillRect(0, 0, W, H);
          x.strokeStyle = `rgba(255,255,255,${flash})`; x.lineWidth = 2 * dpr; for (let k = 0; k < 40; k++) { const an = k / 40 * Math.PI * 2 + now; const r0 = W * .18, r1 = W * .8; x.beginPath(); x.moveTo(W / 2 + Math.cos(an) * r0, H / 2 + Math.sin(an) * r0); x.lineTo(W / 2 + Math.cos(an) * r1, H / 2 + Math.sin(an) * r1); x.stroke(); }
          flash -= dt * 2.4; }
        // vignette
        const v = x.createRadialGradient(W / 2, H / 2, H * .35, W / 2, H / 2, H * .95); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.45)'); x.fillStyle = v; x.fillRect(0, 0, W, H);
        // letterbox
        const bar = Math.max(0, (H - W / 2.35) / 2) * Math.min(1, el / 500);
        x.fillStyle = '#000'; x.fillRect(0, 0, W, bar); x.fillRect(0, H - bar, W, bar);
        // subtitle
        if (sh.t) { const a = Math.min(1, (el - starts[i]) / 400) * Math.min(1, (starts[i] + sh.d - el) / 300);
          const fs = Math.max(15 * dpr, Math.min(W / 42, 26 * dpr)); x.font = `italic ${fs}px Georgia, serif`; x.textAlign = 'center';
          const ty = H - Math.max(bar / 2, fs * 1.6) + fs * .35;
          x.fillStyle = `rgba(0,0,0,${a * .6})`; x.fillText(sh.t, W / 2 + 1.5 * dpr, ty + 1.5 * dpr);
          x.fillStyle = `rgba(255,246,228,${a})`; x.fillText(sh.t, W / 2, ty); }
        // skip hint
        if (el < 2500) { x.font = `${11 * dpr}px Verdana`; x.textAlign = 'right'; x.fillStyle = `rgba(255,255,255,${.5 * (1 - el / 2500)})`; x.fillText('tap to skip ▸', W - 14 * dpr, H - 10 * dpr); }
        if (!ended || cv.isConnected) requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    }));
  }
  window.CUT = {play, SCENES, preload: n => load((SCENES[n] || {}).img || n)};
})();
