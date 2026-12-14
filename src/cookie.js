// 散落曲奇物理防堆叠与投喂交互模块。
(() => {
  const { clamp, rnd } = Nest;
  const P = Nest.prop;
  const B = Nest.room.BOUNDS;
  const RUG = B.rug;
  const COOKIE_GRAV = 225;
  const MAX_FLOOR = 8;

  const floor = [];
  let carry = null;
  let feedAt = () => false;
  let onSave = () => {};
  let ghostHover = 0;

  const clampX = (x) => clamp(x, B.wallL + 1, B.wallR - 2);
  const onSurfX = (x, s) => x >= s.x0 + 1 && x <= s.x1 - 1;

  function landingY(x, y) {
    for (const s of P.surfaces(false)) {
      if (onSurfX(x, s) && y <= s.top - 0.5) return s.top - 1;
    }
    if (P.onRugX(x) && y <= RUG.y) return RUG.y - 1;
    return Math.min(B.floorMax - 1, P.floorAt(x, y, 1.5));
  }

  function create(x, y, vx = 0, vy = 0, rest = false) {
    const cx = clampX(x);
    const cy = rest ? clamp(y, B.shelf.top - 1, B.floorMax - 1) : y;
    const c = P.create('cookie', 3, 3, cx, cy, {
      vx, vy, rest, state: rest ? 'rest' : 'fall', at: landingY(cx, cy), fade: 1, fading: false, nudges: 0,
    });
    c.center = function center() { return { x: this.x, y: this.y }; };
    return c;
  }

  // 检测落点是否已有静止曲奇重叠。
  function findOverlap(c, tx, ty) {
    return floor.find((o) => o !== c && o.rest && !o.fading
      && Math.abs(o.x - tx) < 3.4 && Math.abs(o.y - ty) < 2.2) || null;
  }

  // 检测下落途中首次碰到的下方静止曲奇。
  function findHit(c) {
    return floor.find((o) => o !== c && o.rest && !o.fading
      && Math.abs(o.x - c.x) < 3.4 && c.y >= o.y - 2.4 && c.y <= o.y + 1.4) || null;
  }

  // 寻找同一台面或地板上最近的空位。
  function findFreeX(c, tx, ty, minX, maxX) {
    for (let step = 1; step <= 8; step++) {
      for (const dir of [1, -1]) {
        const cand = clamp(tx + dir * step * 3.5, minX, maxX);
        if (!findOverlap(c, cand, ty)) return cand;
      }
    }
    return clamp(tx, minX, maxX);
  }

  // 选择空间更宽裕的一侧作为弹开方向。
  function pickDeflectDir(c, o, minX, maxX) {
    if (Math.abs(c.x - o.x) >= 0.4) {
      const d = Math.sign(c.x - o.x);
      if ((d < 0 && o.x - minX >= 4.5) || (d > 0 && maxX - o.x >= 4.5)) return d;
      return -d;
    }
    const leftRoom = o.x - minX, rightRoom = maxX - o.x;
    const leftFree = leftRoom >= 4.5 && !findOverlap(c, o.x - 5.5, o.y);
    const rightFree = rightRoom >= 4.5 && !findOverlap(c, o.x + 5.5, o.y);
    if (leftFree && !rightFree) return -1;
    if (rightFree && !leftFree) return 1;
    return rightRoom >= leftRoom ? 1 : -1;
  }

  function add(x, y, vx = 0, vy = 0, rest = false) {
    const c = create(x, y, vx, vy, rest);
    floor.push(c);
    const active = floor.filter((k) => !k.fading);
    if (active.length > MAX_FLOOR) {
      const oldest = active.find((k) => k.rest && k !== c);
      if (oldest) oldest.fading = true;
    }
    return c;
  }

  // 恢复存档曲奇并分离旧存档中的重叠坐标。
  function loadSaved(savedFloor) {
    for (const entry of (Array.isArray(savedFloor) ? savedFloor : []).slice(-MAX_FLOOR)) {
      if (!Array.isArray(entry) || !Number.isFinite(+entry[0]) || !Number.isFinite(+entry[1])) continue;
      const cx0 = clampX(+entry[0]), y = +entry[1];
      const elev = P.surfaceYAt(cx0, y + 1, true);
      const cx = elev === B.winSill.top ? clamp(cx0, B.winSill.x0 + 1, B.winSill.x1 - 1) : cx0;
      const cy = elev != null ? elev - 1 : clamp(y, P.floorMinAt(cx, 1.5), B.floorMax - 1);
      const c = create(cx, cy, 0, 0, true);
      if (findOverlap(c, c.x, c.y)) {
        const minX = elev === B.winSill.top ? B.winSill.x0 + 1 : B.wallL + 1;
        const maxX = elev === B.winSill.top ? B.winSill.x1 - 1 : B.wallR - 2;
        c.x = findFreeX(c, c.x, c.y, minX, maxX);
      }
      floor.push(c);
    }
  }

  function serialize() {
    return floor.filter((c) => c.rest && !c.fading).map((c) => [Math.round(c.x), Math.round(c.y)]);
  }

  function floorCookie() {
    return floor.find((c) => c.rest && !c.fading && c.y >= B.floorMin - 2) || null;
  }

  function takeCarry() {
    const c = carry;
    carry = null;
    return c;
  }

  function eatFloor(c) {
    const i = floor.indexOf(c);
    if (i < 0) return false;
    floor.splice(i, 1);
    onSave();
    return true;
  }

  function release(x, y) {
    if (!carry) return false;
    carry = null;
    if (feedAt(x, y)) return true;
    add(clampX(x), clamp(y, B.ceil, B.floorMax - 1), 0, 6, false);
    return true;
  }

  function cancelCarry() {
    if (!carry) return;
    const from = carry;
    carry = null;
    add(clampX(from.x), clamp(from.y, B.ceil, B.floorMax - 1), 0, 6, false);
  }

  function handles() {
    return floor.filter((c) => !c.fading && c.state !== 'held' && !P.behindClosedCurtain(c)).map((c) => {
      const valid = () => floor.includes(c) && !c.fading && c.state !== 'held' && !P.behindClosedCurtain(c);
      return {
        item: c,
        valid,
        hit(px, py) { return valid() && Math.abs(px - c.x) <= 4 && Math.abs(py - c.y) <= 4; },
        center: () => ({ x: c.x, y: c.y }),
        pickUp() {
          c.state = 'held';
          c.rest = false;
          c.vx = c.vy = 0;
          P.still(c);
          c.ax = Nest.hand.x; c.ay = Nest.hand.y;
          Nest.emit('foodTaken', c);
        },
        throwAt(x, y, vx, vy) {
          P.still(c);
          c.x = clampX(x);
          c.y = clamp(y, B.ceil, B.floorMax - 1);
          if (feedAt(x, y)) {
            const idx = floor.indexOf(c);
            if (idx >= 0) floor.splice(idx, 1);
            onSave();
            return;
          }
          c.state = 'fall';
          c.rest = false;
          c.nudges = 0;
          c.vx = clamp(vx * 0.60, -95, 95);
          c.vy = clamp(vy * 0.55, -110, 110);
          c.at = landingY(c.x, c.y);
        },
        poke() {
          if (c.state !== 'rest') return;
          c.state = 'fall';
          c.rest = false;
          c.nudges = 0;
          c.vx = rnd(-20, 20);
          c.vy = -42;
          c.at = landingY(c.x, c.y);
        },
      };
    });
  }

  function updateCarry(dt, hand) {
    if (!carry) { ghostHover = 0; return; }
    const k = Math.min(1, dt * 18);
    carry.x += (hand.x - carry.x) * k;
    carry.y += (hand.y - carry.y) * k;
    const G = Nest.gifts;
    if (G && G.hitsBody && G.hitsBody(carry.x, carry.y)) {
      const picked = takeCarry();
      ghostHover = 0;
      if (picked) G.feedCookie(picked.x, picked.y);
    } else if (G && G.canFeed && G.canFeed(carry.x, carry.y)) {
      ghostHover += dt;
      if (ghostHover >= 0.24) {
        const picked = takeCarry();
        ghostHover = 0;
        if (picked) G.feedCookie(picked.x, picked.y);
      }
    } else {
      ghostHover = 0;
    }
  }

  function update(dt, hand) {
    updateCarry(dt, hand);
    const G = Nest.gifts;

    for (let i = floor.length - 1; i >= 0; i--) {
      const c = floor[i];
      if (c.fading) {
        c.fade -= dt * 1.6;
        if (c.fade <= 0) { floor.splice(i, 1); onSave(); }
        continue;
      }
      if (c.state === 'held') {
        if (!hand.holding || hand.holding.item !== c) {
          c.state = 'fall';
          c.rest = false;
          c.nudges = 0;
          c.vx = 0;
          c.vy = 6;
          c.at = landingY(clampX(c.x), c.y);
        } else {
          P.follow(c, hand.x, hand.y, dt);
          c.x = hand.x;
          c.y = hand.y;
          // 拖至小幽灵身体任意部位直接喂食。
          if (G && G.hitsBody && G.hitsBody(c.x, c.y) && G.feedCookie(c.x, c.y)) {
            floor.splice(i, 1);
            hand.holding = null;
            hand.trail.length = 0;
            onSave();
            continue;
          }
          continue;
        }
      }
      P.relax(c, dt);
      if (c.rest) continue;

      const beforeY = c.y;
      c.vy += COOKIE_GRAV * dt;
      c.vx *= Math.max(0, 1 - 0.85 * dt);
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      if (c.x < B.wallL + 1 || c.x > B.wallR - 2) { c.x = clampX(c.x); c.vx = -c.vx * 0.45; }
      if (c.y < B.ceil && c.vy < 0) { c.y = B.ceil; c.vy = -c.vy * 0.45; }
      if (G && G.hitsBody && G.hitsBody(c.x, c.y, 2.0) && G.feedCookie(c.x, c.y)) {
        floor.splice(i, 1);
        onSave();
        continue;
      }

      let surf = null;
      if (c.vy > 0) {
        for (const s of P.surfaces(false)) {
          if (onSurfX(c.x, s) && beforeY <= s.top && c.y >= s.top - 1) { surf = s; break; }
        }
      }
      const onRug = surf == null && P.onRugX(c.x) && beforeY <= RUG.y + 0.5 && c.at <= RUG.y;
      const floorTarget = Math.min(B.floorMax - 1, P.floorAt(c.x, c.at, 1.5));
      const targetY = surf != null ? surf.top - 1 : (onRug ? RUG.y - 1 : floorTarget);

      // 下落碰到另一块曲奇立即侧向弹开。
      if (c.vy > 0) {
        const hitCookie = findHit(c);
        if (hitCookie && (c.nudges || 0) < 3) {
          const minX = surf ? surf.x0 + 1 : B.wallL + 1;
          const maxX = surf ? surf.x1 - 1 : B.wallR - 2;
          const dir = pickDeflectDir(c, hitCookie, minX, maxX);
          const hitVy = Math.max(c.vy, 50);
          c.y = Math.min(c.y, hitCookie.y - 1.5);
          c.vx = dir * clamp(20 + hitVy * 0.09, 22, 33);
          c.vy = -clamp(hitVy * 0.30, 30, 44);
          c.nudges = (c.nudges || 0) + 1;
          Nest.fx.crumb(c.x, c.y, hitCookie.y + 1, 1);
          continue;
        }
      }

      if (c.vy > 0 && c.y >= targetY) {
        const hitVy = c.vy;
        c.y = targetY;
        const hitOther = findOverlap(c, c.x, targetY);
        if (hitOther) {
          const minX = surf ? surf.x0 + 1 : B.wallL + 1;
          const maxX = surf ? surf.x1 - 1 : B.wallR - 2;
          if ((c.nudges || 0) < 3) {
            const dir = pickDeflectDir(c, hitOther, minX, maxX);
            c.nudges = (c.nudges || 0) + 1;
            c.vx = dir * clamp(20 + hitVy * 0.09, 22, 33);
            c.vy = -clamp(Math.max(hitVy, 50) * 0.30, 30, 44);
            Nest.fx.crumb(c.x, c.y - 1, targetY + 1, 1);
            continue;
          }
          c.x = findFreeX(c, c.x, targetY, minX, maxX);
        }
        const minBounce = onRug ? 95 : 38;
        const maxB = onRug ? 1 : 2;
        if (hitVy > minBounce && (c.bounces || 0) < maxB) {
          c.bounces = (c.bounces || 0) + 1;
          c.vy = -hitVy * (onRug ? 0.12 : 0.40);
          c.vx *= 0.25;
          Nest.fx.crumb(c.x, c.y - 1, targetY + 1, 1);
          continue;
        }
        if (onRug) { c.oy = clamp(hitVy * 0.008, 0.55, 0.95); c.ovy = 0; }
        c.vx = c.vy = 0;
        c.bounces = 0;
        c.nudges = 0;
        c.rest = true;
        c.state = 'rest';
        if (c.y >= B.floorMin - 2) Nest.emit('cookieLanded', c);
        onSave();
      }
    }
  }

  function drawables() {
    const list = [];
    for (const c of floor) {
      const under = c.rest ? null : P.shadowFloorAt(c.x, c.y + 1, 1.5);
      const gy = c.rest ? c.y + 1 : Math.max(c.y + 1, under.y);
      const behind = P.onWinSill(c);
      list.push({
        y: gy - 0.5,
        behindCurtain: c.rest ? behind : under.isWinSill,
        draw: (ctx) => { P.drawShadow(ctx, c.x, 3, gy, Math.max(0, gy - (c.y + 1)), 0.24 * Math.max(0, c.fade)); },
      });
      list.push({
        y: c.state === 'held' ? 999 : c.rest ? c.y + 1.05 : 998,
        behindCurtain: behind,
        draw: (ctx) => {
          Nest.light.draw(ctx, Nest.img.cookie_one, Math.round(c.x + c.ox) - 1, Math.round(c.y + c.oy) - 1, 1, Math.max(0, c.fade));
        },
      });
    }
    return list;
  }

  function drawCarry(ctx) {
    if (carry) {
      Nest.light.draw(ctx, Nest.img.cookie_one, Math.round(carry.x) - 1, Math.round(carry.y) - 1);
    }
  }

  Nest.cookie = {
    floor,
    getCarry: () => carry,
    setCarry: (v) => { carry = v; },
    getFeedAt: () => feedAt,
    setFeedAt: (fn) => { feedAt = fn; },
    setSave: (fn) => { onSave = fn; },
    add, loadSaved, serialize, floorCookie, takeCarry, eatFloor,
    release, cancelCarry, handles, update, drawables, drawCarry,
  };
})();
