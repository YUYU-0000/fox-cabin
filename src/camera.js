// 照相机快门闪光与相片交互模块。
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

  // 快门拍照并触发像素闪光与相片弹出。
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
    // 金属照相机沉重坠落并短促硬磕一下停稳。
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

    // 快门像素星芒闪光贴图。
    if (flashT > 0) {
      const p = flashT / 0.24;
      const flashIm = Nest.img[p > 0.45 ? 'cam_flash_0' : 'cam_flash_1'];
      ctx.globalAlpha = Math.min(1, p * 1.35);
      ctx.drawImage(flashIm, x, y - 2);
      ctx.globalAlpha = 1;
    }

    // 顶部出片口相片滑出动画。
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
