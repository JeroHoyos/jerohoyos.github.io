(() => {
  'use strict';

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const DPR = Math.min(window.devicePixelRatio || 1, 2);

  /* ───────── language ───────── */
  // the initial language is picked in <head> (saved choice, else browser language)
  function setLang(lang, save) {
    document.documentElement.lang = lang;
    document.querySelectorAll('[data-set-lang]').forEach(b =>
      b.setAttribute('aria-pressed', String(b.dataset.setLang === lang)));
    if (save) try { localStorage.setItem('lang', lang); } catch (e) {}
  }
  document.querySelectorAll('[data-set-lang]').forEach(b =>
    b.addEventListener('click', () => setLang(b.dataset.setLang, true)));
  setLang(document.documentElement.lang === 'es' ? 'es' : 'en');

  /* ───────── copy email ───────── */
  const emailBtn = document.getElementById('email-copy');
  if (emailBtn) {
    let timer;
    emailBtn.addEventListener('click', () => {
      const email = emailBtn.dataset.email;
      const fallback = () => { location.href = 'mailto:' + email; };
      if (!navigator.clipboard) return fallback();
      navigator.clipboard.writeText(email).then(() => {
        emailBtn.classList.add('copied');
        clearTimeout(timer);
        timer = setTimeout(() => emailBtn.classList.remove('copied'), 1800);
      }, fallback);
    });
  }

  /* ───────── lightbox ───────── */
  const lb = document.getElementById('lightbox');
  if (lb && lb.showModal) {
    const lbImg = lb.querySelector('img');
    document.querySelectorAll('[data-full]').forEach(btn => btn.addEventListener('click', () => {
      lbImg.src = btn.dataset.full;
      lbImg.alt = btn.querySelector('img').alt;
      lb.showModal();
    }));
    lb.addEventListener('click', e => { if (e.target !== lbImg) lb.close(); });
    lb.addEventListener('close', () => lbImg.removeAttribute('src'));
  }

  /* ───────── canvas animations ─────────
     Each one is make(ctx, w, h) → { frame(dt), still(), resize?(w, h), ... }.
     A single rAF loop at ~30fps drives only the ones on screen; with reduced
     motion they draw one still frame instead, unless registered with always.
     dpr lets a big canvas (the full-screen background) render at a lower resolution. */
  const anims = [];

  function canvasAnim(id, make, { always = false, dpr = DPR, fast = false } = {}) {
    const cv = document.getElementById(id);
    if (!cv || !cv.getContext) return null;
    const ctx = cv.getContext('2d');
    const a = { cv, state: null, visible: false, w: 0, h: 0, always, fast, last: 0 };
    const fit = () => {
      const w = cv.clientWidth, h = cv.clientHeight;
      if (w < 2 || h < 2 || (w === a.w && h === a.h)) return;
      a.w = w; a.h = h;
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (a.state && a.state.resize) a.state.resize(w, h);
      else { a.state = make(ctx, w, h); if (reduce && !always) a.state.still(); }
    };
    new ResizeObserver(fit).observe(cv);
    new IntersectionObserver(([e]) => { a.visible = e.isIntersecting; }, { rootMargin: '120px' }).observe(cv);
    anims.push(a);
    return a;
  }

  let last = performance.now();
  const loop = now => {
    requestAnimationFrame(loop);
    if (document.hidden) { last = now; for (const a of anims) a.last = now; return; }
    const dt = now - last, slow = dt >= 31;   // ~30fps is plenty for most of these and halves the CPU cost
    if (slow) last = now;
    for (const a of anims) {
      if (!a.visible || !a.state || !(a.always || !reduce)) { a.last = now; continue; }
      if (a.fast) { const d = now - (a.last || now); a.last = now; a.state.frame(Math.min(d || 16, 50)); }
      else if (slow) a.state.frame(Math.min(dt, 50));
    }
  };
  requestAnimationFrame(loop);

  /* banner — Conway's game of life (B3/S23) on the banner */
  const life = canvasAnim('c-life', (ctx, W, H) => {
    const S = W < 640 ? 12 : 10, cols = Math.ceil(W / S), rows = Math.ceil(H / S), N = cols * rows;
    let g = new Uint8Array(N), nx = new Uint8Array(N);
    const age = new Uint16Array(N);
    for (let i = 0; i < N; i++) g[i] = Math.random() < 0.3 ? 1 : 0;
    let acc = 0;

    const seed = (cx, cy, r, p) => {
      for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
        if (Math.random() >= p) continue;
        const i = ((y + rows) % rows) * cols + ((x + cols) % cols);
        if (!g[i]) { g[i] = 1; age[i] = 0; }
      }
    };
    function step() {
      let pop = 0;
      for (let y = 0; y < rows; y++) {
        const up = ((y + rows - 1) % rows) * cols, mid = y * cols, dn = ((y + 1) % rows) * cols;
        for (let x = 0; x < cols; x++) {
          const l = (x + cols - 1) % cols, r = (x + 1) % cols;
          const n = g[up + l] + g[up + x] + g[up + r] + g[mid + l] + g[mid + r] + g[dn + l] + g[dn + x] + g[dn + r];
          const i = mid + x, alive = n === 3 || (n === 2 && g[i]) ? 1 : 0;
          nx[i] = alive;
          age[i] = alive ? (g[i] ? Math.min(age[i] + 1, 999) : 0) : 0;
          pop += alive;
        }
      }
      [g, nx] = [nx, g];
      if (pop < N * 0.05) seed(Math.random() * cols | 0, Math.random() * rows | 0, 4, 0.5);
    }
    function draw() {
      ctx.clearRect(0, 0, W, H);
      for (const young of [false, true]) {
        ctx.beginPath();
        for (let i = 0; i < N; i++) if (g[i] && (age[i] < 2) === young)
          ctx.rect((i % cols) * S + 1, ((i / cols) | 0) * S + 1, S - 2, S - 2);
        ctx.fillStyle = young ? 'rgba(244,244,239,.36)' : 'rgba(244,244,239,.14)';
        ctx.fill();
      }
    }
    draw();
    return {
      frame(dt) { acc += dt; if (acc >= 120) { acc = 0; step(); draw(); } },   // only redraw on a new generation
      still: draw,
      poke(px, py) { seed(px / S | 0, py / S | 0, 1, 0.6); if (reduce) draw(); },
    };
  });
  const banner = document.querySelector('.banner');
  if (life && banner) banner.addEventListener('pointermove', e => {
    const r = life.cv.getBoundingClientRect();
    if (life.state) life.state.poke(e.clientX - r.left, e.clientY - r.top);
  });

  /* contact — a Galton board: 9 coin-flip bounces per ball pile up into a bell curve */
  canvasAnim('c-galton', (ctx, W, H) => {
    const R = 9, cx = W / 2, sp = Math.min(W * 0.88 / (R + 1), 22);
    const y0 = 12, y1 = H * 0.52, vsp = (y1 - y0) / R, bottom = H - 6, unit = 1.6;
    const cap = (bottom - y1 - 10) / unit, sigma = Math.sqrt(R) / 2;
    const pegX = (r, j) => cx + (j - r / 2) * sp;   // peg j of row r (row R = the bins)
    const counts = new Array(R + 1).fill(0);
    let balls = [], spawnT = 0, holdT = 0, full = false;

    const coin = () => (Math.random() < 0.5 ? 0 : 1);
    const pos = b => {
      if (b.r < R) {   // bouncing from peg (r, k) to peg (r + 1, k + d)
        const xa = pegX(b.r, b.k), xb = pegX(b.r + 1, b.k + b.d), ya = y0 + b.r * vsp;
        return [xa + (xb - xa) * b.p, ya + vsp * b.p - Math.sin(Math.PI * b.p) * vsp * 0.45 - 3];
      }
      const top = bottom - counts[b.k] * unit - 2;   // falling into bin k
      return [pegX(R, b.k), y1 - 3 + (top - y1 + 3) * b.p * b.p];
    };

    function draw() {
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(5,5,5,.45)';
      for (let r = 0; r < R; r++) for (let j = 0; j <= r; j++) {
        ctx.beginPath(); ctx.arc(pegX(r, j), y0 + r * vsp, 1.5, 0, 6.2832); ctx.fill();
      }
      const left = pegX(R, 0) - sp / 2, right = pegX(R, R) + sp / 2;
      ctx.strokeStyle = 'rgba(5,5,5,.18)'; ctx.lineWidth = 1; ctx.beginPath();
      for (let k = 0; k <= R + 1; k++) { ctx.moveTo(left + k * sp, y1 + 6); ctx.lineTo(left + k * sp, bottom); }
      ctx.moveTo(left, bottom); ctx.lineTo(right, bottom);
      ctx.stroke();
      ctx.fillStyle = 'rgba(5,5,5,.8)';
      counts.forEach((c, k) => { if (c) ctx.fillRect(pegX(R, k) - sp / 2 + 2.5, bottom - c * unit, sp - 5, c * unit); });
      // the normal curve N(R/2, R/4) these counts should approach
      const total = counts.reduce((a, c) => a + c, 0);
      if (total > 8) {
        ctx.setLineDash([3, 3]); ctx.strokeStyle = 'rgba(5,5,5,.55)'; ctx.beginPath();
        for (let u = -0.5; u <= R + 0.5; u += 0.1) {
          const f = Math.exp(-((u - R / 2) ** 2) / (2 * sigma * sigma)) / (sigma * Math.sqrt(2 * Math.PI));
          const x = pegX(R, u), y = bottom - total * f * unit;
          u === -0.5 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.stroke(); ctx.setLineDash([]);
      }
      ctx.fillStyle = '#050505';
      for (const b of balls) { const [x, y] = pos(b); ctx.beginPath(); ctx.arc(x, y, 2.2, 0, 6.2832); ctx.fill(); }
    }

    return {
      frame(dt) {
        if (!full && Math.max(...counts) >= cap) full = true;
        if (!full && (spawnT += dt) > 85) { spawnT = 0; balls.push({ r: 0, k: 0, d: coin(), p: 0 }); }
        for (const b of balls) {
          b.p += dt / (b.r < R ? 110 : 260);
          if (b.p < 1) continue;
          if (b.r < R) { b.k += b.d; b.r++; b.p = 0; b.d = coin(); }
          else { counts[b.k]++; b.done = true; }
        }
        balls = balls.filter(b => !b.done);
        if (full && !balls.length && (holdT += dt) > 1400) { counts.fill(0); full = false; holdT = 0; }
        draw();
      },
      still() {
        for (let i = 0; i < 130; i++) { let k = 0; for (let r = 0; r < R; r++) k += coin(); counts[k]++; }
        draw();
      },
    };
  });

  /* education — sorting algorithms at work: quicksort, insertion sort and selection sort, in turn */
  canvasAnim('c-sort', (ctx, W, H) => {
    const N = 24, STEP = 32, SWEEP = 25, PAD = 12;
    const swap = (A, i, j) => { [A[i], A[j]] = [A[j], A[i]]; };
    function* quick(A, lo = 0, hi = A.length - 1) {   // Lomuto partition
      if (lo >= hi) return;
      let i = lo;
      for (let j = lo; j < hi; j++) { yield [j, hi]; if (A[j] < A[hi]) swap(A, i++, j); }
      swap(A, i, hi); yield [i, hi];
      yield* quick(A, lo, i - 1);
      yield* quick(A, i + 1, hi);
    }
    function* insertion(A) {
      for (let i = 1; i < A.length; i++)
        for (let j = i; j > 0; j--) { yield [j - 1, j]; if (A[j - 1] > A[j]) swap(A, j - 1, j); else break; }
    }
    function* selection(A) {
      for (let i = 0; i < A.length - 1; i++) {
        let m = i;
        for (let j = i + 1; j < A.length; j++) { yield [m, j]; if (A[j] < A[m]) m = j; }
        swap(A, i, m); yield [i, m];
      }
    }
    const ALGOS = [quick, insertion, selection];
    let A, run, hl, phase, t, swept, algo = Math.random() * ALGOS.length | 0;

    function reset() {
      A = Array.from({ length: N }, (_, i) => i + 1);
      for (let i = N - 1; i > 0; i--) swap(A, i, Math.random() * (i + 1) | 0);
      algo = (algo + 1) % ALGOS.length;
      run = ALGOS[algo](A); phase = 'sort'; hl = []; t = 0; swept = 0;
    }
    reset();
    function draw() {
      ctx.clearRect(0, 0, W, H);
      const bw = (W - 2 * PAD) / N;
      A.forEach((v, i) => {
        const h = v / N * (H - 2 * PAD);
        ctx.fillStyle = hl.includes(i) ? '#050505' : i < swept ? 'rgba(5,5,5,.75)' : 'rgba(5,5,5,.28)';
        ctx.fillRect(PAD + i * bw + 1, H - PAD - h, bw - 2, h);
      });
    }
    return {
      frame(dt) {
        t += dt;
        if (phase === 'sort') {
          while (t > STEP) {
            t -= STEP;
            const r = run.next();
            if (r.done) { phase = 'sweep'; hl = []; t = 0; break; }
            hl = r.value;
          }
        } else {   // sorted: sweep across it once, then shuffle and run the next algorithm
          swept = t / SWEEP;
          if (t > N * SWEEP + 1200) reset();
        }
        draw();
      },
      still() { A.sort((a, b) => a - b); swept = N; hl = []; draw(); },
    };
  });

  /* ───────── project covers: paper-on-ink, animated even with reduced motion ───────── */
  const paper = a => `rgba(244,244,239,${a})`;
  const MONO = '"Space Mono", ui-monospace, monospace';
  const hash = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };

  /* Molinete-AI — the model writing the Quijote word by word, with its attention arcs */
  canvasAnim('c-molinete', (ctx, W, H) => {
    const WORDS = ('En un lugar de la Mancha, de cuyo nombre no quiero acordarme, no ha mucho tiempo que vivía ' +
      'un hidalgo de los de lanza en astillero, adarga antigua, rocín flaco y galgo corredor.').split(' ');
    const FONT = `13px ${MONO}`, GAP = 9, BASE = H * 0.78, PAD = 18, CTX = 7, CHAR = 55;
    let xs = [], ws = [];
    const layout = () => {
      ctx.font = FONT; xs = []; ws = [];
      let x = 0;
      for (const w of WORDS) { const m = ctx.measureText(w).width; xs.push(x); ws.push(m); x += m + GAP; }
    };
    layout();
    if (document.fonts) document.fonts.ready.then(layout);
    let i = 0, t = 0, phase = 'type', off = 0;

    // softmax over the previous CTX words: pseudo-random scores plus a bias towards recent words
    const attn = i => {
      const e = [];
      for (let j = 1; j <= Math.min(i, CTX); j++) e.push(Math.exp(hash(i, j) * 3 - j * 0.25));
      const s = e.reduce((a, b) => a + b, 0);
      return e.map(v => v / s);
    };
    function draw(snap) {
      ctx.clearRect(0, 0, W, H);
      const target = Math.max(0, xs[i] + ws[i] - (W - 2 * PAD));
      off = snap ? target : off + (target - off) * 0.08;
      const X = j => PAD - off + xs[j];
      const typed = phase === 'type' ? Math.min(WORDS[i].length, Math.floor(t / CHAR)) : WORDS[i].length;

      if (phase !== 'type' && i > 0) {
        const a = phase === 'attend' ? Math.min(1, t / 350) : 1, xa = X(i) + ws[i] / 2, y = BASE - 16;
        attn(i).forEach((p, k) => {
          const j = i - 1 - k, xb = X(j) + ws[j] / 2;
          ctx.beginPath(); ctx.moveTo(xa, y);
          ctx.quadraticCurveTo((xa + xb) / 2, y - 10 - (xa - xb) * 0.34, xb, y);
          ctx.strokeStyle = paper(a * (0.15 + p * 0.85)); ctx.lineWidth = 0.6 + p * 3.2; ctx.stroke();
        });
      }
      ctx.font = FONT;
      for (let j = 0; j <= i; j++) {
        const x = X(j);
        if (x > W || x + ws[j] < 0) continue;
        ctx.fillStyle = paper(j === i ? 1 : 0.5);
        ctx.fillText(j === i ? WORDS[j].slice(0, typed) : WORDS[j], x, BASE);
      }
      if (phase === 'type') {
        ctx.fillStyle = paper(0.9);
        ctx.fillRect(X(i) + ctx.measureText(WORDS[i].slice(0, typed)).width + 2, BASE - 11, 7, 13);
      }
    }
    return {
      frame(dt) {
        t += dt;
        if (phase === 'type' && t > WORDS[i].length * CHAR + 120) { phase = 'attend'; t = 0; }
        else if (phase === 'attend' && t > 900) {
          if (i < WORDS.length - 1) { i++; phase = 'type'; } else phase = 'rest';
          t = 0;
        } else if (phase === 'rest' && t > 2200) { i = 0; off = 0; phase = 'type'; t = 0; }
        draw();
      },
      still() { i = 9; phase = 'rest'; draw(true); },
    };
  }, { always: true });

  /* Sanghelios — blood stock so far and a 14-day forecast with its uncertainty band */
  canvasAnim('c-sanghelios', (ctx, W, H) => {
    const top = 18, bot = H - 18, left = 12, nowX = W * 0.6, HIST = 30, FC = 14, TH = 0.34;
    const pxDay = (nowX - left) / HIST;
    const trend = d => 0.52 + 0.2 * Math.sin(d * 0.21) + 0.11 * Math.sin(d * 0.53 + 1.3);
    const obs = d => trend(d) + (hash(d, 7) - 0.5) * 0.1;   // what was measured on day d
    const Y = v => top + (1 - v) * (bot - top);
    let now = 40 + Math.random() * 60, pulse = 0;

    function draw() {
      ctx.clearRect(0, 0, W, H);
      const X = d => nowX + (d - now) * pxDay, d0 = Math.floor(now);
      const vNow = obs(d0) + (obs(d0 + 1) - obs(d0)) * (now - d0);
      const fc = d => trend(d) + (vNow - trend(now)) * Math.exp(-(d - now) / 2);
      const band = d => 0.025 + 0.012 * (d - now);

      ctx.setLineDash([3, 4]); ctx.lineWidth = 1;
      ctx.strokeStyle = paper(0.4); ctx.beginPath(); ctx.moveTo(left, Y(TH)); ctx.lineTo(W - left, Y(TH)); ctx.stroke();
      ctx.strokeStyle = paper(0.22); ctx.beginPath(); ctx.moveTo(nowX, top - 8); ctx.lineTo(nowX, bot); ctx.stroke();
      ctx.setLineDash([]);

      ctx.beginPath();   // uncertainty band
      for (let d = now; d <= now + FC; d += 0.25) ctx.lineTo(X(d), Y(fc(d) + band(d)));
      for (let d = now + FC; d >= now; d -= 0.25) ctx.lineTo(X(d), Y(fc(d) - band(d)));
      ctx.fillStyle = paper(0.1); ctx.fill();

      ctx.setLineDash([4, 3]); ctx.strokeStyle = paper(0.85); ctx.lineWidth = 1.2; ctx.beginPath();
      for (let d = now; d <= now + FC; d += 0.25) ctx.lineTo(X(d), Y(fc(d)));
      ctx.stroke(); ctx.setLineDash([]);

      ctx.strokeStyle = paper(0.9); ctx.lineWidth = 1.3; ctx.beginPath();
      for (let d = Math.ceil(now - HIST); d <= d0; d++) ctx.lineTo(X(d), Y(obs(d)));
      ctx.lineTo(nowX, Y(vNow)); ctx.stroke();
      ctx.fillStyle = paper(0.55);
      for (let d = Math.ceil(now - HIST); d <= d0; d++) { ctx.beginPath(); ctx.arc(X(d), Y(obs(d)), 1.3, 0, 6.2832); ctx.fill(); }

      // first day the forecast drops below the shortage line
      for (let d = now; d <= now + FC; d += 0.25) {
        if (fc(d) >= TH) continue;
        const x = X(d), y = Y(fc(d)), p = pulse % 1;
        ctx.strokeStyle = paper(1 - p); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, 3 + p * 9, 0, 6.2832); ctx.stroke();
        ctx.fillStyle = paper(1); ctx.beginPath(); ctx.arc(x, y, 2.4, 0, 6.2832); ctx.fill();
        break;
      }
    }
    return {
      frame(dt) { now += dt / 650; pulse += dt / 1100; draw(); },
      still: draw,
    };
  }, { always: true });

  /* ───────── page figures (one strip per page, ink on paper) ───────── */
  const isEs = () => document.documentElement.lang === 'es';

  /* home, under "about me" — thousands of pixels swirl, assemble into a figure (cats
     and maths), morph into the next one, burst, and start over. Figures keep moving once
     formed: tails swish, eyes blink and follow the cursor, the 3D ones turn. Every pixel
     has its own brightness, so the figures are shaded. The cursor pushes the pixels. */
  // the kitten photo, already turned into a small brightness grid with the background masked out
  // (byte 0 = width, byte 1 = height, then one byte per cell, 0 = not cat)
  // and the typing cat GIF: 13 frames of a 4-bit brightness grid (bytes 0-2 = width, height, frames)
  const here = document.currentScript.src;
  const load = (file, min) => fetch(new URL(file, here)).then(r => r.ok ? r.arrayBuffer() : null)
    .then(b => b && b.byteLength > min ? new Uint8Array(b) : null).catch(() => null);
  // and the cat watching the starry night, for the diffusion figure (width, height, one brightness byte per cell)
  let KIT = null, TYP = null, SKY = null;
  load('kitten.bin', 2).then(b => { KIT = b; });
  load('starry-cat.bin', 2).then(b => { SKY = b; });
  load('typing-cat.bin', 3).then(b => { TYP = b; });
  const stage = { root: document.getElementById('pixels') };

  const hello = canvasAnim('c-hello', (ctx, W, H) => {
    const ease = t => 1 - Math.pow(1 - Math.min(Math.max(t, 0), 1), 3);
    const BEBAS = '"Bebas Neue", Impact, sans-serif';
    const SERIF = '"DM Serif Display", "Cambria Math", "Times New Roman", serif';
    const fontOk = () => !document.fonts || (document.fonts.check(`40px ${BEBAS}`) && document.fonts.check(`40px ${SERIF}`));
    const TAU = Math.PI * 2, sq = x => x * x, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
    const frac = x => x - Math.floor(x);

    const N = Math.round(Math.min(W > 900 ? 12000 : 7000, W * H / 20));
    const G = Math.max(3, Math.round(Math.sqrt(W * H / N * 0.45)));   // grid step: one pixel per cell
    const mouse = { x: -1e4, y: -1e4 };

    /* ── drawing on a hidden canvas, in a design box scaled to the strip ── */
    const off = document.createElement('canvas'), o = off.getContext('2d', { willReadFrequently: true });
    off.width = Math.ceil(W); off.height = Math.ceil(H);
    let K = 1, OX = 0, OY = 0;
    const fit = (bw, bh, mw = 0.94, mh = 0.92) => { K = Math.min(W * mw / bw, H * mh / bh); OX = (W - bw * K) / 2; OY = (H - bh * K) / 2; return { K, OX, OY }; };
    const px = () => { K = 1; OX = OY = 0; };
    const lw = m => { o.lineWidth = m * G / K; };   // line width in grid steps, whatever the scale
    const stroke = (c, m, f) => { o.strokeStyle = c; lw(m); o.beginPath(); f(); o.stroke(); };

    // parts are [id, draw, cut]: each is drawn alone and sampled on the grid, later parts over earlier ones.
    // A point keeps its brightness (red channel) and its place in design units (u, v).
    function raster(parts) {
      const cw = off.width, ch = off.height, cells = new Map();
      for (const [id, draw, cut] of parts) {
        o.setTransform(1, 0, 0, 1, 0, 0); o.clearRect(0, 0, cw, ch);
        o.globalCompositeOperation = 'source-over'; o.fillStyle = o.strokeStyle = '#fff';
        o.lineCap = o.lineJoin = 'round'; o.setLineDash([]);
        o.setTransform(K, 0, 0, K, OX, OY); draw();
        const d = o.getImageData(0, 0, cw, ch).data;
        for (let y = G / 2 | 0; y < ch; y += G) for (let x = G / 2 | 0; x < cw; x += G) {
          const i = (y * cw + x) * 4;
          if (d[i + 3] > 140) { const key = y * cw + x; if (cut) cells.delete(key); else cells.set(key, { x, y, b: d[i] / 255, id, u: (x - OX) / K, v: (y - OY) / K }); }
        }
      }
      return [...cells.values()];
    }

    const rot = (u, v, cx, cy, a) => { const c = Math.cos(a), s = Math.sin(a); return [cx + (u - cx) * c - (v - cy) * s, cy + (u - cx) * s + (v - cy) * c]; };
    const twitch = (s, per, ph) => { const x = (s + ph) % per; return x < 0.32 ? Math.sin(x / 0.32 * Math.PI) : 0; };
    const put = (q, tf, u, v, b) => { q.X = tf.OX + u * tf.K; q.Y = tf.OY + v * tf.K; q.B = b; };
    // a small 3D camera: turn about the vertical axis, tilt towards the viewer
    const cam = (x, y, z, yaw, tilt) => {
      const c = Math.cos(yaw), s = Math.sin(yaw), x1 = x * c - y * s, y1 = x * s + y * c;
      return [x1, -z * Math.cos(tilt) + y1 * Math.sin(tilt), y1];   // screen x, screen y, depth (bigger = nearer)
    };
    const disk = (out, r, add) => { for (let dy = -r; dy <= r; dy += G * 0.8) for (let dx = -r; dx <= r; dx += G * 0.8) if (dx * dx + dy * dy <= r * r) out.push(add(dx, dy)); };

    const FIGS = [
      (() => {   // a kitten from a photo: every pixel takes the photo's brightness there. It meows
                 // (the jaw drops and the word pops out of its mouth), its ears twitch, its tail sways.
        let tf;
        const jaw = s => { const p = frac(s / 2.6); return p < 0.55 ? Math.sin(p / 0.55 * Math.PI) : 0; };
        return {
          name: ['a kitten, meowing', 'un gatito maullando'],
          hold: 7000,
          ok: () => !!KIT,
          gen() {
            const w = KIT[0], h = KIT[1], at = (x, y) => KIT[2 + clamp(y, 0, h - 1) * w + clamp(x, 0, w - 1)];
            tf = fit(w + 70, h, 0.96, 0.94);   // room on the right for the meow
            const ox = OX, cells = new Map();
            const key = (x, y) => y * 1e5 + x;
            for (let y = G / 2 | 0; y < H; y += G) for (let x = G / 2 | 0; x < W; x += G) {
              const u = (x - ox) / K, v = (y - OY) / K;
              if (u < 0 || v < 0 || u >= w - 1 || v >= h - 1) continue;
              const x0 = u | 0, y0 = v | 0, fx = u - x0, fy = v - y0;
              const a = at(x0, y0), b = at(x0 + 1, y0), c = at(x0, y0 + 1), d = at(x0 + 1, y0 + 1);
              if (!(fx < 0.5 ? (fy < 0.5 ? a : c) : (fy < 0.5 ? b : d))) continue;   // the mask: nearest sample
              const lum = ((a || b || c || d) && (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy) / 255;
              const id = v > 132 && u < 26 ? 4 : v < 34 && u < 36 ? 2 : v < 44 && u > 80 ? 3 : v < 78 ? 1 : 0;
              cells.set(key(x, y), { x, y, u, v, b: 0.08 + 0.8 * Math.pow(lum, 1.25), id });
            }
            const whisk = (id, list) => [id, () => stroke('#f2f2f2', 0.7, () => list.forEach(([a, b, c, d, e, f]) => { o.moveTo(a, b); o.quadraticCurveTo(c, d, e, f); }))];
            for (const q of raster([
              whisk(5, [[46, 43, 24, 38, 3, 41], [46, 45, 24, 45, 2, 51], [47, 47, 26, 52, 7, 59]]),
              whisk(6, [[64, 43, 86, 39, 108, 43], [64, 45, 86, 47, 107, 53], [63, 47, 84, 54, 101, 62]]),
            ])) if (!cells.has(key(q.x, q.y)) || q.u < 30 || q.u > 82) cells.set(key(q.x, q.y), q);
            const meow = isEs() ? 'MIAU!' : 'MEOW!';
            for (const q of raster([[7, () => {
              o.save(); o.translate(w + 40, 34); o.rotate(-0.12);
              o.font = `30px ${BEBAS}`; o.textAlign = 'center'; o.textBaseline = 'middle'; o.fillStyle = '#fff'; o.fillText(meow, 0, 0);
              o.restore();
            }]])) cells.set(key(q.x, q.y), q);
            return [...cells.values()];
          },
          move(q, s) {
            let u = q.u, v = q.v, b = q.b;
            const op = jaw(s);
            if (q.id === 7) {   // the word comes out of the mouth, grows, and fades
              const k = ease(op * 1.6);
              u = 56 + (u - 56) * k; v = 52 + (v - 52) * k; b *= Math.min(1, op * 2.2);
              put(q, tf, u, v, b); return;
            }
            // smooth weights instead of hard regions, so nothing tears: each part bends a little more towards its tip
            const hw = clamp((92 - v) / 24, 0, 1);                                     // head
            const wl = clamp((36 - v) / 16, 0, 1) * clamp((40 - u) / 14, 0, 1);         // left ear
            const wr = clamp((46 - v) / 16, 0, 1) * clamp((u - 76) / 14, 0, 1);         // right ear
            const wt = clamp((v - 128) / 12, 0, 1) * clamp((30 - u) / 14, 0, 1);        // tail
            if (q.id === 5) [u, v] = rot(u, v, 46, 45, 0.06 * Math.sin(s * 2.4));
            else if (q.id === 6) [u, v] = rot(u, v, 64, 45, -0.06 * Math.sin(s * 2.4 + 0.7));
            else {
              if (v > 47) {   // the jaw drops
                const A = 6 * op * Math.exp(-sq((u - 55) / 16));
                v += v <= 66 ? A * (v - 47) / 19 : A * Math.max(0, 1 - (v - 66) / 14);
              }
              if (wl) [u, v] = rot(u, v, 34, 36, -0.3 * twitch(s, 3.4, 0.6) * wl);
              if (wr) [u, v] = rot(u, v, 84, 44, 0.3 * twitch(s, 4.1, 2.2) * wr);
              if (wt) [u, v] = rot(u, v, 30, 148, 0.35 * Math.sin(s * 2.1) * wt);
              u = 56 + (u - 56) * (1 + 0.015 * Math.sin(s * 1.7) * (1 - hw));   // breathing
            }
            if (hw) { [u, v] = rot(u, v, 55, 92, 0.045 * Math.sin(s * 0.9) * hw); v -= 1.6 * op * hw; }
            put(q, tf, u, v, b);
          },
        };
      })(),

      (() => {   // the typing cat GIF, played on the pixels: they stay put and each one changes
                 // brightness frame by frame, so the paws hammer the keyboard. The black cat is drawn
                 // bright (it is the subject), the laptop is a dim ghost, the white paws are the brightest.
        let w, h, nf;
        return {
          name: ['a cat, coding', 'un gato programando'],
          hold: 6500,
          ok: () => !!TYP,
          gen(budget) {
            w = TYP[0]; h = TYP[1]; nf = TYP[2];
            const val = (f, i) => { const n = 6 + f * w * h + i, by = TYP[n >> 1]; return (n & 1 ? by & 15 : by >> 4) / 15; };
            fit(w, h, 0.96, 0.94);
            // too many cells for the pixels we have? widen the grid evenly rather than leave holes
            let st = G, pts = [];
            for (let tries = 0; tries < 4; tries++) {
              pts = [];
              for (let y = st / 2; y < H; y += st) for (let x = st / 2; x < W; x += st) {
              const u = (x - OX) / K - 0.5, v = (y - OY) / K - 0.5;
              if (u < 0 || v < 0 || u >= w - 1 || v >= h - 1) continue;
              const x0 = u | 0, y0 = v | 0, fx = u - x0, fy = v - y0, i = y0 * w + x0;
              const near = i + (fx < 0.5 ? 0 : 1) + (fy < 0.5 ? 0 : w);
              const bs = new Float32Array(nf); let any = false;
              for (let f = 0; f < nf; f++) {
                if (!val(f, near)) continue;   // outside the cat and the laptop in this frame
                bs[f] = (val(f, i) * (1 - fx) + val(f, i + 1) * fx) * (1 - fy) + (val(f, i + w) * (1 - fx) + val(f, i + w + 1) * fx) * fy;
                any = true;
              }
              if (any) pts.push({ x, y, bs });
              }
              if (pts.length <= budget) break;
              st *= Math.sqrt(pts.length / budget) * 1.02;
            }
            return pts;
          },
          move(q, s) {
            const ft = s * 12.5, f0 = Math.floor(ft) % nf, fr = ft - Math.floor(ft);
            q.X = q.x; q.Y = q.y; q.B = q.bs[f0] * (1 - fr) + q.bs[(f0 + 1) % nf] * fr;
          },
        };
      })(),

      (() => {   // a qubit on the Bloch sphere: the ball's outline, its equator, the meridian
                 // through the state and the drop to the equator (so θ and φ can be read off), |0⟩ and |1⟩ at the poles.
                 // The state vector, an arrow, precesses and nods; its tip leaves a spiral trail. The ball turns.
        let cx, cy, S, HL, HW, yaw = 0, lastS = -1, th = 0, ph = 0, v = [0, 0, 1];
        let O = [0, 0], tip = [0, 0, 0], u = [0, 1], base = [0, 0];
        const T = 300, DT = 0.02, TILT = 0.36;
        const ang = s => [1.15 + 0.8 * Math.sin(s * 0.45), s * 1.7];
        const vec = (t, p) => [Math.sin(t) * Math.cos(p), Math.sin(t) * Math.sin(p), Math.cos(t)];
        const P = (x, y, z) => { const [a, b, d] = cam(x, y, z, yaw, TILT); return [cx + a * S, cy + b * S, d]; };
        const near = d => 0.5 + 0.5 * d;   // 0 at the back, 1 at the front
        return {
          name: ['a qubit on the Bloch sphere', 'un qubit en la esfera de Bloch'],
          hold: 7500,
          gen() {
            px(); cx = W / 2; cy = H / 2 + H * 0.01; S = Math.min(H * 0.31, W * 0.3); HL = G * 5.5; HW = G * 2.6;
            const pts = [], st = G * 0.8, nc = Math.round(TAU * S / st);
            for (let i = 0; i < nc; i++) pts.push({ k: 0, a: i / nc * TAU });   // the outline of the ball
            for (let i = 0; i < nc; i++) pts.push({ k: 1, a: i / nc * TAU }, { k: 2, a: i / nc * TAU });   // equator, and the meridian through the state
            for (let f = -1.18, i = 0; f <= 1.18; f += st / S, i++) if (i % 3 < 2) pts.push({ k: 4, p: [0, 0, f], b: 0.32 });   // z axis, dashed
            for (let f = -1, i = 0; f <= 1; f += st / S, i++) if (i % 3 === 0) pts.push({ k: 4, p: [f, 0, 0], b: 0.2 }, { k: 4, p: [0, f, 0], b: 0.2 });   // x and y, dotted
            for (let f = 0; f <= 1; f += st / S * 0.5) for (const w of [-0.45, 0.45]) pts.push({ k: 5, f, w });   // the shaft
            for (let a = 0; a <= HL; a += G * 0.6) for (let b = -HW; b <= HW; b += G * 0.6) if (Math.abs(b) <= HW * (1 - a / HL) + 0.01) pts.push({ k: 6, a, b });   // the head
            for (let j = 0; j < T; j++) pts.push({ k: 7, j });   // the trail
            for (let f = 0, i = 0; f <= 1; f += st / S, i++) if (i % 2 === 0) pts.push({ k: 8, f }, { k: 9, f });   // the drop to the equator, and its foot
            const txt = (lab, str, size, font) => { for (const q of raster([[0, () => { o.font = `${size}px ${font}`; o.textAlign = 'center'; o.textBaseline = 'middle'; o.fillText(str, W / 2, H / 2); }]])) pts.push({ k: 12, lab, dx: q.x - W / 2, dy: q.y - H / 2 }); };
            txt(0, '|0⟩', H * 0.12, SERIF); txt(1, '|1⟩', H * 0.12, SERIF);
            return pts;
          },
          move(q, s) {
            if (s !== lastS) {
              lastS = s; yaw = s * 0.22 + 0.5;
              [th, ph] = ang(s); v = vec(th, ph);
              O = P(0, 0, 0); tip = P(...v);
              const dx = tip[0] - O[0], dy = tip[1] - O[1], L = Math.hypot(dx, dy) || 1;
              u = [dx / L, dy / L];
              const hl = Math.min(HL, L * 0.45);
              base = [tip[0] - u[0] * hl, tip[1] - u[1] * hl];
            }
            let x, y, d;
            switch (q.k) {
              case 0: x = cx + S * Math.cos(q.a); y = cy + S * Math.sin(q.a); q.B = 0.3 + 0.25 * Math.max(0, -Math.cos(q.a + 0.8)); break;   // lit from the upper left
              case 1: [x, y, d] = P(Math.cos(q.a), Math.sin(q.a), 0); q.B = 0.12 + 0.55 * near(d); break;
              case 2: [x, y, d] = P(Math.sin(q.a) * Math.cos(ph), Math.sin(q.a) * Math.sin(ph), Math.cos(q.a)); q.B = 0.05 + 0.3 * near(d); break;
              case 4: [x, y] = P(...q.p); q.B = q.b; break;
              case 5: x = O[0] + (base[0] - O[0]) * q.f - u[1] * q.w * G; y = O[1] + (base[1] - O[1]) * q.f + u[0] * q.w * G; q.B = 1; break;
              case 6: { const k = Math.min(1, Math.hypot(tip[0] - base[0], tip[1] - base[1]) / HL); x = base[0] + u[0] * q.a * k - u[1] * q.b * k; y = base[1] + u[1] * q.a * k + u[0] * q.b * k; q.B = 1; break; }
              case 7: { const [a, b] = ang(s - (q.j + 1) * DT); [x, y, d] = P(...vec(a, b)); q.B = 0.9 * Math.pow(1 - q.j / T, 1.4) * (0.35 + 0.65 * near(d)); break; }
              case 8: [x, y] = P(v[0], v[1], v[2] * q.f); q.B = 0.4; break;
              case 9: [x, y] = P(v[0] * q.f, v[1] * q.f, 0); q.B = 0.4; break;
              default: { const p = P(0, 0, q.lab ? -1.26 : 1.26); x = p[0] + q.dx; y = p[1] + q.dy; q.B = 0.9; }
            }
            q.X = x; q.Y = y;
          },
        };
      })(),

      (() => {   // one neuron in 3D, laid along the strip and turning slowly about its axon, so its
                 // branches pass in front of and behind each other. It grows from the soma out; then it fires:
                 // the spike runs down the axon into the terminal arbor, and a faint echo runs up the dendrites.
        const PER = 2.2, FIRE = 2.6;
        let s0 = null, lastS = -1, S = 1, cx = 0, cy = 0, rot = [1, 0, 1, 0], maxL = 1, DM = 1;
        return {
          name: ['a neuron in 3D', 'una neurona en 3D'],
          hold: 9000,
          gen() {
            px(); s0 = null; lastS = -1;
            S = H * 0.4; cx = W / 2; cy = H / 2;
            const rnd = Math.random, XL = W / 2 / S * 0.9, pts = [], st = G * 0.75 / S;
            const unit = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
            const jit = (d, k) => unit([d[0] + (rnd() - 0.5) * k, d[1] + (rnd() - 0.5) * k, d[2] + (rnd() - 0.5) * k]);
            const line = (a, b, L0, k, br) => {
              const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), m = Math.max(1, Math.round(len / st));
              for (let i = 1; i <= m; i++) { const t = i / m; pts.push({ k, p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], L: L0 + len * t, b: br }); }
              return len;
            };
            const tree = (p, d, len, dep, maxD, L, k, spread, br) => {
              const m = Math.max(2, Math.round(len / (st * 5)));
              for (let i = 0; i < m; i++) { d = jit(d, 0.3); const q = [p[0] + d[0] * len / m, p[1] + d[1] * len / m, p[2] + d[2] * len / m]; L += line(p, q, L, k, br); p = q; }
              if (dep >= maxD) {   // axon tips end in boutons
                if (k === 2) for (let j = 0; j < 5; j++) pts.push({ k: 3, p: [p[0] + (rnd() - 0.5) * 0.03, p[1] + (rnd() - 0.5) * 0.03, p[2] + (rnd() - 0.5) * 0.03], L, b: 1 });
                return;
              }
              for (let i = 0; i < 2; i++) tree(p, jit(d, spread), len * (0.62 + rnd() * 0.15), dep + 1, maxD, L, k, spread, br * 0.92);
            };
            const sx = -XL * 0.6, rS = 0.1;
            const NS = Math.round(4 * Math.PI * sq(rS * S) / sq(G * 0.7)), gold = Math.PI * (3 - Math.sqrt(5));
            for (let i = 0; i < NS; i++) { const z = 1 - 2 * (i + 0.5) / NS, r = Math.sqrt(1 - z * z); pts.push({ k: 1, p: [sx + rS * r * Math.cos(i * gold), rS * z, rS * r * Math.sin(i * gold)], L: 0, b: 1 }); }
            for (let i = 0; i < 7; i++) {   // dendrites: all round the soma, except where the axon leaves
              const d = unit([-0.4 - rnd() * 0.8, (rnd() - 0.5) * 2.2, (rnd() - 0.5) * 2.2]);
              tree([sx + d[0] * rS, d[1] * rS, d[2] * rS], d, 0.3 + rnd() * 0.12, 0, 4, rS, 0, 1.0, 0.95);
            }
            // the axon, wandering gently along the strip, with two collaterals and an arbor at the end
            const ex = XL * 0.8, NA = 150, ph = rnd() * 6;
            let prev = [sx + rS, 0, 0], L = rS;
            for (let i = 1; i <= NA; i++) {
              const t = i / NA, p = [sx + rS + (ex - sx - rS) * t, 0.1 * Math.sin(t * 5 + ph) * Math.sin(t * Math.PI), 0.1 * Math.cos(t * 4 + ph) * Math.sin(t * Math.PI)];
              L += line(prev, p, L, 2, 0.8); prev = p;
              if (i === 50 || i === 95) tree(p, unit([0.5, i === 50 ? 1 : -1, rnd() - 0.5]), 0.28, 1, 3, L, 2, 1.0, 0.7);
            }
            tree(prev, [1, 0, 0], 0.2, 0, 4, L, 2, 1.3, 0.8);
            maxL = 0; DM = 0;
            for (const q of pts) { maxL = Math.max(maxL, q.L); if (q.k === 0) DM = Math.max(DM, q.L); }
            return pts;
          },
          move(q, s) {
            if (s0 === null) s0 = s;
            const e = s - s0;
            if (s !== lastS) { lastS = s; const a = e * 0.45, b = 0.22 * Math.sin(e * 0.37); rot = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)]; }
            const [ca, sa, cb, sb] = rot, [x, y, z] = q.p;
            const y1 = y * ca - z * sa, z1 = y * sa + z * ca, x2 = x * cb + z1 * sb, z2 = -x * sb + z1 * cb, pp = 6 / (6 - z2);
            q.X = cx + x2 * S * pp; q.Y = cy + y1 * S * pp;
            const tg = q.L / maxL * 2.2;
            if (e < tg) { q.B = 0; return; }   // not grown yet
            let b = q.b * (0.3 + 0.7 * clamp(0.5 + z1 * 1.2, 0, 1));   // nearer is brighter
            if (e - tg < 0.08 && q.k !== 1) b = 1;   // the growth cone
            if (e > FIRE) {
              const c = (e - FIRE) % PER;
              if (q.k === 1) b += 0.6 * Math.exp(-sq(c / 0.08));
              else if (q.k === 0) b += 0.35 * Math.exp(-sq((q.L - c / 0.5 * DM) / 0.08));
              else {
                const pos = c / 0.9 * maxL;
                b += 0.9 * Math.exp(-sq((q.L - pos) / 0.12));
                if (q.k === 3 && pos > q.L) b += 0.5 * Math.exp(-(pos - q.L) / 0.5);
              }
            }
            q.B = clamp(b, 0, 1);
          },
        };
      })(),

      (() => {   // a black hole: a hot, thin disk orbiting it (faster inside), the near side crossing in front of
                 // the shadow, the far side lensed into a halo hugging it, the side coming at us brighter
        let cx, cy, Rs;
        return {
          name: ['a black hole, feeding', 'un agujero negro comiendo'],
          hold: 5500,
          gen(budget) {
            px(); cx = W / 2; cy = H / 2; Rs = Math.min(H * 0.2, W * 0.11);
            const n = Math.min(budget, 10000), pts = [];
            for (let i = 0; i < n; i++) {
              if (i < n * 0.6) { const r = Rs * (1.55 + 3.4 * Math.pow(Math.random(), 1.7)); pts.push({ k: 0, r, a: Math.random() * TAU, b: 0.3 + 0.7 * Math.pow(Rs * 1.55 / r, 1.1) }); }
              else if (i < n * 0.94) { const r = Rs * (1.05 + 0.75 * Math.pow(Math.random(), 2.2)); pts.push({ k: 1, r, a: Math.random() * TAU, b: 0.25 + 0.75 * Math.pow(Rs * 1.05 / r, 3) }); }
              else pts.push({ k: 2, r: Rs * (1 + 0.035 * Math.random()), a: Math.random() * TAU });
            }
            return pts;
          },
          move(q, s) {
            const a = q.a + s * 2.2 * Math.pow(Rs * 1.55 / q.r, 1.5) * (q.k === 2 ? 0.5 : 1);
            const c = Math.cos(a), sn = Math.sin(a), dop = 0.25 + 0.75 * sq(0.5 + 0.5 * c);
            q.X = cx + q.r * c;
            if (q.k === 0) {
              q.Y = cy + q.r * sn * 0.18;
              q.B = sn < 0 && sq(q.X - cx) + sq(q.Y - cy) < Rs * Rs ? 0 : q.b * dop;   // the far side hides behind the shadow
            } else if (q.k === 1) {
              q.Y = cy + q.r * sn * 0.95;
              q.B = q.b * (0.2 + 0.8 * Math.abs(sn)) * dop;
            } else {
              q.Y = cy + q.r * sn; q.B = 0.75 + 0.25 * Math.sin(s * 9 + q.a * 7);
            }
          },
        };
      })(),

      (() => {   // a diffusion model, sampling: the screen starts as pure static, and step by step (t from 1000 down
                 // to 0) the noise is taken out until a picture is left: a cat watching a Van Gogh starry night.
                 // Each step mixes the clean image and fresh noise, x_t = √ᾱ x₀ + √(1−ᾱ) ε, with a cosine ᾱ; the
                 // pixels also shiver in place by the same amount. Underneath, a bar with the progress.
        let s0 = 0, step = -1, ab = 0, prog = 0, bar;
        const NS = 50;
        const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(TAU * Math.random());
        const hash = (i, k) => frac(Math.sin(i * 12.9898 + k * 78.233) * 43758.5453);
        return {
          name: ['a diffusion model, imagining', 'un modelo de difusión imaginando'],
          hold: 9500,
          ok: () => !!SKY,
          gen(budget) {
            s0 = t / 1000; step = -1;
            px();
            const pts = [], band = H * 0.86, yb = H * 0.93;
            // the bar: a dotted track, ticks every 100 steps, the filled part, and a bright head
            const xa = W * 0.04, xb = W * 0.96, st = G * 0.8;
            bar = [xa, xb, yb];
            for (let x = xa; x <= xb; x += st) for (const dy of [-0.5, 0.5]) pts.push({ k: 2, f: (x - xa) / (xb - xa), dy: dy * G });
            for (let i = 0; i <= 10; i++) for (const dy of [2, 3]) pts.push({ k: 3, x: xa + (xb - xa) * i / 10, y: yb + dy * G * (i % 5 ? 0.8 : 1.1), big: i % 5 === 0 });
            disk(pts, G * 1.9, (dx, dy) => ({ k: 4, dx, dy }));
            // the image, sampled on a grid that covers just the picture (every pixel goes into it)
            const w = SKY[0], h = SKY[1], K = Math.min(W * 0.98 / w, band * 0.97 / h), OXi = (W - w * K) / 2, OYi = (band - h * K) / 2;
            const at = (x, y) => SKY[2 + clamp(y, 0, h - 1) * w + clamp(x, 0, w - 1)] / 255;
            const sp = Math.max(G * 0.9, Math.sqrt(w * h * K * K / ((budget - pts.length) * 0.97)));
            let i = 0;
            for (let y = OYi + sp / 2; y < OYi + h * K; y += sp) for (let x = OXi + sp / 2; x < OXi + w * K; x += sp, i++) {
              const u = (x - OXi) / K - 0.5, v = (y - OYi) / K - 0.5;
              let L = 0.02;
              if (u >= 0 && v >= 0 && u < w - 1 && v < h - 1) {   // bilinear
                const a = u | 0, b = v | 0, fx = u - a, fy = v - b;
                L = (at(a, b) * (1 - fx) + at(a + 1, b) * fx) * (1 - fy) + (at(a, b + 1) * (1 - fx) + at(a + 1, b + 1) * fx) * fy;
              }
              pts.push({ k: 0, x, y, x0: 2 * L - 1, e: gauss(), i });
            }
            return pts;
          },
          move(q, s) {
            const e = s - s0, k = Math.floor(clamp((e - 1.5) / 5, 0, 1) * NS);
            if (k !== step) {   // a new step of the reverse process
              step = k; const tn = 1 - k / NS;
              ab = sq(Math.cos(Math.PI / 2 * tn)); prog = k / NS;
            }
            const [xa, xb, yb] = bar;
            switch (q.k) {
              case 0: {
                const sn = Math.sqrt(1 - ab);
                const z = (hash(q.i, step) + hash(q.i + 7.1, step) + hash(q.i + 3.3, step) - 1.5) * 2;   // fresh noise, every step
                const xt = Math.sqrt(ab) * q.x0 + sn * (0.6 * q.e + 0.8 * z);
                q.X = q.x + sn * (hash(q.i + 1.7, step) - 0.5) * G * 1.6; q.Y = q.y + sn * (hash(q.i + 9.2, step) - 0.5) * G * 1.6;
                q.B = Math.pow(clamp(0.5 + 0.5 * xt, 0, 1), 1.7); return;   // a little gamma, for contrast
              }
              case 2: q.X = xa + (xb - xa) * q.f; q.Y = yb + q.dy; q.B = q.f <= prog ? 0.9 : 0.14; return;
              case 3: q.X = q.x; q.Y = q.y; q.B = q.big ? 0.4 : 0.22; return;
              default: q.X = xa + (xb - xa) * prog + q.dx; q.Y = yb + q.dy; q.B = 1;
            }
          },
        };
      })(),

      (() => {   // a coffee cup that turns into a torus, the topologist's joke: both have exactly one hole, so one
                 // can be deformed into the other without tearing or gluing. The shape is a distance field that
                 // changes smoothly, and every pixel casts a ray into it, so what you see is one glossy solid
                 // bending, mirrored in the floor: the cup steams, the coffee rises until the cup is solid, the
                 // body melts into the handle in a shower of sparks, the ring snaps shut with a shock wave, and the
                 // torus tumbles, its coordinate grid flowing over it.
        const TILT = 0.3, XC = -0.25, RB = 0.6, WT = 0.07, ZT = 0.65, ZB = -0.65, ZF = -0.5;
        const HR = 0.38, RH0 = 0.085, RT = 0.17, HX = XC + RB;   // the handle is half a torus, centred at HX
        const SHUT = 8.5;   // when the ring closes
        const len = (a, b) => Math.sqrt(a * a + b * b);
        const sm = x => { x = clamp(x, 0, 1); return x * x * x * (x * (x * 6 - 15) + 10); };   // smoother step
        const smin = (a, b, k) => { const h = clamp(0.5 + 0.5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h); };
        const cyl = (x, y, z, r, z0, z1, rr) => {   // an upright cylinder on the cup's axis, edges rounded by rr
          const dx = len(x - XC, y) - (r - rr), dz = Math.abs(z - (z0 + z1) / 2) - ((z1 - z0) / 2 - rr);
          return Math.min(Math.max(dx, dz), 0) + len(Math.max(dx, 0), Math.max(dz, 0)) - rr;
        };
        const tor = (x, y, z, r) => len(len(x - HX, z) - HR, y) - r;   // the ring, upright, through the handle
        let zf = ZF, rh = RH0, w = 0, cf = 1, sf = 1, gf = 0, fz = ZB;   // coffee level, handle, melt, coffee, steam, grid, floor
        const sdf = (x, y, z) => {
          let body = cyl(x, y, z, RB, ZB, ZT, 0.04);
          if (zf < ZT - 1e-3) body = Math.max(body, -cyl(x, y, z, RB - WT, zf, ZT + 0.5, 0.025));
          const mug = smin(body, Math.max(tor(x, y, z, rh), HX - 0.03 - x), 0.05);
          return w > 0 ? mug + (tor(x, y, z, RT) - mug) * w : mug;
        };
        // the camera: a slow sway, looking a little from above; at the end it closes in and the torus tumbles
        let cx, cy, S0, S1, Sc, C = [0, 0, 0], r0, r1, r2, Lw, Hw, T = 0, s0 = null, lastS = -1, bc = [0, 0, 0], br = 1.12, shut = false;
        const L0 = (() => { const l = [-0.45, -0.6, 0.66], n = Math.hypot(...l); return l.map(v => v / n); })();
        const frame = t => {
          T = t;
          const e1 = sm((T - 3) / 1.8), e2 = sm((T - 4.6) / 4), ec = sm((T - 6.4) / 3.2), et = sm((T - SHUT) / 2.5);
          zf = ZF + (ZT - ZF) * e1; w = e2; rh = RH0 + (RT - RH0) * sm((T - 4.6) / 2.6);
          sf = 1 - sm((T - 2.8) / 1.2); cf = 1 - sm((T - 4.8) / 1.6); gf = sm((T - SHUT + 0.2) / 1.4);
          fz = ZB - 0.004 + (ZB - 0.004 + HR + RT + 0.05) * -ec;   // the floor rises to meet the torus
          C = [HX * ec, 0, 0.02 * (1 - ec)]; Sc = S0 + (S1 - S0) * ec;
          if (w > 0.999) { bc = [HX, 0, 0]; br = HR + RT + 0.02; } else { bc = [0, 0, 0]; br = 1.12; }
          const yaw = 0.32 * Math.sin(T * 0.5) * (1 - et) + et * 0.75 * Math.sin((T - SHUT) * 0.42);
          const tl = TILT + et * 0.42 * (0.5 - 0.5 * Math.cos((T - SHUT) * 0.55));
          const c = Math.cos(yaw), s = Math.sin(yaw), ct = Math.cos(tl), st = Math.sin(tl);
          r0 = [c, -s, 0]; r1 = [s * st, c * st, -ct]; r2 = [s * ct, c * ct, st];   // screen right, screen down, towards us
          Lw = [0, 1, 2].map(i => r0[i] * L0[0] + r1[i] * L0[1] + r2[i] * L0[2]);
          const h = Lw.map((v, i) => v + r2[i]), hn = Math.hypot(...h); Hw = h.map(v => v / hn);
        };
        const toScreen = (x, y, z) => {
          const dx = x - C[0], dy = y - C[1], dz = z - C[2];
          return [cx + Sc * (r0[0] * dx + r0[1] * dy + r0[2] * dz), cy + Sc * (r1[0] * dx + r1[1] * dy + r1[2] * dz)];
        };
        const span = (ox, oy, oz, dx, dy, dz) => {   // where a ray enters and leaves the bounding sphere
          const px = ox - bc[0], py = oy - bc[1], pz = oz - bc[2], b = px * dx + py * dy + pz * dz;
          const disc = b * b - (px * px + py * py + pz * pz - br * br);
          if (disc < 0) return null;
          const q = Math.sqrt(disc); return [-b - q, -b + q];
        };
        const march = (ox, oy, oz, dx, dy, dz, t, t1) => {
          for (let i = 0; i < 64 && t < t1; i++) {
            const d = sdf(ox + dx * t, oy + dy * t, oz + dz * t);
            if (d < 0.0015) return t;
            t += d * 0.95;
          }
          return -1;
        };
        const line = u => { const d = 0.5 - Math.abs(u - Math.floor(u) - 0.5); return Math.exp(-sq(d / 0.07)); };
        // glossy ceramic: diffuse, a sharp highlight, two studio lights mirrored in it, and a rim of light
        const shade = (x, y, z, dx, dy, dz) => {
          const e = 0.002, a = sdf(x + e, y - e, z - e), b = sdf(x - e, y - e, z + e), c = sdf(x - e, y + e, z - e), d = sdf(x + e, y + e, z + e);
          let nx = a - b - c + d, ny = -a - b + c + d, nz = -a + b - c + d;
          const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
          const nv = -(nx * dx + ny * dy + nz * dz);
          const Rx = dx + 2 * nv * nx, Rz = dz + 2 * nv * nz;   // the reflected ray
          const dif = Math.max(0, nx * Lw[0] + ny * Lw[1] + nz * Lw[2]);
          const spc = Math.pow(Math.max(0, nx * Hw[0] + ny * Hw[1] + nz * Hw[2]), 40);
          const env = 0.42 * Math.exp(-sq((Rz - 0.6) / 0.09)) + 0.3 * Math.exp(-sq((Rx + 0.62) / 0.07)) * (Rz > -0.3 ? 1 : 0);
          const rim = Math.pow(1 - clamp(nv, 0, 1), 3);
          let B = 0.05 + 0.62 * dif + 0.4 * spc + env + 0.16 * rim;
          const rr = len(x - XC, y);
          if (cf > 0 && Math.abs(z - zf) < 0.012 && rr < RB - WT - 0.01) {   // the coffee, with a swirl of milk
            const sw = Math.max(0, Math.sin(2 * Math.atan2(y, x - XC) + rr * 14 - T * 1.2));
            B += cf * (0.12 + 0.45 * sw * sw * (1 - rr / RB) + 0.35 * spc - B);
          }
          if (gf > 0) {   // the torus's own coordinates, flowing, and a pulse of light running round the ring
            const th = Math.atan2(z, x - HX), ph = Math.atan2(y, len(x - HX, z) - HR);
            const g = Math.max(line(th * 18 / TAU + T * 0.22), line(ph * 10 / TAU - T * 0.45));
            const pu = th - (T - SHUT) * 2.2, pw = Math.atan2(Math.sin(pu), Math.cos(pu));
            B += gf * (0.45 * g * (0.4 + 0.6 * dif) + 0.5 * Math.exp(-sq(pw / 0.35)));
          }
          return clamp(B, 0, 1);
        };
        // one pixel: its ray is sphere-traced from near last frame's hit (the shape moves only a little);
        // a miss may land on the mirror floor and bounce back up into the shape
        const trace = q => {
          const u = (q.x - cx) / Sc, v = (q.y - cy) / Sc, dx = -r2[0], dy = -r2[1], dz = -r2[2];
          const ox = C[0] + r0[0] * u + r1[0] * v - dx * 3, oy = C[1] + r0[1] * u + r1[1] * v - dy * 3, oz = C[2] + r0[2] * u + r1[2] * v - dz * 3;
          const sp = span(ox, oy, oz, dx, dy, dz);
          if (sp) {
            let t = sp[0];
            if (q.tp > t + 0.06) { t = q.tp - 0.06; if (sdf(ox + dx * t, oy + dy * t, oz + dz * t) < 0) t = sp[0]; }
            const h = march(ox, oy, oz, dx, dy, dz, t, sp[1]);
            if (h >= 0) { q.tp = h; return shade(ox + dx * h, oy + dy * h, oz + dz * h, dx, dy, dz); }
          }
          q.tp = -1;
          if (dz >= 0) return 0;
          const tf = (fz - oz) / dz, fx = ox + dx * tf, fy = oy + dy * tf, fr = len(fx - C[0], fy) / 1.5;
          if (fr > 1) return 0;
          const sp2 = span(fx, fy, fz, dx, dy, -dz);
          if (!sp2) return 0;
          const h = march(fx, fy, fz, dx, dy, -dz, Math.max(0, sp2[0]), sp2[1]);
          if (h < 0) return 0;
          return 0.38 * (1 - fr * fr) * Math.exp(-h * 1.6) * shade(fx + dx * h, fy + dy * h, fz - dz * h, dx, dy, -dz);
        };
        // sparks: as the body melts, bits of it fly off, curl round and fall into the ring
        const NK = 700, spark = q => {
          const a = T - q.tb;
          if (a < 0 || a > 2.6) return 0;
          let x, y, z, B;
          if (a < 1.2) {   // the flight, a bezier from the melting body out and round into the ring
            const k = sm(a / 1.2), u = 1 - k;
            x = u * u * q.p0[0] + 2 * u * k * q.p1[0] + k * k * q.p2[0];
            y = u * u * q.p0[1] + 2 * u * k * q.p1[1] + k * k * q.p2[1];
            z = u * u * q.p0[2] + 2 * u * k * q.p1[2] + k * k * q.p2[2];
            B = 0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, a / 0.6));
          } else {   // then it runs round the ring and fades
            const th = q.th + (a - 1.2) * 2.4, ro = HR + (RT + 0.05) * Math.cos(q.ph);
            x = HX + ro * Math.cos(th); y = (RT + 0.05) * Math.sin(q.ph); z = ro * Math.sin(th);
            B = 1 - (a - 1.2) / 1.4;
          }
          [q.X, q.Y] = toScreen(x, y, z);
          return B * (0.75 + 0.25 * Math.sin(T * 20 + q.tb * 50));
        };
        return {
          name: ['a coffee cup, becoming a torus', 'una taza de café volviéndose un toro'],
          hold: 15000,
          gen(budget) {
            px(); s0 = null; lastS = -1; shut = false; cx = W / 2; cy = H * 0.5;
            S0 = Math.min(W * 0.3, H * 0.33); S1 = Math.min(W * 0.4, H * 0.42) / (HR + RT);
            const NS = 240, room = budget - NS - NK;
            // which screen cells ever show something: traced on a coarse grid at a few moments, then widened
            const cs = G * 3, cols = Math.ceil(W / cs) + 1, rows = Math.ceil(H / cs) + 1, mask = new Uint8Array(cols * rows);
            for (const tt of [0, 1.5, 3, 3.9, 4.8, 5.6, 6.4, 7.2, 8, 8.8, 9.6, 10.5, 11.5, 12.5, 13.5, 14.5, 16, 18]) {
              frame(tt);
              for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const q = { x: i * cs, y: j * cs, tp: -1 }; if (trace(q) > 0.01) mask[j * cols + i] = 1; }
            }
            const near = (x, y) => {
              const i0 = Math.round(x / cs), j0 = Math.round(y / cs);
              for (let j = j0 - 1; j <= j0 + 1; j++) for (let i = i0 - 1; i <= i0 + 1; i++) if (i >= 0 && j >= 0 && i < cols && j < rows && mask[j * cols + i]) return true;
              return false;
            };
            let st = G * 0.8, pts = [];
            for (let tries = 0; tries < 5; tries++) {   // too many cells for the pixels we have? widen the grid evenly
              pts = [];
              for (let y = st / 2; y < H; y += st) for (let x = st / 2; x < W; x += st) if (near(x, y)) pts.push({ k: 0, x, y, tp: -1 });
              if (pts.length <= room) break;
              st *= Math.sqrt(pts.length / room) * 1.02;
            }
            for (let i = 0; i < 3; i++) for (let j = 0; j < NS / 3; j++) pts.push({ k: 1, i, f: j / (NS / 3), w: Math.random() - 0.5 });   // steam
            for (let i = 0; i < NK; i++) {
              const tb = 4.9 + 3.3 * Math.pow(Math.random(), 0.8), m = sm((tb - 4.6) / 4), a = Math.random() * TAU;
              const rb = RB * (1 - 0.75 * m), zb = (ZB + Math.random() * (ZT - ZB)) * (1 - 0.6 * m);
              const p0 = [XC + rb * Math.cos(a), rb * Math.sin(a), zb];
              const th = Math.PI / 2 + Math.random() * Math.PI, ph = Math.random() * TAU, ro = HR + (RT + 0.05) * Math.cos(ph);
              const p2 = [HX + ro * Math.cos(th), (RT + 0.05) * Math.sin(ph), ro * Math.sin(th)];
              const out = 0.5 + Math.random() * 0.6;
              const p1 = [(p0[0] + p2[0]) / 2 + Math.cos(a) * out, (p0[1] + p2[1]) / 2 + Math.sin(a) * out, (p0[2] + p2[2]) / 2 + (Math.random() - 0.3) * out];
              pts.push({ k: 2, tb, p0, p1, p2, th, ph });
            }
            return pts;
          },
          move(q, s) {
            if (s0 === null) s0 = s;
            if (s !== lastS) {
              lastS = s; frame(s - s0);
              if (!shut && T > SHUT && T < SHUT + 1) { shut = true; const [X, Y] = toScreen(HX, 0, 0); shock(X, Y, 1.6); flash = Math.max(flash, 0.45); }
            }
            if (q.k === 0) { q.X = q.x; q.Y = q.y; q.B = trace(q); return; }
            if (q.k === 2) { q.B = spark(q); if (!q.B) [q.X, q.Y] = toScreen(...q.p0); return; }
            const f = (q.f + T * 0.22) % 1;   // the steam rises and curls
            const x = XC + (q.i - 1) * 0.2 + (0.05 + 0.1 * f) * Math.sin(f * 9 - T * 2.4 + q.i * 2) + q.w * 0.03;
            [q.X, q.Y] = toScreen(x, 0, ZT + 0.12 + f * 0.8);
            q.B = sf * 0.6 * Math.sin(Math.PI * f) * (0.65 + 0.35 * Math.sin(T * 3 + q.f * 20));
          },
        };
      })(),

      (() => {   // gravity as Einstein pictured it: spacetime is a sheet. It starts flat; a star appears and the
                 // sheet sinks into a funnel under it, sending one ripple out; planets (each with its own small
                 // dent) circle in the well, the inner ones faster (Kepler), lit on the side facing the star
        let cx, cy, S, XL, s0 = null, lastS = -1, grow = 0, e = 0, bodies = [];
        const TL = 0.62, LIM = 2.7, DEPTH = 0.95, ARC = 1.7;
        const BOD = [
          { m: 1, r: 0.36, R: 0, ph: 0, star: true },
          { m: 0.05, r: 0.15, R: 1.1, ph: 0.6 },
          { m: 0.12, r: 0.24, R: 1.7, ph: 2.9 },
          { m: 0.08, r: 0.19, R: 2.35, ph: 4.9 },
        ].map(b => ({ ...b, w: b.R ? 1.25 * Math.pow(b.R, -1.5) : 0 }));
        const sm = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
        const at = (b, s) => { const a = b.w * s + b.ph; return [b.R * Math.cos(a), b.R * Math.sin(a)]; };
        const well = (x, z) => {
          let h = 0;
          for (const b of bodies) h -= b.m / Math.sqrt(sq(x - b.x) + sq(z - b.z) + (b.star ? 0.3 : 0.03));
          const r = Math.hypot(x, z), wv = e - 1.3;   // the ripple sent out when the star settles
          if (wv > 0) h += 0.12 * Math.exp(-sq((r - 0.4 - wv * 1.5) / 0.3)) * Math.exp(-wv * 0.7);
          return h * DEPTH * grow;
        };
        const P = (x, h, z) => { const p = 7 / (7 - z); return [cx + x * S * p, cy + (z * Math.sin(TL) - h * Math.cos(TL)) * S * p, z, p]; };
        return {
          name: ['gravity, bending spacetime', 'la gravedad curvando el espacio-tiempo'],
          hold: 9000,
          gen(budget) {
            px(); s0 = null; lastS = -1;
            S = Math.min(H * 0.32 / (LIM * Math.sin(TL)), W * 0.2);
            XL = clamp(W * 0.47 / S, LIM, LIM * 2.6);   // the sheet runs as wide as the screen
            cx = W / 2; cy = H * 0.38;
            const pts = [], CELL = 0.36;
            // grid lines, sampled about a pixel apart so they read as lines, not dots
            let st = G * 0.55 / S;
            const grid = () => {
              const out = [];
              for (let z = -LIM; z <= LIM + 1e-6; z += CELL) for (let x = -XL; x <= XL; x += st) out.push({ k: 0, x, z });
              for (let x = -Math.floor(XL / CELL) * CELL; x <= XL + 1e-6; x += CELL) for (let z = -LIM; z <= LIM; z += st) out.push({ k: 0, x, z });
              return out.filter(q => Math.hypot(q.x / XL, q.z / LIM) < 1);
            };
            let g = grid();
            while (g.length > budget * 0.74) { st *= g.length / (budget * 0.74) * 1.02; g = grid(); }
            pts.push(...g);
            BOD.forEach((b, i) => {   // each body: a shaded ball, sampled on a unit disk
              const d = G * 0.7 / (b.r * S);
              for (let v = -1; v <= 1; v += d) for (let u = -1; u <= 1; u += d) if (u * u + v * v <= 1) pts.push({ k: 1, i, u, v });
              if (b.star) for (let j = 0; j < 420; j++) {   // the corona, with a few long rays
                const a = Math.random() * TAU, ray = Math.random() < 0.3, rr = 1.02 + Math.pow(Math.random(), ray ? 1 : 1.6) * (ray ? 1.6 : 0.8);
                pts.push({ k: 2, i, a: ray ? Math.round(a / TAU * 8) / 8 * TAU + (Math.random() - 0.5) * 0.04 : a, rr, ray, tw: Math.random() * TAU });
              } else {
                const n = Math.ceil(ARC * b.R * S / (G * 0.7));   // a trail behind it, a pixel per step
                for (let j = 0; j < n; j++) pts.push({ k: 3, i, f: j / n });
              }
            });
            return pts;
          },
          move(q, s) {
            if (s0 === null) s0 = s;
            if (s !== lastS) {   // once per frame: where the bodies are, and where they land on screen
              lastS = s; e = s - s0;
              grow = sm(0.2, 2, e);
              bodies = BOD.map(b => { const [x, z] = at(b, s); return { ...b, x, z }; });
              const st0 = bodies[0];
              for (const b of bodies) {
                const [X, Y, z1, p] = P(b.x, well(b.x, b.z) + b.r * (b.star ? 0.35 : 0.85), b.z);
                const lx = st0.x - b.x, lz = st0.z - b.z, L = Math.hypot(lx, lz) || 1;   // light from the star, in screen terms
                Object.assign(b, { X, Y, z1, rad: b.r * S * p * (b.star ? 0.4 + 0.6 * sm(0, 0.8, e) : 1), lx: lx / L, ly: lz / L * Math.sin(TL) });
              }
            }
            if (q.k === 0) {
              const h = well(q.x, q.z), [X, Y, z1] = P(q.x, h, q.z);
              q.X = X; q.Y = Y;
              for (const b of bodies) if (z1 < b.z1 + 0.1 && sq(X - b.X) + sq(Y - b.Y) < sq(b.rad * 1.08)) { q.B = 0; return; }   // hidden behind a ball
              const edge = sm(1, 0.55, Math.hypot(q.x / XL, q.z / LIM));   // the sheet dissolves at its rim
              const near = sm(-LIM, LIM, z1);
              const deep = clamp(-h / (DEPTH * 1.6), 0, 1);   // the funnel's walls catch more light
              q.B = (0.08 + 0.32 * near + 0.6 * deep) * edge;
            } else if (q.k === 1) {
              const b = bodies[q.i], nz = Math.sqrt(Math.max(0, 1 - q.u * q.u - q.v * q.v));
              q.X = b.X + q.u * b.rad; q.Y = b.Y + q.v * b.rad;
              if (b.star) q.B = 0.8 + 0.2 * nz;
              else { const d = q.u * b.lx + q.v * b.ly + 0.25 * nz; q.B = 0.16 + 0.84 * sm(-0.15, 0.55, d); }   // day side and night side
            } else if (q.k === 2) {
              const b = bodies[q.i], rr = q.rr * (1 + (q.ray ? 0.08 : 0.04) * Math.sin(s * 2 + q.tw));
              q.X = b.X + Math.cos(q.a) * rr * b.rad; q.Y = b.Y + Math.sin(q.a) * rr * b.rad;
              q.B = (q.ray ? 0.4 : 0.5) * Math.pow(clamp(1 - (q.rr - 1.05) / (q.ray ? 1.6 : 0.8), 0, 1), 1.8) * (0.7 + 0.3 * Math.sin(s * 3 + q.tw));
            } else {
              const b = BOD[q.i], [x, z] = at(b, s - (q.f * ARC + 0.25 / b.R) / b.w), [X, Y, z1] = P(x, well(x, z) + 0.02, z);
              q.X = X; q.Y = Y; q.B = 0.75 * Math.pow(1 - q.f, 1.6) * grow;
              const st = bodies[0];
              if (z1 < st.z1 && sq(X - st.X) + sq(Y - st.Y) < sq(st.rad)) q.B = 0;
            }
          },
        };
      })(),

    ];

    const P = Array.from({ length: N }, () => ({
      x: Math.random() * W, y: Math.random() * H, vx: 0, vy: 0, ox: 0, oy: 0,
      fx: 0, fy: 0, q: null, t0: 0, dur: 1, bend: 0, on: false, a: 0, tw: Math.random() * 6.28,
    }));
    let t = 0, fig = -1, phase = 'swirl', phaseT = 0, cur = null, pts = [], label = null;
    // random order: shuffle the figures on load and again after every burst
    const shuffle = () => { for (let i = FIGS.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [FIGS[i], FIGS[j]] = [FIGS[j], FIGS[i]]; } };
    shuffle();
    const usable = i => { while (i < FIGS.length && FIGS[i].ok && !FIGS[i].ok()) i++; return i; };

    function assign(i) {
      cur = FIGS[i];
      label = null;
      pts = cur.gen(N);
      if (pts.length > N) pts = Array.from({ length: N }, (_, j) => pts[Math.floor(j * pts.length / N)]);   // thin out evenly, never crop
      for (const q of pts) cur.move(q, t / 1000);
      pts.sort((a, b) => a.X - b.X);
      const order = P.slice().sort((a, b) => a.x - b.x);   // left pixels go to the left of the figure
      const used = new Set(), n = pts.length;
      for (let j = 0; j < n; j++) {
        const p = order[Math.floor(j * N / n)];
        used.add(p);
        p.fx = p.x - p.ox; p.fy = p.y - p.oy; p.q = pts[j];
        p.t0 = t + (pts[j].X / W) * 520 + Math.random() * 260;   // a wave from left to right
        p.dur = 800 + Math.random() * 400;
        p.bend = (Math.random() - 0.5) * 90;
        p.on = true;
      }
      for (const p of P) if (!used.has(p)) { if (p.on) { p.vx = (Math.random() - 0.5) * 3; p.vy = (Math.random() - 0.5) * 3; } p.on = false; }
    }
    // shock waves: a click (or the burst) kicks every pixel away from a point; the springs bring them back
    const shocks = [];
    let flash = 0;
    function shock(x, y, power = 1) {
      shocks.push({ x, y, t0: t, p: power });
      const Rr = 170 * power;
      for (const p of P) {
        const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy) || 1;
        if (d > Rr) continue;
        const f = (1 - d / Rr) * 11 * power;
        p.vx += dx / d * f; p.vy += dy / d * f;
      }
    }
    function burst() {
      for (const p of P) {
        const dx = p.x - W / 2, dy = p.y - H / 2, d = Math.hypot(dx, dy) || 1, v = 4 + Math.random() * 9;
        p.vx = dx / d * v + (Math.random() - 0.5) * 3; p.vy = dy / d * v * 0.7 + (Math.random() - 0.5) * 3;
        p.on = false;
      }
      shocks.push({ x: W / 2, y: H / 2, t0: t, p: 2.4 });
      flash = 1;
    }
    function jump(i) {   // the segments under the screen
      i = usable(i); if (i >= FIGS.length) return;
      phase = 'fig'; phaseT = 0; assign(fig = i);
      if (reduce) { t += 5000; step(0); draw(false); caption(); }
    }

    function step(dt) {
      t += dt; phaseT += dt;
      const f = dt / 33.3;   // the physics was tuned at 30fps; this keeps it the same at any frame rate
      flash *= Math.exp(-dt / 160);
      while (shocks.length && t - shocks[0].t0 > 900) shocks.shift();
      if (phase === 'swirl' && phaseT > 1100 && fontOk() && (KIT || phaseT > 3000)) { phase = 'fig'; phaseT = 0; assign(fig = usable(0)); }
      else if (phase === 'fig' && phaseT > (cur.hold || 3800)) {
        phaseT = 0;
        const nx = usable(fig + 1);
        if (nx < FIGS.length) assign(fig = nx); else { phase = 'burst'; burst(); }
      } else if (phase === 'burst' && phaseT > 1500) { phase = 'swirl'; phaseT = 0; shuffle(); label = null; }

      if (phase === 'fig') { const s = t / 1000; for (const q of pts) cur.move(q, s); }
      const damp = Math.pow(0.8, f), fdamp = Math.pow(0.97, f);
      for (const p of P) {
        if (p.on) {
          const q = p.q, k = ease((t - p.t0) / p.dur), b = Math.sin(k * Math.PI) * p.bend;
          const dx = q.X - p.fx, dy = q.Y - p.fy, L = Math.hypot(dx, dy) || 1;
          const x = p.fx + dx * k - dy / L * b, y = p.fy + dy * k + dx / L * b;
          // in place: the cursor pushes, a spring pulls back (while flying, the offset just fades)
          const mx = x + p.ox - mouse.x, my = y + p.oy - mouse.y, d2 = mx * mx + my * my;
          if (k >= 1 && d2 < 4900) { const fo = (4900 - d2) / 4900 * 2.6 * f, d = Math.sqrt(d2) || 1; p.vx += mx / d * fo; p.vy += my / d * fo; }
          p.vx += -p.ox * 0.09 * f; p.vy += -p.oy * 0.09 * f; p.vx *= damp; p.vy *= damp;
          p.ox += p.vx * f; p.oy += p.vy * f;
          p.x = x + p.ox; p.y = y + p.oy;
          p.a = 0.12 + (q.B - 0.12) * k;
        } else {
          // free pixels orbit the centre, a little like a galaxy
          const dx = p.x - W / 2, dy = (p.y - H / 2) * 1.8, r = Math.hypot(dx, dy) || 1;
          p.vx += ((-dy / r) * 0.022 - dx / r * 0.006) * f; p.vy += ((dx / r) * 0.022 / 1.8 - dy / r * 0.006) * f;
          p.vx *= fdamp; p.vy *= fdamp;
          p.x += p.vx * f; p.y += p.vy * f;
          if (p.x < -20 || p.x > W + 20 || p.y < -20 || p.y > H + 20) { p.x = Math.random() * W; p.y = Math.random() * H; p.vx = p.vy = 0; }
          p.ox = p.oy = 0;
          p.a = (phase === 'fig' ? 0.012 : 0.06) + (phase === 'fig' ? 0.03 : 0.16) * Math.abs(Math.sin(t * 0.002 + p.tw));   // while a figure shows, the spare pixels nearly vanish
        }
      }
    }

    // one clickable segment per figure under the screen
    const segs = stage.root && stage.root.querySelector('[data-hud-segs]');
    if (segs) segs.replaceChildren(...FIGS.map((g, i) => {
      const bt = document.createElement('button');
      bt.type = 'button'; bt.className = 'seg'; bt.innerHTML = '<i></i>';
      bt.addEventListener('click', () => jump(i));
      return bt;
    }));
    function caption() {
      if (!segs) return;
      const es = isEs(), txt = phase + fig + es;
      if (txt !== label) {
        label = txt;
        [...segs.children].forEach((bt, i) => {
          bt.setAttribute('aria-label', (es ? 'Ir a: ' : 'Go to: ') + FIGS[i].name[es ? 1 : 0]);
          bt.classList.toggle('done', phase === 'fig' && i < fig);
          bt.classList.toggle('now', phase === 'fig' && i === fig);
          bt.firstChild.style.transform = phase === 'fig' && i === fig ? 'scaleX(0)' : '';
        });
      }
      if (phase === 'fig') { const bar = segs.children[fig]; if (bar) bar.firstChild.style.transform = 'scaleX(' + Math.min(1, phaseT / (cur.hold || 3800)).toFixed(3) + ')'; }
    }

    // drawing: pixels go onto a scene canvas (with trails), then the screen gets the scene plus a
    // blurred copy of it added on top, twice at two sizes, which reads as phosphor glow
    const cw = ctx.canvas.width, ch = ctx.canvas.height, dpr = cw / W;
    const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return [c, c.getContext('2d')]; };
    const [scene, sx] = mk(cw, ch), [g1, g1x] = mk(cw / 4, ch / 4), [g2, g2x] = mk(cw / 12, ch / 12);
    sx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const g of [g1x, g2x]) { g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; }
    const LV = 20, buckets = Array.from({ length: LV }, () => []);
    const FILL = buckets.map((_, i) => `rgba(244,244,239,${((i + 0.5) / LV).toFixed(3)})`);
    let lastDt = 33;
    function draw(trail) {
      sx.fillStyle = trail ? `rgba(5,5,5,${(1 - Math.pow(0.58, lastDt / 33.3)).toFixed(3)})` : '#050505';
      sx.fillRect(0, 0, W, H);
      const s = G * 0.8;
      for (const b of buckets) b.length = 0;
      for (const p of P) if (p.a > 0.02) buckets[Math.min(LV - 1, p.a * LV | 0)].push(p);
      buckets.forEach((b, i) => { sx.fillStyle = FILL[i]; for (const p of b) sx.fillRect(p.x - s / 2, p.y - s / 2, s, s); });
      for (const k of shocks) {
        const age = (t - k.t0) / 900;
        sx.strokeStyle = `rgba(244,244,239,${(0.55 * (1 - age)).toFixed(3)})`; sx.lineWidth = 1 + 3 * (1 - age);
        sx.beginPath(); sx.arc(k.x, k.y, 12 + age * 260 * k.p, 0, TAU); sx.stroke();
      }
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'copy'; ctx.drawImage(scene, 0, 0);
      g1x.globalCompositeOperation = 'copy'; g1x.drawImage(scene, 0, 0, g1.width, g1.height);
      g1x.globalCompositeOperation = 'multiply'; g1x.drawImage(g1, 0, 0); g1x.drawImage(g1, 0, 0);
      g2x.globalCompositeOperation = 'copy'; g2x.drawImage(g1, 0, 0, g2.width, g2.height);
      ctx.imageSmoothingEnabled = true; ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.32; ctx.drawImage(g1, 0, 0, cw, ch);
      ctx.globalAlpha = 0.4; ctx.drawImage(g2, 0, 0, cw, ch);
      if (flash > 0.01) { ctx.globalAlpha = flash * 0.35; ctx.fillStyle = '#f4f4ef'; ctx.fillRect(0, 0, cw, ch); }
      ctx.restore();
    }
    return {
      frame(dt) { lastDt = dt; step(dt); draw(true); caption(); },
      still() {   // reduced motion: the first figure, already in place
        const go = () => { phase = 'fig'; phaseT = 0; assign(fig = usable(0)); t += 5000; step(0); draw(false); caption(); };
        draw(false);
        let tries = 0;
        const wait = () => (fontOk() && KIT) || ++tries > 30 ? go() : setTimeout(wait, 100);
        wait();
      },
      mouse(x, y) { mouse.x = x; mouse.y = y; },
      shock(x, y) { if (!reduce) shock(x, y, 1); },
    };
  }, { fast: true });
  if (hello) {
    const at = e => { const r = hello.cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    hello.cv.addEventListener('pointermove', e => { if (hello.state) hello.state.mouse(...at(e)); });
    hello.cv.addEventListener('pointerleave', () => { if (hello.state) hello.state.mouse(-1e4, -1e4); });
    hello.cv.addEventListener('pointerdown', e => { if (hello.state) hello.state.shock(...at(e)); });
  }

  /* background — Delaunay triangulation of drifting points (+ the cursor) */
  const ptr = { x: 0, y: 0, on: false };
  addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    ptr.x = e.clientX; ptr.y = e.clientY; ptr.on = true;
  }, { passive: true });
  document.documentElement.addEventListener('mouseleave', () => { ptr.on = false; });

  function circum(P, a, b, c) {
    const A = P[a], B = P[b], C = P[c];
    const D = 2 * (A.x * (B.y - C.y) + B.x * (C.y - A.y) + C.x * (A.y - B.y));
    if (Math.abs(D) < 1e-9) return { a, b, c, x: 0, y: 0, r2: -1 };
    const a2 = A.x * A.x + A.y * A.y, b2 = B.x * B.x + B.y * B.y, c2 = C.x * C.x + C.y * C.y;
    const x = (a2 * (B.y - C.y) + b2 * (C.y - A.y) + c2 * (A.y - B.y)) / D;
    const y = (a2 * (C.x - B.x) + b2 * (A.x - C.x) + c2 * (B.x - A.x)) / D;
    return { a, b, c, x, y, r2: (A.x - x) ** 2 + (A.y - y) ** 2 };
  }
  // Bowyer–Watson: insert points one by one, re-triangulating the hole each one opens
  function delaunay(pts) {
    const n = pts.length, P = pts.concat([{ x: -1e4, y: -1e4 }, { x: 3e4, y: -1e4 }, { x: -1e4, y: 3e4 }]);
    let tris = [circum(P, n, n + 1, n + 2)];
    for (let i = 0; i < n; i++) {
      const p = P[i], edges = new Map(), keep = [];
      const edge = (u, v) => {
        const key = u < v ? u * 8192 + v : v * 8192 + u;
        edges.set(key, edges.has(key) ? null : [u, v]);
      };
      for (const t of tris) {
        if ((p.x - t.x) ** 2 + (p.y - t.y) ** 2 < t.r2) { edge(t.a, t.b); edge(t.b, t.c); edge(t.c, t.a); }
        else keep.push(t);
      }
      for (const e of edges.values()) if (e) keep.push(circum(P, e[0], e[1], i));
      tris = keep;
    }
    return tris.filter(t => t.a < n && t.b < n && t.c < n);
  }

  canvasAnim('bg', (ctx, W, H) => {
    const N = Math.round(Math.min(64, Math.max(22, W * H / 24000)));
    const pts = Array.from({ length: N }, () => ({
      x: Math.random() * W, y: Math.random() * H,
      vx: (Math.random() - 0.5) * 0.036, vy: (Math.random() - 0.5) * 0.036,
    }));
    let t = 0;

    function draw() {
      ctx.clearRect(0, 0, W, H);
      const P = ptr.on ? pts.concat([{ x: ptr.x, y: ptr.y }]) : pts;
      ctx.lineWidth = 0.7;
      for (const tr of delaunay(P)) {
        const A = P[tr.a], B = P[tr.b], C = P[tr.c];
        const pulse = Math.sin((A.x + B.x + C.x) * 0.001 + (A.y + B.y + C.y) * 0.001 + t * 0.0012) * 0.5 + 0.5;
        ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.lineTo(C.x, C.y); ctx.closePath();
        ctx.fillStyle = `rgba(5,5,5,${(pulse * 0.035).toFixed(4)})`; ctx.fill();
        ctx.strokeStyle = `rgba(5,5,5,${(0.07 + pulse * 0.07).toFixed(3)})`; ctx.stroke();
      }
      ctx.fillStyle = 'rgba(5,5,5,.22)';
      for (const p of P) { ctx.beginPath(); ctx.arc(p.x, p.y, 1.8, 0, 6.2832); ctx.fill(); }
    }
    return {
      frame(dt) {
        t += dt;
        for (const p of pts) {
          p.x += p.vx * dt; p.y += p.vy * dt;
          if (p.x < 0 || p.x > W) { p.vx *= -1; p.x = Math.max(0, Math.min(W, p.x)); }
          if (p.y < 0 || p.y > H) { p.vy *= -1; p.y = Math.max(0, Math.min(H, p.y)); }
        }
        draw();
      },
      still: draw,
      // keep the mesh when the viewport changes (e.g. the mobile URL bar), just rescale it
      resize(w, h) {
        for (const p of pts) { p.x *= w / W; p.y *= h / H; }
        W = w; H = h;
        if (reduce) draw();
      },
    };
  }, { dpr: 1 });   // full-screen and faint: 1× resolution is enough
})();
