// 餐具续杯与补饼干特效模块。
(() => {
  const { easeOut, easeIO, lerp } = Nest;

  const scoops = [];
  let plateRefill = null;
  let mugFill = null;

  const isPlateBusy = () => !!plateRefill;
  const isMugBusy = () => !!mugFill;
  const hasScoops = () => scoops.length > 0;
  const mugProgress = () => (mugFill && mugFill.t > 0.22 ? easeIO((mugFill.t - 0.22) / 0.78) : 0);

  // 玻璃壶液面缓冲。
  const jugCv = document.createElement('canvas');
  jugCv.width = 8; jugCv.height = 6;
  const jctx = jugCv.getContext('2d');

  // 续杯液面缓冲。
  const mugCv = document.createElement('canvas');
  mugCv.width = 5; mugCv.height = 4;
  const mctx = mugCv.getContext('2d');

  function startPlateRefill(plate, onSave) {
    if (plate.cookies >= 3 || plateRefill || plate.state !== 'rest') return false;
    plateRefill = { t: 0, from: plate.cookies, need: 3 - plate.cookies, added: 0 };
    if (onSave) onSave();
    return true;
  }

  function cancelPlate(plate, onSave) {
    if (!plateRefill) return;
    plate.ox = 0;
    plate.cookies = 3;
    plateRefill = null;
    if (onSave) onSave();
  }

  function startMugRefill(mug, delay = 0) {
    if (mug.level >= 2 || mugFill || mug.state !== 'rest') return false;
    mugFill = { t: -delay, fromLevel: mug.level };
    return true;
  }

  function cancelMug(mug, onSave) {
    if (!mugFill) return;
    mug.level = 2;
    mugFill = null;
    if (onSave) onSave();
  }

  // 曲奇进爪弧线。
  function scoopToPaws(sx, sy, targetFn, dur = 0.20) {
    scoops.push({ sx, sy, x: sx, y: sy, t: 0, dur, targetFn });
  }

  function cancelScoops() {
    scoops.length = 0;
  }

  function update(dt, plate, mug, onSave) {
    if (plateRefill) {
      plateRefill.t += dt;
      if (plateRefill.t < 0.28) {
        const p = plateRefill.t / 0.28;
        plate.ox = Math.sin(p * Math.PI * 3) * (1 - p) * 0.9;
      } else {
        plate.ox = 0;
      }
      // 错峰落盘补饼干。
      const nextLandAt = 0.22 + plateRefill.added * 0.16 + 0.22;
      if (plateRefill.added < plateRefill.need && plateRefill.t >= nextLandAt) {
        plateRefill.added++;
        plate.cookies = Math.min(3, plateRefill.from + plateRefill.added);
        plate.hop = 0.08;
        const layer = Nest.prop.onWinSill(plate) ? 'sill' : plate.bottom() >= Nest.room.BOUNDS.floorMin - 2 ? 'front' : 'back';
        Nest.fx.wisp(plate.x + 1.5 + (plateRefill.added % 2) * 2, plate.y - 1, 0.44, layer);
        if (onSave) onSave();
      }
      const totalDur = 0.22 + plateRefill.need * 0.16 + 0.36;
      if (plateRefill.t >= totalDur) {
        plate.ox = 0;
        plate.cookies = 3;
        plateRefill = null;
        if (onSave) onSave();
      }
    }

    if (mugFill) {
      mugFill.t += dt;
      if (mugFill.t >= 1.48) {
        mug.level = 2;
        mug.hop = 0.09;
        const layer = Nest.prop.onWinSill(mug) ? 'sill' : mug.bottom() >= Nest.room.BOUNDS.floorMin - 2 ? 'front' : 'back';
        Nest.fx.wisp(mug.x + 2, mug.y - 1, 0.55, layer);
        mugFill = null;
        if (onSave) onSave();
      }
    }

    for (let i = scoops.length - 1; i >= 0; i--) {
      const s = scoops[i];
      s.t += dt;
      const p = easeIO(s.t / s.dur);
      const tgt = s.targetFn();
      s.x = lerp(s.sx, tgt.x, p);
      s.y = lerp(s.sy, tgt.y, p) - Math.sin(p * Math.PI) * 1.4;
      if (s.t >= s.dur) scoops.splice(i, 1);
    }
  }

  // 绘制续杯热可可。
  function drawMug(ctx, mug) {
    if (!mugFill || mugFill.t < 0) {
      Nest.prop.drawSprite(ctx, Nest.img[`cocoa_${mug.level}`], mug);
      return;
    }
    const p = mugProgress();
    const c0 = [182, 170, 160], c1 = [148, 104, 80], c2 = [100, 52, 26];
    const start = mugFill.fromLevel === 1 ? 0.5 : 0;
    const prog = start + (1 - start) * p;
    const rgb = prog < 0.5
      ? c0.map((v, i) => Math.round(v + (c1[i] - v) * (prog / 0.5)))
      : c1.map((v, i) => Math.round(v + (c2[i] - v) * ((prog - 0.5) / 0.5)));
    mctx.clearRect(0, 0, 5, 4);
    mctx.drawImage(Nest.img.cocoa_0, 0, 0);
    mctx.fillStyle = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
    mctx.fillRect(1, 0, 2, 1);
    Nest.light.draw(ctx, mugCv, Math.round(mug.x + mug.ox), Math.round(mug.y + mug.oy));
  }

  // 绘制补饼干下落。
  function drawPlateExtra(ctx, plate) {
    if (!plateRefill) return;
    const offsets = [0.8, 2.3, 1.5];
    for (let k = plateRefill.added; k < plateRefill.need; k++) {
      const t0 = 0.22 + k * 0.16;
      if (plateRefill.t < t0 || plateRefill.t >= t0 + 0.22) continue;
      const p = (plateRefill.t - t0) / 0.22;
      const ry = lerp(plate.y - 5.5, plate.y - 0.6, p * p);
      const alpha = easeOut(p / 0.32);
      const ox = offsets[(plateRefill.from + k) % offsets.length];
      Nest.light.draw(ctx, Nest.img.cookie_one, Math.round(plate.x + ox), Math.round(ry), 1, alpha);
    }
  }

  // 绘制可可壶与水流。
  function drawJug(ctx, mug) {
    if (!mugFill || mugFill.t < 0 || mugFill.t > 1.48) return;
    const lt = mugFill.t;
    const prog = mugProgress();
    const pa = easeOut(lt / 0.22) * easeOut((1.48 - lt) / 0.28);
    if (pa <= 0.02) return;

    const mx = Math.round(mug.x + mug.ox), my = Math.round(mug.y + mug.oy);
    const flip = mx + 9 > 114;
    const jx = flip ? mx - 4 : mx + 1;
    const jy = my - 7;
    const sx = flip ? mx + 2 : mx + 1;

    if (lt >= 0.18 && lt <= 1.02) {
      const sIn = Math.min(1, (lt - 0.18) / 0.10);
      const sOut = Math.max(0, 1 - Math.max(0, lt - 0.90) / 0.12);
      const y0 = jy + 3;
      const y1 = Math.round(lerp(y0, my, sIn));
      const tick = Math.floor(Nest.clock * 20);
      ctx.globalAlpha = 0.94 * sOut;
      for (let sy = y0; sy <= y1; sy++) {
        const hex = (sy + tick) % 2 === 0 ? '#9A5A32' : '#703C20';
        ctx.fillStyle = Nest.light.tint(hex, sx, sy);
        ctx.fillRect(sx, sy, 1, 1);
      }
      ctx.globalAlpha = 1;
    }

    // 先画壶身再画液面。
    jctx.clearRect(0, 0, 8, 6);
    jctx.globalAlpha = 1;
    jctx.drawImage(Nest.img.cocoa_jug_shell, 0, 0);
    const remain = Math.max(0, Math.min(1, 1 - prog));
    if (remain > 0.01) {
      const fillIm = Nest.img.cocoa_jug_fill;
      const topF = 5 - 4 * remain;
      const topY = Math.ceil(topF), frac = topY - topF;
      if (frac > 0.04 && topY - 1 >= 1 && topY - 1 < 5) {
        jctx.globalAlpha = frac;
        jctx.drawImage(fillIm, 0, topY - 1, 8, 1, 0, topY - 1, 8, 1);
      }
      if (topY < 5) {
        const sy = Math.max(1, topY);
        jctx.globalAlpha = 1;
        jctx.drawImage(fillIm, 0, sy, 8, 5 - sy, 0, sy, 8, 5 - sy);
      }
      jctx.globalAlpha = 1;
      if (remain > 0.45) {
        jctx.fillStyle = 'rgba(210,226,238,0.35)';
        jctx.fillRect(2, 2, 1, 1);
      }
    }

    const litJug = Nest.light.lit(jugCv, jx + 4, jy + 3, 1);
    ctx.save();
    ctx.globalAlpha = pa;
    if (flip) { ctx.translate(jx + 8, jy); ctx.scale(-1, 1); }
    else ctx.translate(jx, jy);
    ctx.drawImage(litJug, 0, 0);
    ctx.restore();
  }

  function drawScoops(ctx) {
    for (const s of scoops) {
      Nest.light.draw(ctx, Nest.img.cookie_one, Math.round(s.x - 1.5), Math.round(s.y - 1.5));
    }
  }

  Nest.foodFx = {
    isPlateBusy, isMugBusy, hasScoops,
    startPlateRefill, cancelPlate, startMugRefill, cancelMug,
    scoopToPaws, cancelScoops, update, drawMug, drawPlateExtra, drawJug, drawScoops,
  };
})();

// 餐具与食物调度模块。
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

  // 按液位区分杯身物理。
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

  // 薄瓷碟掉落物理。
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

    // 热可可热气触发。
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
