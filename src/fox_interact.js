// 狐狸饮食互动。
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

// 室内摆件互动。
(() => {
  const { clamp } = Nest;
  const SPOT = Nest.room.SPOT;

  function giftReaction(fox, box, kind) {
    const bx = box.x + box.w / 2, by = box.y;
    if (kind === 'butterfly') {
      return [
        { img: 'walk_1', d: 0.42, dy: (t) => Math.sin((Math.PI * t) / 0.42) * 4.5, fn: () => Nest.fx.flutter(bx, by - 4, ['#B9D4F4', '#FFF1DC', '#F49AA0'], 2, 'back', 0.65) },
        { img: 'happy_0', d: 1.05, sq: 1.8, fn: () => { Nest.fx.dust(fox.x, fox.floor, 3); fox.emote('heart'); } },
      ];
    }
    if (kind === 'cat') {
      return [{ img: 'sit_2', d: 1.35, sq: 1.5, fn: () => fox.emote('heart') }];
    }
    if (kind === 'apple') {
      return [
        { img: 'chew_0', d: 0.58, sq: 1.4, fn: () => Nest.fx.crumb(fox.x + 5 * fox.face, fox.y - 8, fox.floor, 3, ['#E24C4C', '#F8E098', '#D49A5A'], 120, 0.7) },
        { img: 'chew_1', d: 0.85, sq: 1.2, fn: () => fox.emote('tilde') },
      ];
    }
    if (kind === 'bell') {
      return [{ img: 'idle_1', d: 1.35, sq: 1.4, fn: () => fox.emote('note') }];
    }
    if (kind === 'star') {
      return [{ img: 'sniff_1', d: 1.35, sq: 1.4, fn: () => fox.emote('star') }];
    }
    if (kind === 'feather') {
      return [{ img: 'happy_0', d: 1.35, sq: 1.6, fn: () => { fox.emote('heart'); Nest.fx.flutter(bx, by - 5, ['#48B296', '#E8BA4A', '#46B4DC'], 2, 'back', 0.65); } }];
    }
    if (kind === 'ghost') {
      return [
        { img: 'shock_0', d: 0.45, sq: 2.2, vx: -8 * fox.face, dy: (t) => Math.sin((Math.PI * t) / 0.45) * 3.0, fn: () => {
          fox.emote('exclaimRed');
          fox.emoteSweat(-6 * fox.face, -5);
          Nest.fx.fur(fox.x, fox.y - 9, 4);
        } },
        { img: 'shock_1', d: 1.05, sq: 1.0 },
      ];
    }
    return [{ img: 'sit_2', d: 1.35, sq: 1.2, fn: () => { fox.emote('question'); fox.emoteSweat(-6 * fox.face, -5); } }];
  }

  class Play {
    init() {
      this.openedGiftBox = -1;
      this.watchingGiftBox = -1;
      this.giftSeq = 0;
    }

    stop() {
      this.watchingGiftBox = -1;
      if (this.openedGiftBox >= 0) {
        const idx = this.openedGiftBox;
        this.openedGiftBox = -1;
        Nest.gifts.close(idx, true);
      }
    }

    // 拆礼盒。
    watchOpenGift(boxIdx, box, kind) {
      this.face = box.x + box.w / 2 >= this.x ? 1 : -1;
      this.watchingGiftBox = boxIdx;
      Nest.gifts.keepOpen(3.2, boxIdx);
      this.play([
        { img: 'sit_0', d: 0.25 },
        ...giftReaction(this, box, kind),
        { img: 'sit_0', d: 0.25 },
      ], () => { this.watchingGiftBox = -1; });
    }

    openGift() {
      const boxes = Nest.gifts.BOXES;
      const boxIdx = Nest.forced('giftBox', () => Math.floor(Math.random() * boxes.length));
      const box = boxes[boxIdx];
      this.goTo(clamp(box.x - 8, 74, 102), 71, this.guard(() => {
        const opened = Nest.gifts.current();
        if (opened && opened.boxIdx === boxIdx) return this.watchOpenGift(boxIdx, box, opened.kind);
        this.face = 1;
        const kind = Nest.pick(Nest.gifts.ITEMS, 'gift');
        this.play([
          { img: 'sit_0', d: 0.22 },
          { img: 'reach_0', d: 0.20 },
          { img: 'reach_1', d: 0.30, sq: 1.8, fn: () => {
            const live = Nest.gifts.current();
            if (live && live.boxIdx === boxIdx) return this.watchOpenGift(boxIdx, box, live.kind);
            this.openedGiftBox = boxIdx;
            this.watchingGiftBox = boxIdx;
            Nest.gifts.open(boxIdx, kind);
          } },
          ...giftReaction(this, box, kind),
          { img: 'reach_0', d: 0.28, sq: 1.1, fn: () => { this.openedGiftBox = -1; this.watchingGiftBox = -1; Nest.gifts.close(boxIdx, true); } },
          { img: 'sit_0', d: 0.22 },
        ]);
      }));
    }

    giftOpened(boxIdx) {
      if (this.watchingGiftBox >= 0 && this.watchingGiftBox !== boxIdx) {
        this.openedGiftBox = -1;
        this.watchingGiftBox = -1;
        if (this.state === 'act') { this.interrupt(); this.idle(0.3); }
      }
      if (!this.free() || this.inBurst('gift', 12) || Nest.clock < (this.cool.giftNotice || 0)) return;
      const seq = ++this.giftSeq;
      Nest.after(0.55, () => {
        if (seq !== this.giftSeq || !this.free()) return;
        const cur = Nest.gifts.current();
        if (!cur) { this.bursts.gift = 0; return; }
        if (!this.notice('giftNotice', 0.30, [24, 38])) return;
        this.reactToGift(cur);
      }, this);
    }

    reactToGift(cur) {
      const { box, boxIdx, kind } = cur;
      const dist = Math.hypot(box.x + box.w / 2 - this.x, box.y + box.h - this.y);
      if (dist > 32) return this.glanceAt(box.x + box.w / 2);
      if (Nest.roll(0.50, 'giftStay')) {
        if (Nest.roll(0.50, 'giftWatch')) {
          this.interrupt();
          return this.watchOpenGift(boxIdx, box, kind);
        }
        return this.glanceAt(box.x + box.w / 2);
      }
      this.interrupt();
      Nest.gifts.keepOpen(4.2, boxIdx);
      this.goTo(clamp(box.x - 8, 74, 102), 71, this.guard(() => {
        if (!Nest.gifts.isOpen(boxIdx)) return this.idle(0.3);
        const live = Nest.gifts.current();
        this.watchOpenGift(boxIdx, box, live && live.boxIdx === boxIdx ? live.kind : kind);
      }));
    }

    giftClosed(boxIdx) {
      if (this.watchingGiftBox !== boxIdx && this.openedGiftBox !== boxIdx) return;
      this.openedGiftBox = -1;
      this.watchingGiftBox = -1;
      if (this.state === 'act') {
        this.interrupt();
        this.play([{ img: 'sit_0', d: 0.25 }]);
      }
    }

    // 跳上树桩再跃上窗台。
    perchWindow() {
      if (Nest.room.curt !== 'open') return this.peek();
      this.goTo(41, 72, this.guard(() => {
        if (Nest.room.curt !== 'open') return this.peek();
        this.face = -1;
        this.play([{ img: 'sit_0', d: 0.28 }], this.guard(() => {
          this.jumpTo(SPOT.stumpTop.x, SPOT.stumpTop.y, { dur: 0.44, h: 9.0 }, this.guard(() => {
            this.play([{ img: 'sit_0', d: 0.45 }], this.guard(() => {
              this.jumpTo(SPOT.winSill.x, SPOT.winSill.y, { dur: 0.46, h: 9.0 }, this.guard(() => {
                if (Nest.room.curt !== 'open') return this.ensureFloor(() => this.idle(0.3));
                this.face = 1;
                this.play([
                  { img: 'sit_0', d: 0.55 },
                  { img: 'sit_2', d: 1.10 },
                  { img: 'sit_1', d: 0.16 },
                  { img: 'sit_0', d: 0.65 },
                ], this.guard(() => {
                  this.ensureFloor(() => this.idle(0.4));
                }));
              }));
            }));
          }));
        }));
      }));
    }

    // 去树洞换围巾。
    swapScarf() {
      this.goTo(SPOT.stumpEntry.x, SPOT.stumpEntry.y, this.guard(() => {
        this.jumpTo(SPOT.bed.x, SPOT.bed.y, { dur: 0.40, h: 6.5 }, this.guard(() => {
          this.face = 1;
          this.play([
            { img: 'sniff_0', d: 0.45 },
            { img: 'sniff_1', d: 0.45, sq: 1.2 },
            { img: 'reach_0', d: 0.25 },
            { img: 'reach_1', d: 0.35, sq: 1.8, fn: () => {
              Nest.scarf.swap();
              Nest.fx.flutter(this.x, this.y - 7, ['#FFF1DC', '#F49AA0', '#B9D4F4'], 3);
            } },
            { img: 'happy_0', d: 0.55, sq: 1.6, fn: () => this.emote('heart') },
          ], this.guard(() => {
            this.jumpTo(SPOT.stumpEntry.x, SPOT.stumpEntry.y, { dur: 0.42, h: 7.5 }, this.guard(() => {
              this.play([
                { img: 'happy_1', d: 0.40, dy: (t) => Math.sin((Math.PI * t) / 0.40) * 4.0 },
                { img: 'sit_2', d: 0.55, sq: 1.4 },
                { img: 'sit_0', d: 0.20 },
              ]);
            }));
          }));
        }));
      }));
    }

    stumpScarfChanged() {
      if (!this.free() || this.inBurst('scarf', 10)) return;
      if (this.notice('scarfNotice', 0.28, [22, 34])) {
        this.interrupt();
        this.swapScarf();
      } else {
        this.glanceAt(SPOT.bed.x);
      }
    }

    // 追扑并拍散松针。
    chaseNeedle() {
      const n = Nest.ambient.chaseTarget();
      this.goTo(clamp(n.x - 8, 76, 102), 72, this.guard(() => {
        this.face = n.x >= this.x ? 1 : -1;
        this.play([
          { img: 'sniff_0', d: 0.45, sq: 1.2, fn: () => this.emote('exclaim') },
          { img: 'walk_1', d: 0.36, vx: this.face * 12, dy: (t) => Math.sin((Math.PI * t) / 0.36) * 4.2 },
          { img: 'sit_2', d: 0.55, sq: 1.6, fn: () => {
            Nest.ambient.scatter(n);
            Nest.fx.dust(this.x, this.floor, 3);
            this.emote('question');
          } },
          { img: 'sit_0', d: 0.25 },
        ]);
      }));
    }
  }

  Nest.Fox.part(Play);
})();

// 笔记本与相机互动。
(() => {
  const { clamp } = Nest;

  class Toys {
    init() {
      this.writingBook = null;
      this.usingCamera = null;
    }

    stop() {
      this.writingBook = null;
      this.usingCamera = null;
    }

    // 翻开笔记本写字。
    writeNotebook() {
      const B = Nest.book;
      if (!B || !B.ready()) return this.idle();
      const it = B.item;
      const leftOk = it.x - 7 >= Nest.Fox.AREA.X_MIN;
      const tx = leftOk ? it.x - 5.2 : it.x + it.w + 5.2;
      const ty = clamp(it.bottom(), Nest.Fox.AREA.Y_BACK, Nest.Fox.AREA.Y_FRONT);
      this.writingBook = it;
      this.approach(tx, ty, () => {
        if (!B.ready() || Math.hypot(it.x + 4 - this.x, it.bottom() - this.y) > 18) return this.gone();
        this.writingBook = it;
        this.face = it.x + 4 >= this.x ? 1 : -1;
        const steps = [];
        if (!it.open) {
          steps.push(
            { img: 'reach_0', d: 0.24 },
            { img: 'reach_1', d: 0.28, sq: 1.4, fn: () => { if (B.ready()) B.openBook(); else this.gone(); } },
          );
        }
        const closeAfter = Nest.roll(0.45, 'closeBook');
        steps.push(
          { img: 'sit_2', d: 0.42 },
          { img: 'write_0', d: 0.36, sq: 0.8 },
          { img: 'write_1', d: 0.38, sq: 1.0 },
          { img: 'write_0', d: 0.34 },
          { img: 'write_1', d: 0.40, sq: 1.0, fn: () => this.emote('dots') },
          { img: 'write_0', d: 0.32 },
          { img: 'write_1', d: 0.38, sq: 1.0 },
          { img: 'happy_0', d: 0.65, sq: 1.5, fn: () => this.emote('heart') },
        );
        if (closeAfter) {
          steps.push({ img: 'reach_1', d: 0.28, sq: 1.1, fn: () => { if (B.ready()) B.closeBook(); } });
        }
        steps.push({ img: 'sit_0', d: 0.22, fn: () => { this.writingBook = null; } });
        this.play(steps, () => { this.writingBook = null; });
      });
    }

    bookNoticed(it) {
      if (!this.free() || !Nest.book.ready() || Math.hypot(it.x + 4 - this.x, it.bottom() - this.y) > 48) return;
      if (!this.notice('bookNotice', 0.30, [22, 34], [8, 12])) return;
      Nest.after(0.45, () => {
        if (!this.free() || !Nest.book.ready()) return;
        this.interrupt();
        this.writeNotebook();
      }, this);
    }

    lostBook(it) {
      if (this.writingBook !== it || !['act', 'hop', 'jump'].includes(this.state)) return;
      this.interrupt();
      this.gone();
    }

    // 凑近相机按快门。
    playCamera() {
      const C = Nest.camera;
      if (!C || !C.ready()) return this.idle();
      const it = C.item;
      const leftOk = it.x - 8 >= Nest.Fox.AREA.X_MIN;
      const tx = leftOk ? it.x - 6.0 : it.x + it.w + 6.0;
      const ty = clamp(it.bottom(), Nest.Fox.AREA.Y_BACK, Nest.Fox.AREA.Y_FRONT);
      this.usingCamera = it;
      this.approach(tx, ty, () => {
        if (!C.ready() || Math.hypot(it.x + 4 - this.x, it.bottom() - this.y) > 18) return this.gone();
        this.usingCamera = it;
        this.face = it.x + 4 >= this.x ? 1 : -1;
        this.play([
          { img: 'sniff_0', d: 0.34 },
          { img: 'sit_2', d: 0.38, sq: 1.0 },
          { img: 'reach_0', d: 0.22 },
          { img: 'reach_1', d: 0.30, sq: 1.6, fn: () => { if (C.ready()) C.snap('fox'); else this.gone(); } },
          { img: 'sit_2', d: 0.65, sq: 1.0 },
          { img: 'happy_1', d: 0.36, dy: (t) => Math.sin((Math.PI * t) / 0.36) * 3.8, fn: () => this.emote('heart') },
          { img: 'happy_0', d: 0.55, sq: 1.4 },
          { img: 'sit_0', d: 0.22, fn: () => { this.usingCamera = null; } },
        ], () => { this.usingCamera = null; });
      });
    }

    // 响应手动拍照。
    cameraSnapped(it, by) {
      if (by !== 'user' || !this.free() || !this.notice('camSnapNotice', 0.40, [12, 18], [6, 10])) return;
      this.interrupt();
      this.face = it.x + 4 >= this.x ? 1 : -1;
      const high = it.bottom() < 64;
      const pose = high ? 'sniff_1' : Nest.pick([['sit_2', 2], ['happy_0', 2]]);
      this.play([
        { img: pose, d: 0.55, sq: 1.4, fn: () => this.emote('star') },
        { img: 'happy_0', d: 0.70, sq: 1.4, fn: () => this.emote('heart') },
        { img: 'sit_0', d: 0.22 },
      ]);
    }

    cameraNoticed(it) {
      if (!this.free() || !Nest.camera.ready() || Math.hypot(it.x + 4 - this.x, it.bottom() - this.y) > 48) return;
      if (!this.notice('camNotice', 0.30, [22, 34], [8, 12])) return;
      Nest.after(0.45, () => {
        if (!this.free() || !Nest.camera.ready()) return;
        this.interrupt();
        this.playCamera();
      }, this);
    }

    lostCamera(it) {
      if (this.usingCamera !== it || !['act', 'hop', 'jump'].includes(this.state)) return;
      this.interrupt();
      this.gone();
    }
  }

  Nest.Fox.part(Toys);
})();
