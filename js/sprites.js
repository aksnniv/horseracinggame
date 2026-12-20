'use strict';
/*
 * Procedural pixel-art model generator.
 * Every sprite in the game (horses, jockeys, the coach, trophies, scenery)
 * is built here from simple shapes on a low-res grid, then auto-shaded and
 * auto-outlined so it reads as hand-made pixel art.
 */
const Sprites = (() => {
  // ---------- colour helpers ----------
  function hex(c) {
    c = c.replace('#', '');
    if (c.length === 3) c = c.split('').map(ch => ch + ch).join('');
    return [parseInt(c.substr(0, 2), 16), parseInt(c.substr(2, 2), 16), parseInt(c.substr(4, 2), 16)];
  }
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const shade = (c, f) => (f < 0 ? mix(c, [12, 8, 20], -f) : mix(c, [255, 250, 235], f));
  const css = c => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
  const toRGB = c => (typeof c === 'string' ? hex(c) : c);

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }

  // ---------- material grid ----------
  class Grid {
    constructor(w, h, oy = 0) { this.w = w; this.h = h; this.oy = oy; this.d = new Array(w * h).fill(null); }
    set(x, y, v) {
      x = Math.floor(x); y = Math.floor(y + this.oy);
      if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
      this.d[y * this.w + x] = v;
    }
    get(x, y) {
      if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
      return this.d[y * this.w + x];
    }
    rect(x, y, w, h, v) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, v); }
    ellipse(cx, cy, rx, ry, v) {
      for (let y = Math.floor(cy - ry - 1); y <= cy + ry + 1; y++)
        for (let x = Math.floor(cx - rx - 1); x <= cx + rx + 1; x++) {
          const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
          if (dx * dx + dy * dy <= 1) this.set(x, y, v);
        }
    }
    poly(pts, v) {
      let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
      for (const [x, y] of pts) { minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y); }
      for (let y = Math.floor(minY); y <= maxY; y++)
        for (let x = Math.floor(minX); x <= maxX; x++) {
          const px = x + 0.5, py = y + 0.5;
          let inside = false;
          for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
            const [xi, yi] = pts[i], [xj, yj] = pts[j];
            if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
          }
          if (inside) this.set(x, y, v);
        }
    }
    line(x0, y0, x1, y1, v, thick = 1) {
      const len = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
      const steps = Math.ceil(len * 2);
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
        if (thick <= 1) this.set(x, y, v);
        else {
          const r = thick / 2;
          for (let j = Math.floor(y - r); j <= y + r; j++)
            for (let i = Math.floor(x - r); i <= x + r; i++) {
              const dx = i + 0.5 - x, dy = j + 0.5 - y;
              if (dx * dx + dy * dy <= r * r + 0.15) this.set(i, j, v);
            }
        }
      }
    }
    // thick line that tapers from t0 to t1 thickness
    taper(pts, t0, t1, v) {
      for (let k = 0; k < pts.length - 1; k++) {
        const a = pts[k], b = pts[k + 1];
        const steps = 12;
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          const g = (k + t) / (pts.length - 1);
          const th = t0 + (t1 - t0) * g;
          this.line(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, v, th);
        }
      }
    }
  }

  /*
   * Render a stack of layers. Each layer: {grid, mats:{key:{c:[r,g,b], flat?:bool, hi?:n, lo?:n}}, outline?:bool}
   * Shading: top edges of a material get highlighted, bottom edges shaded.
   * Outline: empty pixels bordering a layer's pixels get a darkened tint of that neighbour.
   */
  function renderLayers(w, h, layers, scale = 1) {
    const out = new Array(w * h).fill(null);
    for (const L of layers) {
      const g = L.grid, mats = L.mats;
      const famOf = k => (k && mats[k] ? (mats[k].fam || k) : null);
      const col = new Array(w * h).fill(null);
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const k = g.get(x, y);
          if (k == null) continue;
          const m = mats[k];
          if (!m) continue;
          let c = m.c;
          if (!m.flat) {
            const f = famOf(k);
            if (famOf(g.get(x, y - 1)) !== f) c = shade(c, m.hi != null ? m.hi : 0.22);
            else if (famOf(g.get(x, y + 1)) !== f) c = shade(c, -(m.lo != null ? m.lo : 0.3));
            else if (famOf(g.get(x, y + 2)) !== f) c = shade(c, -(m.lo != null ? m.lo : 0.3) * 0.45);
          }
          col[y * w + x] = c;
        }
      if (L.outline !== false) {
        const add = [];
        for (let y = 0; y < h; y++)
          for (let x = 0; x < w; x++) {
            if (g.get(x, y) != null) continue;
            let nb = null;
            const n4 = [[0, -1], [-1, 0], [1, 0], [0, 1]];
            for (const [dx, dy] of n4) {
              const k = g.get(x + dx, y + dy);
              if (k != null && mats[k] && !mats[k].noOutline) { nb = mats[k].oc || mats[k].c; break; }
            }
            if (nb) add.push([x, y, shade(nb, -0.72)]);
          }
        for (const [x, y, c] of add) col[y * w + x] = c;
      }
      for (let i = 0; i < w * h; i++) if (col[i]) out[i] = col[i];
    }
    const cv = makeCanvas(w * scale, h * scale);
    const ctx = cv.getContext('2d');
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const c = out[y * w + x];
        if (!c) continue;
        ctx.fillStyle = css(c);
        ctx.fillRect(x * scale, y * scale, scale, scale);
      }
    return cv;
  }

  // ======================================================================
  //  HORSE + JOCKEY
  // ======================================================================
  const COATS = {
    bay: { c: '#8a4a24', mane: '#1f140f', legs: '#2a1a12' },
    chestnut: { c: '#b45a2a', mane: '#8a3a16', legs: '#b45a2a' },
    black: { c: '#2a2630', mane: '#111016', legs: '#1c1a22' },
    grey: { c: '#b8b8c0', mane: '#e8e8ee', legs: '#8a8a94' },
    palomino: { c: '#d8a850', mane: '#f4ecd0', legs: '#d8a850' },
    brown: { c: '#5a3420', mane: '#22140c', legs: '#3a2214' },
    dun: { c: '#c8a070', mane: '#3a2a1a', legs: '#4a3420' },
    white: { c: '#eae6e0', mane: '#f8f6f0', legs: '#d8d4cc' },
    roan: { c: '#9a7a78', mane: '#3a2a28', legs: '#4a3634' },
  };
  const COAT_KEYS = Object.keys(COATS);

  function legPts(hip, th1, th2, L1, L2) {
    const k = [hip[0] + Math.sin(th1) * L1, hip[1] + Math.cos(th1) * L1];
    const f = [k[0] + Math.sin(th2) * L2, k[1] + Math.cos(th2) * L2];
    return [hip, k, f];
  }

  function drawLeg(g, pts, mat, hoof, sock) {
    const [hip, k, f] = pts;
    g.taper([hip, k], 4, 2.6, mat);
    g.taper([k, f], 2.4, 2, sock ? 'sock' : mat);
    // hoof
    g.line(f[0], f[1], f[0] + 1, f[1] + 0.6, hoof, 2);
  }

  function silkColorFn(silks) {
    const c1 = 's1', c2 = 's2';
    switch (silks.pattern) {
      case 'stripes': return (x, y) => (Math.floor(x / 2) % 2 ? c1 : c2);
      case 'hoops': return (x, y) => (Math.floor(y / 2) % 2 ? c1 : c2);
      case 'sash': return (x, y) => (Math.abs((x - y) - 14) < 1.6 ? c2 : c1);
      case 'diamond': return (x, y) => ((Math.floor(x / 2) + Math.floor(y / 2)) % 2 ? c1 : c2);
      case 'halves': return (x, y) => (x < 24 ? c1 : c2);
      default: return () => c1;
    }
  }

  /**
   * One frame of a galloping horse with a jockey.
   * opts: {coat, socks, blaze, silks:{c1,c2,pattern}, number}
   * phase: 0..1 stride phase; jump: 0 (none) .. 1 (apex)
   */
  function horseFrame(opts, phase, jump = 0) {
    const W = 56, H = 46, OY = 4;
    const coat = COATS[opts.coat] || COATS.bay;
    const mats = {
      coat: { c: hex(coat.c) },
      coatFar: { c: shade(hex(coat.c), -0.32), fam: 'coatFar' },
      legFar: { c: shade(hex(coat.legs), -0.3) },
      leg: { c: hex(coat.legs) },
      sock: { c: hex('#f2efe6'), hi: 0.05 },
      hoof: { c: hex('#26201c'), flat: true },
      mane: { c: hex(coat.mane), lo: 0.2 },
      blaze: { c: hex('#f4f0e6'), flat: true },
      eye: { c: hex('#0c0a0a'), flat: true, noOutline: true },
      nostril: { c: shade(hex(coat.c), -0.55), flat: true, noOutline: true },
      cloth: { c: hex(opts.silks.c2) },
      clothTrim: { c: hex('#f4f0e6'), flat: true },
      saddle: { c: hex('#3a2416') },
      s1: { c: hex(opts.silks.c1), fam: 'silk' },
      s2: { c: hex(opts.silks.c2), fam: 'silk' },
      cap: { c: hex(opts.silks.cap || opts.silks.c2) },
      skin: { c: hex('#e0a878') },
      pants: { c: hex('#f2f0ea') },
      boot: { c: hex('#1a1416') },
      goggle: { c: hex('#5a7a9a'), flat: true, noOutline: true },
      rein: { c: hex('#24160e'), flat: true, noOutline: true },
    };
    const bob = Math.round(Math.sin(phase * Math.PI * 2) * 1);
    const jy = -Math.round(Math.sin(jump * Math.PI / 2) * 0); // vertical offset handled by renderer
    const by = bob + jy;

    const far = new Grid(W, H, OY), body = new Grid(W, H, OY), near = new Grid(W, H, OY), rider = new Grid(W, H, OY), detail = new Grid(W, H, OY);
    const P = Math.PI * 2;
    const foreHip = [33, 20 + by], hindHip = [15, 19 + by];

    function legAngles(off, fore) {
      const p = (phase + off) % 1;
      const s = Math.sin(p * P), c = Math.cos(p * P);
      if (jump > 0) {
        if (fore) return [0.9 * jump + 0.2 * (1 - jump), -1.6 * jump + 0.1];
        return [-0.9 * jump, -0.5 * jump + 0.2];
      }
      if (fore) {
        const th1 = 0.2 + 0.62 * s;
        const fold = Math.max(0, c) * 1.6;
        return [th1, th1 - fold];
      } else {
        const th1 = -0.15 + 0.55 * s;
        const fold = Math.max(0, c) * 0.9;
        return [th1 - 0.25, th1 + 0.3 - fold * 0.4];
      }
    }
    // far legs
    let a = legAngles(0.08, false); drawLeg(far, legPts([hindHip[0] + 1, hindHip[1]], a[0], a[1], 8, 8), 'legFar', 'hoof', false);
    a = legAngles(0.58, true); drawLeg(far, legPts([foreHip[0] - 1, foreHip[1]], a[0], a[1], 8, 8), 'legFar', 'hoof', false);

    // tail
    const tw = Math.sin(phase * P) * 1.5;
    body.taper([[8, 13 + by], [4, 13 + by + tw * 0.5], [1, 16 + by + tw], [0, 20 + by + tw]], 3.4, 1.6, 'mane');
    // body
    body.ellipse(23, 17 + by, 11.5, 5.6, 'coat');
    body.ellipse(31.5, 16.5 + by, 5.5, 6, 'coat');
    body.ellipse(13.5, 16 + by, 6.5, 6, 'coat');
    // neck & head
    body.poly([[29, 14 + by], [32, 8 + by], [37, 3 + by], [41, 5 + by], [38, 13 + by], [35, 19 + by]], 'coat');
    body.poly([[36, 2.5 + by], [40, 1 + by], [45, 4.5 + by], [48.5, 8 + by], [48, 10.5 + by], [44.5, 11 + by], [38.5, 7.5 + by]], 'coat');
    body.poly([[38, 1.5 + by], [38.6, -1 + by], [40.2, 1.6 + by]], 'coat'); // ear
    // mane along neck
    body.taper([[38, 1.5 + by], [35, 4 + by], [32, 7.5 + by], [30, 11 + by]], 2.6, 2, 'mane');
    if (opts.blaze) body.line(43, 4.5 + by, 47, 9 + by, 'blaze', 1);

    // near legs
    a = legAngles(0, false); drawLeg(near, legPts(hindHip, a[0], a[1], 8, 8), 'leg', 'hoof', opts.socks);
    a = legAngles(0.5, true); drawLeg(near, legPts(foreHip, a[0], a[1], 8, 8), 'leg', 'hoof', opts.socks);

    // saddle cloth + saddle
    rider.poly([[17, 12 + by], [27, 12 + by], [26.5, 18 + by], [17.5, 18 + by]], 'cloth');
    rider.rect(18, 17 + by, 9, 1, 'clothTrim');
    rider.poly([[19, 11 + by], [26, 11 + by], [25, 13 + by], [20, 13 + by]], 'saddle');

    // jockey (crouched, perched forward)
    const ry = by - Math.round(Math.sin(phase * P + 1) * 0.6);
    const sc = silkColorFn(opts.silks);
    // legs: thigh to knee, shin to boot in stirrup
    rider.taper([[22, 9 + ry], [27, 11 + ry]], 3.4, 3, 'pants');
    rider.taper([[27, 11 + ry], [24, 15 + ry]], 2.8, 2.6, 'boot');
    // torso
    const torso = new Grid(W, H, OY);
    torso.poly([[19.5, 8 + ry], [23, 4 + ry], [29, 2.5 + ry], [30, 5 + ry], [24, 9.5 + ry], [20.5, 10 + ry]], 'x');
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (torso.get(x, y)) rider.set(x, y - OY, sc(x, y));
    // arm
    rider.taper([[28, 4 + ry], [31, 7 + ry], [35, 8 + ry]], 2.4, 2, 's1');
    rider.rect(35, 7 + ry, 2, 2, 'skin');
    // head / helmet
    rider.ellipse(31.5, 1.8 + ry, 2.6, 2.4, 'cap');
    rider.rect(32, 3 + ry, 2, 2, 'skin');
    rider.rect(33, 0 + ry, 2, 1, 'cap');
    detail.set(33, 3 + ry, 'goggle');
    // reins
    detail.line(36, 8.5 + ry, 45, 9.5 + by, 'rein');
    // eye & nostril
    detail.set(42, 5 + by, 'eye');
    detail.set(47, 9 + by, 'nostril');

    return renderLayers(W, H, [
      { grid: far, mats },
      { grid: body, mats },
      { grid: near, mats },
      { grid: rider, mats },
      { grid: detail, mats, outline: false },
    ]);
  }

  const horseCache = new Map();
  function horseKey(o) { return [o.coat, o.socks ? 1 : 0, o.blaze ? 1 : 0, o.silks.c1, o.silks.c2, o.silks.pattern, o.silks.cap || ''].join('|'); }
  /** Returns {frames:[8 canvases], jump:[3 canvases], w, h} */
  function horse(opts) {
    const key = horseKey(opts);
    if (horseCache.has(key)) return horseCache.get(key);
    const frames = [];
    for (let i = 0; i < 8; i++) frames.push(horseFrame(opts, i / 8));
    const jump = [horseFrame(opts, 0.25, 0.5), horseFrame(opts, 0.25, 1), horseFrame(opts, 0.25, 0.6)];
    const res = { frames, jump, w: 56, h: 46 };
    horseCache.set(key, res);
    return res;
  }

  // ======================================================================
  //  COACH — full body woman in a suit
  // ======================================================================
  const COACH_POSES = ['crossed', 'point', 'hips', 'facepalm', 'clipboard'];
  const COACH_EXPR = ['scowl', 'shout', 'smirk', 'eyeroll', 'glare'];

  function coachFigure(pose = 'crossed', expr = 'scowl', mouthOpen = false) {
    const W = 52, H = 92;
    const cx = 26;
    const mats = {
      skin: { c: hex('#eab48c') },
      skinD: { c: hex('#cf9470'), flat: true, noOutline: true },
      hair: { c: hex('#3a1c16'), hi: 0.18, lo: 0.25 },
      suit: { c: hex('#2c3350'), hi: 0.16, lo: 0.32 },
      suitD: { c: hex('#1e2338'), flat: true },
      lapel: { c: hex('#232a44'), flat: true },
      shirt: { c: hex('#f4f1ea'), hi: 0.05, lo: 0.15 },
      scarf: { c: hex('#b8202c') },
      button: { c: hex('#d8b050'), flat: true, noOutline: true },
      shoe: { c: hex('#141216'), hi: 0.25 },
      eye: { c: hex('#140c0c'), flat: true, noOutline: true },
      eyeW: { c: hex('#ffffff'), flat: true, noOutline: true },
      brow: { c: hex('#2a120e'), flat: true, noOutline: true },
      lip: { c: hex('#a42a36'), flat: true, noOutline: true },
      mouth: { c: hex('#3a0c10'), flat: true, noOutline: true },
      teeth: { c: hex('#ffffff'), flat: true, noOutline: true },
      blush: { c: hex('#e08a78'), flat: true, noOutline: true },
      board: { c: hex('#7a5230') },
      paper: { c: hex('#f6f2e2'), flat: true },
      clip: { c: hex('#b8b8c0'), flat: true },
      watch: { c: hex('#c8c8d0') },
      ink: { c: hex('#5a5a70'), flat: true, noOutline: true },
      pearl: { c: hex('#f4f0f8'), flat: true, noOutline: true },
    };
    const back = new Grid(W, H), body = new Grid(W, H), head = new Grid(W, H), arms = new Grid(W, H), face = new Grid(W, H);

    // --- back hair (sleek bob + high bun)
    back.ellipse(cx, 11, 8, 8, 'hair');
    back.poly([[cx - 8, 10], [cx - 4, 10], [cx - 5, 18], [cx - 8.5, 19]], 'hair');
    back.poly([[cx + 4, 10], [cx + 8, 10], [cx + 8.5, 19], [cx + 5, 18]], 'hair');
    back.ellipse(cx + 1, 2.8, 4, 3, 'hair');

    // --- legs (tailored trousers) & shoes
    body.poly([[cx - 7, 48], [cx + 7, 48], [cx + 7.5, 54], [cx - 7.5, 54]], 'suit');
    body.poly([[cx - 7.5, 52], [cx - 0.5, 52], [cx - 1.5, 85], [cx - 6.5, 85]], 'suit');
    body.poly([[cx + 0.5, 52], [cx + 7.5, 52], [cx + 6.5, 85], [cx + 1.5, 85]], 'suit');
    // pointed heels
    body.poly([[cx - 7, 85], [cx - 1, 85], [cx - 0.5, 88], [cx - 9, 88.5], [cx - 9, 87]], 'shoe');
    body.rect(cx - 2, 88, 1, 2, 'shoe');
    body.poly([[cx + 1, 85], [cx + 7, 85], [cx + 9, 87], [cx + 9, 88.5], [cx + 0.5, 88]], 'shoe');
    body.rect(cx + 1, 88, 1, 2, 'shoe');

    // --- torso (jacket)
    body.poly([[cx - 10, 24], [cx + 10, 24], [cx + 9, 33], [cx + 7, 42], [cx + 8, 49], [cx - 8, 49], [cx - 7, 42], [cx - 9, 33]], 'suit');
    body.ellipse(cx - 9.5, 26.5, 3.4, 3.4, 'suit');
    body.ellipse(cx + 9.5, 26.5, 3.4, 3.4, 'suit');
    // neck
    body.rect(cx - 2, 19, 4, 5, 'skin');
    // shirt V + scarf
    body.poly([[cx - 4, 23], [cx + 4, 23], [cx, 34]], 'shirt');
    body.poly([[cx - 2, 23], [cx + 2, 23], [cx + 1, 27], [cx - 1, 27]], 'scarf');
    // lapels
    body.line(cx - 5, 23, cx - 1, 35, 'lapel', 1);
    body.line(cx + 5, 23, cx + 1, 35, 'lapel', 1);
    body.line(cx - 6, 24, cx - 6, 29, 'lapel', 1);
    body.line(cx + 6, 24, cx + 6, 29, 'lapel', 1);
    // buttons, pocket line, crease
    body.set(cx, 38, 'button'); body.set(cx, 42, 'button');
    body.line(cx - 7, 43, cx - 3, 43, 'suitD', 1);
    body.line(cx + 3, 43, cx + 7, 43, 'suitD', 1);
    body.line(cx - 4, 56, cx - 4, 84, 'suitD', 1);
    body.line(cx + 4, 56, cx + 4, 84, 'suitD', 1);
    body.line(cx, 53, cx, 84, 'suitD', 1);
    // pearl earrings handled on face layer

    // --- head
    head.ellipse(cx, 13, 6, 7.4, 'skin');
    head.rect(cx - 2, 18, 4, 3, 'skin');
    // fringe (side-swept)
    head.poly([[cx - 6.5, 11], [cx - 6, 6], [cx - 2, 3.5], [cx + 4, 4], [cx + 7, 7], [cx + 7, 12], [cx + 5, 9], [cx + 1, 7.5], [cx - 3, 8], [cx - 5, 10.5]], 'hair');
    head.poly([[cx - 7, 9], [cx - 5.5, 9], [cx - 5.6, 16], [cx - 7.6, 18]], 'hair');
    head.poly([[cx + 5.5, 9], [cx + 7.2, 9], [cx + 7.6, 18], [cx + 5.6, 16]], 'hair');

    // --- face details
    const ey = 13;
    // nose & cheek
    face.set(cx, ey + 2, 'skinD'); face.set(cx + 1, ey + 3, 'skinD');
    face.set(cx - 5, ey + 4, 'pearl'); face.set(cx + 5, ey + 4, 'pearl');
    if (expr === 'eyeroll') {
      face.rect(cx - 4, ey, 2, 1, 'eyeW'); face.rect(cx + 2, ey, 2, 1, 'eyeW');
      face.set(cx - 3, ey - 1, 'eye'); face.set(cx + 3, ey - 1, 'eye');
      face.line(cx - 5, ey - 3, cx - 2, ey - 3, 'brow');
      face.line(cx + 2, ey - 3, cx + 5, ey - 3, 'brow');
    } else {
      // angry slanted brows (inner ends low)
      face.set(cx - 5, ey - 3, 'brow'); face.set(cx - 4, ey - 3, 'brow'); face.set(cx - 3, ey - 2, 'brow'); face.set(cx - 2, ey - 2, 'brow');
      if (expr === 'smirk') { face.set(cx + 2, ey - 3, 'brow'); face.set(cx + 3, ey - 4, 'brow'); face.set(cx + 4, ey - 4, 'brow'); face.set(cx + 5, ey - 3, 'brow'); }
      else { face.set(cx + 2, ey - 2, 'brow'); face.set(cx + 3, ey - 2, 'brow'); face.set(cx + 4, ey - 3, 'brow'); face.set(cx + 5, ey - 3, 'brow'); }
      if (expr === 'glare') {
        face.rect(cx - 4, ey, 2, 1, 'eye'); face.rect(cx + 2, ey, 2, 1, 'eye');
      } else {
        face.set(cx - 4, ey, 'eyeW'); face.set(cx - 3, ey, 'eye');
        face.set(cx + 2, ey, 'eye'); face.set(cx + 3, ey, 'eyeW');
        face.rect(cx - 4, ey + 1, 2, 1, 'eye'); face.rect(cx + 2, ey + 1, 2, 1, 'eye');
      }
    }
    const my = ey + 5;
    if (expr === 'shout' || mouthOpen) {
      face.rect(cx - 2, my - 1, 5, 3, 'mouth');
      face.rect(cx - 1, my - 1, 3, 1, 'teeth');
      face.set(cx - 2, my - 1, 'lip'); face.set(cx + 2, my - 1, 'lip');
      face.rect(cx - 1, my + 2, 3, 1, 'lip');
    } else if (expr === 'smirk') {
      face.rect(cx - 2, my, 4, 1, 'lip'); face.set(cx + 2, my - 1, 'lip');
    } else {
      face.rect(cx - 1, my, 3, 1, 'lip');
      face.set(cx - 2, my + 1, 'lip'); face.set(cx + 2, my + 1, 'lip');
    }

    // --- arms by pose
    const sleeve = 'suit';
    function arm(pts, hand, handR = 1.6) {
      arms.taper(pts, 4.2, 3.4, sleeve);
      const e = pts[pts.length - 1];
      arms.ellipse(e[0] + hand[0], e[1] + hand[1], handR, handR, 'skin');
    }
    const shL = [cx - 9, 27], shR = [cx + 9, 27];
    if (pose === 'crossed') {
      arms.taper([shL, [cx - 11, 34], [cx - 9, 37]], 4.4, 4, sleeve);
      arms.taper([shR, [cx + 11, 34], [cx + 9, 37]], 4.4, 4, sleeve);
      arms.poly([[cx - 11, 32], [cx + 11, 32], [cx + 11, 37.5], [cx - 11, 37.5]], sleeve);
      arms.line(cx - 10, 34.5, cx + 9, 34.5, 'suitD', 1);
      arms.ellipse(cx + 7, 33, 1.6, 1.4, 'skin');
      arms.ellipse(cx - 7, 36.5, 1.6, 1.3, 'skin');
    } else if (pose === 'point') {
      arm([shL, [cx - 15, 27], [cx - 22, 23]], [-1, 0]);
      arms.line(cx - 25, 22, cx - 26, 22, 'skin', 1.4);
      arm([shR, [cx + 13, 36], [cx + 8, 44]], [0, 0], 1.7);
    } else if (pose === 'hips') {
      arm([shL, [cx - 14, 36], [cx - 8, 44]], [0, 0], 1.7);
      arm([shR, [cx + 14, 36], [cx + 8, 44]], [0, 0], 1.7);
    } else if (pose === 'facepalm') {
      arm([shL, [cx - 11, 34], [cx - 4, 16]], [1, -1], 2.2);
      arm([shR, [cx + 11, 36], [cx + 11, 46]], [0, 1], 1.6);
    } else if (pose === 'clipboard') {
      arms.poly([[cx - 12, 28], [cx - 3, 26], [cx - 2, 41], [cx - 11, 43]], 'board');
      arms.poly([[cx - 11, 29.5], [cx - 4, 28], [cx - 3.5, 40], [cx - 10, 41.5]], 'paper');
      arms.rect(cx - 9, 27, 4, 2, 'clip');
      arms.line(cx - 9, 32, cx - 5, 31.2, 'ink'); arms.line(cx - 9, 34.5, cx - 5, 33.8, 'ink'); arms.line(cx - 9, 37, cx - 6, 36.4, 'ink');
      arms.taper([shL, [cx - 13, 34], [cx - 10, 40]], 4.2, 3.6, sleeve);
      arms.ellipse(cx - 9, 40, 1.6, 1.6, 'skin');
      // stopwatch hand
      arms.taper([shR, [cx + 13, 33], [cx + 15, 24]], 4.2, 3.4, sleeve);
      arms.ellipse(cx + 15, 22.5, 1.7, 1.7, 'skin');
      arms.ellipse(cx + 15, 19, 2.6, 2.6, 'watch');
      arms.set(cx + 15, 16, 'watch');
      face.set(cx + 15, 18, 'ink'); face.set(cx + 15, 19, 'ink'); face.set(cx + 16, 19, 'ink');
    }

    return renderLayers(W, H, [
      { grid: back, mats },
      { grid: body, mats },
      { grid: head, mats },
      { grid: face, mats, outline: false },
      { grid: arms, mats },
    ]);
  }

  const coachCache = new Map();
  function coach(pose, expr, open) {
    const k = pose + '|' + expr + '|' + (open ? 1 : 0);
    if (!coachCache.has(k)) coachCache.set(k, coachFigure(pose, expr, open));
    return coachCache.get(k);
  }

  // ======================================================================
  //  SMALL PROPS
  // ======================================================================
  function trophy(kind = 'gold') {
    const W = 20, H = 24;
    const base = { gold: '#e8b830', silver: '#c8ccd8', bronze: '#c07a3a', crown: '#f0c838' }[kind] || '#e8b830';
    const mats = { m: { c: hex(base), hi: 0.4, lo: 0.35 }, wood: { c: hex('#5a3420') }, gem: { c: hex('#d02a3a'), flat: true } };
    const g = new Grid(W, H);
    g.poly([[4, 2], [16, 2], [15, 8], [12, 12], [8, 12], [5, 8]], 'm');
    g.taper([[4, 3], [1.5, 4], [2, 7], [5, 8]], 1.6, 1.4, 'm');
    g.taper([[16, 3], [18.5, 4], [18, 7], [15, 8]], 1.6, 1.4, 'm');
    g.rect(9, 12, 2, 4, 'm');
    g.rect(6, 16, 8, 2, 'm');
    g.rect(4, 18, 12, 4, 'wood');
    if (kind === 'crown') { g.poly([[5, 2], [7, -1], [9, 1.5], [10, -1.5], [11, 1.5], [13, -1], [15, 2]], 'm'); g.set(10, 6, 'gem'); }
    return renderLayers(W, H, [{ grid: g, mats }]);
  }

  function hurdle() {
    const W = 14, H = 22;
    const mats = { wood: { c: hex('#7a5232') }, brush: { c: hex('#3c6a2c'), lo: 0.35 }, white: { c: hex('#eeeae0') } };
    const g = new Grid(W, H);
    g.poly([[2, 4], [11, 2], [12, 18], [3, 20]], 'brush');
    for (let y = 3; y < 19; y += 3) g.set(4 + (y % 5), y + 1, 'wood');
    g.rect(1, 6, 13, 2, 'white');
    g.rect(1, 18, 2, 4, 'wood'); g.rect(11, 17, 2, 4, 'wood');
    return renderLayers(W, H, [{ grid: g, mats }]);
  }

  // stable-hand portrait of a horse head for menus
  function horseHead(opts) {
    const fr = horse(opts).frames[2];
    return fr;
  }

  function toDataURL(cv, scale = 3) {
    const c = makeCanvas(cv.width * scale, cv.height * scale);
    const x = c.getContext('2d');
    x.imageSmoothingEnabled = false;
    x.drawImage(cv, 0, 0, c.width, c.height);
    return c.toDataURL();
  }

  return { hex, shade, css, mix, Grid, renderLayers, horse, horseFrame, coach, trophy, hurdle, horseHead, toDataURL, makeCanvas, COATS, COAT_KEYS, COACH_POSES, COACH_EXPR };
})();
