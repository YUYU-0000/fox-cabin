// 粒子与情绪特效模块。
(() => {
  const { rnd, clamp } = Nest;
  const list = [];

  const ICON_SPRITE = {
    heart:       'fx_heart',
    z:           'fx_z',
    exclaim:     'fx_exclaim',
    exclaim_red: 'fx_exclaim_red',
    question:    'fx_question',
    dots:        'fx_dots',
    tilde:       'fx_tilde',
    angry:       'fx_angry',
    star:        'fx_star',
    star_gold:   'fx_star_gold',
    note:        'fx_note',
    sweat:       'fx_sweat',
  };
  const DIZZY_SPRITES = ['fx_star', 'fx_star_pale', 'fx_star_amber'];
  const LOAD_FRAMES = ['fx_loading_0', 'fx_loading_1', 'fx_loading_2', 'fx_loading_3'];
  const STEAM_FRAMES = ['steam_0', 'steam_1', 'steam_2'];
  const SPORE_FRAMES = ['spore_0', 'spore_1'];

  function placeOrbit(p) {
    const o = p.orbit, c = o.at(), a = o.a0 + p.age * (o.speed || 5.0);
    p.x = clamp(c.x + Math.cos(a) * o.r - 1, 1, 116);
    p.y = clamp(c.y + Math.sin(a) * o.r * 0.38 - 1, 1, 86);
  }

  function placeAnchor(p) {
    const c = p.anchor();
    const sw = p.sway ? Math.sin(p.age * 3.2) * p.sway * 10 : 0;
    p.x = clamp(c.x + p.ox + sw, 1, 115);
    p.y = clamp(c.y + p.oy, 1, 85);
  }

  function add(p) {
    const item = { vx: 0, vy: 0, g: 0, age: 0, sway: 0, ox: 0, oy: 0, alpha: 1, layer: 'front', ...p };
    if (item.orbit) placeOrbit(item);
    else if (item.anchor) placeAnchor(item);
    list.push(item);
    return item;
  }

  // 解析坐标或锚点参数。
  function posArgs(a, b, c) {
    if (typeof a === 'function') return { anchor: a, ox: b || 0, oy: c || 0, x: 0, y: 0 };
    return { x: a, y: b };
  }

  function update(dt) {
    for (const p of list) {
      p.age += dt;
      if (p.orbit) { placeOrbit(p); continue; }
      if (p.anchor) {
        p.vy += p.g * dt;
        p.ox += p.vx * dt;
        p.oy += p.vy * dt;
        placeAnchor(p);
        continue;
      }
      p.vy += p.g * dt;
      p.x += (p.vx + (p.sway ? Math.sin(p.age * 3) * p.sway * 50 : 0)) * dt;
      p.y += p.vy * dt;
      if (p.floor && p.y >= p.floor) { p.y = p.floor; p.vx = p.vy = p.g = 0; }
    }
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      if (p.age >= p.life || (p.clipTop && p.y < p.clipTop)) list.splice(i, 1);
    }
  }

  function alphaOf(p) {
    const r = p.age / Math.max(0.001, p.life);
    let a = (p.orbit || p.loading)
      ? (r > 0.78 ? Math.max(0, (1 - r) / 0.22) : 1)
      : (p.glyph || p.sprite) ? (r > 0.50 ? Math.max(0, (1 - r) / 0.50) : 1)
      : (r > 0.65 ? Math.max(0, (1 - r) / 0.35) : 1);
    const fi = p.fadeIn != null ? p.fadeIn : ((p.glyph || p.sprite) && !p.orbit ? 0.08 : 0);
    if (fi && r < fi) a *= r / fi;
    return a * p.alpha;
  }

  function spriteOf(p) {
    if (p.loading) {
      const cycle = (p.age % 1.65) / 1.65;
      if (cycle >= 0.82) return null;
      const idx = cycle < 0.20 ? 0 : cycle < 0.40 ? 1 : cycle < 0.60 ? 2 : 3;
      return Nest.img[LOAD_FRAMES[idx]];
    }
    if (p.frames) {
      const rate = p.fps || 3;
      const idx = p.once
        ? Math.min(p.frames.length - 1, Math.floor((p.age / Math.max(0.001, p.life)) * p.frames.length))
        : Math.floor(p.age * rate) % p.frames.length;
      return Nest.img[p.frames[idx]];
    }
    if (p.sprite) return Nest.img[p.sprite];
    if (p.glyph) return Nest.img[ICON_SPRITE[p.glyph]];
    return null;
  }

  function draw(ctx, layer = 'front') {
    for (const p of list) {
      if (p.layer !== layer) continue;
      const a = alphaOf(p);
      if (a <= 0.01) continue;
      const im = spriteOf(p);
      if (p.loading && !im) continue;
      if (im) {
        const dx = Math.round(p.x + (p.dx || 0));
        const dy = Math.round(p.y + (p.dy || 0));
        if (p.lit && Nest.light) Nest.light.draw(ctx, im, dx, dy, 1, a);
        else { ctx.globalAlpha = a; ctx.drawImage(im, dx, dy); }
      } else if (p.color) {
        ctx.globalAlpha = a;
        ctx.fillStyle = p.lit && Nest.light ? Nest.light.tint(p.color, p.x, p.y) : p.color;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
      }
    }
    ctx.globalAlpha = 1;
  }

  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const has = (layer = 'front') => list.some((p) => p.layer === layer);

  Nest.fx = {
    add, update, draw, has,
    dust(x, y, n = 3) {
      for (let i = 0; i < n; i++) {
        const side = i % 2 ? 1 : -1;
        add({ x: x + side * (3 + Math.random() * 3.5), y: y - 1, vy: -(3 + Math.random() * 4.5), life: 0.36, color: '#C9A37A', alpha: 0.82, lit: true });
      }
    },
    z(a, b, c) { add({ ...posArgs(a, b, c), vy: -4.2, life: 2.2, sway: 0.14, glyph: 'z' }); },
    heart(a, b, c) { add({ ...posArgs(a, b, c), vy: -4.6, life: 1.8, sway: 0.14, glyph: 'heart' }); },
    angry(a, b, c) { add({ ...posArgs(a, b, c), vy: -2.0, life: 1.3, glyph: 'angry' }); },
    exclaim(a, b, c) { add({ ...posArgs(a, b, c), vy: -1.8, life: 1.2, glyph: 'exclaim' }); },
    exclaimRed(a, b, c) { add({ ...posArgs(a, b, c), vy: -2.2, life: 1.15, glyph: 'exclaim_red' }); },
    question(a, b, c) { add({ ...posArgs(a, b, c), vy: -1.5, life: 1.6, glyph: 'question' }); },
    dots(a, b, c) { add({ ...posArgs(a, b, c), vy: -1.0, life: 1.9, glyph: 'dots' }); },
    tilde(a, b, c) { add({ ...posArgs(a, b, c), vy: -1.8, life: 1.4, sway: 0.08, glyph: 'tilde' }); },
    star(a, b, c) { add({ ...posArgs(a, b, c), vy: -3.2, life: 1.4, sway: 0.10, glyph: 'star' }); },
    starGold(a, b, c) { add({ ...posArgs(a, b, c), vy: -2.4, life: 1.45, sway: 0.05, glyph: 'star_gold', alpha: 0.94 }); },
    note(a, b, c) { add({ ...posArgs(a, b, c), vx: 1.2, vy: -4.0, life: 1.55, sway: 0.14, glyph: 'note' }); },
    sweat(a, b, c) { add({ ...posArgs(a, b, c), vy: 1.8, g: 12, life: 0.95, glyph: 'sweat' }); },
    tear(a, b, c) { add({ ...posArgs(a, b, c), vy: 3.0, g: 14, life: 0.85, color: '#7AC8F4', alpha: 0.95, lit: true }); },
    puff(x, y, face = 1) {
      add({ x, y, vx: face * 2.5, vy: -2.2, sway: 0.06, life: 0.85, fadeIn: 0.2, color: '#ECF4FC', alpha: 0.60, lit: true });
    },
    dizzy(at, dur = 1.6) {
      Nest.fx.clear('groggy');
      const live = list.filter((p) => p.tag === 'dizzy');
      if (live.length === 3) {
        for (const p of live) {
          p.orbit.at = at;
          p.life = Math.max(p.life, p.age + dur);
        }
        return;
      }
      Nest.fx.clear('dizzy');
      for (let k = 0; k < 3; k++) {
        add({
          x: 0, y: 0, life: dur, sprite: DIZZY_SPRITES[k], tag: 'dizzy',
          orbit: { at, a0: (k * Math.PI * 2) / 3, r: 4.5, speed: 5.2 },
        });
      }
    },
    loading(at, dur = 2.8) {
      if (list.some((p) => p.tag === 'dizzy')) return;
      const live = list.find((p) => p.tag === 'groggy');
      if (live) {
        live.anchor = at;
        live.life = Math.max(live.life, live.age + dur);
        return;
      }
      add({
        anchor: at, ox: 0, oy: 0, dx: -2, dy: -1, x: 0, y: 0, life: dur,
        loading: true, tag: 'groggy', alpha: 0.95, fadeIn: 0.12,
      });
    },
    clear(tag) {
      for (let i = list.length - 1; i >= 0; i--) if (list[i].tag === tag) list.splice(i, 1);
    },
    crumb(x, y, floorY, n = 3, cols = ['#F4C878', '#5A2A12', '#D4883E'], g = 240, life = 0.48) {
      for (let i = 0; i < n; i++) {
        add({
          x: x + rnd(-1.0, 1.4), y, vx: rnd(-4.5, 4.5), vy: -rnd(4.0, 8.5), g,
          life, floor: floorY - 1, color: cols[i % cols.length], lit: true,
        });
      }
    },
    droplet(x, y, col = '#965830') {
      add({ x, y, vx: rnd(-2.0, 2.4), vy: -5.8, g: 48, life: 0.34, color: col, alpha: 0.88, lit: true });
    },
    sparkle(x, y, n = 1, layer = 'back', alpha = 0.65) {
      const cols = ['#FFE680', '#FFF8D6', '#C8E6FF'];
      for (let i = 0; i < n; i++) {
        add({
          x: x + rnd(-2.5, 2.5), y: y + rnd(-2.0, 0.5),
          vx: rnd(-1.6, 1.6), vy: -rnd(2.2, 4.0), sway: 0.06,
          life: rnd(0.55, 0.85), color: cols[i % 3], alpha, layer,
        });
      }
    },
    spore(x, y) {
      add({
        x, y, dx: -1, dy: -1, vx: rnd(-0.6, 0.6), vy: -rnd(0.8, 1.4),
        sway: 0.04, life: rnd(3.0, 4.4), fadeIn: 0.25,
        frames: SPORE_FRAMES, fps: 2.2, alpha: 0.58, layer: 'back',
      });
    },
    fur(x, y, n = 4) {
      const cols = ['#F08A3A', '#FFF1DC', '#C86824'];
      for (let i = 0; i < n; i++) {
        add({ x: x + rnd(-4.5, 4.5), y: y + rnd(-3.0, 2.0), vx: rnd(-7, 7), vy: -rnd(5, 11), g: 12, sway: 0.18, life: rnd(0.95, 1.45), color: cols[i % 3], lit: true });
      }
    },
    flutter(x, y, cols = ['#B9D4F4', '#FFF1DC', '#F49AA0'], n = 3, layer = 'front', alpha = 0.80) {
      for (let i = 0; i < n; i++) {
        add({
          x: x + rnd(-3.5, 3.5), y: y + rnd(-3, 1.5),
          vx: rnd(-2.8, 2.8), vy: -rnd(2.6, 5.6), sway: 0.12,
          life: rnd(0.65, 1.05), color: cols[i % cols.length], alpha, layer, lit: true,
        });
      }
    },
    wisp(x, y, alpha = 0.65, layer = 'back') {
      add({
        x, y, dx: -2, dy: -4, vy: -1.8, sway: 0.04, life: 1.15, fadeIn: 0.18,
        frames: STEAM_FRAMES, once: true, alpha, layer, lit: true,
      });
    },
    pick,
  };
})();

// 环境光与贴图着色模块。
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

  // 采样单点光照强度。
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

  // 狐狸着色与描边调和。
  function litFox(im, x, y, strength) {
    const { warm, m } = at(x, y);
    const dark = Nest.room.darkness();
    // 夜间微抬暖红。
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
      // 保持眼鼻深邃清晰。
      if (r === 28 && g === 28 && b === 40) {
        d[i] = clamp255(r * (0.75 + 0.25 * mr));
        d[i + 1] = clamp255(g * (0.75 + 0.25 * mg));
        d[i + 2] = clamp255(b * (0.78 + 0.22 * mb));
        continue;
      }
      // 随昼夜微调暖棕描边。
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
      // 按明度柔和提亮毛色。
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

  // 随昼夜渐变的投影色。
  function shadowColor(alpha) {
    const dark = Nest.room.darkness();
    const r = Math.round(62 - 34 * dark);
    const g = Math.round(30 - 14 * dark);
    const b = Math.round(18 + 18 * dark);
    return `rgba(${r},${g},${b},${alpha})`;
  }

  // 采样受光侧暖金毛边。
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

// 精灵缩放与毛边缓存模块。
(() => {
  const rimCache = new Map();
  const scaledCache = new Map();
  const coreCache = new Map();
  const OUT_R = 90, OUT_G = 42, OUT_B = 18;
  const EYE_R = 28, EYE_G = 28, EYE_B = 40;

  // 毛边着色缓存。
  function tintRim(im, color) {
    const key = `${im.src}|${color}`;
    if (rimCache.has(key)) return rimCache.get(key);
    const cv = document.createElement('canvas');
    cv.width = im.width; cv.height = im.height;
    const c = cv.getContext('2d');
    c.drawImage(im, 0, 0);
    c.globalCompositeOperation = 'source-in';
    c.fillStyle = color;
    c.fillRect(0, 0, im.width, im.height);
    rimCache.set(key, cv);
    return cv;
  }

  // 解析贴图内芯与五官范围。
  function parseCore(im) {
    if (coreCache.has(im.src)) return coreCache.get(im.src);
    const w = im.width, h = im.height;
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const cx = cv.getContext('2d');
    cx.drawImage(im, 0, 0);
    const id = cx.getImageData(0, 0, w, h), d = id.data;
    const origA = new Uint8Array(w * h);
    const isOut = new Uint8Array(w * h);
    let maxOrigY = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x, k = i * 4;
        origA[i] = d[k + 3];
        if (d[k + 3] > 0) {
          if (y > maxOrigY) maxOrigY = y;
          if (d[k] === OUT_R && d[k + 1] === OUT_G && d[k + 2] === OUT_B) isOut[i] = 1;
        }
      }
    }
    const nonCore = (x, y) => x < 0 || y < 0 || x >= w || y >= h || origA[y * w + x] === 0 || isOut[y * w + x] === 1;
    const core = new Uint8ClampedArray(d);
    const eyeXs = new Set(), eyeYs = new Set();
    let bx0 = w, bx1 = -1, by0 = h, by1 = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x, k = i * 4;
        if (isOut[i] && (nonCore(x + 1, y) || nonCore(x - 1, y) || nonCore(x, y + 1) || nonCore(x, y - 1))) {
          core[k + 3] = 0;
          continue;
        }
        if (core[k + 3] === 0) continue;
        if (x < bx0) bx0 = x;
        if (x > bx1) bx1 = x;
        if (y < by0) by0 = y;
        if (y > by1) by1 = y;
        if (core[k] === EYE_R && core[k + 1] === EYE_G && core[k + 2] === EYE_B) {
          eyeXs.add(x);
          eyeYs.add(y);
        }
      }
    }
    for (const ex of [...eyeXs]) {
      if (ex > 0) {
        for (const ey of eyeYs) {
          const k = (ey * w + (ex - 1)) * 4;
          if (core[k + 3] > 0 && core[k] === 255 && core[k + 1] === 241 && core[k + 2] === 220) eyeXs.add(ex - 1);
        }
      }
    }
    const earYs = new Set();
    if (by0 <= by1) { earYs.add(by0); earYs.add(Math.min(h - 1, by0 + 1)); }
    const info = {
      w, h, core,
      origPad: maxOrigY >= 0 ? h - 1 - maxOrigY : 0,
      bx0: bx0 <= bx1 ? bx0 : 3,
      bx1: bx0 <= bx1 ? bx1 : w - 4,
      by0: by0 <= by1 ? by0 : 3,
      by1: by0 <= by1 ? by1 : h - 2,
      protX: eyeXs,
      protY: new Set([...earYs, ...eyeYs]),
    };
    coreCache.set(im.src, info);
    return info;
  }

  // 计算身体行列采样表。
  function smartIndices(n, target, prot, priLo, priHi, bodyLo, bodyHi) {
    if (target === n) return Array.from({ length: n }, (_, i) => i);
    const pri = [], sec = [], rest = [];
    for (let i = 0; i < n; i++) {
      if (prot.has(i)) continue;
      if (i >= priLo && i <= priHi) pri.push(i);
      else if (i >= bodyLo && i <= bodyHi) sec.push(i);
      else rest.push(i);
    }
    const pool = pri.length ? pri : (sec.length ? sec : rest);
    if (!pool.length) return Array.from({ length: target }, (_, i) => Math.min(n - 1, Math.floor(((i + 0.5) * n) / target)));
    if (target > n) {
      const add = target - n;
      const counts = new Map();
      for (let k = 0; k < add; k++) {
        const idx = pool[Math.floor(((k + 0.5) * pool.length) / add)];
        counts.set(idx, (counts.get(idx) || 0) + 1);
      }
      const out = [];
      for (let i = 0; i < n; i++) {
        out.push(i);
        const c = counts.get(i) || 0;
        for (let m = 0; m < c; m++) out.push(i);
      }
      return out;
    }
    const rem = n - target;
    const drop = new Set();
    const pickFrom = (arr) => {
      const need = rem - drop.size;
      if (need <= 0 || !arr.length) return;
      if (arr.length <= need) { arr.forEach((v) => drop.add(v)); return; }
      for (let k = 0; k < need; k++) {
        let j = Math.floor(((k + 0.5) * arr.length) / need);
        while (drop.has(arr[j])) j = (j + 1) % arr.length;
        drop.add(arr[j]);
      }
    };
    pickFrom(pri);
    pickFrom(sec);
    pickFrom(rest);
    const out = [];
    for (let i = 0; i < n; i++) if (!drop.has(i)) out.push(i);
    return out;
  }

  // 重绘缩放精灵与外描边。
  function scale(im, dw, dh) {
    const key = `${im.src}|${dw}|${dh}`;
    if (scaledCache.has(key)) return scaledCache.get(key);
    const info = parseCore(im);
    const { w, h, core, origPad, bx0, bx1, by0, by1, protX, protY } = info;
    const xmap = smartIndices(w, dw, protX, bx0 + 1, Math.max(bx0 + 1, bx1 - 2), bx0, bx1);
    const ymap = smartIndices(h, dh, protY, Math.max(by0 + 2, by1 - 5), Math.max(by0 + 2, by1 - 1), by0, by1);
    const bw = xmap.length + 2, bh = ymap.length + 2;
    const cv = document.createElement('canvas');
    cv.width = bw; cv.height = bh;
    const cx = cv.getContext('2d');
    const src = cx.createImageData(bw, bh), sd = src.data;
    for (let dy = 0; dy < ymap.length; dy++) {
      const sy = ymap[dy];
      for (let dx = 0; dx < xmap.length; dx++) {
        const sx = xmap[dx];
        const sk = (sy * w + sx) * 4;
        if (core[sk + 3] === 0) continue;
        const dk = ((dy + 1) * bw + (dx + 1)) * 4;
        sd[dk] = core[sk]; sd[dk + 1] = core[sk + 1]; sd[dk + 2] = core[sk + 2]; sd[dk + 3] = core[sk + 3];
      }
    }
    const out = cx.createImageData(bw, bh), od = out.data;
    od.set(sd);
    const solid = (x, y) => x >= 0 && y >= 0 && x < bw && y < bh && sd[(y * bw + x) * 4 + 3] > 0;
    let maxOutY = -1;
    for (let y = 0; y < bh; y++) {
      for (let x = 0; x < bw; x++) {
        const k = (y * bw + x) * 4;
        if (sd[k + 3] === 0 && (solid(x + 1, y) || solid(x - 1, y) || solid(x, y + 1) || solid(x, y - 1))) {
          od[k] = OUT_R; od[k + 1] = OUT_G; od[k + 2] = OUT_B; od[k + 3] = 255;
        }
        if (od[k + 3] > 0 && y > maxOutY) maxOutY = y;
      }
    }
    cx.putImageData(out, 0, 0);

    const rcv = document.createElement('canvas');
    rcv.width = bw; rcv.height = bh;
    const rcx = rcv.getContext('2d');
    const rimData = rcx.createImageData(bw, bh), rd = rimData.data;
    const isFur = (k) => (sd[k] === 240 && sd[k + 1] === 138 && sd[k + 2] === 58)
      || (sd[k] === 200 && sd[k + 1] === 104 && sd[k + 2] === 36);
    for (let y = 1; y < bh - 1; y++) {
      for (let x = 1; x < bw - 1; x++) {
        const k = (y * bw + x) * 4;
        if (!sd[k + 3] || !isFur(k)) continue;
        if (!solid(x, y - 1) || (!solid(x - 1, y) && !solid(x - 1, y - 1))) {
          rd[k] = 255; rd[k + 1] = 255; rd[k + 2] = 255; rd[k + 3] = 255;
        }
      }
    }
    rcx.putImageData(rimData, 0, 0);
    rcv.src = `${key}|rim`;
    cv.scaledRim = rcv;
    cv.fox = im.fox;
    cv.footY = maxOutY >= 0 ? maxOutY + 1 + origPad : bh - 1;
    scaledCache.set(key, cv);
    return cv;
  }

  Nest.sprite = { tintRim, scale };
})();
