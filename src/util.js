// 随机缓动混入存档与定时器基础工具。
(() => {
  Nest.rnd = (a, b) => a + Math.random() * (b - a);
  Nest.clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  Nest.lerp = (a, b, p) => a + (b - a) * Nest.clamp(p, 0, 1);
  Nest.easeOut = (p) => { const x = Nest.clamp(p, 0, 1); return 1 - (1 - x) * (1 - x) * (1 - x); };
  Nest.easeIO = (p) => { const x = Nest.clamp(p, 0, 1); return x * x * (3 - 2 * x); };

  // 原型混入。
  Nest.mixin = (Target, Source, skip = []) => {
    for (const k of Object.getOwnPropertyNames(Source.prototype)) {
      if (k !== 'constructor' && !skip.includes(k)) {
        Object.defineProperty(Target.prototype, k, Object.getOwnPropertyDescriptor(Source.prototype, k));
      }
    }
  };

  // 本地存档。
  Nest.store = (key) => ({
    load() { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } },
    save(v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch {} },
  });

  // 事件总线。
  const listeners = {};
  Nest.on = (name, fn) => { (listeners[name] ||= []).push(fn); };
  Nest.emit = (name, ...a) => { for (const fn of listeners[name] || []) fn(...a); };

  // 随机抽取与测试固定项。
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

  // 延迟定时器。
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
