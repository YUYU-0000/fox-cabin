// 笔记本写字与照相机自拍摆姿势互动。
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

    // 翻开笔记本握笔写字。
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

    // 凑近照相机按快门并看相片。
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

    // 响应手动拍照并随机转身看镜头。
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
