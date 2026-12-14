// 换围巾颜色，记住换的是哪条
(() => {
  const ORDER = ['plum', 'oat', 'red', 'blue'];
  const POS = { x: 16, y: 77 };
  const STYLES = {
    plum: { name: '梅子紫', fox: [[166, 82, 104], [110, 46, 66]] },
    oat:  { name: '暖燕麦', fox: [[222, 196, 154], [184, 74, 64]] },
    red:  { name: '圣诞红', fox: [[190, 68, 62], [130, 40, 38]] },
    blue: { name: '雾蓝灰', fox: [[110, 142, 173], [74, 102, 132]] },
  };
  const BASE_MAIN = [61, 111, 181];
  const BASE_SHADE = [44, 82, 138];

  const store = Nest.store('hollow.scarf');
  const todaySeed = () => {
    const d = new Date();
    return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  };
  const hash01 = (seed, salt) => {
    const s = Math.sin(seed * 12.9898 + salt * 78.233) * 43758.5453;
    return s - Math.floor(s);
  };
  function dailyPair(seed) {
    const foxKey = ORDER[Math.floor(hash01(seed, 1) * ORDER.length)];
    const rest = ORDER.filter((k) => k !== foxKey);
    const stumpKey = rest[Math.floor(hash01(seed, 2) * rest.length)];
    return { fox: foxKey, stump: stumpKey };
  }

  const saved = store.load();
  const today = todaySeed();
  const init = (saved && saved.day === today && STYLES[saved.fox] && STYLES[saved.stump])
    ? { fox: saved.fox, stump: saved.stump, day: today }
    : { ...dailyPair(today), day: today };

  const scarf = {
    ORDER, POS, STYLES,
    fox: init.fox,
    stump: init.stump,
    day: init.day,
    hop: 0,
  };
  const save = () => store.save({ fox: scarf.fox, stump: scarf.stump, day: scarf.day });
  save();

  // 换好颜色的围巾先存着，不用每次重画
  const cache = new Map();
  function recolor(im, key = scarf.fox) {
    if (!key || !STYLES[key]) return im;
    const ck = `${im.src}|${key}`;
    if (cache.has(ck)) return cache.get(ck);
    const cv = document.createElement('canvas');
    cv.width = im.width; cv.height = im.height;
    const ctx = cv.getContext('2d');
    ctx.drawImage(im, 0, 0);
    const id = ctx.getImageData(0, 0, im.width, im.height);
    const d = id.data;
    const [mCol, sCol] = STYLES[key].fox;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      if (d[i] === BASE_MAIN[0] && d[i + 1] === BASE_MAIN[1] && d[i + 2] === BASE_MAIN[2]) {
        d[i] = mCol[0]; d[i + 1] = mCol[1]; d[i + 2] = mCol[2];
      } else if (d[i] === BASE_SHADE[0] && d[i + 1] === BASE_SHADE[1] && d[i + 2] === BASE_SHADE[2]) {
        d[i] = sCol[0]; d[i + 1] = sCol[1]; d[i + 2] = sCol[2];
      }
    }
    ctx.putImageData(id, 0, 0);
    cv.rim = im.rim;
    cv.fox = im.fox;
    cv.src = `${im.src}#${key}`;
    cache.set(ck, cv);
    return cv;
  }

  // 身上的围巾和树洞里的换一换
  function swap() {
    const prev = scarf.fox;
    scarf.fox = scarf.stump;
    scarf.stump = prev;
    scarf.hop = 0.16;
    save();
    Nest.emit('scarfSwapped', scarf.fox, scarf.stump);
  }

  // 换树洞里那条备用的
  function cycleStump() {
    const rest = ORDER.filter((k) => k !== scarf.fox);
    const idx = rest.indexOf(scarf.stump);
    scarf.stump = rest[(idx + 1) % rest.length];
    scarf.hop = 0.16;
    save();
    Nest.emit('stumpScarfChanged', scarf.stump);
  }

  function update(dt) {
    if (scarf.hop > 0) scarf.hop = Math.max(0, scarf.hop - dt);
  }

  scarf.recolor = recolor;
  scarf.swap = swap;
  scarf.cycleStump = cycleStump;
  scarf.update = update;
  Nest.scarf = scarf;
})();

// 礼物里的惊喜和小幽灵
(() => {
  const BOXES = [
    { x: 84,  y: 56, w: 8, h: 7 },
    { x: 91,  y: 59, w: 6, h: 4 },
    { x: 104, y: 58, w: 7, h: 5 },
    { x: 110, y: 55, w: 6, h: 8 },
  ];
  const ITEMS = [
    ['butterfly', 2.0], ['cat', 2.0], ['apple', 2.0], ['bell', 2.0],
    ['star', 1.8], ['feather', 2.0], ['ghost', 1.6], ['sparkles', 1.4],
  ];
  const SELF_LIT = ['star', 'sparkles'];
  const FLOAT_ITEMS = ['ghost', 'sparkles', 'butterfly'];
  const EAT_BEATS = [0.22, 0.46, 0.68, 0.96];
  const OPEN_DUR = 0.36;
  const CLOSE_DUR = 0.27;
  const FLOAT_OMEGA = 3.0;
  const FLOAT_AMP = 1.5;
  const FLOAT_BASE = 2.5;
  const FEED_DIST = 13;

  const entries = [];

  const current = () => entries.find((e) => e.phase !== 'close') || null;
  const isOpen = (boxIdx) => entries.some((e) => e.phase !== 'close' && (boxIdx == null || e.boxIdx === boxIdx));

  function holdingCookie() {
    const F = Nest.food, H = Nest.hand;
    if (F && F.carry) return true;
    return !!(H && H.holding && H.holding.item && H.holding.item.id === 'cookie');
  }

  function ghostBusy(e) {
    return !!e && e.kind === 'ghost' && (!!e.eat || e.eatQueue > 0 || holdingCookie());
  }

  function closeEntry(e) {
    if (!e || e.phase === 'close') return;
    e.closeBob = e.phase === 'show' && FLOAT_ITEMS.includes(e.kind)
      ? Math.sin((e.floatT || 0) * FLOAT_OMEGA) * FLOAT_AMP
      : 0;
    if (e.phase === 'open') {
      const p = Math.min(1, e.t / OPEN_DUR);
      e.t = (1 - p) * CLOSE_DUR;
    } else {
      e.t = 0;
    }
    e.eat = null;
    e.eatQueue = 0;
    e.phase = 'close';
  }

  function open(boxIdx, kind, autoClose = 0) {
    const idx = boxIdx % BOXES.length;
    for (let i = entries.length - 1; i >= 0; i--) {
      if (entries[i].boxIdx === idx) entries.splice(i, 1);
      else if (entries[i].phase !== 'close') closeEntry(entries[i]);
    }
    const box = BOXES[idx];
    entries.push({
      box, boxIdx: idx, kind, phase: 'open', t: 0, floatT: 0, closeBob: 0,
      sparkT: 0.9, pokeT: 0, autoClose, eat: null, eatQueue: 0,
    });
    Nest.fx.sparkle(box.x + box.w / 2, box.y - 2, 1, 'back', 0.60);
  }

  function entryPos(e) {
    const im = Nest.img[e.kind];
    if (!im) return null;
    const p = e.phase === 'open' ? Math.min(1, e.t / OPEN_DUR)
      : e.phase === 'close' ? Math.max(0, 1 - e.t / CLOSE_DUR)
      : 1;
    const ease = Nest.easeOut(p);
    const isFloat = FLOAT_ITEMS.includes(e.kind);
    const bob = isFloat
      ? (e.phase === 'show' ? Math.sin((e.floatT || 0) * FLOAT_OMEGA) * FLOAT_AMP
        : e.phase === 'close' ? (e.closeBob || 0) * ease : 0)
      : 0;
    const pokeLift = e.pokeT > 0 ? Math.sin((e.pokeT / 0.22) * Math.PI) * 1.5 : 0;
    const hover = ease * (isFloat ? FLOAT_BASE : 1.0) + pokeLift + bob;
    const ix = Nest.clamp(Math.round(e.box.x + (e.box.w - im.width) / 2), 0, 120 - im.width);
    const iy = Math.round(e.box.y - im.height * (0.4 + 0.6 * ease) - hover);
    return { im, p, ease, ix, iy, w: im.width, h: im.height, cx: ix + im.width / 2, cy: iy + im.height / 2 };
  }

  function ghostTarget() {
    const cur = current();
    if (!cur || cur.kind !== 'ghost') return null;
    if (cur.phase === 'open' && cur.t < OPEN_DUR * 0.45) return null;
    const pos = entryPos(cur);
    return pos ? { entry: cur, ...pos } : null;
  }

  function hitsBody(x, y, pad = 3.0) {
    const g = ghostTarget();
    return !!g
      && x >= g.ix - pad && x <= g.ix + g.w + pad
      && y >= g.iy - pad && y <= g.iy + g.h + pad;
  }

  function canFeed(x, y) {
    const g = ghostTarget();
    return !!g && (hitsBody(x, y, 7.0) || Math.hypot(x - g.cx, y - g.cy) <= FEED_DIST);
  }

  function startEat(e) {
    e.eat = { t: 0, crumb1: false, crumb2: false, star: false };
  }

  // 喂小幽灵
  function feedCookie(x, y) {
    const g = ghostTarget();
    if (!g || !canFeed(x, y)) return false;
    const e = g.entry;
    keepOpen(5.5, e.boxIdx);
    if (e.eat) e.eatQueue++;
    else startEat(e);
    Nest.emit('ghostFed', e.boxIdx);
    return true;
  }

  // 盖上礼盒
  function close(boxIdx, byFox = false) {
    for (const e of entries) {
      if (e.phase === 'close' || (boxIdx != null && e.boxIdx !== boxIdx)) continue;
      if (byFox && ghostBusy(e)) {
        e.autoClose = Math.max(e.autoClose || 0, e.t + 5.5);
        continue;
      }
      closeEntry(e);
    }
  }

  function keepOpen(sec, boxIdx) {
    const e = boxIdx == null ? current() : entries.find((k) => k.boxIdx === boxIdx && k.phase !== 'close');
    if (e && e.autoClose > 0) e.autoClose = Math.max(e.autoClose, e.t + sec);
  }

  function click(x, y) {
    const cur = current();
    if (cur && cur.phase === 'show') {
      const pos = entryPos(cur);
      if (pos) {
        const { ix, iy, w, h } = pos;
        if (x >= ix - 2 && x <= ix + w + 2 && y >= iy - 2 && y <= iy + h + 2) {
          cur.pokeT = 0.22;
          keepOpen(2.4, cur.boxIdx);
          Nest.fx.sparkle(ix + w / 2, iy + 1, 1, 'back', 0.65);
          return true;
        }
      }
    }
    for (let i = BOXES.length - 1; i >= 0; i--) {
      const b = BOXES[i];
      if (x < b.x - 1 || x > b.x + b.w + 1 || y < b.y - 1 || y > b.y + b.h + 1) continue;
      if (cur && cur.boxIdx === i) {
        closeEntry(cur);
        Nest.emit('giftClosed', i);
        return true;
      }
      const hasFloorCookie = Nest.food && Nest.food.floor.some((c) => !c.fading);
      const pool = hasFloorCookie ? ITEMS.map(([k, w]) => [k, k === 'ghost' ? 4.0 : w]) : ITEMS;
      const kind = Nest.pick(pool, 'gift');
      open(i, kind, 3.8);
      Nest.emit('giftOpened', i, kind);
      return true;
    }
    return false;
  }

  function updateGhostEat(e, dt) {
    const eat = e.eat;
    if (!eat) return;
    eat.t += dt;
    const pos = entryPos(e);
    if (pos) {
      if (!eat.crumb1 && eat.t >= EAT_BEATS[0]) {
        eat.crumb1 = true;
        Nest.fx.crumb(pos.cx, pos.cy + 1, e.box.y, 2);
      }
      if (!eat.crumb2 && eat.t >= EAT_BEATS[1]) {
        eat.crumb2 = true;
        Nest.fx.crumb(pos.cx, pos.cy + 1, e.box.y, 1);
        Nest.fx.sparkle(pos.cx, pos.cy - 1, 2, 'front', 0.80);
      }
      if (!eat.star && eat.t >= EAT_BEATS[2]) {
        eat.star = true;
        Nest.fx.starGold(pos.cx - 1, pos.iy - 4);
      }
    }
    if (eat.t >= EAT_BEATS[3]) {
      if (e.eatQueue > 0) {
        e.eatQueue--;
        startEat(e);
      } else {
        e.eat = null;
      }
    }
  }

  function update(dt) {
    const waitingFood = holdingCookie();
    for (let i = entries.length - 1; i >= 0; i--) {
      const e = entries[i];
      const pauseClose = e.kind === 'ghost' && e.phase === 'show' && (waitingFood || !!e.eat || e.eatQueue > 0);
      if (!pauseClose) e.t += dt;
      if (e.phase === 'show') e.floatT = (e.floatT || 0) + dt;
      if (e.pokeT > 0) e.pokeT = Math.max(0, e.pokeT - dt);
      if (e.kind === 'ghost') updateGhostEat(e, dt);

      if (e.phase === 'open' && e.t >= OPEN_DUR) {
        e.phase = 'show';
        e.t = 0;
        e.floatT = 0;
      } else if (e.phase === 'show') {
        e.sparkT -= dt;
        if (SELF_LIT.includes(e.kind) && e.sparkT <= 0) {
          e.sparkT = Nest.rnd(1.2, 1.9);
          Nest.fx.sparkle(e.box.x + e.box.w / 2, e.box.y - 3, 1, 'back', 0.55);
        }
        if (e.autoClose > 0 && !pauseClose && e.t >= e.autoClose) {
          closeEntry(e);
          Nest.emit('giftClosed', e.boxIdx);
        }
      } else if (e.phase === 'close' && e.t >= CLOSE_DUR) {
        entries.splice(i, 1);
      }
    }
  }

  function ghostFrame(e) {
    if (!e.eat) return Nest.img.ghost;
    const t = e.eat.t;
    const beat = t < EAT_BEATS[0] ? 0 : t < EAT_BEATS[1] ? 1 : t < EAT_BEATS[2] ? 2 : 3;
    return Nest.img[`ghost_eat_${beat}`] || Nest.img.ghost;
  }

  function drawEntry(ctx, e) {
    const { box, boxIdx, kind } = e;
    const pos = entryPos(e);
    const p = pos ? pos.p : (e.phase === 'open' ? Math.min(1, e.t / OPEN_DUR)
      : e.phase === 'close' ? Math.max(0, 1 - e.t / CLOSE_DUR) : 1);

    const beat = p < 0.30 ? 0 : p < 0.62 ? 1 : 2;
    Nest.light.draw(ctx, Nest.img[`gift_lid${boxIdx}_${beat}`], box.x - 2, box.y - 3, 1, Math.min(1, p * 2.5));

    if (pos && p > 0.15) {
      const { ix, iy } = pos;
      const im = kind === 'ghost' ? ghostFrame(e) : pos.im;
      const vis = Math.min(1, (p - 0.15) / 0.85);
      const alpha = vis * (kind === 'ghost' ? 0.92 : 1);
      const strength = SELF_LIT.includes(kind) ? 0.30 : (kind === 'ghost' ? 0.80 : 1);
      // 盒口上边挡住里面的东西
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, 120, box.y + 1);
      ctx.clip();
      Nest.light.draw(ctx, im, ix, iy, strength, alpha);
      ctx.restore();
    }
  }

  function draw(ctx) {
    for (const e of entries) drawEntry(ctx, e);
  }

  Nest.gifts = { BOXES, ITEMS, current, isOpen, open, close, keepOpen, hitsBody, canFeed, feedCookie, click, update, draw };
})();
