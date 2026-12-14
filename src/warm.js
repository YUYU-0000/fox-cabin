// 冷暖感知与蘑菇烤暖状态存档模块。
(() => {
  const { clamp } = Nest;
  const store = Nest.store('hollow.form');
  const SPOT = Nest.room.SPOT;

  class Warm {
    init() {
      const s = store.load() || {};
      this.shivering = !!s.shivering;
      this.cold = s.cold != null && Number.isFinite(+s.cold) ? +s.cold : 28;
      this.saveT = 0;
    }

    tick(dt) { this.updateCold(dt); }

    pose(name) {
      if (!this.shivering) return name;
      return { sit_0: 'cold_0', sit_1: 'cold_1' }[name] || name;
    }

    saveWarm() { store.save({ shivering: this.shivering, cold: Math.round(this.cold) }); }

    thinkWarm() {
      if (this.shivering && this.cold < 25) { this.shakeWarm(() => this.idle(0.3)); return true; }
      if (!this.shivering && this.cold > 70 && Nest.roll(0.45, 'cold')) { this.getChilly(() => this.warmMush()); return true; }
      return false;
    }

    getChilly(then) {
      this.play([
        { img: 'cold_0', d: 0.45, fn: () => { this.shivering = true; this.saveWarm(); } },
        { img: 'cold_1', d: 0.38, wig: 0.7, fn: () => Nest.fx.puff(this.x + 5 * this.face, this.y - 8, this.face) },
        { img: 'cold_0', d: 0.42 },
        { img: 'cold_1', d: 0.42, wig: 0.7, fn: () => Nest.fx.puff(this.x + 5 * this.face, this.y - 8, this.face) },
        { img: 'cold_0', d: 0.35 },
      ], then);
    }

    shakeWarm(then) {
      this.play([
        { img: 'cold_2', d: 0.48, wig: 0.9, fn: () => Nest.fx.fur(this.x, this.y - 8, 3) },
        { img: 'happy_0', d: 0.55, sq: 1.6, fn: () => { this.shivering = false; this.cold = Math.max(0, this.cold - 20); this.saveWarm(); } },
        { img: 'sit_0', d: 0.22 },
      ], then);
    }

    updateCold(dt) {
      const nearMush = Nest.room.mushBright && Math.abs(this.x - SPOT.mush.x) < 16 && this.y >= 74 && !['held', 'fall'].includes(this.state);
      const inBed = this.asleep() && Math.hypot(this.x - SPOT.bed.x, this.y - SPOT.bed.y) < 10;
      let rate = (Nest.room.night() ? 0.42 : 0.16) + (Nest.room.mushBright ? 0 : 0.28);
      if (this.watching) rate += 1.0;
      if (nearMush) rate = -8.5;
      else if (inBed) rate = -0.5;
      this.cold = clamp(this.cold + rate * dt, 0, 100);
      this.saveT += dt;
      if (this.saveT > 30) { this.saveT = 0; this.saveWarm(); }
    }
  }

  Nest.Fox.part(Warm);
})();
