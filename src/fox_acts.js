// 小狐狸平时做的事，还有对屋里变化的反应
(() => {
  const { rnd, clamp } = Nest;
  const { X_MIN, X_MAX, Y_BACK, Y_FRONT } = Nest.Fox.AREA;
  const SPOT = Nest.room.SPOT;
  const REST_ACTS = ['sitAround', 'groom', 'wander'];

  class Acts {
    init() {
      this.watching = false;
      this.warming = false;
      this.pokes = [];
      this.roughThrows = [];
      this.recent = [];
      this.restStreak = 0;
      this.mood = Math.random() < 0.55 ? 'lively' : 'cozy';
      this.moodUntil = Nest.clock + rnd(50, 100);
    }

    stop() {
      this.watching = false;
      this.warming = false;
    }

    updateMood() {
      if (Nest.clock < this.moodUntil) return;
      const h = Nest.minutes() / 60;
      const livelyBias = (h >= 7.5 && h < 11.5) ? 0.65 : (h >= 21 || (h >= 13 && h < 16)) ? 0.45 : 0.55;
      const flip = Math.random() < 0.72;
      this.mood = flip ? (this.mood === 'lively' ? 'cozy' : 'lively') : (Math.random() < livelyBias ? 'lively' : 'cozy');
      this.moodUntil = Nest.clock + rnd(45, 105);
    }

    idleDelay() {
      this.updateMood();
      return this.mood === 'lively' ? rnd(0.8, 1.5) : rnd(1.4, 2.4);
    }

    think() {
      if (this.onHighSpot()) return this.ensureFloor(() => this.idle(0.3));
      if (this.thinkSleep() || this.thinkWarm()) return;
      this.updateMood();

      const lively = this.mood === 'lively';
      const canEat = Nest.food.canEat() && !this.full();
      const canSip = Nest.food.mugReady();
      const canBook = Nest.book && Nest.book.ready();
      const canCam = Nest.camera && Nest.camera.ready();
      const open = Nest.room.curt === 'open';
      const mush = Nest.room.mushBright;
      const win = open ? 'window' : 'peek';

      let pool = lively
        ? [
          ['openGift', 1.2], ['writeNotebook', canBook ? 1.1 : 0], ['playCamera', canCam ? 1.2 : 0],
          ['perchWindow', open ? 1.0 : 0], ['swapScarf', 0.7], ['chaseNeedle', 1.0],
          ['eat', canEat ? 1.4 : 0], ['drink', canSip ? 1.1 : 0], ['sniffCabinet', 0.9],
          ['tree', 0.9], [win, 0.9], ['warmMush', mush ? 0.9 : 0.5],
          ['groom', 0.9], ['stretch', 0.7], ['binky', 0.85],
          ['wander', 0.9], ['sitAround', 0.7],
        ]
        : [
          ['openGift', 1.0], ['writeNotebook', canBook ? 1.4 : 0], ['playCamera', canCam ? 1.0 : 0],
          ['perchWindow', open ? 0.7 : 0], ['swapScarf', 0.8], ['chaseNeedle', 0.6],
          ['eat', canEat ? 1.2 : 0], ['drink', canSip ? 1.0 : 0], ['sniffCabinet', 1.0],
          ['tree', 0.8], [win, 1.1], ['warmMush', mush ? 1.4 : 0.7],
          ['groom', 1.1], ['stretch', 0.9], ['binky', 0.4],
          ['wander', 0.9], ['sitAround', 1.1],
        ];

      if (this.shivering) {
        pool = pool.map(([k, w]) => [k, w * (k === 'warmMush' ? 2.0 : k === 'perchWindow' ? 0.3 : 1)]);
      }
      pool = pool.filter(([, w]) => w > 0);

      const maxRest = lively ? 1 : 2;
      if (this.restStreak >= maxRest) {
        const active = pool.filter(([k]) => !REST_ACTS.includes(k));
        if (active.length) pool = active;
      }

      const fresh = pool.filter(([k]) => !this.recent.includes(k));
      const choice = Nest.pick(fresh.length ? fresh : pool, 'act');
      this.recent.push(choice);
      if (this.recent.length > 3) this.recent.shift();
      this.restStreak = REST_ACTS.includes(choice) ? this.restStreak + 1 : 0;
      this[choice]();
    }

    // 平时的动作
    wander() {
      const d = Math.random() < 0.25 ? rnd(24, 48) : rnd(12, 24);
      let tx = this.x + (Math.random() < 0.5 ? -d : d);
      if (tx < X_MIN || tx > X_MAX) tx = this.x - (tx - this.x);
      this.goTo(tx, clamp(this.y + rnd(-4, 4), Y_BACK + 2, Y_FRONT));
    }

    sitAround() {
      const steps = [];
      let left = this.mood === 'lively' ? rnd(2.2, 3.6) : rnd(3.2, 5.0);
      while (left > 0) {
        const a = rnd(1.0, 2.0);
        steps.push({ img: 'sit_0', d: a }, Nest.pick([
          [{ img: 'sit_1', d: 0.14 }, 3],
          [{ img: 'sit_2', d: 0.75, sq: 1.0 }, 2.5],
          [{ img: 'idle_1', d: 0.26, sq: 0.8 }, 2],
          [{ img: 'idle_3', d: 0.45 }, 2],
          [{ img: 'sit_0', d: 0.12, fn: () => { this.face = -this.face; } }, 1.8],
        ]));
        left -= a;
      }
      this.play(steps);
    }

    groom() {
      this.play([
        { img: 'sit_0', d: 0.22 },
        { img: 'groom_0', d: 0.34, sq: 1.2 }, { img: 'groom_1', d: 0.36, sq: 1.0 },
        { img: 'groom_0', d: 0.34, sq: 1.0 }, { img: 'groom_1', d: 0.38, sq: 1.0 },
        { img: 'happy_0', d: 0.65, sq: 1.4 }, { img: 'sit_0', d: 0.25 },
      ]);
    }

    stretch() {
      this.play([
        { img: 'stretch_0', d: 0.52, sq: 1.4 },
        { img: 'stretch_1', d: 0.78, sq: -1.4 },
        { img: 'stretch_2', d: 0.42, sq: 1.0 },
        { img: 'sit_0', d: 0.25 },
      ]);
    }

    binky(n = Nest.pick([[1, 2], [2, 1]])) {
      const once = [
        { img: 'walk_0', d: 0.12, sq: 1.8 },
        { img: 'happy_1', d: 0.38, dy: (t) => Math.sin((Math.PI * t) / 0.38) * 6.5, fn: () => { if (Math.random() < 0.5) this.face = -this.face; } },
        { img: 'happy_0', d: 0.24, sq: 2.0, fn: () => Nest.fx.dust(this.x, this.floor, 3) },
      ];
      const steps = [];
      for (let i = 0; i < n; i++) steps.push(...once);
      steps.push({ img: 'happy_0', d: 0.65, fn: () => this.emote('heart') }, { img: 'sit_0', d: 0.22 });
      this.play(steps);
    }

    warmMush() {
      const s = SPOT.mush;
      this.goTo(s.x + rnd(-4, 5), s.y + rnd(-2, 2), this.guard(() => {
        this.face = -1;
        this.warming = true;
        const dur = this.mood === 'lively' ? rnd(3.2, 5.2) : rnd(4.5, 7.2);
        const start = this.shivering
          ? [{ img: 'cold_0', d: 0.55 }, { img: 'sit_1', d: 0.20 }, { img: 'drowsy_0', d: 0.65, fn: () => Nest.fx.sparkle(this.x - 4, this.y - 5, 1) }]
          : [{ img: 'sit_0', d: 0.30, sq: 1.2 }];
        this.play([...start, ...this.still('drowsy_0', dur, 'drowsy_1'), { img: 'sit_0', d: 0.25 }], () => { this.warming = false; });
      }));
    }

    sniffCabinet() {
      const s = SPOT.cabinet;
      this.goTo(s.x + rnd(-3, 3), s.y, this.guard(() => {
        this.face = 1;
        this.play([
          { img: 'sniff_0', d: 0.55, sq: 1.0 },
          { img: 'sniff_1', d: 0.68, sq: 1.4, fn: () => this.emote('tilde') },
          { img: 'sniff_2', d: 0.55 },
          { img: 'sit_0', d: 0.25 },
        ]);
      }));
    }

    tree() {
      const s = SPOT.tree;
      this.goTo(s.x + rnd(-3, 3), s.y + rnd(-1, 2), this.guard(() => {
        this.face = 1;
        this.play([
          { img: 'sit_0', d: 0.35 }, { img: 'sniff_1', d: 0.55, sq: 1.0 },
          { img: 'sit_2', d: 0.65 },
          { img: 'happy_0', d: 0.80, sq: 1.5, fn: () => this.emote('heart') },
          { img: 'sit_0', d: 0.22 },
        ]);
      }));
    }

    window() {
      const s = SPOT.window;
      this.goTo(s.x, s.y, this.guard(() => {
        if (Nest.room.curt !== 'open') return this.peek();
        this.face = -1;
        this.sawStar = false;
        const dur = this.mood === 'lively' ? rnd(3.0, 5.0) : rnd(4.2, 6.8);
        this.play([{ img: 'sit_0', d: 0.2, fn: () => { this.watching = true; } }, ...this.still('sit_0', dur)],
          this.guard(() => { this.watching = false; if (this.sawStar) this.binky(1); }));
      }));
    }

    peek() {
      const s = SPOT.window;
      this.goTo(s.x, s.y, this.guard(() => {
        if (Nest.room.curt === 'open') return this.window();
        this.face = -1;
        this.play([
          { img: 'sit_0', d: 0.28 }, { img: 'reach_0', d: 0.75, sq: 1.2 },
          { img: 'sit_2', d: 0.55, fn: () => this.emote('dots') },
          { img: 'sit_0', d: 0.25 },
        ]);
      }));
    }

    // 冷了、天黑了这些时候
    glanceAt(tx) {
      if (this.state !== 'idle' || !this.notice('envGlance', 0.30, [14, 22], [6, 10])) return;
      this.face = tx >= this.x ? 1 : -1;
      this.play([{ img: 'idle_1', d: 0.24, sq: 1.0 }, { img: 'sit_2', d: 0.55 }, { img: 'sit_0', d: 0.2 }]);
    }

    mushChanged(bright) {
      if (this.sleepBusy()) return;
      if (!bright && this.warming && this.state === 'act') {
        this.interrupt();
        return this.play([{ img: 'sit_2', d: 0.45, sq: 1.2, fn: () => this.emote('question') }, { img: 'sit_0', d: 0.25 }]);
      }
      if (bright && this.shivering && this.state === 'idle' && this.notice('warmNotice', 0.65, [12, 20])) return this.warmMush();
      this.glanceAt(37);
    }

    curtainChanged(curt) {
      if (curt === 'closed' && this.onHighSpot() && !['held', 'fall'].includes(this.state)) {
        this.interrupt();
        this.emote('question');
        return this.ensureFloor(() => this.idle(0.4));
      }
      if (this.sleepBusy()) return;
      if (curt === 'closed' && this.watching && this.state === 'act') {
        this.interrupt();
        return this.play([{ img: 'sit_2', d: 0.5, sq: 1.0, fn: () => this.emote('dots') }, { img: 'sit_0', d: 0.2 }]);
      }
      this.glanceAt(24);
    }

    treeChanged() { this.glanceAt(101); }
    ghChanged() { this.glanceAt(60); }

    meteor() {
      if (!this.watching) return;
      this.sawStar = true;
      this.perk(10);
      this.emote('exclaim');
    }

    noteRoughThrow(hardest) {
      if (hardest < 100) return false;
      this.roughThrows = this.roughThrows.filter((t) => Nest.clock - t < 20).concat(Nest.clock);
      if (this.roughThrows.length < 4) return false;
      this.roughThrows = [];
      this.emote('angry');
      this.goTo(this.x < 60 ? rnd(80, X_MAX) : rnd(X_MIN, 45), clamp(this.y, Y_BACK + 4, Y_FRONT));
      return true;
    }

    // 被戳、被摸
    poke() {
      if (['held', 'fall', 'jump'].includes(this.state)) return;
      if (this.sleeping()) return this.pokeSleeping();
      this.interrupt();
      if (this.pokeNight()) return;
      if (this.onHighSpot()) return this.ensureFloor(() => this.idle(0.3));
      this.pokes = this.pokes.filter((t) => Nest.clock - t < 2.5).concat(Nest.clock);
      if (this.pokes.length >= 4) {
        this.pokes = [];
        this.emote('angry');
        return this.goTo(this.x < 60 ? rnd(80, X_MAX) : rnd(X_MIN, 45), clamp(this.y, Y_BACK + 4, Y_FRONT));
      }
      if (this.shivering) {
        this.cold = Math.max(0, this.cold - 12);
        return this.play([{ img: 'happy_0', d: 0.85, sq: 1.4, fn: () => this.emote('heart') }, { img: 'sit_0', d: 0.2 }]);
      }
      const how = Nest.pick([['love', 4], ['tilt', 2.4], ['binky', 2], ['groom', 1.6]], 'poke');
      if (how === 'love') return this.play([{ img: 'happy_0', d: 0.85, sq: 1.6, fn: () => this.emote('heart') }, { img: 'sit_0', d: 0.2 }]);
      if (how === 'tilt') return this.play([{ img: 'sit_2', d: 0.75, sq: 1.2 }, { img: 'sit_0', d: 0.2 }]);
      this[how]();
    }
  }

  Nest.Fox.part(Acts);
})();
