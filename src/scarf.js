// 围巾换色缓存与每日搭配存档模块。
(() => {
  const ORDER = ['plum', 'oat', 'red', 'blue'];
  const POS = { x: 16, y: 77 };
  const STYLES = {
    plum: { name: '梅子紫', fox: [[166, 82, 104], [110, 46, 66]] },
    oat:  { name: '暖燕麦', fox: [[222, 196, 154], [184, 74, 64]] },
    red:  { name: '圣诞红', fox: [[190, 68, 62], [130, 40, 38]] },
    blue: { name: '雾蓝灰', fox: [[110, 142, 173], [74, 102, 132]] },
  };
  const BASE_MAIN = [61, 111, 181];
  const BASE_SHADE = [44, 82, 138];

  const store = Nest.store('hollow.scarf');
  const todaySeed = () => {
    const d = new Date();
    return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  };
  const hash01 = (seed, salt) => {
    const s = Math.sin(seed * 12.9898 + salt * 78.233) * 43758.5453;
    return s - Math.floor(s);
  };
  function dailyPair(seed) {
    const foxKey = ORDER[Math.floor(hash01(seed, 1) * ORDER.length)];
    const rest = ORDER.filter((k) => k !== foxKey);
    const stumpKey = rest[Math.floor(hash01(seed, 2) * rest.length)];
    return { fox: foxKey, stump: stumpKey };
  }

  const saved = store.load();
  const today = todaySeed();
  const init = (saved && saved.day === today && STYLES[saved.fox] && STYLES[saved.stump])
    ? { fox: saved.fox, stump: saved.stump, day: today }
    : { ...dailyPair(today), day: today };

  const scarf = {
    ORDER, POS, STYLES,
    fox: init.fox,
    stump: init.stump,
    day: init.day,
    hop: 0,
  };
  const save = () => store.save({ fox: scarf.fox, stump: scarf.stump, day: scarf.day });
  save();

  // 狐狸贴图围巾像素换色缓存。
  const cache = new Map();
  function recolor(im, key = scarf.fox) {
    if (!key || !STYLES[key]) return im;
    const ck = `${im.src}|${key}`;
    if (cache.has(ck)) return cache.get(ck);
    const cv = document.createElement('canvas');
    cv.width = im.width; cv.height = im.height;
    const ctx = cv.getContext('2d');
    ctx.drawImage(im, 0, 0);
    const id = ctx.getImageData(0, 0, im.width, im.height);
    const d = id.data;
    const [mCol, sCol] = STYLES[key].fox;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      if (d[i] === BASE_MAIN[0] && d[i + 1] === BASE_MAIN[1] && d[i + 2] === BASE_MAIN[2]) {
        d[i] = mCol[0]; d[i + 1] = mCol[1]; d[i + 2] = mCol[2];
      } else if (d[i] === BASE_SHADE[0] && d[i + 1] === BASE_SHADE[1] && d[i + 2] === BASE_SHADE[2]) {
        d[i] = sCol[0]; d[i + 1] = sCol[1]; d[i + 2] = sCol[2];
      }
    }
    ctx.putImageData(id, 0, 0);
    cv.rim = im.rim;
    cv.fox = im.fox;
    cv.src = `${im.src}#${key}`;
    cache.set(ck, cv);
    return cv;
  }

  // 交换狐狸与树洞里的围巾。
  function swap() {
    const prev = scarf.fox;
    scarf.fox = scarf.stump;
    scarf.stump = prev;
    scarf.hop = 0.16;
    save();
    Nest.emit('scarfSwapped', scarf.fox, scarf.stump);
  }

  // 点击树洞围巾切换备用款。
  function cycleStump() {
    const rest = ORDER.filter((k) => k !== scarf.fox);
    const idx = rest.indexOf(scarf.stump);
    scarf.stump = rest[(idx + 1) % rest.length];
    scarf.hop = 0.16;
    save();
    Nest.emit('stumpScarfChanged', scarf.stump);
  }

  function update(dt) {
    if (scarf.hop > 0) scarf.hop = Math.max(0, scarf.hop - dt);
  }

  scarf.recolor = recolor;
  scarf.swap = swap;
  scarf.cycleStump = cycleStump;
  scarf.update = update;
  Nest.scarf = scarf;
})();
