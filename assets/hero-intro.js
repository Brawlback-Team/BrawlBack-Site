// Homepage intro canvas effects (the CSS half is in styles.css, "Logo intro").
// Times are in ms from the start of the hexagon's drop and must match the CSS.
(() => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const landing = document.querySelector(".landing");
  const svg = document.querySelector(".brand-full-logo svg");
  const hex = svg && svg.querySelector("g > :first-child");
  if (!landing || !hex) return;

  const IMPACT = 380;
  const CHEVRONS = [500, 590];
  // When each letter first sparks and when it holds lit (CSS delay + 5% and + 28% of 460ms;
  // the K uses + 4% and + 24% of 600ms).
  const CATCH = [...Array.from({ length: 8 }, (_, i) => 660 + i * 45 + 23), 1084];
  const LIT = [...Array.from({ length: 8 }, (_, i) => 660 + i * 45 + 129), 1204];
  const CURRENT = 620;
  const K = 1204; // K holds lit
  // How long the arcs crackle off the K. On the homepage this matches the CSS hit-stop (the word
  // holds white-hot for 120ms). The hero-intro page has no hit-stop, so the arcs flash over the
  // moving word for a shorter burst.
  const HITSTOP = document.documentElement.dataset.fx === "full" ? 70 : 120;
  const END = 2000;

  const root = getComputedStyle(document.documentElement);
  const ACCENT = root.getPropertyValue("--color-accent").trim() || "#4fe3b8";
  const HOT = "#fff";

  // The hero-intro page (data-fx="full") renders the fanciest version: sharper canvas, glowing
  // arcs with afterglow and more forks, haloed pop sparks. The homepage skips all of it.
  const FULL = document.documentElement.dataset.fx === "full";
  const DPR = Math.min(devicePixelRatio || 1, FULL ? 3 : 2);
  const canvas = document.createElement("canvas");
  canvas.className = "hero-burst";
  canvas.setAttribute("aria-hidden", "true");
  const box = landing.getBoundingClientRect();
  const W = box.width;
  const H = Math.min(box.height, innerHeight * 1.1);
  canvas.width = Math.round(W * DPR);
  canvas.height = Math.round(H * DPR);
  canvas.style.width = `${W}px`;
  canvas.style.height = `${H}px`;
  landing.append(canvas);
  const ctx = canvas.getContext("2d");

  // viewBox units to canvas pixels
  const sb = svg.getBoundingClientRect();
  const k = sb.width / 1647;
  const at = (x, y) => ({ x: sb.left - box.left + x * k, y: sb.top - box.top + y * k });
  const hexAt = at(205.5, 386.9);
  const hexR = 237 * k;
  const chevAt = [at(500, 300), at(620, 230)];
  const wordTop = at(0, 410).y;
  const wordBottom = at(0, 535).y;
  const wordX0 = at(430, 0).x;
  // Left and right edge of each letter (viewBox x). The last is the K.
  const glyphs = [[436, 569], [574, 708], [714, 847], [852, 986], [992, 1125], [1131, 1255], [1261, 1386], [1391, 1516], [1522, 1647]].map(([a, b]) => [at(a, 0).x, at(b, 0).x]);

  const HEX = new Path2D("M0 -1L0.866 -0.5L0.866 0.5L0 1L-0.866 0.5L-0.866 -0.5Z");
  const rand = (a, b) => a + Math.random() * (b - a);
  const lerp = (a, b, p) => a + (b - a) * p;
  const clamp01 = (v) => Math.min(Math.max(v, 0), 1);

  const grid = new Path2D();
  {
    const s = 22;
    const w = Math.sqrt(3) * s;
    for (let row = -1, y = 0; y < H + s * 2; row++, y = row * s * 1.5) {
      for (let x = (row & 1 ? w / 2 : 0) - w; x < W + w; x += w) {
        grid.moveTo(x, y - s);
        grid.lineTo(x + w / 2, y - s / 2);
        grid.lineTo(x + w / 2, y + s / 2);
        grid.lineTo(x, y + s);
      }
    }
  }

  // The grid is stroked once into its own canvas, then copied through each wave's clip.
  // Copying is far cheaper than stroking the whole path every frame, with the same pixels.
  let gridLayer = null;
  function buildGrid() {
    gridLayer = document.createElement("canvas");
    gridLayer.width = canvas.width;
    gridLayer.height = canvas.height;
    const g = gridLayer.getContext("2d");
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    g.strokeStyle = ACCENT;
    g.lineWidth = 1;
    g.stroke(grid);
  }
  // Call inside save()/restore(), after clipping.
  function drawGrid(alpha) {
    ctx.globalAlpha = alpha;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(gridLayer, 0, 0);
  }

  const scan = document.createElement("canvas");
  scan.width = 1;
  scan.height = 3;
  {
    const c = scan.getContext("2d");
    c.fillStyle = "#000";
    c.fillRect(0, 2, 1, 1);
  }
  const scanPattern = ctx.createPattern(scan, "repeat");

  const sparks = [];
  const rings = [];
  const pulses = [];
  const flashes = [];
  const noise = [];
  const fired = new Set();

  // pops: the share of sparks that are blinking white dots instead of streaks (the K's crackle).
  function spray(x, y, count, speed, { angle = null, spread = Math.PI * 2, gravity = 1400, pops = 0 } = {}) {
    for (let i = 0; i < count; i++) {
      const a = angle === null ? Math.random() * Math.PI * 2 : angle + (Math.random() - 0.5) * spread;
      const v = speed * (0.25 + Math.random() ** 0.6 * 0.75);
      const spark = { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.25, 0.75), age: 0, gravity, width: rand(1, 2.2), color: Math.random() < 0.6 ? HOT : ACCENT };
      // Blinks 2 to 4 times: on and off in steps of `blink` seconds, from a random phase
      if (Math.random() < pops) Object.assign(spark, { pop: true, life: rand(0.25, 0.45), blink: rand(0.05, 0.08), phase: Math.floor(rand(0, 2)), color: HOT });
      sparks.push(spark);
    }
  }

  // Electric arcs off the K during its hit-stop. A new set every ARC_STEP ms so they flicker.
  const ARC_STEP = 33;
  let arcSet = -1;
  let arcs = [];
  let ghosts = []; // full FX: earlier arc sets, fading out
  // A jagged line from a to b: each pass splits every segment and pushes its middle sideways.
  function bolt(ax, ay, bx, by, rough) {
    let pts = [[ax, ay], [bx, by]];
    for (let pass = 0, r = rough; pass < 4; pass++, r *= 0.55) {
      const next = [pts[0]];
      for (let i = 1; i < pts.length; i++) {
        const [x0, y0] = pts[i - 1];
        const [x1, y1] = pts[i];
        const len = Math.hypot(x1 - x0, y1 - y0) || 1;
        const off = rand(-r, r);
        next.push([(x0 + x1) / 2 - ((y1 - y0) / len) * off, (y0 + y1) / 2 + ((x1 - x0) / len) * off], pts[i]);
      }
      pts = next;
    }
    return pts;
  }
  function makeArcs() {
    const [kx0, kx1] = glyphs[8];
    const tall = wordBottom - wordTop;
    const from = () => [rand(kx0, kx1), rand(wordTop, wordBottom)];
    const list = [];
    // To the three letters before the K
    for (const g of [glyphs[7], glyphs[6], glyphs[5]]) {
      if (Math.random() < 0.75) list.push(bolt(...from(), rand(g[0], g[1]), rand(wordTop, wordBottom), tall * 0.4));
    }
    // Out into space, mostly to the right
    const out = 2 + (Math.random() < 0.5 ? 1 : 0);
    for (let i = 0; i < out; i++) {
      const [x, y] = from();
      const a = rand(-1.3, 1.3) + (Math.random() < 0.25 ? Math.PI : 0);
      const reach = tall * rand(1.2, 2.6);
      list.push(bolt(x, y, x + Math.cos(a) * reach, y + Math.sin(a) * reach, tall * 0.35));
    }
    // Small forks (more of them, and forks off forks, in full FX)
    for (const pts of FULL ? list : list.slice()) {
      if (FULL && list.length > 12) break;
      if (Math.random() < (FULL ? 0.55 : 0.45)) {
        const [x, y] = pts[Math.floor(rand(pts.length * 0.3, pts.length * 0.7))];
        const a = rand(0, Math.PI * 2);
        const reach = tall * rand(0.25, 0.5);
        list.push(bolt(x, y, x + Math.cos(a) * reach, y + Math.sin(a) * reach, tall * 0.15));
      }
    }
    return list;
  }

  // Full FX arcs: soft accent strokes from wide to narrow build up a glow (with "lighter"), then
  // a white core. Stacked strokes instead of shadowBlur, which stalls frames on big canvases.
  // `scale` thins the lines, `alpha` fades them.
  const ARC_LAYERS = [
    [ACCENT, Math.max(8, 26 * k), 0.07],
    [ACCENT, Math.max(6, 18 * k), 0.1],
    [ACCENT, Math.max(4, 12 * k), 0.16],
    [ACCENT, Math.max(3, 8 * k), 0.22],
    [HOT, Math.max(2, 6 * k), 0.2],
    [HOT, Math.max(1.2, 4 * k), 0.85],
  ];
  function strokeArcs(list, scale, alpha) {
    const path = new Path2D();
    for (const pts of list) {
      path.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) path.lineTo(pts[i][0], pts[i][1]);
    }
    for (const [color, width, a] of ARC_LAYERS) {
      ctx.globalAlpha = a * alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = width * scale;
      ctx.stroke(path);
    }
  }

  function glitchBlocks(cx, cy, spreadX, spreadY, count) {
    for (let i = 0; i < count; i++) {
      noise.push({
        x: cx + rand(-spreadX, spreadX),
        y: cy + rand(-spreadY, spreadY),
        w: rand(8, 70) * (Math.random() < 0.2 ? 2.5 : 1),
        h: rand(2, 9),
        life: rand(0.03, 0.11),
        age: -rand(0, 0.08),
        color: Math.random() < 0.7 ? ACCENT : HOT,
        alpha: rand(0.4, 0.95),
      });
    }
  }

  function fire(t) {
    const once = (key, when, fn) => {
      if (t >= when && !fired.has(key)) {
        fired.add(key);
        fn();
      }
    };
    once("impact", IMPACT, () => {
      rings.push({ x: hexAt.x, y: hexAt.y, r: hexR * 1.02, grow: hexR * 1.9, life: 0.36, age: 0, width: 2.5, color: ACCENT });
      rings.push({ x: hexAt.x, y: hexAt.y, r: hexR * 1.02, grow: hexR * 0.9, life: 0.2, age: 0, width: 1.5, color: HOT });
      spray(hexAt.x, hexAt.y + hexR * 0.6, 26, 1500, { angle: -Math.PI / 2, spread: 2.6 });
      spray(hexAt.x, hexAt.y, 34, 1300);
      glitchBlocks(hexAt.x, hexAt.y, hexR * 2.2, hexR * 1.4, 26);
    });
    CHEVRONS.forEach((when, i) =>
      once(`chev${i}`, when, () => {
        spray(chevAt[i].x, chevAt[i].y, 16, 900, { angle: Math.PI * 0.83, spread: 1.1, gravity: 1000 });
        spray(chevAt[i].x, chevAt[i].y, 6, 500, { gravity: 800 });
        glitchBlocks(chevAt[i].x, chevAt[i].y, hexR, hexR * 0.6, 8);
      })
    );
    CATCH.forEach((when, i) =>
      once(`c${i}`, when, () => {
        const [x0, x1] = glyphs[i];
        spray(rand(x0, x1), wordBottom, 5, 520, { angle: -Math.PI / 2, spread: 2.2, gravity: 1300 });
        glitchBlocks((x0 + x1) / 2, (wordTop + wordBottom) / 2, (x1 - x0) * 0.6, (wordBottom - wordTop) * 0.5, 3);
      })
    );
    LIT.forEach((when, i) =>
      once(`l${i}`, when, () => {
        const [x0, x1] = glyphs[i];
        const cx = (x0 + x1) / 2;
        const cy = (wordTop + wordBottom) / 2;
        pulses.push({ x: cx, y: cy, r: (x1 - x0) * (i === 8 ? 2 : 1.3), life: i === 8 ? 0.45 : 0.3, age: 0 });
        flashes.push({ x: cx, y: cy, r: (x1 - x0) * 1.1, life: 0.09, age: 0 });
        spray(cx, cy, 12, 1000, { angle: -Math.PI / 2, spread: 2.8, gravity: 1500 });
        glitchBlocks(cx, cy, (x1 - x0) * 0.9, (wordBottom - wordTop) * 0.8, 4);
      })
    );
    once("k", K, () => {
      const [x0, x1] = glyphs[8];
      const cy = (wordTop + wordBottom) / 2;
      // Sparks off the K
      spray(x1, cy, 34, 1900, { angle: -0.15, spread: 1.1, gravity: 1400, pops: 0.3 });
      spray(x1 - (x1 - x0) * 0.3, wordTop, 14, 1400, { angle: -0.6, spread: 0.9, gravity: 1600, pops: 0.3 });
      spray(x1, wordBottom, 10, 1200, { angle: 0.25, spread: 0.6, gravity: 1200, pops: 0.3 });
      glitchBlocks((x0 + x1) / 2, cy, (x1 - x0) * 1.4, (wordBottom - wordTop), 12);
      const mid = (glyphs[0][0] + x1) / 2;
      const span = x1 - glyphs[0][0];
      glitchBlocks(mid, cy, span * 0.6, (wordBottom - wordTop) * 1.5, 30);
      for (const [g0, g1] of glyphs.slice(0, 8)) spray((g0 + g1) / 2, cy, 6, 1100, { angle: -Math.PI / 2, spread: 2.4, gravity: 1500, pops: 0.3 });
      flashes.push({ x: (x0 + x1) / 2, y: cy, r: (x1 - x0) * 3, life: 0.12, age: 0 });
    });
  }

  // Position of the current at time t.
  const stops = [[CURRENT, glyphs[0][0] - 40], ...CATCH.map((when, i) => [when, glyphs[i][0]]), [K, glyphs[8][1]]];
  function headAt(t) {
    for (let i = 1; i < stops.length; i++) {
      if (t <= stops[i][0]) {
        const [ta, xa] = stops[i - 1];
        const [tb, xb] = stops[i];
        return lerp(xa, xb, clamp01((t - ta) / (tb - ta)));
      }
    }
    return stops[stops.length - 1][1];
  }

  let t0 = null;
  let last = 0;
  const anim = hex.getAnimations()[0];
  const rate = anim?.playbackRate || 1;

  function frame(now) {
    if (t0 === null) {
      t0 = anim && anim.startTime !== null ? anim.startTime : now;
      last = now;
      // Before the impact, while frames are light.
      buildGrid();
    }
    // Follows the logo animation's playback rate, should it ever be sped up.
    const t = (now - t0) * rate;
    const dt = Math.min((now - last) / 1000, 0.05) * rate;
    last = now;
    fire(t);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = "lighter";

    // Hex grid wave
    const wv = (t - IMPACT) / 900;
    if (wv >= 0 && wv < 1) {
      const R = hexR + Math.hypot(W, H) * 0.75 * (1 - (1 - wv) ** 2);
      const band = 70 + 120 * wv;
      ctx.save();
      ctx.beginPath();
      ctx.arc(hexAt.x, hexAt.y, R, 0, Math.PI * 2);
      ctx.arc(hexAt.x, hexAt.y, Math.max(R - band, 0), 0, Math.PI * 2, true);
      ctx.clip();
      drawGrid(0.5 * (1 - wv));
      ctx.restore();
    }

    // Impact flash
    const f = (t - IMPACT) / 110;
    if (f >= 0 && f < 1) {
      const g = ctx.createRadialGradient(hexAt.x, hexAt.y, 0, hexAt.x, hexAt.y, hexR * 2.6);
      g.addColorStop(0, "#fff");
      g.addColorStop(0.35, ACCENT);
      g.addColorStop(1, "transparent");
      ctx.globalAlpha = 0.9 * (1 - f);
      ctx.fillStyle = g;
      ctx.fillRect(hexAt.x - hexR * 3, hexAt.y - hexR * 3, hexR * 6, hexR * 6);
    }

    // Flash along the base, back from the K
    const h = (t - K) / 300;
    if (h >= 0 && h < 1) {
      const from = glyphs[8][1];
      const reach = (from - wordX0 + 60) * (1 - (1 - Math.min(h * 2.5, 1)) ** 3);
      const g = ctx.createLinearGradient(from, 0, from - reach, 0);
      g.addColorStop(0, "#fff");
      g.addColorStop(1, "transparent");
      ctx.globalAlpha = 1 - h;
      ctx.fillStyle = g;
      ctx.fillRect(from - reach, wordBottom + 10 * k, reach, 1.5);
    }

    // Word burst
    const wb = (t - K) / 260;
    if (wb >= 0 && wb < 1) {
      const x0 = glyphs[0][0] - 20;
      const x1 = glyphs[8][1] + 20;
      const cy = (wordTop + wordBottom) / 2;
      const half = (wordBottom - wordTop) * (0.5 + 2.2 * (1 - (1 - wb) ** 3));
      const g = ctx.createLinearGradient(0, cy - half, 0, cy + half);
      g.addColorStop(0, "transparent");
      g.addColorStop(0.5, "#fff");
      g.addColorStop(1, "transparent");
      ctx.globalAlpha = 0.75 * (1 - wb) ** 2;
      ctx.fillStyle = g;
      ctx.fillRect(x0, cy - half, x1 - x0, half * 2);
      const reach = W * (1 - (1 - wb) ** 3);
      ctx.globalAlpha = 1 - wb;
      for (const [dir, from] of [[-1, x0], [1, x1]]) {
        const lg = ctx.createLinearGradient(from, 0, from + dir * reach, 0);
        lg.addColorStop(0, "#fff");
        lg.addColorStop(0.6, ACCENT);
        lg.addColorStop(1, "transparent");
        ctx.fillStyle = lg;
        ctx.fillRect(Math.min(from, from + dir * reach), cy - 1, reach, 2);
      }
    }

    // Electric arcs during the K's hit-stop
    const hs = t - K;
    if (hs >= 0 && hs < HITSTOP) {
      const set = Math.floor(hs / ARC_STEP);
      if (set !== arcSet) {
        if (FULL && arcs.length) ghosts.push({ arcs, age: 0 });
        arcSet = set;
        arcs = makeArcs();
        // Full FX: a crackle of pops at each bolt's far end
        if (FULL) for (const pts of arcs) if (Math.random() < 0.4) spray(...pts[pts.length - 1], 2, 450, { gravity: 900, pops: 1 });
      }
      ctx.lineJoin = "round";
      if (FULL) strokeArcs(arcs, 1, Math.random() < 0.15 ? 0.5 : 1);
      // Glow, then the white core, both scaled with the logo
      else for (const [color, width, alpha] of [[ACCENT, Math.max(4, 16 * k), 0.45], [HOT, Math.max(1.5, 5 * k), 1]]) {
        ctx.globalAlpha = alpha * (Math.random() < 0.15 ? 0.5 : 1);
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        for (const pts of arcs) {
          ctx.moveTo(pts[0][0], pts[0][1]);
          for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        }
        ctx.stroke();
      }
      ctx.lineJoin = "miter";
    }
    // Full FX: earlier arc sets linger as a fading afterglow, past the hit-stop too
    if (FULL && hs >= HITSTOP && arcs.length) {
      ghosts.push({ arcs, age: 0 });
      arcs = [];
    }
    if (FULL && ghosts.length) {
      ctx.lineJoin = "round";
      let keepG = 0;
      for (const g of ghosts) {
        g.age += dt;
        const q = g.age / 0.1;
        if (q >= 1) continue;
        ghosts[keepG++] = g;
        strokeArcs(g.arcs, 0.7, (1 - q) ** 2 * 0.35);
      }
      ghosts.length = keepG;
      ctx.lineJoin = "miter";
    }

    // Second grid wave, from the K
    const kw = (t - K) / 700;
    if (kw >= 0 && kw < 1) {
      const kx = (glyphs[8][0] + glyphs[8][1]) / 2;
      const ky = (wordTop + wordBottom) / 2;
      const R = Math.hypot(W, H) * 0.6 * (1 - (1 - kw) ** 2);
      ctx.save();
      ctx.beginPath();
      ctx.arc(kx, ky, R, 0, Math.PI * 2);
      ctx.arc(kx, ky, Math.max(R - 60 - 90 * kw, 0), 0, Math.PI * 2, true);
      ctx.clip();
      drawGrid(0.4 * (1 - kw));
      ctx.restore();
    }

    for (let i = flashes.length - 1; i >= 0; i--) {
      const fl = flashes[i];
      fl.age += dt;
      const q = fl.age / fl.life;
      if (q >= 1) {
        flashes.splice(i, 1);
        continue;
      }
      const g = ctx.createRadialGradient(fl.x, fl.y, 0, fl.x, fl.y, fl.r);
      g.addColorStop(0, "#fff");
      g.addColorStop(0.4, ACCENT);
      g.addColorStop(1, "transparent");
      ctx.globalAlpha = 0.85 * (1 - q);
      ctx.fillStyle = g;
      ctx.fillRect(fl.x - fl.r, fl.y - fl.r, fl.r * 2, fl.r * 2);
    }

    // The current under the wordmark
    if (t >= CURRENT && t < K + 360) {
      const y = wordBottom + 10 * k;
      const x = headAt(t);
      const from = stops[0][1];
      const fade = t > K ? 1 - (t - K) / 360 : 1;
      ctx.globalAlpha = 0.45 * fade;
      ctx.fillStyle = ACCENT;
      ctx.fillRect(from, y - 0.5, x - from, 1);
      if (t < K) {
        const flick = Math.random() < 0.2 ? 0.4 : 1;
        const tail = ctx.createLinearGradient(x, 0, x - 70, 0);
        tail.addColorStop(0, "#fff");
        tail.addColorStop(1, "transparent");
        ctx.globalAlpha = flick;
        ctx.fillStyle = tail;
        ctx.fillRect(x - 70, y - 1, 70, 2);
        const glow = ctx.createRadialGradient(x, y, 0, x, y, 16);
        glow.addColorStop(0, "#fff");
        glow.addColorStop(0.3, ACCENT);
        glow.addColorStop(1, "transparent");
        ctx.fillStyle = glow;
        ctx.fillRect(x - 16, y - 16, 32, 32);
        if (Math.random() < 0.5) spray(x, y, 1, 380, { angle: rand(-2.6, -0.4), spread: 0.4, gravity: 1400 });
      }
    }

    for (let i = pulses.length - 1; i >= 0; i--) {
      const p = pulses[i];
      p.age += dt;
      const q = p.age / p.life;
      if (q >= 1) {
        pulses.splice(i, 1);
        continue;
      }
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
      g.addColorStop(0, ACCENT);
      g.addColorStop(1, "transparent");
      ctx.globalAlpha = 0.5 * (1 - q) ** 2;
      ctx.fillStyle = g;
      ctx.fillRect(p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
    }

    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      r.age += dt;
      const p = r.age / r.life;
      if (p >= 1) {
        rings.splice(i, 1);
        continue;
      }
      const R = r.r + r.grow * (1 - (1 - p) ** 4);
      ctx.globalAlpha = (1 - p) ** 1.5;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.width / R;
      ctx.save();
      ctx.translate(r.x, r.y);
      ctx.scale(R, R);
      ctx.stroke(HEX);
      ctx.restore();
    }

    // Noise and sparks drop finished items in place (no splice). Drawing order within each
    // doesn't matter, since they're added with "lighter".
    let keep = 0;
    for (const n of noise) {
      n.age += dt;
      if (n.age >= n.life) continue;
      noise[keep++] = n;
      if (n.age < 0) continue;
      ctx.globalAlpha = n.alpha;
      ctx.fillStyle = n.color;
      ctx.fillRect(n.x, n.y, n.w, n.h);
    }
    noise.length = keep;

    ctx.lineCap = "round";
    const drag = Math.exp(-2.6 * dt);
    keep = 0;
    for (const s of sparks) {
      s.age += dt;
      const q = s.age / s.life;
      if (q >= 1) continue;
      sparks[keep++] = s;
      s.vx *= drag;
      s.vy = s.vy * drag + s.gravity * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.pop) {
        // Blinking dot: off every other step
        if ((Math.floor(s.age / s.blink) + s.phase) % 2) continue;
        const r = s.width * (1.1 - q * 0.5);
        if (FULL) {
          // Soft accent halo behind the dot
          ctx.globalAlpha = 0.35 * (1 - q);
          ctx.fillStyle = ACCENT;
          ctx.beginPath();
          ctx.arc(s.x, s.y, r * 4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1 - q * 0.6;
        ctx.fillStyle = HOT;
        ctx.fillRect(s.x - r, s.y - r, r * 2, r * 2);
        continue;
      }
      ctx.globalAlpha = (1 - q) * (Math.random() < 0.08 ? 0.3 : 1);
      ctx.strokeStyle = q > 0.45 && s.color === HOT ? ACCENT : s.color;
      ctx.lineWidth = s.width * (1 - q * 0.6);
      ctx.beginPath();
      ctx.moveTo(s.x - s.vx * 0.03, s.y - s.vy * 0.03);
      ctx.lineTo(s.x, s.y);
      ctx.stroke();
    }
    sparks.length = keep;
    ctx.lineCap = "butt";

    ctx.globalCompositeOperation = "source-over";

    // Scanlines
    const sl = 1 - clamp01((t - 1300) / 500);
    ctx.globalAlpha = 0.28 * sl * (Math.random() < 0.06 ? 0.5 : 1);
    ctx.fillStyle = scanPattern;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;

    if (t < END) requestAnimationFrame(frame);
    else {
      canvas.remove();
      // Let go of the canvases' pixel memory now rather than at garbage collection.
      canvas.width = canvas.height = gridLayer.width = gridLayer.height = 0;
    }
  }

  (anim ? anim.ready : Promise.resolve()).then(() => requestAnimationFrame(frame));
})();
