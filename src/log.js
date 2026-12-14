// 异常与卡住日志记录模块。
(() => {
  const KEY = 'hollow.log', MAX = 30, STUCK_SEC = 60, SAME_SEC = 60;
  const DOING = { idle: '发呆', hop: '蹦着走', jump: '跳过去', act: '做动作', fall: '往下掉' };
  const FINE = ['sleep', 'held'];

  const store = Nest.store(KEY);
  const raw = store.load();
  let list = Array.isArray(raw) ? raw : [];
  const save = () => store.save(list);

  const pad = (n) => String(n).padStart(2, '0');
  const stamp = (d = new Date()) => `${d.getMonth() + 1}月${d.getDate()}日 ${pad(d.getHours())}:${pad(d.getMinutes())}`;

  function add(kind, text) {
    const last = list[0];
    if (last && last.kind === kind && last.text === text && Date.now() - last.at < SAME_SEC * 1000) {
      last.times = (last.times || 1) + 1;
    } else {
      list.unshift({ kind, text, at: Date.now(), time: stamp() });
      list.length = Math.min(list.length, MAX);
    }
    save();
  }

  function error(e) {
    const where = String((e && e.stack) || '').split('\n').find((l) => /\.js:\d+/.test(l)) || '';
    const file = (where.match(/([\w.]+\.js):(\d+)/) || []).slice(1).join(' 第 ');
    add('报错', `程序出错了${file ? `（${file} 行）` : ''}［${(e && e.message) || e}］`);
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
    return `小狐狸在${DOING[c.state] || c.state}，${Math.round(sec)} 秒没挪地方［${bits.join(' ')}］`;
  }

  let seen = null;
  function watch(dt) {
    const c = Nest.fox;
    if (!c) return;
    const mark = `${Math.round(c.x * 2)},${Math.round(c.y * 2)},${c.state},${c.pose},${c.si}`;
    if (FINE.includes(c.state) || !seen || seen.mark !== mark) { seen = { mark, t: 0, told: false }; return; }
    seen.t += dt;
    if (seen.t >= STUCK_SEC && !seen.told) { seen.told = true; add('卡住', describe(c, seen.t)); }
  }

  const text = () => list.map((r) => `${r.time} ${r.kind}${r.times > 1 ? `（又出了 ${r.times - 1} 次）` : ''}：${r.text}`).join('\n');

  Nest.log = {
    add, error, watch, text,
    list: () => list,
    clear() { list = []; save(); },
  };
})();
