// 餐具与食物存档调度模块。
(() => {
  const { clamp, rnd } = Nest;
  const P = Nest.prop;
  const FX = Nest.foodFx;
  const C = Nest.cookie;
  const B = Nest.room.BOUNDS;
  const MUG_HOME = { x: 68, y: 40 };
  const PLATE_HOME = { x: 73, y: 41 };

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

  // 按杯内热可可液位区分满杯沉稳闷落与空杯轻脆连弹。
  function mugPhysics() {
    const lv = mug.level;
    return {
      grav: lv === 2 ? 370 : lv === 1 ? 325 : 270,
      airDrag: 0.22,
      wallBounce: 0.24,
      floorBounce: lv === 2 ? 0 : lv === 1 ? 0.16 : 0.36,
      rugBounce: 0,
      hitMin: lv === 1 ? 95 : 40,
      vxKeep: lv === 0 ? 0.35 : 0.20,
      maxBounces: lv === 2 ? 0 : lv === 1 ? 1 : 2,
      hop: lv === 0 ? 0.08 : 0,
      sink: lv === 2 ? 1.15 : lv === 1 ? 0.90 : 0.65,
      rugSink: lv > 0 ? 1.25 : 0.90,
      dust: 1,
      onImpact(hitVy, onRug) {
        if (mug.level <= 0) return;
        const cx = mug.x + mug.w / 2;
        const n = onRug ? (hitVy > 105 ? 1 : 0) : (hitVy > 95 ? 2 : hitVy > 55 ? 1 : 0);
        for (let i = 0; i < n; i++) Nest.fx.droplet(cx + rnd(-1.0, 1.0), mug.y);
      },
      onSettle() {
        if (food.onFloor(mug)) Nest.emit('mugPlaced', mug);
        save();
      },
    };
  }

  // 薄瓷碟清脆单弹停稳并在有饼干时震落碎屑。
  const PLATE_MAT = {
    grav: 275,
    airDrag: 0.30,
    wallBounce: 0.32,
    floorBounce: 0.32,
    rugBounce: 0,
    hitMin: 50,
    vxKeep: 0.32,
    maxBounces: 1,
    hop: 0.07,
    sink: 0.45,
    rugSink: 0.85,
    dust: 1,
    onImpact(hitVy, onRug) {
      if (plate.cookies <= 0 || hitVy <= (onRug ? 115 : 68)) return;
      Nest.fx.crumb(plate.x + plate.w / 2, plate.y, plate.bottom(), 1);
    },
    onSettle() {
      if (food.onFloor(plate)) Nest.emit('platePlaced', plate);
      save();
    },
  };

  function updateItems(dt) {
    P.stepBody(mug, dt, mugPhysics());
    P.stepBody(plate, dt, PLATE_MAT);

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
    updateItems(dt);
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
