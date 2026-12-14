// 用鼠标拎东西、甩出去
(() => {
  const { clamp } = Nest;
  const EDGE_ZONE = 12;
  const HOLD_SEC = 0.25, HOLD_MOVE = 2;
  const MAX_V = 260;
  const HOLD = { x0: 10, x1: 110, y0: 6, y1: 83 };

  Nest.onEdge = (ev) => !!window.desk && (ev.clientX < EDGE_ZONE || ev.clientY < EDGE_ZONE
    || ev.clientX > innerWidth - EDGE_ZONE || ev.clientY > innerHeight - EDGE_ZONE);

  const sources = [];
  const downHooks = [];
  const clickHooks = [];
  const cancelHooks = [];
  const hand = { x: 0, y: 0, holding: null, trail: [], press: null, pending: null };
  let downId = null;

  hand.addHandles = (...items) => { for (const h of items.flat()) sources.push(h); };
  hand.onDown = (fn) => { downHooks.push(fn); };
  hand.onClick = (fn) => { clickHooks.push(fn); };
  hand.onCancel = (fn) => { cancelHooks.push(fn); };
  const allHandles = () => sources.flatMap((s) => (typeof s === 'function' ? s() : s));

  const clampHold = () => {
    const y1 = hand.holding && hand.holding.holdY1 != null ? hand.holding.holdY1 : HOLD.y1;
    hand.x = clamp(hand.x, HOLD.x0, HOLD.x1);
    hand.y = clamp(hand.y, HOLD.y0, y1);
  };

  function grab(who) {
    hand.pending = null;
    if (who.valid && !who.valid()) return;
    hand.holding = who;
    clampHold();
    hand.trail = [{ x: hand.x, y: hand.y, t: Nest.clock }];
    who.pickUp();
  }

  hand.down = (x, y) => {
    if (hand.holding) hand.cancel();
    hand.x = x; hand.y = y;
    for (const fn of downHooks) if (fn(x, y)) return true;
    const dist = (h) => { const c = h.center(); return Math.hypot(c.x - x, c.y - y); };
    const who = allHandles().filter((h) => h.hit(x, y))
      .reduce((best, h) => (!best || dist(h) < dist(best) ? h : best), null);
    if (!who) { hand.press = { x, y }; return false; }
    hand.pending = { who, x, y, t: Nest.clock };
    return true;
  };

  hand.update = () => {
    const p = hand.pending;
    if (p && Nest.clock - p.t >= HOLD_SEC) grab(p.who);
  };

  hand.move = (x, y) => {
    hand.x = x; hand.y = y;
    const p = hand.pending;
    if (p && Math.hypot(x - p.x, y - p.y) >= HOLD_MOVE) grab(p.who);
    if (!hand.holding) return;
    clampHold();
    hand.trail.push({ x: hand.x, y: hand.y, t: Nest.clock });
    while (hand.trail.length > 2 && Nest.clock - hand.trail[0].t > 0.1) hand.trail.shift();
  };

  hand.up = () => {
    const p = hand.press;
    hand.press = null;
    if (p && Math.hypot(hand.x - p.x, hand.y - p.y) < 3) {
      for (const fn of clickHooks) if (fn(p.x, p.y)) break;
    }
    if (hand.pending) {
      const who = hand.pending.who;
      hand.pending = null;
      if (!who.valid || who.valid()) who.poke();
    }
    const who = hand.holding;
    if (!who) return;
    hand.holding = null;
    const last = hand.trail[hand.trail.length - 1];
    const paused = !last || Nest.clock - last.t > 0.08;
    const a = hand.trail[0], dt = Math.max(0.016, Nest.clock - a.t);
    const vx = paused ? 0 : clamp((hand.x - a.x) / dt, -MAX_V, MAX_V);
    const vy = paused ? 0 : clamp((hand.y - a.y) / dt, -MAX_V, MAX_V);
    who.throwAt(hand.x, hand.y, vx, vy);
  };

  hand.cancel = () => {
    hand.press = null;
    hand.pending = null;
    for (const fn of cancelHooks) fn();
    const who = hand.holding;
    if (!who) return;
    hand.holding = null;
    who.throwAt(hand.x, hand.y, 0, 0);
  };

  const cvs = document.getElementById('room');
  const toCanvas = (ev) => {
    const r = cvs.getBoundingClientRect();
    if (!r.width || !r.height) return [hand.x, hand.y];
    return [(ev.clientX - r.left) * 120 / r.width, (ev.clientY - r.top) * 90 / r.height];
  };
  cvs.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0 || Nest.onEdge(ev)) return;
    downId = ev.pointerId;
    hand.down(...toCanvas(ev));
    try { cvs.setPointerCapture(ev.pointerId); } catch {}
  });
  cvs.addEventListener('pointermove', (ev) => hand.move(...toCanvas(ev)));
  cvs.addEventListener('pointerup', (ev) => {
    if (ev.button !== 0) return;
    if (downId !== null && ev.pointerId !== downId) return;
    downId = null;
    hand.up();
  });
  cvs.addEventListener('pointercancel', (ev) => {
    if (downId !== null && ev.pointerId !== downId) return;
    downId = null;
    hand.cancel();
  });
  cvs.addEventListener('lostpointercapture', (ev) => {
    if (downId === ev.pointerId) {
      downId = null;
      hand.cancel();
    }
  });
  window.addEventListener('blur', () => { downId = null; hand.cancel(); });

  Nest.hand = hand;
})();

// 拖窗口、右键菜单、记录
(() => {
  const desk = window.desk;
  const stage = document.getElementById('stage');
  const cvs = document.getElementById('room');

  if (!desk) {
    document.body.classList.add('web');
    for (const id of ['mPin', 'mAuto', 'mUpdate', 'mQuit', 'logCopy']) {
      document.getElementById(id).hidden = true;
    }
    const fitStage = () => {
      const k = Math.min(6, Math.max(1, Math.floor(Math.min((innerWidth - 16) / 120, (innerHeight - 16) / 90))));
      stage.style.width = `${120 * k + 8}px`;
      stage.style.height = `${90 * k + 8}px`;
    };
    fitStage();
    window.addEventListener('resize', fitStage);
  }

  // 四条边都能拖
  if (desk) {
    const onEdge = Nest.onEdge;
    let draggingWin = false;
    const releaseWin = () => {
      if (!draggingWin) return;
      draggingWin = false;
      desk.release();
    };
    cvs.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0 || !onEdge(ev)) return;
      Nest.hand.cancel();
      draggingWin = true;
      cvs.setPointerCapture(ev.pointerId);
      desk.grab(ev.screenX, ev.screenY);
    });
    cvs.addEventListener('pointermove', (ev) => {
      if (draggingWin) desk.drag(ev.screenX, ev.screenY);
      else cvs.classList.toggle('edge', onEdge(ev));
    });
    cvs.addEventListener('pointerup', releaseWin);
    cvs.addEventListener('pointercancel', releaseWin);
    cvs.addEventListener('lostpointercapture', releaseWin);
    window.addEventListener('blur', releaseWin);
  }

  const menu = document.getElementById('menu');
  const mPin = document.getElementById('mPin');
  const mAuto = document.getElementById('mAuto');
  const mUpdate = document.getElementById('mUpdate');
  const note = document.getElementById('note');
  note.onclick = () => { note.hidden = true; };

  window.addEventListener('contextmenu', async (ev) => {
    ev.preventDefault();
    Nest.hand.cancel();
    closeLog();
    menu.hidden = false;
    const sr = stage.getBoundingClientRect();
    const r = menu.getBoundingClientRect();
    const x = Nest.clamp(ev.clientX - sr.left, 2, Math.max(2, sr.width - r.width - 8));
    const y = Nest.clamp(ev.clientY - sr.top, 2, Math.max(2, sr.height - r.height - 8));
    menu.style.left = x + 'px';
    menu.style.top = y + 'px';
    if (desk) {
      mPin.classList.toggle('on', await desk.isPinned());
      mAuto.classList.toggle('on', await desk.isAutoStart());
    }
  });
  window.addEventListener('pointerdown', (ev) => {
    if (menu.hidden || menu.contains(ev.target)) return;
    ev.stopPropagation();
    menu.hidden = true;
  }, true);

  // 记录一页一页翻
  const log = document.getElementById('log');
  const logList = document.getElementById('logList');
  const [prev, next, copy, clear] = ['logPrev', 'logNext', 'logCopy', 'logClear'].map((id) => document.getElementById(id));
  const PER_PAGE = 3;
  let page = 0;

  function showLog() {
    const all = Nest.log.list(), pages = Math.max(1, Math.ceil(all.length / PER_PAGE));
    page = Math.min(page, pages - 1);
    logList.replaceChildren(...(all.length ? all.slice(page * PER_PAGE, (page + 1) * PER_PAGE).map((r) => {
      const row = document.createElement('div');
      row.className = 'logRow';
      const head = document.createElement('b');
      head.textContent = `${r.time} ${r.kind}${r.times > 1 ? `，又出了 ${r.times - 1} 次` : ''}`;
      const body = document.createElement('span');
      body.textContent = r.text;
      row.append(head, body);
      return row;
    }) : [Object.assign(document.createElement('div'), { className: 'logRow empty', textContent: '小狐狸好好的，啥事都没有' })]));
    prev.disabled = page === 0;
    next.disabled = page >= pages - 1;
  }

  let clearTimer = null;
  const closeLog = () => { log.hidden = true; clearTimeout(clearTimer); clear.textContent = '清空'; };
  document.getElementById('mLog').onclick = () => {
    menu.hidden = true;
    page = 0;
    showLog();
    log.hidden = false;
  };
  prev.onclick = () => { page--; showLog(); };
  next.onclick = () => { page++; showLog(); };
  if (desk) {
    copy.onclick = async () => {
      let ok = false;
      try { ok = await desk.copy(Nest.log.text() || '啥事都没有'); } catch (e) { Nest.log.error(e); }
      copy.textContent = ok ? '复制好啦' : '没复制上';
      setTimeout(() => { copy.textContent = '复制'; }, 1200);
    };
  }
  clear.onclick = () => {
    if (clear.textContent !== '再点一下') {
      clear.textContent = '再点一下';
      clearTimeout(clearTimer);
      clearTimer = setTimeout(() => { clear.textContent = '清空'; }, 2000);
      return;
    }
    clearTimeout(clearTimer);
    Nest.log.clear();
    clear.textContent = '清空';
    showLog();
  };
  document.getElementById('logClose').onclick = closeLog;
  window.addEventListener('pointerdown', (ev) => {
    if (log.hidden || log.contains(ev.target)) return;
    ev.stopPropagation();
    closeLog();
  }, true);

  if (desk) {
    mPin.onclick = async () => mPin.classList.toggle('on', await desk.togglePin());
    mAuto.onclick = async () => mAuto.classList.toggle('on', await desk.toggleAutoStart());
    document.getElementById('mQuit').onclick = () => desk.quit();
    if (desk.onUpdateStatus) {
      desk.onUpdateStatus((s) => {
        if (!mUpdate.disabled) return;
        if (s.state === 'checking') mUpdate.textContent = '检查中';
        else if (s.state === 'downloading') mUpdate.textContent = `下载 ${s.pct || 0}%`;
        else if (s.state === 'installing') mUpdate.textContent = '在装啦';
      });
    }
    mUpdate.onclick = async () => {
      if (mUpdate.disabled) return;
      mUpdate.disabled = true;
      mUpdate.textContent = '检查中';
      const r = await desk.update();
      if (r.ok) {
        if (r.latest) {
          mUpdate.textContent = '已经是最新的啦';
          setTimeout(() => { mUpdate.textContent = '更新'; mUpdate.disabled = false; }, 2000);
        } else {
          mUpdate.textContent = '装好啦，马上重开';
        }
        return;
      }
      note.textContent = `没更新成，${r.msg}，点这里关掉`;
      note.hidden = false;
      mUpdate.textContent = '没更上';
      setTimeout(() => { mUpdate.textContent = '更新'; mUpdate.disabled = false; }, 3000);
    };
  }
})();

// 把屋子搭起来，开始一帧一帧动
(() => {
  const params = new URLSearchParams(location.search);
  Nest.minutes = () => {
    if (!params.has('hour')) { const d = new Date(); return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60; }
    return (+params.get('hour') * 60 + Nest.clock * (+params.get('warp') || 0)) % 1440;
  };
  Nest.clock = 0;

  // 把东西都摆进屋，接上能点的地方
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
