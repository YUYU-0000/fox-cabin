// 像素粒子与情绪贴图特效系统。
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

  // 解析固定坐标或锚点跟随参数。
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
