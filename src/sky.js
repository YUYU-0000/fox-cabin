// 窗外昼夜天空与动态景物渲染模块。
(() => {
  const { rnd, clamp, easeIO } = Nest;
  const GX0 = 10, GY0 = 10, GW = 30, GH = 30;
  const METEOR_SEC = 0.7;

  // 11 节点 24 小时天空与云朵色段表。
  const SKY_HOURS = [0.0, 2.5, 5.0, 6.4, 8.0, 11.0, 14.5, 16.6, 17.9, 19.3, 21.0];
  const CLOUD_STOPS = [
    [0.0,  'night', 0.58],
    [2.5,  'night', 0.52],
    [5.0,  'dawn',  0.86],
    [6.4,  'dawn',  0.92],
    [8.0,  'day',   0.95],
    [14.5, 'day',   0.96],
    [16.6, 'dusk',  0.94],
    [17.9, 'dusk',  0.92],
    [19.3, 'night', 0.72],
    [21.0, 'night', 0.62],
  ];

  const clouds = [
    { size: 'big',   w: 9, x: 3,  y: 3, speed: 0.55 },
    { size: 'small', w: 5, x: 18, y: 7, speed: 0.85 },
  ];

  let flock = null;
  let flockWait = rnd(14, 34);

  const flakes = Array.from({ length: 14 }, () => ({
    x: rnd(2, GW - 2), y: rnd(0, GH - 2), v: rnd(2.6, 4.8), ph: rnd(0, 6.28), big: Math.random() < 0.2,
  }));
  const snow = { on: false, k: 0, wait: rnd(18, 45), init: false };
  const meteor = { next: rnd(25, 65), t: -1 };

  const buf = document.createElement('canvas');
  buf.width = GW; buf.height = GH;
  const bctx = buf.getContext('2d');
  bctx.imageSmoothingEnabled = false;

  function blendIndex(hours, h) {
    h = ((h % 24) + 24) % 24;
    let i = hours.length - 1;
    for (let j = 0; j < hours.length; j++) if (h >= hours[j]) i = j;
    const next = (i + 1) % hours.length;
    const span = (hours[next] - hours[i] + 24) % 24;
    const t = span ? ((h - hours[i] + 24) % 24) / span : 0;
    return { i, next, k: easeIO(t) };
  }

  function cloudBlend(h) {
    const { i, next, k } = blendIndex(CLOUD_STOPS.map((s) => s[0]), h);
    const a = CLOUD_STOPS[i], b = CLOUD_STOPS[next];
    return { t0: a[1], t1: b[1], k, alpha: a[2] + (b[2] - a[2]) * k };
  }

  function spawnFlock(forceV = false) {
    const dir = forceV ? 1 : (Math.random() < 0.78 ? 1 : -1);
    const isV = forceV || Math.random() < 0.65;
    const members = isV
      ? [[0, 0, 0], [-4 * dir, -2, 0.35], [-5 * dir, 2, 0.70]]
      : [[0, 0, 0]];
    flock = {
      x: dir > 0 ? -3 : GW + 3,
      y: rnd(4.5, 9.5),
      dir,
      speed: isV ? rnd(7.5, 9.5) : rnd(10.5, 13.0),
      phase: rnd(0, 6.28),
      members,
    };
  }

  function update(dt) {
    const h = ((Nest.minutes() / 60) % 24 + 24) % 24;
    const dayish = h >= 5.4 && h <= 19.2;
    const nightOpen = (h >= 19.6 || h <= 4.8) && Nest.room.curt === 'open';

    for (const c of clouds) {
      c.x += c.speed * dt;
      if (c.x > GW + 2) c.x = -c.w - 2;
    }

    if (dayish && !flock) {
      flockWait -= dt;
      if (flockWait <= 0) {
        spawnFlock(false);
        flockWait = rnd(24, 58);
      }
    }
    if (flock) {
      flock.x += flock.dir * flock.speed * dt;
      flock.phase += dt * 2.2;
      if ((flock.dir > 0 && flock.x > GW + 10) || (flock.dir < 0 && flock.x < -10)) flock = null;
    }

    // 分时段阵雪更新。
    const snowWindow = h < 8.5 || h >= 16.5;
    if (!snow.init) {
      snow.init = true;
      snow.on = snowWindow && Math.random() < 0.35;
      snow.k = snow.on ? 1 : 0;
      snow.wait = snow.on ? rnd(40, 100) : (snowWindow ? rnd(45, 140) : rnd(140, 320));
    }
    snow.wait -= dt;
    if (snow.wait <= 0) {
      if (snow.on) {
        snow.on = false;
        snow.wait = snowWindow ? rnd(90, 220) : rnd(180, 420);
      } else if (Math.random() < (snowWindow ? 0.65 : 0.22)) {
        snow.on = true;
        snow.wait = snowWindow ? rnd(45, 125) : rnd(25, 65);
      } else {
        snow.wait = snowWindow ? rnd(60, 150) : rnd(150, 300);
      }
    }
    const targetK = snow.on ? 1 : 0;
    snow.k += Math.sign(targetK - snow.k) * Math.min(Math.abs(targetK - snow.k), dt / 3.2);
    if (snow.k > 0.01) {
      for (const f of flakes) {
        f.y += f.v * dt;
        f.ph += dt * 1.4;
        if (f.y >= GH - 2) { f.y = -rnd(0, 2); f.x = rnd(2, GW - 2); }
      }
    }

    if (meteor.t >= 0) {
      meteor.t += dt;
      if (meteor.t > METEOR_SEC) { meteor.t = -1; meteor.next = rnd(45, 120); }
    } else if (nightOpen && (meteor.next -= dt) <= 0) {
      meteor.t = 0;
      Nest.emit('meteor');
    }
  }

  function drawPair(ctx, prefix, i, next, k) {
    ctx.globalAlpha = 1;
    ctx.drawImage(Nest.img[`${prefix}${i}`], 0, 0);
    if (i !== next && k > 0.005) {
      ctx.globalAlpha = k;
      ctx.drawImage(Nest.img[`${prefix}${next}`], 0, 0);
      ctx.globalAlpha = 1;
    }
  }

  function draw(ctx, h, clock) {
    h = ((h % 24) + 24) % 24;
    const { i, next, k } = blendIndex(SKY_HOURS, h);

    bctx.globalCompositeOperation = 'source-over';
    bctx.globalAlpha = 1;
    bctx.clearRect(0, 0, GW, GH);

    // 天空底色。
    drawPair(bctx, 'sky_bg', i, next, k);

    // 星光与流星。
    let starA = 0;
    if (h >= 18.6) starA = clamp((h - 18.6) / 1.8, 0, 1);
    else if (h < 4.8) starA = 1;
    else if (h < 6.0) starA = clamp((6.0 - h) / 1.2, 0, 1);
    if (starA > 0.01) {
      const tw = (Math.sin(clock * 1.4) + 1) * 0.5;
      bctx.globalAlpha = starA * (1 - tw);
      bctx.drawImage(Nest.img.sky_stars0, 0, 0);
      bctx.globalAlpha = starA * tw;
      bctx.drawImage(Nest.img.sky_stars1, 0, 0);
      bctx.globalAlpha = 1;
    }
    if (meteor.t >= 0) {
      const p = meteor.t / METEOR_SEC;
      const x0 = 13 - Math.floor(p * 10);
      const y0 = Math.floor(p * 7);
      if (y0 < 14) {
        bctx.globalAlpha = p > 0.78 ? Math.max(0, (1 - p) / 0.22) : 1;
        bctx.drawImage(Nest.img.sky_meteor, x0, y0);
        bctx.globalAlpha = 1;
      }
    }

    // 日月轨迹。
    if (h >= 5.8 && h <= 18.4) {
      const p = clamp((h - 6.0) / 12.2, 0, 1);
      const sx = Math.round(4 + p * 22) - 3;
      const sy = Math.round(12 - Math.sin(Math.PI * p) * 7.5) - 3;
      bctx.globalAlpha = clamp(Math.min((h - 5.8) / 0.6, (18.4 - h) / 0.6), 0, 1);
      bctx.drawImage(Nest.img.sky_sun, sx, sy);
      bctx.globalAlpha = 1;
    }
    if (h >= 18.8 || h <= 5.6) {
      const mh = h >= 18.8 ? h - 18.8 : h + 5.2;
      const p = clamp(mh / 10.8, 0, 1);
      const mx = Math.round(5 + p * 19) - 2;
      const my = Math.round(10 - Math.sin(Math.PI * p) * 6.0) - 2;
      bctx.globalAlpha = clamp(Math.min(mh / 0.7, (10.8 - mh) / 0.7), 0, 1);
      bctx.drawImage(Nest.img.sky_moon, mx, my);
      bctx.globalAlpha = 1;
    }

    // 云朵贴图层。
    const cb = cloudBlend(h);
    for (const c of clouds) {
      const cx0 = Math.round(c.x);
      const im0 = Nest.img[`sky_cloud_${c.size}_${cb.t0}`];
      const im1 = Nest.img[`sky_cloud_${c.size}_${cb.t1}`];
      if (cb.t0 === cb.t1 || cb.k <= 0.005) {
        bctx.globalAlpha = cb.alpha;
        bctx.drawImage(im0, cx0, c.y);
      } else {
        bctx.globalAlpha = cb.alpha * (1 - cb.k);
        bctx.drawImage(im0, cx0, c.y);
        bctx.globalAlpha = cb.alpha * cb.k;
        bctx.drawImage(im1, cx0, c.y);
      }
    }
    bctx.globalAlpha = 1;

    // 大雁贴图层。
    if (flock) {
      const tone = h >= 16.5 || h < 6.8 ? 'dusk' : 'day';
      for (const [ox, oy, ph] of flock.members) {
        const bx = Math.round(flock.x + ox);
        const by = Math.round(flock.y + oy + Math.sin(flock.phase + ph * 2) * 0.6);
        const frame = Math.floor((clock + ph) * 5.2) % 2;
        bctx.drawImage(Nest.img[`sky_bird_${tone}_${frame}`], bx, by);
      }
    }

    // 远山与雪松层。
    drawPair(bctx, 'sky_land', i, next, k);

    // 阵雪层。
    if (snow.k > 0.02) {
      const snowA = (0.82 - 0.14 * Nest.room.darkness()) * snow.k;
      for (const f of flakes) {
        const fx = Math.round(f.x + Math.sin(f.ph) * 1.1), fy = Math.round(f.y);
        if (fx < 0 || fx >= GW || fy < 0 || fy >= GH) continue;
        if (fx === 14 || fx === 15 || fy === 14 || fy === 15) continue;
        bctx.fillStyle = `rgba(255,255,255,${snowA})`;
        bctx.fillRect(fx, fy, 1, 1);
        if (f.big && fx + 1 < GW && fx + 1 !== 14) {
          bctx.fillStyle = `rgba(255,255,255,${snowA * 0.45})`;
          bctx.fillRect(fx + 1, fy, 1, 1);
        }
      }
    }

    // 窗棂与霜花层。
    if (Nest.light) {
      bctx.drawImage(Nest.light.lit(Nest.img.sky_bars, GX0 + 15, GY0 + 15), 0, 0);
      bctx.drawImage(Nest.light.lit(Nest.img.sky_frost, GX0 + 15, GY0 + 15), 0, 0);
    } else {
      bctx.drawImage(Nest.img.sky_bars, 0, 0);
      bctx.drawImage(Nest.img.sky_frost, 0, 0);
    }

    // 窗格遮罩裁切。
    bctx.globalCompositeOperation = 'destination-in';
    bctx.drawImage(Nest.img.sky_mask, 0, 0);
    bctx.globalCompositeOperation = 'source-over';

    ctx.drawImage(buf, GX0, GY0);
  }

  function demoFlock() {
    spawnFlock(true);
    flock.x = 3;
    flock.y = 6.5;
  }

  function demoMeteor() {
    meteor.t = 0;
  }

  function demoSnow(on, instant = false) {
    snow.init = true;
    snow.on = !!on;
    snow.wait = 120;
    if (instant) snow.k = snow.on ? 1 : 0;
  }

  Nest.sky = { update, draw, demoFlock, demoMeteor, demoSnow };
})();
