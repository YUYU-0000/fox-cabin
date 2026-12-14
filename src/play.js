// 室内固定摆件互动模块。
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

    // 跳上树桩顶再跃上窗台看雪。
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

    // 追扑松针并在扑到时将其拍散。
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
