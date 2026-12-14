// 笔记本开关拖放与存档模块。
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
    // 纸质笔记本柔缓下落并平贴拍地停稳。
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
