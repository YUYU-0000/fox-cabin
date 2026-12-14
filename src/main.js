// 场景装配事件连接与主帧循环入口。
(() => {
  const params = new URLSearchParams(location.search);
  Nest.minutes = () => {
    if (!params.has('hour')) { const d = new Date(); return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60; }
    return (+params.get('hour') * 60 + Nest.clock * (+params.get('warp') || 0)) % 1440;
  };
  Nest.clock = 0;

  // 场景对象与交互装配。
  const fox = Nest.fox = new Nest.Fox();
  Nest.hand.onDown((x, y) => Nest.food.release(x, y));
  Nest.hand.onCancel(() => Nest.food.cancelCarry());
  Nest.hand.addHandles(fox, Nest.food.handles, Nest.book.handle, Nest.camera.handle, () => Nest.food.cookieHandles());
  Nest.hand.onClick((x, y) => Nest.gifts.click(x, y));
  Nest.hand.onClick((x, y) => Nest.ambient.click(x, y));
  Nest.hand.onClick((x, y) => Nest.room.click(x, y));
  Nest.food.feedAt = (x, y) => Nest.gifts.feedCookie(x, y) || fox.takeCookie(x, y);

  Nest.on('meteor', () => fox.meteor());
  Nest.on('mush', (bright) => fox.mushChanged(bright));
  Nest.on('tree', () => fox.treeChanged());
  Nest.on('gingerbread', () => fox.ghChanged());
  Nest.on('curtain', (curt) => fox.curtainChanged(curt));
  Nest.on('cookieLanded', (c) => fox.cookieDropped(c));
  Nest.on('mugPlaced', (mug) => fox.mugPlaced(mug));
  Nest.on('platePlaced', (plate) => fox.platePlaced(plate));
  Nest.on('foodTaken', (it) => fox.lostFood(it));
  Nest.on('bookPlaced', (it) => fox.bookNoticed(it));
  Nest.on('bookToggled', (it) => fox.bookNoticed(it));
  Nest.on('bookTaken', (it) => fox.lostBook(it));
  Nest.on('cameraPlaced', (it) => fox.cameraNoticed(it));
  Nest.on('cameraSnap', (it, by) => fox.cameraSnapped(it, by));
  Nest.on('cameraTaken', (it) => fox.lostCamera(it));
  Nest.on('giftOpened', (i, kind) => fox.giftOpened(i, kind));
  Nest.on('giftClosed', (i) => fox.giftClosed(i));
  Nest.on('stumpScarfChanged', () => fox.stumpScarfChanged());

  const ctx = document.getElementById('room').getContext('2d');
  ctx.imageSmoothingEnabled = false;

  function update(dt) {
    Nest.clock += dt;
    Nest.hand.update();
    Nest.scarf.update(dt);
    Nest.sky.update(dt);
    Nest.room.update(dt);
    Nest.ambient.update(dt);
    Nest.fox.update(dt);
    Nest.food.update(dt);
    Nest.book.update(dt);
    Nest.camera.update(dt);
    Nest.gifts.update(dt);
    Nest.runTimers();
    Nest.fx.update(dt);
    Nest.log.watch(dt);
  }

  function render() {
    Nest.room.draw(ctx);

    const all = [
      ...Nest.food.drawables(),
      ...Nest.book.drawables(),
      ...Nest.camera.drawables(),
      ...fox.drawables(),
    ];
    const behind = all.filter((d) => d.behindCurtain).sort((a, b) => a.y - b.y);
    const front = all.filter((d) => !d.behindCurtain).sort((a, b) => a.y - b.y);

    if (behind.length || Nest.fx.has('sill')) {
      Nest.room.drawBehindCurtain(ctx, (bctx) => {
        for (const d of behind) d.draw(bctx);
        Nest.fx.draw(bctx, 'sill');
      });
    }

    Nest.fx.draw(ctx, 'back');
    Nest.ambient.drawWindow(ctx);
    Nest.gifts.draw(ctx);

    for (const d of front) d.draw(ctx);

    Nest.food.drawCarry(ctx);
    Nest.fx.draw(ctx, 'front');
    Nest.room.drawGlow(ctx);
  }

  Nest.loadAll().then(() => {
    if (params.has('preview')) {
      window.__step = (dt, draw = true) => { update(dt); if (draw) render(); };
      window.__ready = true;
      return;
    }
    update(0);
    render();
    if (window.desk) window.desk.ready();
    let last = performance.now();
    requestAnimationFrame(function frame(now) {
      try {
        update(Math.max(0, Math.min(0.1, (now - last) / 1000)));
        render();
      } catch (e) {
        Nest.log.error(e);
      }
      last = now;
      requestAnimationFrame(frame);
    });
  });
})();
