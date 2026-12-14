// 小物件物理与投影模块。
(() => {
  const { clamp } = Nest;
  const B = () => Nest.room.BOUNDS;

  function create(id, w, h, x, y, extra = {}) {
    return Object.assign({
      id, w, h, x, y, vx: 0, vy: 0, state: 'rest', hop: 0, bounces: 0,
      ox: 0, ovx: 0, oy: 0, ovy: 0, ax: null, ay: null, avx: 0, avy: 0,
      bottom() { return this.y + this.h; },
      center() { return { x: this.x + this.w / 2, y: this.y + this.h / 2 }; },
    }, extra);
  }

  function still(it) {
    it.ox = it.ovx = it.oy = it.ovy = 0;
    it.ax = null;
    it.bounces = 0;
  }

  function follow(it, x, y, dt) {
    if (it.ax === null || dt <= 0) { it.ax = x; it.ay = y; it.avx = it.avy = 0; }
    const vx = (x - it.ax) / Math.max(dt, 1e-3), vy = (y - it.ay) / Math.max(dt, 1e-3);
    const fx = -(vx - it.avx) * 0.62, fy = -(vy - it.avy) * 0.62;
    it.ax = x; it.ay = y; it.avx = vx; it.avy = vy;
    it.ovx += (-140 * it.ox - 9 * it.ovx + fx) * dt;
    it.ox = clamp(it.ox + it.ovx * dt, -2, 2);
    it.ovy += (-140 * it.oy - 9 * it.ovy + fy) * dt;
    it.oy = clamp(it.oy + it.ovy * dt, -1.8, 2.2);
    it.x = x - it.w / 2;
    it.y = y - it.h / 2;
  }

  function relax(it, dt) {
    if (!it.oy && !it.ovy) return;
    it.ovy += (-120 * it.oy - 14 * it.ovy) * dt;
    it.oy = clamp(it.oy + it.ovy * dt, -0.3, 1.4);
    if (Math.abs(it.oy) < 0.03 && Math.abs(it.ovy) < 0.2) it.oy = it.ovy = 0;
  }

  function onRugX(cx) {
    const r = B().rug;
    return cx >= r.x0 && cx <= r.x1;
  }

  function floorMinAt(cx, hw = 0) {
    const b = B();
    return cx - hw < b.stumpX ? b.floorStump : b.floorMin;
  }

  function floorAt(cx, bottomY, hw = 0) {
    const b = B();
    const min = floorMinAt(cx, hw);
    if (bottomY < min) return cx - hw < b.stumpX ? b.floorStump : b.floorDef;
    return Math.min(b.floorMax, Math.round(bottomY));
  }

  function surfaces(includeHidden = false) {
    const b = B();
    if (includeHidden || Nest.room.curt === 'open') return [b.shelf, b.winSill, b.cabinet, b.stumpTop];
    return [b.shelf, b.cabinet, b.stumpTop];
  }

  function findSurface(it, beforeBottom) {
    if (it.vy <= 0) return null;
    const cx = it.x + it.w / 2;
    for (const s of surfaces(false)) {
      if (cx >= s.x0 && cx <= s.x1 && beforeBottom <= s.top + 3.5 && it.bottom() >= s.top) return s;
    }
    return null;
  }

  function surfaceYAt(cx, bottomY, includeHidden = true) {
    const b = B();
    if (includeHidden && cx >= 8 && cx <= 42 && Math.abs(bottomY - b.winSill.top) <= 1.5) return b.winSill.top;
    for (const s of surfaces(includeHidden)) {
      if (cx >= s.x0 && cx <= s.x1 && Math.abs(bottomY - s.top) <= 1.5) return s.top;
    }
    return null;
  }

  function onWinSill(it) {
    if (!it || it.state !== 'rest') return false;
    const s = B().winSill;
    const cx = it.id === 'cookie' ? it.x : it.x + it.w / 2;
    const bot = it.id === 'cookie' ? it.y + 1 : it.bottom();
    return cx >= 8 && cx <= 42 && Math.abs(bot - s.top) <= 1.5;
  }

  function behindClosedCurtain(it) {
    return Nest.room.curt === 'closed' && onWinSill(it);
  }

  function clampSaved(it) {
    const b = B();
    it.x = clamp(it.x, b.wallL, b.wallR - it.w);
    const cx = it.x + it.w / 2;
    const elevated = surfaceYAt(cx, it.bottom(), true);
    if (elevated != null) {
      it.y = elevated - it.h;
      if (elevated === b.winSill.top) {
        it.x = clamp(it.x, b.winSill.x0 - it.w / 2, b.winSill.x1 - it.w / 2);
      }
      return;
    }
    const minB = floorMinAt(cx, it.w / 2);
    if (it.bottom() < minB) it.y = minB - it.h;
    if (it.bottom() > b.floorMax) it.y = b.floorMax - it.h;
  }

  function drop(it, vx, vy) {
    const b = B();
    it.x += it.ox;
    it.y += it.oy;
    still(it);
    it.state = 'fall';
    it.vx = clamp(vx * 0.55, -90, 90);
    it.vy = clamp(vy * 0.45, -100, 100);
    return clamp(Math.round(it.bottom()), b.floorDef, b.floorMax);
  }

  function bounceWalls(it, wallBounce) {
    const b = B();
    if (it.x < b.wallL || it.x + it.w > b.wallR) {
      it.x = clamp(it.x, b.wallL, b.wallR - it.w);
      it.vx = -it.vx * wallBounce;
    }
    if (it.y < b.ceil && it.vy < 0) {
      it.y = b.ceil;
      it.vy = -it.vy * wallBounce;
    }
  }

  const layerY = (it) => (it.state === 'held' ? 999 : it.state === 'fall' ? 998 : it.bottom());

  function handle(it, hooks = {}) {
    const valid = () => it.state !== 'held' && !behindClosedCurtain(it) && (!hooks.canHit || hooks.canHit());
    return {
      item: it,
      valid,
      hit(px, py) {
        if (!valid()) return false;
        const c = it.center(), hw = Math.max(it.w, 7) / 2, hh = Math.max(it.h, 7) / 2;
        return Math.abs(px - c.x) <= hw && Math.abs(py - c.y) <= hh;
      },
      center: () => it.center(),
      pickUp() {
        it.state = 'held';
        it.hop = 0;
        still(it);
        it.ax = Nest.hand.x;
        it.ay = Nest.hand.y;
        if (hooks.onPickUp) hooks.onPickUp();
      },
      throwAt(x, y, vx, vy) {
        it.x = x - it.w / 2;
        it.y = y - it.h / 2;
        if (hooks.onThrow) hooks.onThrow(vx, vy);
      },
      poke() { if (hooks.onPoke) hooks.onPoke(); },
    };
  }

  function drawShadow(ctx, cx, w, gy, lift = 0, baseAlpha = 0.24) {
    const a = Math.max(0.05, baseAlpha - lift / 55);
    const half = Math.max(1, Math.round(w * 0.5 - lift / 30));
    ctx.fillStyle = Nest.light && Nest.light.shadowColor ? Nest.light.shadowColor(a) : `rgba(0,0,0,${a})`;
    ctx.fillRect(Math.round(cx) - half, Math.round(gy), half * 2, 1);
  }

  function drawSprite(ctx, im, it) {
    Nest.light.draw(ctx, im, Math.round(it.x + it.ox), Math.round(it.y + it.oy - (it.hop > 0.04 ? 1 : 0)));
  }

  // 物件物理步进。
  function stepBody(it, dt, opts = {}) {
    const {
      grav = 300,
      airDrag = 0.25,
      wallBounce = 0.24,
      floorBounce = 0.15,
      rugBounce = 0,
      hitMin = 95,
      rugHitMin = 140,
      vxKeep = 0.28,
      maxBounces = 1,
      hop = 0,
      sink = 0.7,
      rugSink = 1.0,
      dust = 2,
      onImpact = null,
      onSettle = null,
    } = opts;

    if (it.hop > 0) it.hop = Math.max(0, it.hop - dt);
    if (it.state === 'held') {
      const H = Nest.hand;
      if (!H.holding || H.holding.item !== it) {
        it.floorY = drop(it, 0, 6);
      } else {
        follow(it, H.x, H.y, dt);
        return;
      }
    }
    relax(it, dt);
    if (it.state !== 'fall') return;

    const b = B();
    const before = it.bottom();
    it.vy += grav * dt;
    if (airDrag > 0) it.vx *= Math.max(0, 1 - airDrag * dt);
    it.x += it.vx * dt;
    it.y += it.vy * dt;
    bounceWalls(it, wallBounce);

    const handleLanding = (surfaceY, onRug, hitVy, surf) => {
      const cx = it.x + it.w / 2;
      it.y = surfaceY - it.h;
      if (onImpact) onImpact(hitVy, onRug, surf);

      const bounceK = onRug ? rugBounce : floorBounce;
      const minV = onRug ? rugHitMin : hitMin;
      if (bounceK > 0 && hitVy > minV && it.bounces < maxBounces) {
        it.bounces++;
        it.vy = -hitVy * bounceK;
        it.vx *= vxKeep;
        if (dust > 0) Nest.fx.dust(cx, surfaceY, onRug ? 1 : Math.max(1, Math.round(dust * 0.6)));
        return;
      }

      it.vx = 0;
      it.vy = 0;
      it.bounces = 0;
      it.state = 'rest';
      if (onRug) {
        it.hop = 0;
        it.oy = clamp(hitVy * 0.008 * rugSink, 0.50, 1.35);
        it.ovy = 0;
        if (dust > 0) Nest.fx.dust(cx, surfaceY, Math.min(2, dust));
      } else {
        it.hop = hop;
        if (sink > 0) {
          it.oy = clamp(hitVy * 0.006 * sink, 0.25, 1.25);
          it.ovy = 0;
        }
        if (dust > 0) Nest.fx.dust(cx, surfaceY, dust);
      }
      if (onSettle) onSettle();
    };

    const surf = findSurface(it, before);
    if (surf != null) { handleLanding(surf.top, false, it.vy, surf); return; }

    const cx = it.x + it.w / 2;
    const onRug = onRugX(cx) && before <= b.rug.y + 1.5 && (it.floorY || b.floorDef) <= b.rug.y + 1.5;
    const floorY = onRug ? b.rug.y : Math.max(it.floorY || b.floorDef, floorMinAt(cx, it.w / 2));
    if (it.vy > 0 && it.bottom() >= floorY) {
      handleLanding(floorY, onRug, it.vy, null);
    }
  }

  // 查找正下方台面高度。
  function shadowFloorAt(cx, bottomY, hw = 0) {
    const b = B();
    let best = null;
    for (const s of surfaces(false)) {
      if (cx >= s.x0 && cx <= s.x1 && bottomY <= s.top + 1.5 && (best === null || s.top < best.top)) best = s;
    }
    if (best !== null) return { y: best.top, elevated: true, isWinSill: best === b.winSill };
    if (onRugX(cx) && bottomY <= b.rug.y + 1.5) return { y: b.rug.y, elevated: false, isWinSill: false };
    return {
      y: clamp(Math.max(floorMinAt(cx, hw), b.floorDef, Math.round(bottomY)), b.floorMin, b.floorMax),
      elevated: false,
      isWinSill: false,
    };
  }

  // 计算物件投影参数。
  function shadowSpec(it, onFloor) {
    const cx = it.x + it.w / 2;
    if (onFloor) {
      return { cx, gy: it.bottom(), lift: 0, alpha: 0.26, behindCurtain: false };
    }
    if (it.state === 'rest') {
      const elev = surfaceYAt(cx, it.bottom(), true);
      const gy = elev ?? it.bottom();
      return {
        cx, gy, lift: Math.max(0, gy - it.bottom()), alpha: elev != null ? 0.20 : 0.26,
        behindCurtain: onWinSill(it),
      };
    }
    const under = shadowFloorAt(cx, it.bottom(), it.w / 2);
    const gy = Math.max(it.bottom(), under.y);
    return {
      cx, gy, lift: Math.max(0, gy - it.bottom()), alpha: under.elevated ? 0.20 : 0.26,
      behindCurtain: under.isWinSill,
    };
  }

  // 生成投影绘制项。
  function shadowDrawable(it, width, onFloor) {
    const s = shadowSpec(it, onFloor);
    return {
      y: s.gy - 0.5,
      behindCurtain: s.behindCurtain,
      draw(ctx) { drawShadow(ctx, s.cx, width, s.gy, s.lift, s.alpha); },
    };
  }

  Nest.prop = {
    create, still, follow, relax, onRugX, surfaces, surfaceYAt,
    onWinSill, behindClosedCurtain,
    floorMinAt, floorAt, clampSaved, drop, layerY, handle, drawShadow,
    drawSprite, stepBody, shadowFloorAt, shadowDrawable,
  };
})();

// 笔记本交互模块。
(() => {
  const P = Nest.prop;
  const B = Nest.room.BOUNDS;
  const HOME = { x: 86, y: 72 };

  const store = Nest.store('hollow.book');
  const item = P.create('book', 8, 6, HOME.x, HOME.y, { open: false });

  const save = () => store.save({
    x: Math.round(item.x),
    y: Math.round(item.y),
    open: item.open,
  });

  const saved = store.load();
  if (saved && Number.isFinite(+saved.x) && Number.isFinite(+saved.y)) {
    item.x = +saved.x;
    item.y = +saved.y;
    item.open = !!saved.open;
    P.clampSaved(item);
  }

  const onFloor = () => item.state === 'rest' && item.bottom() >= B.floorMin - 2;
  const ready = () => onFloor();

  function openBook() {
    if (item.open) return;
    item.open = true;
    item.hop = 0.12;
    save();
  }

  function closeBook() {
    if (!item.open) return;
    item.open = false;
    item.hop = 0.11;
    save();
  }

  const handle = P.handle(item, {
    onPickUp() { Nest.emit('bookTaken', item); },
    onThrow(vx, vy) { item.floorY = P.drop(item, vx, vy); },
    onPoke() {
      item.open = !item.open;
      item.hop = 0.12;
      save();
      Nest.emit('bookToggled', item);
    },
  });

  function update(dt) {
    // 笔记本掉落物理。
    P.stepBody(item, dt, {
      grav: 185,
      airDrag: 0.90,
      wallBounce: 0.15,
      floorBounce: 0,
      rugBounce: 0,
      maxBounces: 0,
      hop: 0.09,
      sink: 0.35,
      rugSink: 0.70,
      dust: 2,
      onSettle() {
        if (onFloor()) Nest.emit('bookPlaced', item);
        save();
      },
    });
  }

  function drawables() {
    return [
      P.shadowDrawable(item, item.open ? 8 : 7, onFloor()),
      {
        y: P.layerY(item),
        behindCurtain: P.onWinSill(item),
        draw(ctx) {
          const key = item.open ? 'book_open' : 'book_closed';
          const dx = item.open ? -0.5 : 0;
          const dy = item.hop > 0.04 ? -1 : 0;
          Nest.light.draw(ctx, Nest.img[key], Math.round(item.x + item.ox + dx), Math.round(item.y + item.oy + dy));
        },
      },
    ];
  }

  Nest.book = { item, handle, onFloor, ready, openBook, closeBook, update, drawables };
})();

// 照相机交互模块。
(() => {
  const { clamp, easeOut } = Nest;
  const P = Nest.prop;
  const B = Nest.room.BOUNDS;
  const HOME = { x: 102, y: 77 };

  const store = Nest.store('hollow.camera');
  const item = P.create('camera', 8, 6, HOME.x, HOME.y);
  let flashT = 0;
  let photo = null;

  const save = () => store.save({ x: Math.round(item.x), y: Math.round(item.y) });
  const saved = store.load();
  if (saved && Number.isFinite(+saved.x) && Number.isFinite(+saved.y)) {
    item.x = +saved.x;
    item.y = +saved.y;
    P.clampSaved(item);
  }

  const onFloor = () => item.state === 'rest' && item.bottom() >= B.floorMin - 2;
  const ready = () => onFloor() && flashT <= 0;

  // 快门闪光与出片。
  function snap(by = 'user') {
    if (item.state !== 'rest' || flashT > 0.08) return false;
    item.hop = 0.12;
    flashT = 0.24;
    photo = { t: 0, dur: 1.90 };
    Nest.emit('cameraSnap', item, by);
    return true;
  }

  const handle = P.handle(item, {
    onPickUp() {
      photo = null;
      flashT = 0;
      Nest.emit('cameraTaken', item);
    },
    onThrow(vx, vy) { item.floorY = P.drop(item, vx, vy); },
    onPoke() { snap('user'); },
  });

  function update(dt) {
    if (flashT > 0) flashT = Math.max(0, flashT - dt);
    if (photo) {
      photo.t += dt;
      if (photo.t >= photo.dur) photo = null;
    }
    // 照相机掉落物理。
    P.stepBody(item, dt, {
      grav: 405,
      airDrag: 0.12,
      wallBounce: 0.18,
      floorBounce: 0.20,
      rugBounce: 0,
      hitMin: 90,
      vxKeep: 0.18,
      maxBounces: 1,
      hop: 0,
      sink: 1.15,
      rugSink: 1.35,
      dust: 3,
      onSettle() {
        if (onFloor()) Nest.emit('cameraPlaced', item);
        save();
      },
    });
  }

  function drawOverlay(ctx) {
    const x = Math.round(item.x + item.ox);
    const y = Math.round(item.y + item.oy - (item.hop > 0.04 ? 1 : 0));

    // 快门闪光贴图。
    if (flashT > 0) {
      const p = flashT / 0.24;
      const flashIm = Nest.img[p > 0.45 ? 'cam_flash_0' : 'cam_flash_1'];
      ctx.globalAlpha = Math.min(1, p * 1.35);
      ctx.drawImage(flashIm, x, y - 2);
      ctx.globalAlpha = 1;
    }

    // 相片滑出动画。
    if (photo) {
      const { t, dur } = photo;
      const slide = easeOut(Math.min(1, t / 0.36));
      const alpha = easeOut(Math.min(1, (dur - t) / 0.42));
      const slotY = y + 1;
      const py = clamp(Math.round(slotY - slide * 7.5), 3, 82);
      const px = clamp(x + 2, 4, 112);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, 120, slotY);
      ctx.clip();
      Nest.light.draw(ctx, Nest.img.polaroid, px, py, 0.90, alpha);
      ctx.restore();
    }
  }

  function drawables() {
    const behind = P.onWinSill(item);
    const list = [
      P.shadowDrawable(item, 7, onFloor()),
      {
        y: P.layerY(item),
        behindCurtain: behind,
        draw(ctx) { P.drawSprite(ctx, Nest.img.camera, item); },
      },
    ];
    if (flashT > 0 || photo) {
      list.push({
        y: P.layerY(item) + 0.1,
        behindCurtain: behind,
        draw(ctx) { drawOverlay(ctx); },
      });
    }
    return list;
  }

  Nest.camera = { item, handle, onFloor, ready, snap, update, drawables };
})();
