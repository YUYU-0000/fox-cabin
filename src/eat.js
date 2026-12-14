// 狐狸吃曲奇与喝热可可模块。
(() => {
  const { rnd, clamp } = Nest;
  const { X_MIN, X_MAX, Y_BACK, Y_FRONT } = Nest.Fox.AREA;
  const FULL_N = 5, FULL_SEC = 600;
  const FEED_DIST = 9;
  const CRUMB_COLS = ['#F4C878', '#5A2A12', '#D4883E'];

  class Eat {
    init() {
      this.fed = [];
      this.eating = null;
      this.hover = 0;
    }

    stop() {
      if (this.eating && Nest.foodFx) Nest.foodFx.cancelScoops();
      this.eating = null;
    }
    tick(dt) { this.updateHover(dt); }

    full() { this.fed = this.fed.filter((t) => Nest.clock - t < FULL_SEC); return this.fed.length >= FULL_N; }
    wantsCookie() {
      if (this.full()) return false;
      const chance = clamp(0.75 - this.fed.length * 0.12, 0.30, 0.75);
      return Nest.roll(chance, 'eatFeed');
    }
    mouth() { return { x: this.x + this.face * 5.5, y: this.y - 6.5 }; }
    paws() { return { x: this.x + this.face * 3.5, y: this.y - 7.5 }; }

    free() {
      return !this.sleepBusy() && !this.eating && !this.writingBook && !this.usingCamera && !this.onHighSpot()
        && this.openedGiftBox < 0 && this.watchingGiftBox < 0 && ['idle', 'hop'].includes(this.state);
    }

    canHandFeed() {
      return !this.sleepBusy() && !this.eating && !this.onHighSpot() && this.openedGiftBox < 0
        && this.lift <= 0 && !['held', 'fall', 'jump'].includes(this.state);
    }

    mugNear(m, dx = 18, dy = 10) {
      return m.level > 0 && Nest.food.onFloor(m) && !Nest.foodFx.isMugBusy()
        && Math.abs(m.x + 2.5 - this.x) < dx && Math.abs(m.bottom() - this.y) < dy;
    }

    // 短距离小垫步靠近。
    approach(tx, ty, then) {
      const go = () => {
        const x = clamp(tx, X_MIN, X_MAX);
        const minY = x < Nest.room.BOUNDS.stumpX ? 81 : Y_BACK;
        const y = clamp(ty, minY, Y_FRONT);
        const d = Math.hypot(x - this.x, y - this.y);
        if (d < 1.5) return then();
        if (d <= 12) return this.miniHop(x, y, this.guard(then), { keepFace: false });
        return this.goTo(x, y, this.guard(then));
      };
      if (this.onHighSpot()) return this.ensureFloor(go);
      if (this.inHollow()) return this.exitHollow(go);
      go();
    }

    // 捧曲奇吃三口。
    chewCookie() {
      const bite = (n = 3) => Nest.fx.crumb(this.x + 6.0 * this.face, this.y - 6.0, this.floor, n, CRUMB_COLS, 240, 0.48);
      return [
        { img: 'eat_0', d: 0.34, sq: -0.8 },
        { img: 'eat_1', d: 0.34, sq: 2.0, wig: 0.5, fn: () => bite(3) },
        { img: 'eat_2', d: 0.34, sq: 1.0 },
        { img: 'eat_1', d: 0.34, sq: 1.8, wig: 0.5, fn: () => bite(3) },
        { img: 'eat_2', d: 0.32, sq: 1.0 },
        { img: 'chew_0', d: 0.30, sq: 1.4, fn: () => bite(2) },
        { img: 'chew_1', d: 0.32 },
        { img: 'happy_0', d: 0.60, sq: 1.6, fn: () => { this.fed.push(Nest.clock); this.eating = null; this.emote('heart'); } },
        { img: 'sit_0', d: 0.22 },
      ];
    }

    gone() {
      this.eating = null;
      this.emote('question');
      this.idle(0.5);
    }

    eat() {
      const F = Nest.food;
      const c = F.floor.filter((k) => k.rest && !k.fading && k.y >= Y_BACK - 2)
        .sort((a, b) => Math.abs(a.x - this.x) - Math.abs(b.x - this.x))[0];
      if (c) return this.eatFloor(c);
      if (F.plateReady()) return this.eatPlate();
      this.idle();
    }

    eatFloor(c) {
      this.eating = c;
      const side = this.x <= c.x ? -5.5 : 5.5;
      const near = () => Nest.food.floor.includes(c) && c.rest && !c.fading && Math.abs(c.x - this.x) < 16;
      this.approach(c.x + side, clamp(c.y + 1, Y_BACK, Y_FRONT), () => {
        if (!near()) return this.gone();
        this.eating = c;
        this.face = c.x >= this.x ? 1 : -1;
        this.play([
          { img: 'reach_1', d: 0.20, sq: 1.1, fn: () => {
            if (!near()) return this.gone();
            const sx = c.x, sy = c.y;
            Nest.food.eatFloor(c);
            Nest.food.scoopToPaws(sx, sy, () => this.paws());
            this.eating = 'cookie';
          } },
          ...this.chewCookie(),
        ]);
      });
    }

    eatPlate() {
      const F = Nest.food, plate = F.plate;
      const left = plate.x - 6 >= X_MIN;
      const tx = left ? plate.x - 5.5 : plate.x + plate.w + 5.5;
      this.eating = plate;
      this.approach(tx, clamp(plate.bottom(), Y_BACK, Y_FRONT), () => {
        if (!F.plateReady()) return this.gone();
        this.eating = plate;
        this.face = left ? 1 : -1;
        this.play([
          { img: 'reach_1', d: 0.22, sq: 1.1, fn: () => {
            if (!F.takeOne()) return this.gone();
            Nest.food.scoopToPaws(plate.x + 2.5, plate.y + 0.5, () => this.paws());
            this.eating = 'cookie';
          } },
          ...this.chewCookie(),
        ], this.guard(() => {
          if (Nest.roll(0.40, 'sipAfter') && this.mugNear(F.mug, 20, 10)) this.drinkMug(F.mug);
          else this.idle();
        }));
      });
    }

    drink() {
      const m = Nest.food.mug;
      if (!Nest.food.mugReady()) return this.idle();
      this.drinkMug(m);
    }

    drinkMug(m) {
      this.eating = m;
      const side = this.x <= m.x + 2.5 ? -7.0 : 7.0;
      this.approach(m.x + 2.5 + side, clamp(m.bottom(), Y_BACK, Y_FRONT), () => {
        if (!this.mugNear(m, 16, 10)) return this.gone();
        this.eating = m;
        this.face = m.x + 2.5 >= this.x ? 1 : -1;
        const doSip = () => {
          if (!this.mugNear(m, 16, 10)) return this.gone();
          Nest.food.sipOnce();
          this.cold = Math.max(0, (this.cold || 0) - 18);
        };
        const twoSips = m.level >= 2 && Nest.roll(0.65, 'twoSips');
        const steps = [
          { img: 'reach_0', d: 0.20 },
          { img: 'sip_0', d: 0.56, sq: 1.2, fn: doSip },
          { img: 'sip_1', d: 0.58, sq: 1.2 },
        ];
        if (twoSips) {
          steps.push(
            { img: 'sip_0', d: 0.56, sq: 1.2, fn: doSip },
            { img: 'sip_1', d: 0.50, sq: 1.3 },
          );
        }
        steps.push(
          { img: 'happy_0', d: 0.55, sq: 1.5, fn: () => { this.eating = null; this.emote('heart'); } },
          { img: 'sit_0', d: 0.22 },
        );
        this.play(steps);
      });
    }

    // 外部投喂与放置响应。
    cookieDropped(c) {
      if (!this.free() || this.full() || !this.notice('cookieNotice', 0.40, [18, 28], [8, 12])) return;
      Nest.after(rnd(0.35, 0.80), () => {
        if (!this.free() || !Nest.food.floor.includes(c) || !c.rest || c.fading) return;
        this.interrupt();
        this.eatFloor(c);
      }, this);
    }

    mugPlaced(mug) {
      if (!this.free() || !Nest.food.mugReady() || !this.mugNear(mug, 32, 14)) return;
      if (!this.notice('mugNotice', 0.35, [22, 34], [10, 16])) return;
      Nest.after(rnd(0.35, 0.75), () => {
        if (!this.free() || !this.mugNear(mug, 32, 14)) return;
        this.interrupt();
        this.drinkMug(mug);
      }, this);
    }

    platePlaced(plate) {
      if (!this.free() || this.full() || !Nest.food.plateReady() || Math.abs(plate.x - this.x) > 34) return;
      if (!this.notice('plateNotice', 0.35, [22, 34], [10, 16])) return;
      Nest.after(rnd(0.40, 0.85), () => {
        if (!this.free() || !Nest.food.plateReady() || Math.abs(plate.x - this.x) > 34) return;
        this.interrupt();
        this.eatPlate();
      }, this);
    }

    takeCookie(x, y, accepted = false) {
      const m = this.mouth();
      if (Math.hypot(x - m.x, y - m.y) > FEED_DIST || ['held', 'fall', 'jump'].includes(this.state)) return false;
      if (this.sleepBusy()) return false;
      if (!this.canHandFeed()) return false;
      if (!accepted && !this.wantsCookie()) {
        if (Nest.clock >= (this.cool.refuse || 0)) {
          this.cool.refuse = Nest.clock + 2.5;
          this.refuse();
        }
        return false;
      }
      this.interrupt();
      this.eating = 'hand';
      this.face = x >= this.x ? 1 : -1;
      Nest.food.scoopToPaws(x, y, () => this.paws());
      this.play([{ img: 'reach_1', d: 0.20, sq: 1.1 }, ...this.chewCookie()]);
      return true;
    }

    refuse() {
      this.interrupt();
      this.play([
        { img: 'sit_2', d: 0.22 },
        { img: 'sit_1', d: 0.65, fn: () => { this.face = -this.face; this.emote('dots'); } },
        { img: 'sit_0', d: 0.28 },
      ]);
    }

    updateHover(dt) {
      const c = Nest.food.carry, m = this.mouth();
      if (!c || this.sleepBusy() || Math.hypot(c.x - m.x, c.y - m.y) > FEED_DIST) { this.hover = 0; return; }
      this.hover += dt;
      if (this.hover < 0.35 || !this.canHandFeed()) return;
      this.hover = -3;
      if (!this.wantsCookie()) {
        this.cool.refuse = Nest.clock + 2.5;
        return this.refuse();
      }
      const carried = Nest.food.takeCarry();
      this.takeCookie(carried ? carried.x : m.x, carried ? carried.y : m.y, true);
    }

    lostFood(it) {
      if (this.eating !== it || !['act', 'hop', 'jump'].includes(this.state)) return;
      this.interrupt();
      this.gone();
    }
  }

  Nest.Fox.part(Eat);
})();
