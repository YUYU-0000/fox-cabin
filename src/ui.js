// 窗口拖边右键菜单与日志面板模块。
(() => {
  const desk = window.desk;
  if (!desk) return;

  // 窗口四边拖动。
  const cvs = document.getElementById('room');
  const onEdge = Nest.onEdge;
  let draggingWin = false;
  const releaseWin = () => {
    if (!draggingWin) return;
    draggingWin = false;
    desk.release();
  };
  cvs.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0 || !onEdge(ev)) return;
    Nest.hand.cancel();
    draggingWin = true;
    cvs.setPointerCapture(ev.pointerId);
    desk.grab(ev.screenX, ev.screenY);
  });
  cvs.addEventListener('pointermove', (ev) => {
    if (draggingWin) desk.drag(ev.screenX, ev.screenY);
    else cvs.classList.toggle('edge', onEdge(ev));
  });
  cvs.addEventListener('pointerup', releaseWin);
  cvs.addEventListener('pointercancel', releaseWin);
  cvs.addEventListener('lostpointercapture', releaseWin);
  window.addEventListener('blur', releaseWin);

  const menu = document.getElementById('menu');
  const mPin = document.getElementById('mPin');
  const mAuto = document.getElementById('mAuto');
  const mUpdate = document.getElementById('mUpdate');
  const note = document.getElementById('note');
  note.onclick = () => { note.hidden = true; };

  window.addEventListener('contextmenu', async (ev) => {
    ev.preventDefault();
    Nest.hand.cancel();
    closeLog();
    menu.hidden = false;
    const r = menu.getBoundingClientRect();
    menu.style.left = Math.min(ev.clientX, innerWidth - r.width - 2) + 'px';
    menu.style.top = Math.min(ev.clientY, innerHeight - r.height - 2) + 'px';
    mPin.classList.toggle('on', await desk.isPinned());
    mAuto.classList.toggle('on', await desk.isAutoStart());
  });
  window.addEventListener('pointerdown', (ev) => {
    if (menu.hidden || menu.contains(ev.target)) return;
    ev.stopPropagation();
    menu.hidden = true;
  }, true);

  // 分页记录面板。
  const log = document.getElementById('log');
  const logList = document.getElementById('logList');
  const [prev, next, copy, clear] = ['logPrev', 'logNext', 'logCopy', 'logClear'].map((id) => document.getElementById(id));
  const PER_PAGE = 3;
  let page = 0;

  function showLog() {
    const all = Nest.log.list(), pages = Math.max(1, Math.ceil(all.length / PER_PAGE));
    page = Math.min(page, pages - 1);
    logList.replaceChildren(...(all.length ? all.slice(page * PER_PAGE, (page + 1) * PER_PAGE).map((r) => {
      const row = document.createElement('div');
      row.className = 'logRow';
      const head = document.createElement('b');
      head.textContent = `${r.time} ${r.kind}${r.times > 1 ? `，又出了 ${r.times - 1} 次` : ''}`;
      const body = document.createElement('span');
      body.textContent = r.text;
      row.append(head, body);
      return row;
    }) : [Object.assign(document.createElement('div'), { className: 'logRow empty', textContent: '没有记录，小狐狸好好的' })]));
    prev.disabled = page === 0;
    next.disabled = page >= pages - 1;
  }

  let clearTimer = null;
  const closeLog = () => { log.hidden = true; clearTimeout(clearTimer); clear.textContent = '清空'; };
  document.getElementById('mLog').onclick = () => {
    menu.hidden = true;
    page = 0;
    showLog();
    log.hidden = false;
  };
  prev.onclick = () => { page--; showLog(); };
  next.onclick = () => { page++; showLog(); };
  copy.onclick = async () => {
    let ok = false;
    try { ok = await desk.copy(Nest.log.text() || '没有记录'); } catch (e) { Nest.log.error(e); }
    copy.textContent = ok ? '好啦' : '哎呀';
    setTimeout(() => { copy.textContent = '复制'; }, 1200);
  };
  clear.onclick = () => {
    if (clear.textContent !== '确定') {
      clear.textContent = '确定';
      clearTimeout(clearTimer);
      clearTimer = setTimeout(() => { clear.textContent = '清空'; }, 2000);
      return;
    }
    clearTimeout(clearTimer);
    Nest.log.clear();
    clear.textContent = '清空';
    showLog();
  };
  document.getElementById('logClose').onclick = closeLog;
  window.addEventListener('pointerdown', (ev) => {
    if (log.hidden || log.contains(ev.target)) return;
    ev.stopPropagation();
    closeLog();
  }, true);

  mPin.onclick = async () => mPin.classList.toggle('on', await desk.togglePin());
  mAuto.onclick = async () => mAuto.classList.toggle('on', await desk.toggleAutoStart());
  document.getElementById('mQuit').onclick = () => desk.quit();
  if (desk.onUpdateStatus) {
    desk.onUpdateStatus((s) => {
      if (!mUpdate.disabled) return;
      if (s.state === 'checking') mUpdate.textContent = '检查中';
      else if (s.state === 'downloading') mUpdate.textContent = `下载 ${s.pct || 0}%`;
      else if (s.state === 'installing') mUpdate.textContent = '好啦';
    });
  }
  mUpdate.onclick = async () => {
    if (mUpdate.disabled) return;
    mUpdate.disabled = true;
    mUpdate.textContent = '检查中';
    const r = await desk.update();
    if (r.ok) {
      if (r.latest) {
        mUpdate.textContent = '最新啦';
        setTimeout(() => { mUpdate.textContent = '更新'; mUpdate.disabled = false; }, 2000);
      } else {
        mUpdate.textContent = '好啦';
      }
      return;
    }
    note.textContent = `更新失败：${r.msg}（点这里关掉）`;
    note.hidden = false;
    mUpdate.textContent = '哎呀';
    setTimeout(() => { mUpdate.textContent = '更新'; mUpdate.disabled = false; }, 3000);
  };
})();
