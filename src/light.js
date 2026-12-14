// 房间环境光与贴图着色模块。
(() => {
  const AMB_LIT = {
    day:   [1.04, 1.03, 1.02],
    dusk:  [0.94, 0.90, 0.96],
    night: [0.52, 0.56, 0.76],
  };
  const AMB_DIM = {
    day:   [1.02, 1.01, 1.00],
    dusk:  [0.80, 0.78, 0.88],
    night: [0.36, 0.39, 0.56],
  };
  const WARM_RIM = '#FFB44C';
  const DAY_RIM = '#FFC266';

  function ambFor(time, litK, openK) {
    const aL = AMB_LIT[time], aD = AMB_DIM[time];
    const open = [0, 1, 2].map((i) => aD[i] + (aL[i] - aD[i]) * litK);
    const mul = time === 'night' ? 0.80 : 0.76;
    const cm = mul + (1 - mul) * openK;
    return { amb: open.map((v) => v * cm), ambOpen: open };
  }

  // 采样单点环境光与局部暖光强度。
  function at(x, y) {
    const R = Nest.room;
    const { a, b, k } = R.blend;
    const mushK = R.mushK, treeK = R.treeK, openK = R.openK;
    const litK = Math.max(mushK, treeK);

    const sA = ambFor(a, litK, openK), sB = ambFor(b, litK, openK);
    const amb = a === b ? sA.amb : sA.amb.map((v, i) => v + (sB.amb[i] - v) * k);
    const ambOpen = a === b ? sA.ambOpen : sA.ambOpen.map((v, i) => v + (sB.ambOpen[i] - v) * k);
    const gg = R.ghGlow();

    const d1 = Math.hypot(x - 37, (y - 77) * 1.15);
    const d2 = Math.hypot(x - 10, (y - 78) * 1.15);
    const dm = Math.min(d1, d2);
    const dg = Math.hypot(x - 60.5, (y - 39.5) * 1.05);
    const dt = Math.hypot(x - 101, y - 36);
    const ds = Math.hypot(x - 101, y - 11);

    const kmB = Math.max(0, 1 - dm / 54) ** 1.5 * 0.58;
    const kmD = Math.max(0, 1 - dm / 22) ** 1.5 * 0.14;
    const km = kmD + (kmB - kmD) * mushK;
    const kg = Math.max(0, 1 - dg / 21) ** 1.45 * 0.46 * gg;
    const kt = Math.max(0, 1 - dt / 34) ** 1.4 * 0.26 * treeK;
    const ks = Math.max(0, 1 - ds / 10) ** 1.5 * 0.24 * treeK;
    const warm = Math.min(1, km + kg + kt * 0.6);

    let lift = 0;
    if (ambOpen[0] < 1) {
      const lmB = Math.max(0, 1 - dm / 66) ** 0.9;
      const lmD = Math.max(0, 1 - dm / 26) ** 0.9 * 0.22;
      const lm = lmD + (lmB - lmD) * mushK;
      const lt = (Math.max(0, 1 - dt / 30) * 0.30 + ks) * treeK;
      const lg = Math.max(0, 1 - dg / 24) ** 1.05 * 0.55 * gg;
      lift = Math.min(1, lm * 0.85 + lt + lg);
    }
    const m = amb.map((v, i) => v + Math.max(0, 1 - ambOpen[i]) * lift);
    return { warm, m };
  }

  const tmpMap = new Map();
  function scratch(w, h) {
    const k = `${w}x${h}`;
    let o = tmpMap.get(k);
    if (!o) {
      const cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      o = { cv, ctx: cv.getContext('2d') };
      tmpMap.set(k, o);
    }
    return o;
  }

  // 狐狸像素级干净着色与描边调和。
  function litFox(im, x, y, strength) {
    const { warm, m } = at(x, y);
    const dark = Nest.room.darkness();
    // 夜间微抬暖红以保持毛色温润。
    const mr = Math.min(1.06, 1 + (m[0] - 1) * strength * 0.86 + dark * 0.04);
    const mg = Math.min(1.05, 1 + (m[1] - 1) * strength * 0.92 + dark * 0.01);
    const mb = Math.min(1.04, 1 + (m[2] - 1) * strength * 0.96);
    const wGlow = warm * 0.26 * strength * (0.45 + 0.55 * dark);

    const { cv: tmp, ctx: tctx } = scratch(im.width, im.height);
    tctx.globalCompositeOperation = 'source-over';
    tctx.clearRect(0, 0, im.width, im.height);
    tctx.drawImage(im, 0, 0);
    const id = tctx.getImageData(0, 0, im.width, im.height);
    const d = id.data;
    const clamp255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));

    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      let r = d[i], g = d[i + 1], b = d[i + 2];
      // 保持眼睛与鼻尖深邃清晰。
      if (r === 28 && g === 28 && b === 40) {
        d[i] = clamp255(r * (0.75 + 0.25 * mr));
        d[i + 1] = clamp255(g * (0.75 + 0.25 * mg));
        d[i + 2] = clamp255(b * (0.78 + 0.22 * mb));
        continue;
      }
      // 随昼夜柔调外描边暖栗色相。
      if (r === 90 && g === 42 && b === 18) {
        const wOut = warm * 0.30;
        const nightShift = dark * Math.max(0, 1 - warm * 1.15);
        r = (108 + 20 * wOut - 28 * nightShift) * (0.76 + 0.24 * mr);
        g = (52 + 10 * wOut - 18 * nightShift) * (0.74 + 0.26 * mg);
        b = (26 + 3 * wOut + 12 * nightShift) * (0.76 + 0.24 * mb);
        d[i] = clamp255(r);
        d[i + 1] = clamp255(g);
        d[i + 2] = clamp255(b);
        continue;
      }
      // 按明度柔和提亮毛色与围巾。
      if (wGlow > 0.005) {
        const lum = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
        const k = wGlow * (0.45 + 0.55 * lum);
        r = r + (255 - r) * k * 0.78;
        g = g + (206 - g) * k * 0.62;
        b = b + (120 - b) * k * 0.28;
      }
      d[i] = clamp255(r * mr);
      d[i + 1] = clamp255(g * mg);
      d[i + 2] = clamp255(b * mb);
    }
    tctx.putImageData(id, 0, 0);
    return tmp;
  }

  // 贴图光照着色。
  function lit(im, x, y, strength = 1) {
    if (im && im.fox) return litFox(im, x, y, strength);
    const { warm, m } = at(x, y);
    const w = warm * 0.48 * strength;
    const mr = 1 + (m[0] - 1) * strength;
    const mg = 1 + (m[1] - 1) * strength;
    const mb = 1 + (m[2] - 1) * strength;
    if (w < 0.01 && Math.abs(mr - 1) < 0.01 && Math.abs(mg - 1) < 0.01 && Math.abs(mb - 1) < 0.01) return im;
    const { cv: tmp, ctx: tctx } = scratch(im.width, im.height);
    tctx.globalCompositeOperation = 'source-over';
    tctx.clearRect(0, 0, im.width, im.height);
    tctx.drawImage(im, 0, 0);
    if (w >= 0.01) {
      tctx.globalCompositeOperation = 'source-atop';
      tctx.fillStyle = `rgba(255,194,104,${w})`;
      tctx.fillRect(0, 0, im.width, im.height);
    }
    tctx.globalCompositeOperation = 'multiply';
    tctx.fillStyle = `rgb(${Math.min(255, Math.round(mr * 255))},${Math.min(255, Math.round(mg * 255))},${Math.min(255, Math.round(mb * 255))})`;
    tctx.fillRect(0, 0, im.width, im.height);
    tctx.globalCompositeOperation = 'destination-in';
    tctx.drawImage(im, 0, 0);
    tctx.globalCompositeOperation = 'source-over';
    return tmp;
  }

  function draw(ctx, im, x, y, strength = 1, alpha = 1) {
    if (!im || alpha <= 0.01) return;
    const prev = ctx.globalAlpha;
    ctx.globalAlpha = prev * alpha;
    ctx.drawImage(lit(im, x + im.width / 2, y + im.height / 2, strength), x, y);
    ctx.globalAlpha = prev;
  }

  function tint(hex, x, y, strength = 1) {
    let r = parseInt(hex.slice(1, 3), 16);
    let g = parseInt(hex.slice(3, 5), 16);
    let b = parseInt(hex.slice(5, 7), 16);
    const { warm, m } = at(x, y);
    const w = warm * 0.48 * strength;
    r += (255 - r) * w; g += (194 - g) * w; b += (104 - b) * w;
    const mr = 1 + (m[0] - 1) * strength;
    const mg = 1 + (m[1] - 1) * strength;
    const mb = 1 + (m[2] - 1) * strength;
    return `rgb(${Math.min(255, Math.round(r * mr))},${Math.min(255, Math.round(g * mg))},${Math.min(255, Math.round(b * mb))})`;
  }

  // 随昼夜渐变的暖棕地面投影色。
  function shadowColor(alpha) {
    const dark = Nest.room.darkness();
    const r = Math.round(62 - 34 * dark);
    const g = Math.round(30 - 14 * dark);
    const b = Math.round(18 + 18 * dark);
    return `rgba(${r},${g},${b},${alpha})`;
  }

  // 采样狐狸受光侧清透暖金毛边反光。
  function rimAt(x, y) {
    const R = Nest.room;
    const dark = R.darkness();
    const envMul = 0.32 + 0.68 * dark;
    const fx = x, fy = y - 6;
    const dm = Math.min(Math.hypot(fx - 37, (fy - 77) * 1.15), Math.hypot(fx - 10, (fy - 78) * 1.15));
    const dt = Math.hypot(fx - 101, fy - 36);
    const dg = Math.hypot(fx - 60.5, (fy - 39.5) * 1.05);
    const warmRim = Math.min(0.28, Math.max(0, 1 - dm / 32) * (0.04 + 0.26 * R.mushK));
    const treeRim = Math.min(0.22, Math.max(0, 1 - dt / 30) * 0.22) * R.treeK;
    const ghRim = Math.min(0.22, Math.max(0, 1 - dg / 22) * 0.22) * R.ghGlow();
    return { k: Math.max(warmRim, treeRim, ghRim) * envMul, color: dark > 0.35 ? WARM_RIM : DAY_RIM };
  }

  Nest.light = { at, lit, draw, tint, shadowColor, rimAt };
})();
