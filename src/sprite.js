// 像素精灵缩放与毛边着色缓存模块。
(() => {
  const rimCache = new Map();
  const scaledCache = new Map();
  const coreCache = new Map();
  const OUT_R = 90, OUT_G = 42, OUT_B = 18;
  const EYE_R = 28, EYE_G = 28, EYE_B = 40;

  // 毛边着色缓存。
  function tintRim(im, color) {
    const key = `${im.src}|${color}`;
    if (rimCache.has(key)) return rimCache.get(key);
    const cv = document.createElement('canvas');
    cv.width = im.width; cv.height = im.height;
    const c = cv.getContext('2d');
    c.drawImage(im, 0, 0);
    c.globalCompositeOperation = 'source-in';
    c.fillStyle = color;
    c.fillRect(0, 0, im.width, im.height);
    rimCache.set(key, cv);
    return cv;
  }

  // 解析贴图内芯与眼耳行列范围。
  function parseCore(im) {
    if (coreCache.has(im.src)) return coreCache.get(im.src);
    const w = im.width, h = im.height;
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const cx = cv.getContext('2d');
    cx.drawImage(im, 0, 0);
    const id = cx.getImageData(0, 0, w, h), d = id.data;
    const origA = new Uint8Array(w * h);
    const isOut = new Uint8Array(w * h);
    let maxOrigY = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x, k = i * 4;
        origA[i] = d[k + 3];
        if (d[k + 3] > 0) {
          if (y > maxOrigY) maxOrigY = y;
          if (d[k] === OUT_R && d[k + 1] === OUT_G && d[k + 2] === OUT_B) isOut[i] = 1;
        }
      }
    }
    const nonCore = (x, y) => x < 0 || y < 0 || x >= w || y >= h || origA[y * w + x] === 0 || isOut[y * w + x] === 1;
    const core = new Uint8ClampedArray(d);
    const eyeXs = new Set(), eyeYs = new Set();
    let bx0 = w, bx1 = -1, by0 = h, by1 = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x, k = i * 4;
        if (isOut[i] && (nonCore(x + 1, y) || nonCore(x - 1, y) || nonCore(x, y + 1) || nonCore(x, y - 1))) {
          core[k + 3] = 0;
          continue;
        }
        if (core[k + 3] === 0) continue;
        if (x < bx0) bx0 = x;
        if (x > bx1) bx1 = x;
        if (y < by0) by0 = y;
        if (y > by1) by1 = y;
        if (core[k] === EYE_R && core[k + 1] === EYE_G && core[k + 2] === EYE_B) {
          eyeXs.add(x);
          eyeYs.add(y);
        }
      }
    }
    for (const ex of [...eyeXs]) {
      if (ex > 0) {
        for (const ey of eyeYs) {
          const k = (ey * w + (ex - 1)) * 4;
          if (core[k + 3] > 0 && core[k] === 255 && core[k + 1] === 241 && core[k + 2] === 220) eyeXs.add(ex - 1);
        }
      }
    }
    const earYs = new Set();
    if (by0 <= by1) { earYs.add(by0); earYs.add(Math.min(h - 1, by0 + 1)); }
    const info = {
      w, h, core,
      origPad: maxOrigY >= 0 ? h - 1 - maxOrigY : 0,
      bx0: bx0 <= bx1 ? bx0 : 3,
      bx1: bx0 <= bx1 ? bx1 : w - 4,
      by0: by0 <= by1 ? by0 : 3,
      by1: by0 <= by1 ? by1 : h - 2,
      protX: eyeXs,
      protY: new Set([...earYs, ...eyeYs]),
    };
    coreCache.set(im.src, info);
    return info;
  }

  // 计算身体区域的行列采样表。
  function smartIndices(n, target, prot, priLo, priHi, bodyLo, bodyHi) {
    if (target === n) return Array.from({ length: n }, (_, i) => i);
    const pri = [], sec = [], rest = [];
    for (let i = 0; i < n; i++) {
      if (prot.has(i)) continue;
      if (i >= priLo && i <= priHi) pri.push(i);
      else if (i >= bodyLo && i <= bodyHi) sec.push(i);
      else rest.push(i);
    }
    const pool = pri.length ? pri : (sec.length ? sec : rest);
    if (!pool.length) return Array.from({ length: target }, (_, i) => Math.min(n - 1, Math.floor(((i + 0.5) * n) / target)));
    if (target > n) {
      const add = target - n;
      const counts = new Map();
      for (let k = 0; k < add; k++) {
        const idx = pool[Math.floor(((k + 0.5) * pool.length) / add)];
        counts.set(idx, (counts.get(idx) || 0) + 1);
      }
      const out = [];
      for (let i = 0; i < n; i++) {
        out.push(i);
        const c = counts.get(i) || 0;
        for (let m = 0; m < c; m++) out.push(i);
      }
      return out;
    }
    const rem = n - target;
    const drop = new Set();
    const pickFrom = (arr) => {
      const need = rem - drop.size;
      if (need <= 0 || !arr.length) return;
      if (arr.length <= need) { arr.forEach((v) => drop.add(v)); return; }
      for (let k = 0; k < need; k++) {
        let j = Math.floor(((k + 0.5) * arr.length) / need);
        while (drop.has(arr[j])) j = (j + 1) % arr.length;
        drop.add(arr[j]);
      }
    };
    pickFrom(pri);
    pickFrom(sec);
    pickFrom(rest);
    const out = [];
    for (let i = 0; i < n; i++) if (!drop.has(i)) out.push(i);
    return out;
  }

  // 缩放内芯并重描单像素外边与毛边遮罩。
  function scale(im, dw, dh) {
    const key = `${im.src}|${dw}|${dh}`;
    if (scaledCache.has(key)) return scaledCache.get(key);
    const info = parseCore(im);
    const { w, h, core, origPad, bx0, bx1, by0, by1, protX, protY } = info;
    const xmap = smartIndices(w, dw, protX, bx0 + 1, Math.max(bx0 + 1, bx1 - 2), bx0, bx1);
    const ymap = smartIndices(h, dh, protY, Math.max(by0 + 2, by1 - 5), Math.max(by0 + 2, by1 - 1), by0, by1);
    const bw = xmap.length + 2, bh = ymap.length + 2;
    const cv = document.createElement('canvas');
    cv.width = bw; cv.height = bh;
    const cx = cv.getContext('2d');
    const src = cx.createImageData(bw, bh), sd = src.data;
    for (let dy = 0; dy < ymap.length; dy++) {
      const sy = ymap[dy];
      for (let dx = 0; dx < xmap.length; dx++) {
        const sx = xmap[dx];
        const sk = (sy * w + sx) * 4;
        if (core[sk + 3] === 0) continue;
        const dk = ((dy + 1) * bw + (dx + 1)) * 4;
        sd[dk] = core[sk]; sd[dk + 1] = core[sk + 1]; sd[dk + 2] = core[sk + 2]; sd[dk + 3] = core[sk + 3];
      }
    }
    const out = cx.createImageData(bw, bh), od = out.data;
    od.set(sd);
    const solid = (x, y) => x >= 0 && y >= 0 && x < bw && y < bh && sd[(y * bw + x) * 4 + 3] > 0;
    let maxOutY = -1;
    for (let y = 0; y < bh; y++) {
      for (let x = 0; x < bw; x++) {
        const k = (y * bw + x) * 4;
        if (sd[k + 3] === 0 && (solid(x + 1, y) || solid(x - 1, y) || solid(x, y + 1) || solid(x, y - 1))) {
          od[k] = OUT_R; od[k + 1] = OUT_G; od[k + 2] = OUT_B; od[k + 3] = 255;
        }
        if (od[k + 3] > 0 && y > maxOutY) maxOutY = y;
      }
    }
    cx.putImageData(out, 0, 0);

    const rcv = document.createElement('canvas');
    rcv.width = bw; rcv.height = bh;
    const rcx = rcv.getContext('2d');
    const rimData = rcx.createImageData(bw, bh), rd = rimData.data;
    const isFur = (k) => (sd[k] === 240 && sd[k + 1] === 138 && sd[k + 2] === 58)
      || (sd[k] === 200 && sd[k + 1] === 104 && sd[k + 2] === 36);
    for (let y = 1; y < bh - 1; y++) {
      for (let x = 1; x < bw - 1; x++) {
        const k = (y * bw + x) * 4;
        if (!sd[k + 3] || !isFur(k)) continue;
        if (!solid(x, y - 1) || (!solid(x - 1, y) && !solid(x - 1, y - 1))) {
          rd[k] = 255; rd[k + 1] = 255; rd[k + 2] = 255; rd[k + 3] = 255;
        }
      }
    }
    rcx.putImageData(rimData, 0, 0);
    rcv.src = `${key}|rim`;
    cv.scaledRim = rcv;
    cv.fox = im.fox;
    cv.footY = maxOutY >= 0 ? maxOutY + 1 + origPad : bh - 1;
    scaledCache.set(key, cv);
    return cv;
  }

  Nest.sprite = { tintRim, scale };
})();
