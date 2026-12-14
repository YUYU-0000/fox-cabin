// 餐具续杯与落盘补饼干特效模块。
(() => {
  const { easeOut, easeIO, lerp } = Nest;

  const scoops = [];
  let plateRefill = null;
  let mugFill = null;

  const isPlateBusy = () => !!plateRefill;
  const isMugBusy = () => !!mugFill;
  const hasScoops = () => scoops.length > 0;
  const mugProgress = () => (mugFill && mugFill.t > 0.22 ? easeIO((mugFill.t - 0.22) / 0.78) : 0);

  // 离屏合成玻璃壶动态液面。
  const jugCv = document.createElement('canvas');
  jugCv.width = 8; jugCv.height = 6;
  const jctx = jugCv.getContext('2d');

  // 离屏合成续杯杯口液面渐变。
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
      // 缺几块便逐块错峰落盘。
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

  // 绘制续杯中的热可可杯。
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

  // 绘制落盘补饼干的逐块淡入下落。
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

  // 绘制玻璃可可壶与倒可可水流。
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

    // 先画玻璃外壳再画液面。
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
