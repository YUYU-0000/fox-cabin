// 狐狸体态步态与绘制模块。
(() => {
  const { rnd, clamp } = Nest;
  const X_MIN = 12, X_MAX = 108, Y_BACK = 70, Y_FRONT = 84;
  const GRAV = 255;

  // 蹦跳步态表。
  const HOP = [
    [1.16, 0.84, 0.0],
    [0.92, 1.11, 2.5],
    [1.00, 1.00, 5.0],
    [0.94, 1.07, 3.0],
    [1.20, 0.80, 0.0],
    [1.05, 0.95, 0.0],
  ];
  const GAIT = {
    hop:  { seq: [0, 0, 1, 2, 3, 4, 5, 5, 5, 5],       step: 0.10, speed: 20, lift: 0.85 },
    dozy: { seq: [0, 0, 1, 2, 3, 4, 5, 5, 5, 5, 5, 5], step: 0.11, speed: 15, lift: 0.65 },
  };

  // 五种拎起反应表。
  const HELD_POOL = [['normal', 3], ['hug', 2], ['freeze', 1.6], ['teary', 1.4], ['doze', 1.6]];
  const HELD_CFG = {
    normal: { poses: ['held_0', 'held_1'],        period: 0.36, shyAt: 1.5, wigF: 10.0, wigA: 0.4 },
    hug:    { poses: ['held_hug_0', 'held_hug_1'], period: 0.50, wigF: 18.0, wigA: 0.6, glyph: 'exclaim', fx: 'sweat' },
    freeze: { poses: ['held_freeze_0', 'held_freeze_1'], period: 0.90, wigF: 34.0, wigA: 0.3, glyph: 'dots' },
    teary:  { poses: ['held_teary_0', 'held_teary_1'], period: 0.60, wigF: 3.2, wigA: 0.5, fx: 'tear' },
    doze:   { poses: ['held_doze_0', 'held_doze_1'], period: 1.10, wigF: 2.2, wigA: 0.4, glyph: 'z' },
  };

  const HOOKS = ['init', 'tick', 'stop', 'lifted', 'pose', 'gait'];
  const parts = [];

  class Fox {
    constructor() {
      this.holdY1 = 68;
      this.x = 62; this.y = this.floor = 80;
      this.face = 1;
      this.vx = this.vy = 0;
      this.sq = this.sqv = 0;
      this.wig = 0;
      this.lift = 0;
      this.pose = 'sit_0';
      this.ang = 0; this.angV = 0;
      this.lagY = 0; this.lagVy = 0;
      this.pinX = 0; this.pinY = 0;
      this.pinVx = 0; this.pinVy = 0;
      this.heldLast = null;
      this.heldFxT = 0;
      this.dizzyT = 0;
      this.spinRef = null;
      this.spinDir = null;
      this.spinAng = 0;
      this.spinDist = 0;
      this.spinIdle = 0;
      this.rimK = 0;
      this.rimColor = null;
      this.task = 0;
      this.jump = null;
      this.cool = {};
      this.bursts = {};
      this.hook('init');
      this.idle(rnd(0.6, 1.4));
    }

    static part(Source) {
      const hooks = {};
      for (const k of HOOKS) if (Source.prototype[k]) hooks[k] = Source.prototype[k];
      Nest.mixin(Fox, Source, HOOKS);
      parts.push(hooks);
    }

    hook(name, ...a) { for (const p of parts) if (p[name]) p[name].apply(this, a); }

    // 基础状态。
    setState(s) { this.state = s; this.t = 0; this.wig = 0; }
    guard(fn) { const task = this.task; return (...a) => { if (this.task === task) fn(...a); }; }
    asleep() { return this.state === 'sleep'; }
    onHighSpot() { return this.y < Y_BACK - 2; }
    onWinSill() { return !['held', 'fall', 'jump'].includes(this.state) && this.y <= Nest.room.BOUNDS.winSill.top + 1; }
    inHollow() {
      const b = Nest.room.SPOT.bed;
      return !['held', 'fall', 'jump'].includes(this.state) && Math.hypot(this.x - b.x, this.y - b.y) < 11;
    }

    layerY() {
      if (this.state === 'held') return 1000;
      if (this.state === 'fall') return 998;
      if (this.state === 'jump' && this.jump) {
        const j = this.jump;
        const k = this.t < j.crouch ? 0 : Math.min(1, (this.t - j.crouch) / j.dur);
        return j.fy0 + (j.ty - j.fy0) * k;
      }
      return this.y;
    }

    idle(wait) {
      this.setState('idle');
      this.hook('stop');
      this.lift = 0;
      this.pose = 'sit_0';
      this.wait = wait ?? this.idleDelay();
      this.blinkAt = rnd(1.5, 3.8);
    }

    interrupt() {
      this.task++;
      this.then = null;
      this.done = null;
      this.jump = null;
      this.hook('stop');
    }

    look(pose) {
      for (const p of parts) if (p.pose) pose = p.pose.call(this, pose);
      return pose;
    }

    spriteKey() {
      if (this.state === 'act') return this.look(this.pose || 'sit_0');
      if (this.state === 'sleep') return Math.floor(this.t * 0.9) % 2 === 0 ? 'sleep_0' : 'sleep_1';
      if (this.state === 'hop') {
        const hf = this.hopFrame();
        if (hf === 1) return 'walk_1';
        if (hf === 2) return 'walk_2';
        if (hf === 3) return 'walk_3';
        return this.look('sit_0');
      }
      if (this.state === 'jump') return this.pose || 'walk_1';
      if (this.state === 'fall') return 'walk_2';
      if (this.state === 'idle' && this.blinking > 0) return this.look('sit_1');
      return this.look('sit_0');
    }

    // 睡眠优先的随机注意与连点分组判定。
    notice(key, chance, hitCool = null, missCool = null) {
      if (this.sleepBusy()) return false;
      const now = Nest.clock;
      if (now < (this.cool[key] || 0)) return false;
      if (!Nest.roll(chance, key)) {
        if (missCool) this.cool[key] = now + rnd(missCool[0], missCool[1]);
        return false;
      }
      if (hitCool) this.cool[key] = now + rnd(hitCool[0], hitCool[1]);
      return true;
    }

    inBurst(key, span) {
      const now = Nest.clock;
      const active = now < (this.bursts[key] || 0);
      this.bursts[key] = now + span;
      return active;
    }

    // 离开高处或树洞回到地板。
    ensureFloor(then) {
      if (!this.onHighSpot()) return then();
      if (this.y < 52) {
        this.jumpTo(23, 61, { dur: 0.44, h: 7.5 }, this.guard(() => {
          this.jumpTo(41, 74, { dur: 0.44, h: 7.5 }, this.guard(then));
        }));
      } else {
        this.jumpTo(41, 74, { dur: 0.44, h: 7.5 }, this.guard(then));
      }
    }

    exitHollow(then) {
      if (!this.inHollow()) return then();
      const entry = Nest.room.SPOT.stumpEntry;
      this.jumpTo(entry.x, entry.y, { dur: 0.42, h: 7.5 }, this.guard(then));
    }

    // 蹦跳移动。
    goTo(tx, ty, then = null, gait = null, allowStump = false) {
      const go = () => {
        this.setState('hop');
        this.tx = clamp(tx, X_MIN, X_MAX);
        const minY = !allowStump && this.tx < Nest.room.BOUNDS.stumpX ? 81 : Y_BACK;
        this.ty = clamp(ty, minY, Y_FRONT);
        this.then = then;
        this.gait = GAIT[gait || this.pickGait()];
        if (Math.abs(this.tx - this.x) > 0.5) this.face = this.tx > this.x ? 1 : -1;
      };
      if (this.onHighSpot()) return this.ensureFloor(go);
      if (!allowStump && this.inHollow()) return this.exitHollow(go);
      go();
    }

    pickGait() {
      for (const p of parts) { const g = p.gait && p.gait.call(this); if (g) return g; }
      return 'hop';
    }

    hopFrame() { return this.gait.seq[Math.floor(this.t / this.gait.step) % this.gait.seq.length]; }
    hopLift() { return HOP[this.hopFrame()][2] * this.gait.lift; }

    updateHop(dt) {
      this.t += dt;
      const dx = this.tx - this.x, dy = this.ty - this.y, d = Math.hypot(dx, dy);
      if (d > 0.5 && this.hopLift() > 0) {
        const step = Math.min(d, this.gait.speed * dt);
        this.x += (dx / d) * step;
        this.y += (dy / d) * step;
        this.floor = this.y;
      }
      if (d > 0.5 || Math.floor(this.t / this.gait.step) % this.gait.seq.length !== 0) return;
      this.x = this.tx; this.y = this.floor = this.ty;
      this.lift = 0;
      const then = this.then;
      this.then = null;
      if (then) then(); else this.idle();
    }

    // 抛物线跳跃与小垫步。
    jumpTo(tx, ty, opts = {}, then = null) {
      const { dur = 0.44, h = 8.5, pose = 'walk_1', crouch = 0.08, keepFace = false } = opts;
      this.setState('jump');
      this.lift = 0;
      this.sqv += h >= 6 ? 2.2 : 1.5;
      if (!keepFace && Math.abs(tx - this.x) > 0.5) this.face = tx > this.x ? 1 : -1;
      this.jump = { fx0: this.x, fy0: this.y, tx, ty, dur, h, pose, crouch, jumped: false };
      this.then = then;
    }

    miniHop(tx, ty, then = null, opts = {}) {
      this.jumpTo(tx, ty, { dur: 0.22, h: 2.6, crouch: 0.06, keepFace: true, ...opts }, then);
    }

    updateJump(dt) {
      const j = this.jump;
      if (!j) { this.idle(0.2); return; }
      this.t += dt;
      if (this.t < j.crouch) {
        this.pose = 'walk_0';
        this.lift = 0;
        return;
      }
      if (!j.jumped) {
        j.jumped = true;
        this.sqv -= j.h >= 6 ? 4.0 : 2.0;
      }
      const k = Math.min(1, (this.t - j.crouch) / j.dur);
      this.x = j.fx0 + (j.tx - j.fx0) * k;
      this.y = j.fy0 + (j.ty - j.fy0) * k - Math.sin(k * Math.PI) * j.h;
      this.floor = k < 0.55 ? j.fy0 : j.ty;
      this.lift = Math.max(0, this.floor - this.y);
      this.pose = k < 0.55 ? j.pose : 'walk_2';
      if (k >= 1) {
        this.x = j.tx; this.y = this.floor = j.ty;
        this.lift = 0;
        this.sqv += j.h >= 6 ? 5.2 : 2.2;
        Nest.fx.dust(this.x, this.floor, j.h >= 6 ? 4 : 2);
        this.jump = null;
        const then = this.then;
        this.then = null;
        if (then) then(); else this.idle(0.3);
      }
    }

    // 动作剧本播放。
    play(steps, done) {
      this.setState('act');
      this.steps = steps; this.si = -1; this.done = done;
      this.next();
    }

    next() {
      this.si++;
      if (this.si >= this.steps.length) {
        const done = this.done;
        this.done = null;
        if (done) done();
        if (this.state === 'act' && !this.steps[this.si]) this.idle();
        return;
      }
      const s = this.steps[this.si];
      this.st = 0;
      if (s.fn) s.fn();
      if (this.state !== 'act' || this.steps[this.si] !== s) return;
      if (s.img) this.pose = s.img;
      if (s.sq) this.sqv += s.sq;
    }

    updateAct(dt) {
      const s = this.steps && this.steps[this.si];
      if (!s) { this.idle(); return; }
      this.st += dt;
      if (s.vx) this.x = clamp(this.x + s.vx * dt, X_MIN, X_MAX);
      if (s.dy) this.lift = Math.max(0, s.dy(this.st));
      else if (this.lift > 0) this.lift = Math.max(0, this.lift - dt * 65);
      this.wig = s.wig ? Math.round(Math.sin(this.st * 30)) * s.wig : 0;
      if (this.st >= s.d) this.next();
    }

    still(base, sec, blink = 'sit_1') {
      const steps = [];
      let left = sec;
      while (left > 0) {
        const a = Math.min(left, rnd(1.4, 3.2));
        steps.push({ img: base, d: a }, { img: blink, d: 0.14 });
        left -= a + 0.14;
      }
      return steps;
    }

    // 情绪符号跟随锚点。
    heldPos() {
      const rad = (this.ang * Math.PI) / 180;
      return {
        x: this.x + Math.sin(rad) * 4.5 + this.wig,
        y: this.y + (1 - Math.cos(rad)) * 1.5,
      };
    }

    bodyAnchor() {
      if (this.state === 'held') return this.heldPos();
      const dy = this.state === 'hop' || this.state === 'act' ? -this.liftNow() : 0;
      return { x: this.x + this.wig, y: this.y + dy - 10 };
    }

    head() {
      if (this.state === 'held') {
        const p = this.heldPos();
        return { x: p.x + this.face * 2, y: p.y - 6 };
      }
      if (this.state === 'sleep') return { x: this.x + this.wig + this.face * 3, y: this.y - 12 };
      const dy = this.state === 'hop' || this.state === 'act' ? -this.liftNow() : 0;
      return { x: this.x + this.wig + this.face * 2, y: this.y + dy - 16 };
    }

    dizzyAnchor() {
      if (this.state === 'held') {
        const p = this.heldPos();
        return { x: p.x, y: p.y - 5 };
      }
      const dy = this.state === 'hop' || this.state === 'act' ? -this.liftNow() : 0;
      return { x: this.x + this.wig, y: this.y + dy - 15 };
    }

    emote(kind, ox = 0, oy = 0) {
      if (Nest.fx[kind]) Nest.fx[kind](() => this.head(), ox, oy);
    }

    emoteSweat(ox = -5 * this.face, oy = -2) {
      Nest.fx.sweat(() => this.bodyAnchor(), ox, oy);
    }

    emoteTear(ox = 3 * this.face, oy = 3) {
      Nest.fx.tear(() => this.bodyAnchor(), ox, oy);
    }

    makeDizzy(sec = 2.6) {
      this.dizzyT = Math.max(this.dizzyT, sec);
      Nest.fx.dizzy(() => this.dizzyAnchor(), this.dizzyT);
    }

    showGroggyLoad(sec = 2.8) {
      if (this.dizzyT > 0.15) return;
      Nest.fx.loading(() => this.head(), sec);
    }

    // 惯性拎起与单摆物理。
    pickUp() {
      const sleepyLift = this.sleeping() || this.goingToBed
        || (this.woozy && this.woozy()) || (this.dozy && this.dozy());
      this.task++;
      this.lift = 0;
      this.jump = null;
      this.hook('lifted');
      this.setState('held');
      this.then = null; this.done = null;
      this.hook('stop');

      const hx = Nest.hand.x, hy = Nest.hand.y;
      this.pinX = hx; this.pinY = hy;
      this.pinVx = 0; this.pinVy = 0;
      this.ang = 0; this.angV = 0;
      this.lagY = 3.2; this.lagVy = 1.5;
      this.sq = -0.18; this.sqv = 0;
      this.x = hx;
      this.y = hy - 1 + this.lagY;
      this.heldLast = { x: hx, y: hy };
      this.spinRef = { x: hx, y: hy };
      this.spinDir = null;
      this.spinAng = 0;
      this.spinDist = 0;
      this.spinIdle = 0;
      this.heldFxT = 0.25;
      this.heldKind = Nest.forced('heldKind', () => (sleepyLift ? 'doze' : Nest.pick(HELD_POOL)));
      Nest.fx.clear('groggy');
      if (this.dizzyT > 0.2) {
        Nest.fx.dizzy(() => this.dizzyAnchor(), this.dizzyT);
      } else {
        this.dizzyT = 0;
        Nest.fx.clear('dizzy');
        const cfg = HELD_CFG[this.heldKind];
        if (cfg.glyph && this.heldKind !== 'doze') this.emote(cfg.glyph);
      }
    }

    // 识别拎起转圈并触发眩晕。
    updateSpin(dt, hx, hy) {
      if (!this.spinRef) { this.spinRef = { x: hx, y: hy }; return; }
      const dx = hx - this.spinRef.x, dy = hy - this.spinRef.y;
      const step = Math.hypot(dx, dy);
      if (step >= 2.8) {
        this.spinIdle = 0;
        const ux = dx / step, uy = dy / step;
        if (this.spinDir) {
          const dot = clamp(this.spinDir.x * ux + this.spinDir.y * uy, -1, 1);
          const cross = this.spinDir.x * uy - this.spinDir.y * ux;
          const da = Math.atan2(cross, dot);
          if (Math.abs(da) < 2.5) {
            const same = this.spinAng === 0 || Math.sign(da) === Math.sign(this.spinAng);
            this.spinAng += same ? da : da * 0.75;
            this.spinDist += step;
          }
        }
        this.spinDir = { x: ux, y: uy };
        this.spinRef = { x: hx, y: hy };
      } else {
        this.spinIdle += dt;
      }

      if (this.spinIdle > 0.25) {
        this.spinAng *= Math.exp(-dt * 4.5);
        this.spinDist *= Math.exp(-dt * 3.0);
        if (this.spinIdle > 0.45) this.spinDir = null;
      } else {
        this.spinAng *= Math.exp(-dt * 0.28);
      }

      if (Math.abs(this.spinAng) >= 4.7 && this.spinDist >= 28) {
        this.spinAng = Math.sign(this.spinAng) * 1.2;
        this.spinDist = 0;
        this.makeDizzy(2.8);
        if (this.onJolt) this.onJolt();
      }
    }

    updateHeld(dt) {
      if (!Nest.hand.holding || Nest.hand.holding !== this) {
        this.throwAt(this.x, this.y, 0, 0);
        return;
      }
      this.t += dt;
      const hx = Nest.hand.x, hy = Nest.hand.y;
      const safeDt = Math.max(dt, 0.016);
      const nvx = (hx - this.pinX) / safeDt;
      const nvy = (hy - this.pinY) / safeDt;
      const cax = clamp((nvx - this.pinVx) / safeDt, -650, 650);
      const cay = clamp((nvy - this.pinVy) / safeDt, -650, 650);
      this.pinX = hx; this.pinY = hy;
      this.pinVx = nvx; this.pinVy = nvy;

      this.lagVy += (-135 * this.lagY - 8.2 * this.lagVy - cay * 0.016) * dt;
      this.lagY = clamp(this.lagY + this.lagVy * dt, -2.2, 3.8);

      this.angV += (-105 * this.ang - 4.8 * this.angV - cax * 0.13) * dt;
      this.ang = clamp(this.ang + this.angV * dt, -16, 16);

      const rebound = -0.18 * Math.exp(-this.t * 5.0) * Math.cos(this.t * 14.5);
      const breath = this.heldKind === 'doze' && this.dizzyT <= 0 ? Math.sin(this.t * 2.2) * 0.04 : 0;
      this.sq = clamp(rebound - this.lagY * 0.032 + breath, -0.22, 0.20);
      this.x = hx;
      this.y = hy - 1 + this.lagY;

      const cfg = HELD_CFG[this.heldKind] || HELD_CFG.normal;
      this.wig = this.dizzyT > 0 ? Math.sin(this.t * 9.0) * 0.7 : Math.sin(this.t * cfg.wigF) * cfg.wigA;

      if (this.heldLast) {
        const d = Math.hypot(hx - this.heldLast.x, hy - this.heldLast.y);
        this.heldLast.x = hx; this.heldLast.y = hy;
        if (d > 0.2 && this.onDragged) this.onDragged(d);
      }
      this.updateSpin(dt, hx, hy);

      if (this.dizzyT > 0) return;

      this.heldFxT -= dt;
      if (this.heldFxT <= 0) {
        if (cfg.fx === 'sweat') {
          this.emoteSweat(-5 * this.face, -2);
          this.heldFxT = rnd(0.95, 1.45);
        } else if (cfg.fx === 'tear') {
          this.emoteTear(3 * this.face, 3);
          this.heldFxT = rnd(0.70, 1.05);
        } else if (this.heldKind === 'doze') {
          this.emote('z', this.face, 0);
          this.heldFxT = rnd(1.5, 2.2);
        } else {
          this.heldFxT = 9;
        }
      }
    }

    throwAt(x, yTop, vx, vy) {
      const rad = (this.ang * Math.PI) / 180;
      this.setState('fall');
      this.x = clamp(x + Math.sin(rad) * 5, X_MIN, X_MAX);
      this.y = yTop + 11.5;
      const minY = this.x < Nest.room.BOUNDS.stumpX + 3 ? 82 : 76;
      this.floor = clamp(Math.max(this.floor < Y_BACK ? 80 : this.floor, Math.round(this.y)), minY, Y_FRONT);
      this.vx = clamp(vx * 0.55 + this.angV * 0.16, -125, 125);
      this.vy = clamp(vy * 0.45 + this.lagVy * 0.5, -125, 125);
      this.ang = this.angV = 0;
      this.lagY = this.lagVy = 0;
      this.sq = this.sqv = 0;
      this.hardest = 0;
      if (Math.abs(this.vx) > 6) this.face = Math.sign(this.vx);
    }

    landFloor() {
      const ax = this.state === 'held' ? this.heldPos().x : this.x;
      const minY = ax < Nest.room.BOUNDS.stumpX + 3 ? 82 : 76;
      const prev = this.floor < Y_BACK ? 80 : this.floor;
      const base = this.state === 'held' ? Math.max(prev, Math.round(this.y + 12.5)) : prev;
      return clamp(base, minY, Y_FRONT);
    }

    updateFall(dt) {
      this.vy += GRAV * dt;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.vx *= Math.pow(0.78, dt);
      if (this.x < X_MIN || this.x > X_MAX) {
        this.x = clamp(this.x, X_MIN, X_MAX);
        this.sqv += Math.min(3.5, Math.abs(this.vx) / 120);
        this.vx = -this.vx * 0.58;
        if (this.onJolt) this.onJolt();
      }
      if (this.y - 14 < 2 && this.vy < 0) {
        this.y = 16;
        this.sqv += Math.min(3.5, -this.vy / 120);
        this.vy = -this.vy * 0.48;
        if (this.onJolt) this.onJolt();
      }
      const landY = this.landFloor();
      if (this.vy < 0 || this.y < landY) return;
      this.floor = landY;
      this.y = landY;
      this.hardest = Math.max(this.hardest, this.vy);
      if (this.vy > 48) {
        this.sqv += Math.min(7.5, this.vy / 28);
        Nest.fx.dust(this.x, this.y, Math.min(6, Math.round(this.vy / 34)));
        this.vy = -this.vy * 0.45;
        this.vx *= 0.78;
        return;
      }
      this.vx = this.vy = 0;
      if (this.dizzyT > 0.15) {
        if (this.consumeWakeLand) this.consumeWakeLand(true);
        const d = clamp(this.dizzyT, 1.0, 2.0);
        this.makeDizzy(d + 0.15);
        return this.play([
          { img: 'shock_1', d, wig: 0.6 },
          ...this.settleSteps(),
        ], () => { this.dizzyT = 0; });
      }
      if (this.onLanded && this.onLanded(this.hardest)) return;
      if (this.hardest > 145) {
        return this.play([
          { img: 'shock_1', d: 1.1, wig: 0.5, fn: () => this.makeDizzy(1.5) },
          ...this.settleSteps(),
        ], () => { this.dizzyT = 0; });
      }
      this.play(this.settleSteps());
    }

    // 落地抖毛理围巾。
    settleSteps() {
      return [
        { img: 'settle_0', d: 0.16, wig: 0.8, fn: () => Nest.fx.fur(this.x, this.y - 8, 3) },
        { img: 'settle_1', d: 0.16, wig: 0.8 },
        { img: 'settle_0', d: 0.14, wig: 0.6 },
        { img: 'settle_2', d: 0.36, sq: 1.2 },
        { img: 'settle_3', d: 0.42, sq: 1.4 },
        { img: 'sit_0', d: 0.20 },
      ];
    }

    // 帧更新。
    update(dt) {
      this.updateSquash(dt);
      if (this.dizzyT > 0 && this.state !== 'fall') this.dizzyT = Math.max(0, this.dizzyT - dt);
      if (!['act', 'jump'].includes(this.state) && this.lift > 0) this.lift = Math.max(0, this.lift - dt * 65);
      this.hook('tick', dt);

      const at = this.state === 'held' ? { x: this.heldPos().x, y: this.y + 8 } : { x: this.x, y: this.y };
      const rim = Nest.light.rimAt(at.x, at.y);
      if (rim.k > 0.02) this.rimColor = rim.color;
      this.rimK += (rim.k - this.rimK) * Math.min(1, dt * 3);

      switch (this.state) {
        case 'idle':
          this.wait -= dt;
          this.blinking = (this.blinking || 0) - dt;
          if ((this.blinkAt -= dt) <= 0) {
            const dozy = this.dozy && this.dozy();
            this.blinking = dozy ? 0.28 : 0.14;
            this.blinkAt = dozy ? rnd(1.0, 2.2) : rnd(1.5, 4.0);
          }
          if (this.wait <= 0) this.think();
          break;
        case 'hop': this.updateHop(dt); break;
        case 'jump': this.updateJump(dt); break;
        case 'act': this.updateAct(dt); break;
        case 'sleep': this.updateSleep(dt); break;
        case 'held': this.updateHeld(dt); break;
        case 'fall': this.updateFall(dt); break;
      }
    }

    updateSquash(dt) {
      if (this.state === 'held') return;
      if (this.state === 'sleep') {
        this.sq = Math.sin(this.t * 2.1) * 0.055;
        this.sqv = 0;
        return;
      }
      if (!this.sq && !this.sqv) return;
      this.sqv += (-220 * this.sq - 7.5 * this.sqv) * dt;
      this.sq = clamp(this.sq + this.sqv * dt, -0.18, 0.22);
      if (Math.abs(this.sq) < 0.003 && Math.abs(this.sqv) < 0.04) this.sq = this.sqv = 0;
    }

    liftNow() { return this.state === 'hop' ? this.hopLift() : (this.lift || 0); }

    box() {
      const bottom = this.y - (this.state === 'jump' ? 0 : this.liftNow());
      return { x0: this.x - 7, x1: this.x + 7, y0: bottom - 15, y1: bottom };
    }

    hit(px, py) {
      if (this.state === 'held') return false;
      if (Nest.room.curt === 'closed' && this.onWinSill()) return false;
      const b = this.box();
      return px >= b.x0 - 1 && px <= b.x1 + 1 && py >= b.y0 - 1 && py <= b.y1 + 1;
    }

    center() { const b = this.box(); return { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }; }

    drawSprite(ctx, poseKey, ax, ay, oyFrac, sx, sy, flip) {
      const raw = Nest.img[`fox_${poseKey}`];
      if (!raw) return;
      const base = Nest.scarf ? Nest.scarf.recolor(raw) : raw;
      const w = raw.width, h = raw.height;
      const dw = Math.max(w - 2, Math.round(w * sx));
      const dh = Math.max(h - 3, Math.round(h * sy));
      const resized = dw !== w || dh !== h;
      const drawSrc = resized ? Nest.sprite.scale(base, dw, dh) : base;
      const sampleY = oyFrac >= 0.99 ? ay - 6 : ay + 4;
      const litIm = Nest.light.lit(drawSrc, ax, sampleY, 0.62);

      ctx.save();
      ctx.translate(Math.round(ax), Math.round(ay));
      if (flip) ctx.scale(-1, 1);
      if (resized) {
        const px = Math.round(drawSrc.width * 0.5);
        const py = oyFrac >= 0.99 ? drawSrc.footY : Math.round(drawSrc.height * oyFrac);
        ctx.drawImage(litIm, -px, -py);
        if (this.rimK > 0.02 && drawSrc.scaledRim && this.rimColor) {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = this.rimK;
          ctx.drawImage(Nest.sprite.tintRim(drawSrc.scaledRim, this.rimColor), -px, -py);
          ctx.globalAlpha = 1;
          ctx.globalCompositeOperation = 'source-over';
        }
      } else {
        const px = Math.round(w * 0.5);
        const py = Math.round(h * oyFrac);
        ctx.drawImage(litIm, -px, -py, w, h);
        if (this.rimK > 0.02 && raw.rim && this.rimColor) {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = this.rimK;
          ctx.drawImage(Nest.sprite.tintRim(raw.rim, this.rimColor), -px, -py, w, h);
          ctx.globalAlpha = 1;
          ctx.globalCompositeOperation = 'source-over';
        }
      }
      ctx.restore();
    }

    drawHeldBody(ctx) {
      const cfg = HELD_CFG[this.heldKind] || HELD_CFG.normal;
      let pose = this.dizzyT > 0
        ? (Math.floor(this.t / 0.28) % 2 === 0 ? 'held_freeze_0' : 'held_freeze_1')
        : cfg.poses[Math.floor(this.t / cfg.period) % cfg.poses.length];
      if (this.dizzyT <= 0 && this.heldKind === 'normal' && this.t > cfg.shyAt) pose = 'held_2';
      const sq = clamp(this.sq, -0.22, 0.20);
      const sx = (1 + sq * 0.62) * 0.96;
      const sy = (1 - sq * 0.72) * 1.04;
      const p = this.heldPos();
      this.drawSprite(ctx, pose, p.x, p.y, 0.22, sx, sy, this.face < 0);
    }

    shadowGround() {
      if (this.state === 'held' || this.state === 'fall') return this.landFloor();
      return this.floor;
    }

    drawShadow(ctx) {
      if (this.state === 'sleep') return;
      if (this.state === 'held') {
        const p = this.heldPos();
        const ground = this.landFloor();
        const up = Math.max(0, ground - (this.y + 13));
        ctx.fillStyle = Nest.light.shadowColor(Math.max(0.06, 0.24 - up / 80));
        ctx.fillRect(Math.round(p.x - this.wig) - 4, Math.round(ground), 8, 1);
        return;
      }
      const ground = this.state === 'fall' ? this.landFloor() : this.floor;
      const up = this.state === 'fall' ? Math.max(0, ground - this.y) : this.liftNow();
      ctx.fillStyle = Nest.light.shadowColor(Math.max(0.06, 0.25 - up / 80));
      const half = Math.max(3, Math.round(5 - up / 22));
      ctx.fillRect(Math.round(this.x) - half, Math.round(ground), half * 2, 1);
    }

    drawBody(ctx) {
      if (this.state === 'held') return this.drawHeldBody(ctx);
      const woozyBob = this.state === 'idle' && this.woozy && this.woozy() ? Math.sin(Nest.clock * 2.2) * 0.032 : 0;
      const sq = clamp(this.sq + woozyBob, -0.18, 0.22);
      let sx = 1 + sq * 0.58, sy = 1 - sq * 0.66;
      if (this.state === 'hop') {
        const [hx, hy] = HOP[this.hopFrame()];
        sx *= 1 + (hx - 1) * 0.75;
        sy *= 1 + (hy - 1) * 0.75;
      } else if (this.state === 'fall') {
        const st = Math.min(0.18, Math.abs(this.vy) / 1100);
        sx -= st * 0.5; sy += st;
      }
      const dy = this.state === 'hop' || this.state === 'act' ? -this.liftNow() : 0;
      this.drawSprite(ctx, this.spriteKey(), this.x + this.wig, this.y + dy, 1.0, sx, sy, this.face < 0);
    }

    drawables() {
      const behind = this.onWinSill();
      const list = [];
      if (this.state !== 'sleep') {
        list.push({
          y: this.shadowGround() - 0.5,
          behindCurtain: behind,
          draw: (c) => this.drawShadow(c),
        });
      }
      list.push({
        y: this.layerY(),
        behindCurtain: behind,
        draw: (c) => this.drawBody(c),
      });
      return list;
    }
  }

  Fox.AREA = { X_MIN, X_MAX, Y_BACK, Y_FRONT };
  Nest.Fox = Fox;
})();
