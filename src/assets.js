// 纯 PNG 贴图资源加载器。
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
    'tree_star0', 'tree_star1', 'gh_lit', 'curtain_open_mask',
    'cam_flash_0', 'cam_flash_1',
    'steam_0', 'steam_1', 'steam_2',
    'spore_0', 'spore_1',
    'needle_0', 'needle_1',
  ];
  const FX_ICONS = [
    'fx_heart', 'fx_z', 'fx_exclaim', 'fx_exclaim_red', 'fx_question',
    'fx_dots', 'fx_tilde', 'fx_angry', 'fx_star', 'fx_star_gold',
    'fx_star_pale', 'fx_star_amber', 'fx_note', 'fx_sweat',
    'fx_loading_0', 'fx_loading_1', 'fx_loading_2', 'fx_loading_3',
  ];
  const SKY_EXTRA = [
    'sky_sun', 'sky_moon', 'sky_stars0', 'sky_stars1', 'sky_bars', 'sky_frost', 'sky_mask', 'sky_meteor',
    'sky_bird_day_0', 'sky_bird_day_1', 'sky_bird_dusk_0', 'sky_bird_dusk_1',
    'sky_cloud_big_night', 'sky_cloud_small_night',
    'sky_cloud_big_dawn', 'sky_cloud_small_dawn',
    'sky_cloud_big_day', 'sky_cloud_small_day',
    'sky_cloud_big_dusk', 'sky_cloud_small_dusk',
  ];
  const FOOD = [
    'cocoa_2', 'cocoa_1', 'cocoa_0',
    'plate_3', 'plate_2', 'plate_1', 'plate_0',
    'cookie_one', 'cocoa_jug_shell', 'cocoa_jug_fill',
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
      im.onerror = () => bad(new Error(`缺图 ${name}.png`));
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
