// 把图片都读进来
window.Nest = {};

(() => {
  const TIMES = ['day', 'dusk', 'night'];
  const POSES = [
    'idle_0', 'idle_1', 'idle_2', 'idle_3',
    'walk_0', 'walk_1', 'walk_2', 'walk_3',
    'sit_0', 'sit_1', 'sit_2',
    'sleep_0', 'sleep_1',
    'unbox_0', 'unbox_1', 'unbox_2',
    'stretch_0', 'stretch_1', 'stretch_2',
    'sniff_0', 'sniff_1', 'sniff_2',
    'reach_0', 'reach_1',
    'drowsy_0', 'drowsy_1', 'drowsy_2',
    'cold_0', 'cold_1', 'cold_2',
    'chew_0', 'chew_1',
    'eat_0', 'eat_1', 'eat_2',
    'sip_0', 'sip_1',
    'write_0', 'write_1',
    'groom_0', 'groom_1',
    'happy_0', 'happy_1',
    'shock_0', 'shock_1',
    'settle_0', 'settle_1', 'settle_2', 'settle_3',
  ];
  const HELD = [
    'held_0', 'held_1', 'held_2',
    'held_hug_0', 'held_hug_1',
    'held_freeze_0', 'held_freeze_1',
    'held_teary_0', 'held_teary_1',
    'held_doze_0', 'held_doze_1',
  ];
  const FOX = [...POSES, ...HELD].map((p) => `fox_${p}`);
  const PROPS = ['cat', 'butterfly', 'apple', 'bell', 'star', 'feather', 'ghost', 'sparkles'];
  const GHOST_EAT = ['ghost_eat_0', 'ghost_eat_1', 'ghost_eat_2', 'ghost_eat_3'];
  const TOYS = ['book_closed', 'book_open', 'camera', 'polaroid'];
  const SCARVES = ['plum', 'oat', 'red', 'blue'];
  const ROOM_FX = [
    'tree_star0', 'tree_star1', 'tree_lights_0', 'tree_lights_1', 'tree_lights_2',
    'glow_mush', 'glow_gh', 'glow_star',
    'gh_lit', 'curtain_open_mask',
    'cam_flash_0', 'cam_flash_1',
    'steam_0', 'steam_1', 'steam_2',
    'spore_0', 'spore_1',
    'needle_0', 'needle_1',
    'shadow_day', 'shadow_night',
  ];
  const FX_ICONS = [
    'fx_heart', 'fx_z', 'fx_exclaim', 'fx_exclaim_red', 'fx_question',
    'fx_dots', 'fx_tilde', 'fx_angry', 'fx_star', 'fx_star_gold',
    'fx_star_pale', 'fx_star_amber', 'fx_note', 'fx_sweat',
    'fx_loading_0', 'fx_loading_1', 'fx_loading_2', 'fx_loading_3',
    'fx_dust', 'fx_tear', 'fx_puff', 'fx_droplet',
    'fx_crumb_0', 'fx_crumb_1', 'fx_crumb_2',
    'fx_apple_0', 'fx_apple_1', 'fx_apple_2',
    'fx_spark_0', 'fx_spark_1', 'fx_spark_2',
    'fx_fur_0', 'fx_fur_1', 'fx_fur_2',
    'fx_petal_0', 'fx_petal_1', 'fx_petal_2',
    'fx_feather_0', 'fx_feather_1', 'fx_feather_2',
    'fx_needle_bit_0', 'fx_needle_bit_1', 'fx_needle_bit_2',
  ];
  const SKY_EXTRA = [
    'sky_sun', 'sky_moon', 'sky_stars0', 'sky_stars1', 'sky_bars', 'sky_frost', 'sky_mask', 'sky_meteor',
    'sky_snow_0', 'sky_snow_1',
    'sky_bird_day_0', 'sky_bird_day_1', 'sky_bird_dusk_0', 'sky_bird_dusk_1',
    'sky_cloud_big_night', 'sky_cloud_small_night',
    'sky_cloud_big_dawn', 'sky_cloud_small_dawn',
    'sky_cloud_big_day', 'sky_cloud_small_day',
    'sky_cloud_big_dusk', 'sky_cloud_small_dusk',
  ];
  const FOOD = [
    'cocoa_2', 'cocoa_1', 'cocoa_0',
    'plate_3', 'plate_2', 'plate_1', 'plate_0',
    'cookie_one',
    'cocoa_jug_0', 'cocoa_jug_1', 'cocoa_jug_2', 'cocoa_jug_3', 'cocoa_jug_4',
    'cocoa_stream_0', 'cocoa_stream_1',
  ];

  const names = [];
  for (const t of TIMES) {
    for (const on of ['on', 'off']) {
      for (const c of ['open', 'closed']) {
        for (const m of ['bright', 'dim']) names.push(`room_${t}_${on}_${c}_${m}`);
      }
    }
  }
  for (const f of FOX) names.push(f, `${f}_rim`);
  for (let b = 0; b < 4; b++) for (let k = 0; k < 3; k++) names.push(`gift_lid${b}_${k}`);
  for (const s of SCARVES) names.push(`stump_scarf_${s}`);
  for (let s = 0; s < 11; s++) names.push(`sky_bg${s}`, `sky_land${s}`);
  names.push(...PROPS, ...GHOST_EAT, ...SKY_EXTRA, ...ROOM_FX, ...FX_ICONS, ...FOOD, ...TOYS);

  const img = {};
  function load(name) {
    return new Promise((ok, bad) => {
      const im = new Image();
      im.onload = () => { img[name] = im; ok(); };
      im.onerror = () => bad(new Error(`有张图找不到了，${name}.png，重装一下试试`));
      im.src = `assets/${name}.png`;
    });
  }

  Nest.img = img;
  Nest.loadAll = () => Promise.all(names.map(load)).then(() => {
    for (const f of FOX) {
      img[f].rim = img[`${f}_rim`];
      img[f].fox = true;
    }
  });
})();

// 到处要用的小工具和计时
(() => {
  Nest.rnd = (a, b) => a + Math.random() * (b - a);
  Nest.clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  Nest.lerp = (a, b, p) => a + (b - a) * Nest.clamp(p, 0, 1);
  Nest.easeOut = (p) => { const x = Nest.clamp(p, 0, 1); return 1 - (1 - x) * (1 - x) * (1 - x); };
  Nest.easeIO = (p) => { const x = Nest.clamp(p, 0, 1); return x * x * (3 - 2 * x); };

  // 把一组本事加到别的东西上
  Nest.mixin = (Target, Source, skip = []) => {
    for (const k of Object.getOwnPropertyNames(Source.prototype)) {
      if (k !== 'constructor' && !skip.includes(k)) {
        Object.defineProperty(Target.prototype, k, Object.getOwnPropertyDescriptor(Source.prototype, k));
      }
    }
  };

  // 存在电脑上，下次打开还在
  Nest.store = (key) => ({
    load() { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } },
    save(v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch {} },
  });

  // 各个东西之间传话
  const listeners = {};
  Nest.on = (name, fn) => { (listeners[name] ||= []).push(fn); };
  Nest.emit = (name, ...a) => { for (const fn of listeners[name] || []) fn(...a); };

  // 随机挑一个，测试时可以固定
  Nest.force = {};
  Nest.roll = (p, key) => (key && key in Nest.force ? Nest.force[key] : Math.random() < p);
  Nest.forced = (key, fallback) => (key in Nest.force ? Nest.force[key] : fallback());
  Nest.pick = (opts, key) => {
    if (key && key in Nest.force) return Nest.force[key];
    let r = Math.random() * opts.reduce((s, o) => s + o[1], 0);
    for (const o of opts) {
      r -= o[1];
      if (r <= 0) return o[0];
    }
    return opts[opts.length - 1][0];
  };

  // 过一会儿再做
  const timers = [];
  Nest.after = (sec, fn, ...owners) => {
    const tasks = owners.map((c) => c.task);
    timers.push({ at: Nest.clock + sec, fn: () => { if (owners.every((c, k) => c.task === tasks[k])) fn(); } });
  };
  Nest.runTimers = () => {
    for (let i = timers.length - 1; i >= 0; i--) {
      if (Nest.clock >= timers[i].at) { const { fn } = timers[i]; timers.splice(i, 1); fn(); }
    }
  };
})();

// 出错和卡住的时候记下来
(() => {
  const KEY = 'hollow.log', MAX = 30, STUCK_SEC = 60, SAME_SEC = 60;
  const DOING = { idle: '发呆', hop: '蹦着走', jump: '跳过去', act: '在玩', fall: '往下掉' };
  const FINE = ['sleep', 'held'];

  const store = Nest.store(KEY);
  const raw = store.load();
  let list = Array.isArray(raw) ? raw : [];
  const save = () => store.save(list);

  const pad = (n) => String(n).padStart(2, '0');
  const stamp = (d = new Date()) => `${d.getMonth() + 1}月${d.getDate()}日 ${pad(d.getHours())}:${pad(d.getMinutes())}`;

  function add(kind, text, detail = '') {
    const last = list[0];
    if (last && last.kind === kind && last.text === text && Date.now() - last.at < SAME_SEC * 1000) {
      last.times = (last.times || 1) + 1;
    } else {
      const rec = { kind, text, at: Date.now(), time: stamp() };
      if (detail) rec.detail = detail;
      list.unshift(rec);
      list.length = Math.min(list.length, MAX);
    }
    save();
  }

  function error(e) {
    const where = String((e && e.stack) || '').split('\n').find((l) => /\.js:\d+/.test(l)) || '';
    const file = (where.match(/([\w.]+\.js):(\d+)/) || []).slice(1).join(' 第 ');
    add('出错啦', `小狐狸这里出了点问题，${file ? `在${file} 行，` : ''}${(e && e.message) || e}`);
  }
  window.addEventListener('error', (ev) => error(ev.error || ev.message));
  window.addEventListener('unhandledrejection', (ev) => error(ev.reason));

  function describe(c, sec) {
    const h = Math.floor(Nest.minutes() / 60), m = Math.floor(Nest.minutes() % 60);
    const bits = [
      `state=${c.state}`, `x=${Math.round(c.x)}`, `y=${Math.round(c.y)}`,
      `屋里${pad(h)}:${pad(m)}`, `冷=${Math.round(c.cold || 0)}`,
    ];
    if (c.state === 'idle') bits.push(`wait=${(c.wait ?? NaN).toFixed(1)}`);
    if (c.state === 'act') {
      const next = c.done ? String(c.done).replace(/\s+/g, ' ').slice(0, 80) : '';
      bits.push(`第${c.si + 1}/${c.steps ? c.steps.length : 0}步 ${c.pose} 接着=${next}`);
    }
    if (c.state === 'hop') bits.push(`去=${Math.round(c.tx)},${Math.round(c.ty)}`);
    return {
      text: `小狐狸${DOING[c.state] || c.state}了${Math.round(sec)}秒没动，可能卡住了`,
      detail: `［${bits.join(' ')}］`,
    };
  }

  let seen = null;
  function watch(dt) {
    const c = Nest.fox;
    if (!c) return;
    const mark = `${Math.round(c.x * 2)},${Math.round(c.y * 2)},${c.state},${c.pose},${c.si}`;
    if (FINE.includes(c.state) || !seen || seen.mark !== mark) { seen = { mark, t: 0, told: false }; return; }
    seen.t += dt;
    if (seen.t >= STUCK_SEC && !seen.told) {
      seen.told = true;
      const d = describe(c, seen.t);
      add('卡住啦', d.text, d.detail);
    }
  }

  const text = () => list.map((r) => `${r.time} ${r.kind}${r.times > 1 ? `，又出了 ${r.times - 1} 次` : ''}：${r.text}${r.detail || ''}`).join('\n');

  Nest.log = {
    add, error, watch, text,
    list: () => list,
    clear() { list = []; save(); },
  };
})();
