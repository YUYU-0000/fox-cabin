// 餐具与食物存档调度模块。
(() => {
  const { clamp, rnd } = Nest;
  const P = Nest.prop;
  const FX = Nest.foodFx;
  const C = Nest.cookie;
  const B = Nest.room.BOUNDS;
  const RUG = B.rug;
  const MUG_HOME = { x: 68, y: 40 };
  const PLATE_HOME = { x: 73, y: 41 };

  const MAT = {
    mug:   { grav: 310, bounce: 0.08, minVy: 120, dampX: 0.25, wall: 0.20, dust: 1, hop: 0.08 },
    plate: { grav: 290, bounce: 0.14, minVy: 95,  dampX: 0.35, wall: 0.28, dust: 2, hop: 0.09 },
  };
  const store = Nest.store('hollow.food');

  const mug = P.create('mug', 5, 4, MUG_HOME.x, MUG_HOME.y, { level: 2 });
  const plate = P.create('plate', 6, 3, PLATE_HOME.x, PLATE_HOME.y, { cookies: 3 });
  const items = [mug, plate];

  const food = {
    mug, plate,
    floor: C.floor,
    refillDay: 0,
    get carry() { return C.getCarry(); },
    set carry(v) { C.setCarry(v); },
    get feedAt() { return C.getFeedAt(); },
    set feedAt(fn) { C.setFeedAt(fn); },
  };

  // 本地存档读写。
  const save = () => store.save({
    mug: [Math.round(mug.x), Math.round(mug.y), mug.level],
    plate: [Math.round(plate.x), Math.round(plate.y), plate.cookies],
    floor: C.serialize(),
    refillDay: food.refillDay,
  });
  C.setSave(save);

  const saved = store.load();
  if (saved && Array.isArray(saved.mug) && Array.isArray(saved.plate)) {
    const [mx, my, ml] = saved.mug;
    const [px, py, pc] = saved.plate;
    if (Number.isFinite(+mx) && Number.isFinite(+my)) { mug.x = +mx; mug.y = +my; }
    if (Number.isFinite(+ml)) mug.level = clamp(Math.round(+ml), 0, 2);
    if (Number.isFinite(+px) && Number.isFinite(+py)) { plate.x = +px; plate.y = +py; }
    if (Number.isFinite(+pc)) plate.cookies = clamp(Math.round(+pc), 0, 3);
    for (const it of items) P.clampSaved(it);
    C.loadSaved(saved.floor);
    food.refillDay = Number.isFinite(+saved.refillDay) ? +saved.refillDay : 0;
  }

  // 餐具操作接口。
  food.refillMug = (delay = 0) => FX.startMugRefill(mug, delay);
  food.refillPlate = () => FX.startPlateRefill(plate, save);
  food.refill = () => {
    const started = FX.startPlateRefill(plate, save);
    FX.startMugRefill(mug, started ? 0.55 : 0);
  };

  food.takeOne = () => {
    if (plate.cookies <= 0) return false;
    plate.cookies--;
    plate.hop = 0.10;
    save();
    return true;
  };

  food.sipOnce = () => {
    if (mug.level <= 0) return false;
    mug.level--;
    mug.hop = 0.09;
    Nest.fx.droplet(mug.x + 2, mug.y);
    save();
    return true;
  };

  food.onFloor = (it) => it.state === 'rest' && it.bottom() >= B.floorMin - 2;
  food.plateReady = () => plate.cookies > 0 && food.onFloor(plate) && !FX.isPlateBusy();
  food.mugReady = () => mug.level > 0 && food.onFloor(mug) && !FX.isMugBusy();
  food.floorCookie = C.floorCookie;
  food.canEat = () => food.plateReady() || !!C.floorCookie();
  food.takeCarry = C.takeCarry;
  food.eatFloor = C.eatFloor;
  food.scoopToPaws = (x, y, targetFn) => FX.scoopToPaws(x, y, targetFn);
  food.cookieHandles = C.handles;
  food.release = C.release;
  food.cancelCarry = C.cancelCarry;
  food.drawCarry = C.drawCarry;

  function settle(it, surfaceY, onRug = false, impactVy = 0) {
    const m = MAT[it.id];
    it.y = surfaceY - it.h;
    it.vy = 0;
    it.vx = 0;
    it.state = 'rest';
    if (onRug) {
      it.hop = 0;
      it.oy = clamp(impactVy * 0.008, 0.70, 1.25);
      it.ovy = 0;
      Nest.fx.dust(it.x + it.w / 2, it.bottom(), 2);
    } else {
      it.hop = m.hop;
      if (m.dust) Nest.fx.dust(it.x + it.w / 2, it.bottom(), m.dust);
    }
    if (it === mug && food.onFloor(mug)) Nest.emit('mugPlaced', mug);
    if (it === plate && food.onFloor(plate)) Nest.emit('platePlaced', plate);
    save();
  }

  // 餐具抓取与点击把手。
  const shake = { last: 0, dir: 0, t: 0, n: 0 };
  food.handles = items.map((it) => P.handle(it, {
    canHit: () => !(it === mug && FX.isMugBusy()) && !(it === plate && FX.isPlateBusy()),
    onPickUp() {
      if (it === plate) {
        FX.cancelPlate(plate, save);
        shake.last = Nest.hand.x; shake.dir = 0; shake.n = 0; shake.t = Nest.clock;
      }
      if (it === mug) FX.cancelMug(mug, save);
      Nest.emit('foodTaken', it);
    },
    onThrow(vx, vy) { it.floorY = P.drop(it, vx, vy); },
    onPoke() {
      if (it === mug) {
        if (FX.isMugBusy()) return;
        if (mug.level <= 0) return food.refillMug();
        it.hop = 0.12;
        return;
      }
      if (FX.isPlateBusy()) return;
      if (plate.cookies <= 0) return food.refillPlate();
      food.takeOne();
      food.carry = { x: plate.x + 2.5, y: plate.y + 0.5 };
    },
  }));

  let steamT = 0.4;

  function updateItems(dt, hand) {
    for (const it of items) {
      if (it.hop > 0) it.hop = Math.max(0, it.hop - dt);
      if (it.state === 'held') {
        if (!hand.holding || hand.holding.item !== it) {
          it.floorY = P.drop(it, 0, 6);
        } else {
          P.follow(it, hand.x, hand.y, dt);
          continue;
        }
      }
      P.relax(it, dt);
      if (it.state !== 'fall') continue;

      const m = MAT[it.id], before = it.bottom();
      it.vy += m.grav * dt;
      it.x += it.vx * dt;
      it.y += it.vy * dt;
      P.bounceWalls(it, m.wall);

      const cx = it.x + it.w / 2;
      const surf = P.catchSurface(it, before);
      if (surf != null) {
        const hitVy = it.vy;
        if (it === mug && mug.level > 0 && hitVy > 80) Nest.fx.droplet(cx, it.y);
        settle(it, surf, false, hitVy);
        continue;
      }

      const onRug = P.onRugX(cx) && before <= RUG.y + 1.5 && (it.floorY || B.floorDef) <= RUG.y + 1.5;
      const floorY = onRug ? RUG.y : Math.max(it.floorY || B.floorDef, P.floorMinAt(cx, it.w / 2));
      if (it.vy > 0 && it.bottom() >= floorY) {
        const hitVy = it.vy;
        it.y = floorY - it.h;
        if (it === mug && mug.level > 0 && hitVy > 65) Nest.fx.droplet(cx, it.y);
        if (it === plate && plate.cookies > 0 && hitVy > 95) Nest.fx.crumb(cx, it.y, floorY, 1);
        if (!onRug && hitVy > m.minVy) {
          it.vy = -hitVy * m.bounce;
          it.vx *= m.dampX;
          if (m.dust) Nest.fx.dust(cx, floorY, m.dust);
          continue;
        }
        settle(it, floorY, onRug, hitVy);
      }
    }

    // 热可可杯热气贴图触发。
    if (mug.level > 0 && mug.state === 'rest' && !FX.isMugBusy()) {
      steamT -= dt;
      if (steamT <= 0) {
        steamT = mug.level === 2 ? rnd(0.80, 1.25) : rnd(1.25, 1.75);
        const layer = P.onWinSill(mug) ? 'sill' : food.onFloor(mug) ? 'front' : 'back';
        Nest.fx.wisp(mug.x + 2.5 + rnd(-0.5, 0.5), mug.y, mug.level === 2 ? 0.72 : 0.48, layer);
      }
    }
  }

  function updateShake() {
    if (plate.state !== 'held' || Nest.clock - shake.t < 0.45) return;
    const x = Nest.hand.x, d = x - shake.last;
    if (Math.abs(d) < 6) return;
    const dir = Math.sign(d);
    shake.last = x;
    if (dir === shake.dir) return;
    const turned = shake.dir !== 0;
    shake.dir = dir;
    if (!turned) return;
    shake.n++;
    if (food.takeOne()) C.add(plate.x + 2.5, plate.y + 1, rnd(-16, 16), -14, false);
  }

  function checkDailyRefill() {
    const now = new Date();
    const day = now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
    const still = mug.state === 'rest' && plate.state === 'rest';
    if (day !== food.refillDay && Nest.minutes() >= 7 * 60 && still) {
      food.refillDay = day;
      food.refill();
    }
  }

  food.update = (dt) => {
    const hand = Nest.hand;
    FX.update(dt, plate, mug, save);
    updateItems(dt, hand);
    updateShake();
    C.update(dt, hand);
    checkDailyRefill();
  };

  food.drawables = () => {
    const list = [];
    const plateBehind = P.onWinSill(plate);
    const mugBehind = P.onWinSill(mug);
    list.push(P.shadowDrawable(plate, 5, food.onFloor(plate)));
    list.push({
      y: P.layerY(plate),
      behindCurtain: plateBehind,
      draw: (ctx) => {
        P.drawSprite(ctx, Nest.img[`plate_${plate.cookies}`], plate);
        FX.drawPlateExtra(ctx, plate);
      },
    });
    list.push(P.shadowDrawable(mug, 4, food.onFloor(mug)));
    list.push({
      y: P.layerY(mug),
      behindCurtain: mugBehind,
      draw: (ctx) => { FX.drawMug(ctx, mug); },
    });
    if (FX.isMugBusy()) {
      list.push({
        y: P.layerY(mug) + 0.1,
        behindCurtain: mugBehind,
        draw: (ctx) => { FX.drawJug(ctx, mug); },
      });
    }
    list.push(...C.drawables());
    if (FX.hasScoops()) {
      const sy = Nest.fox && Nest.fox.layerY ? Nest.fox.layerY() + 0.2 : 84.2;
      list.push({ y: sy, behindCurtain: false, draw: (ctx) => FX.drawScoops(ctx) });
    }
    return list;
  };

  Nest.food = food;
})();
