// 室内蘑菇孢子与圣诞树松针氛围系统。
(() => {
  const { rnd } = Nest;
  const NEEDLE_COLS = ['#568652', '#3C6E42', '#7AA66A'];
  const timer = { mote: 0.4, needle: rnd(30, 80) };
  const needles = [];

  function needlePos(n) {
    return {
      x: n.x + (n.rest ? 0 : Math.sin(n.ph) * 1.5),
      y: n.y,
    };
  }

  // 吹散并清除指定松针。
  function scatter(n) {
    const i = needles.indexOf(n);
    if (i < 0) return false;
    const p = needlePos(n);
    needles.splice(i, 1);
    Nest.fx.flutter(p.x, p.y, NEEDLE_COLS, 3, 'back', 0.85);
    return true;
  }

  // 点击落地或飘落的松针直接轻扫清除。
  function click(x, y) {
    for (let i = needles.length - 1; i >= 0; i--) {
      const n = needles[i];
      const p = needlePos(n);
      if (Math.abs(x - p.x) <= 4.5 && Math.abs(y - p.y) <= 4.5) {
        return scatter(n);
      }
    }
    return false;
  }

  function update(dt) {
    const R = Nest.room;
    if (R.mushBright && (timer.mote -= dt) <= 0) {
      timer.mote = rnd(1.2, 2.3);
      const mx = Math.random() < 0.7 ? 37 + rnd(-2, 3) : 10 + rnd(-1, 2);
      Nest.fx.spore(mx, 74);
    }

    if ((timer.needle -= dt) <= 0) {
      timer.needle = rnd(40, 105);
      needles.push({ x: rnd(88, 112), y: rnd(28, 50), vy: 5.8, ph: rnd(0, 6.28), landY: rnd(66, 68), rest: 0, age: 0 });
    }
    for (let i = needles.length - 1; i >= 0; i--) {
      const n = needles[i];
      n.age = (n.age || 0) + dt;
      if (n.rest > 0) { if ((n.rest -= dt) <= 0) needles.splice(i, 1); continue; }
      n.y += n.vy * dt;
      n.ph += dt * 3;
      const ly = n.landY || 66;
      if (n.y >= ly) { n.y = ly; n.rest = rnd(6, 10); }
    }
  }

  function drawWindow(ctx) {
    for (const n of needles) {
      const p = needlePos(n);
      const x = Math.round(p.x) - 2;
      const y = Math.round(p.y) - 1;
      const fadeIn = Math.min(1, (n.age || 1) / 0.45);
      const fadeOut = n.rest > 0 && n.rest < 1 ? n.rest : 1;
      const frame = n.rest ? 'needle_0' : (Math.floor(n.age * 4) % 2 === 0 ? 'needle_0' : 'needle_1');
      Nest.light.draw(ctx, Nest.img[frame], x, y, 1, fadeIn * fadeOut);
    }
  }

  function chaseTarget() {
    let n = needles.find((k) => k.x >= 80 && k.x <= 112);
    if (!n) {
      n = { x: rnd(88, 108), y: rnd(44, 52), vy: 5.8, ph: rnd(0, 6.28), landY: rnd(66, 68), rest: 0, age: 0 };
      needles.push(n);
    } else if (n.rest > 0) {
      n.rest = Math.max(n.rest, 5);
    }
    return n;
  }

  Nest.ambient = { needles, update, drawWindow, chaseTarget, click, scatter };
})();
