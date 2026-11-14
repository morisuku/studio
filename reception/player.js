// 受付案内プレーヤー：早送り禁止・記入ポイントで自動停止・全画面対応
(() => {
  const root = document.querySelector('.player');
  const v = root.querySelector('video');
  const $ = s => root.querySelector(s);
  const btnPlay = $('.play'), btnBack = $('.back'), btnRedo = $('.redo'), btnFs = $('.fs');
  const progI = $('.prog i'), timeEl = $('.time'), toast = $('.toast');
  const ovStart = $('.ov-start'), ovGate = $('.ov-gate'), ovEnd = $('.ov-end'), ovResume = $('.ov-resume');
  const KEY = 'reception-' + root.dataset.key;

  let chapters = [], duration = 0, gate = null, gatePassed = false, maxWatched = 0, wakeLock = null;

  const fmt = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  const show = (el, on = true) => el && el.classList.toggle('show', on);
  let toastT;
  const say = msg => { toast.textContent = msg; show(toast); clearTimeout(toastT); toastT = setTimeout(() => show(toast, false), 2200); };

  // ---- 進行状況の保存（同じ端末で再読み込みした時の続き再生用） ----
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ t: v.currentTime, max: maxWatched, gate: gatePassed, at: Date.now() })); } catch (e) {} };
  const load = () => { try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); return s && Date.now() - s.at < 3 * 3600e3 ? s : null; } catch (e) { return null; } };
  const clear = () => { try { localStorage.removeItem(KEY); } catch (e) {} };

  fetch(root.dataset.chapters).then(r => r.json()).then(j => {
    chapters = j.chapters; duration = j.duration;
    gate = chapters.find(c => c.type === 'pause') || null;
    const s = load();
    if (s && s.max > 20) { show(ovStart, false); show(ovResume); ovResume.dataset.t = s.t; ovResume.dataset.max = s.max; ovResume.dataset.gate = s.gate ? 1 : ''; }
  }).catch(() => {});

  // ---- 早送り禁止 ----
  v.addEventListener('timeupdate', () => {
    if (!v.seeking && v.currentTime <= maxWatched + 1.5) maxWatched = Math.max(maxWatched, v.currentTime);
    // 記入ポイントで自動停止
    if (gate && !gatePassed && v.currentTime >= gate.speechEnd) {
      v.pause(); v.currentTime = gate.speechEnd; show(ovGate);
    }
    const d = duration || v.duration || 1;
    progI.style.width = (v.currentTime / d * 100).toFixed(2) + '%';
    timeEl.textContent = `${fmt(v.currentTime)} / ${fmt(d)}`;
    if (Math.floor(v.currentTime) % 3 === 0) save();
  });
  v.addEventListener('seeking', () => {
    if (v.currentTime > maxWatched + 0.5) { v.currentTime = maxWatched; say('先へ進むことはできません'); }
  });
  v.addEventListener('ratechange', () => { if (v.playbackRate !== 1) v.playbackRate = 1; });

  // ---- 再生操作 ----
  const play = () => {
    if (gate && !gatePassed && v.currentTime >= gate.speechEnd - 0.05) { show(ovGate); return; }
    v.play().catch(() => {});
  };
  btnPlay.addEventListener('click', () => (v.paused ? play() : v.pause()));
  v.addEventListener('click', () => (v.paused ? play() : v.pause()));
  v.addEventListener('play', () => { btnPlay.textContent = '❚❚'; btnPlay.setAttribute('aria-label', '一時停止'); lockWake(); });
  v.addEventListener('pause', () => { btnPlay.textContent = '▶'; btnPlay.setAttribute('aria-label', '再生'); save(); });
  btnBack.addEventListener('click', () => { v.currentTime = Math.max(0, v.currentTime - 10); });
  btnRedo.addEventListener('click', () => {
    const i = chapters.findIndex(c => v.currentTime >= c.start && v.currentTime < c.end);
    if (i < 0) return;
    const c = v.currentTime - chapters[i].start < 2 && i > 0 ? chapters[i - 1] : chapters[i];
    v.currentTime = c.start + 0.05; play();
  });

  ovStart.querySelector('.big').addEventListener('click', () => { show(ovStart, false); play(); });
  ovGate.querySelector('.big').addEventListener('click', () => {
    gatePassed = true; show(ovGate, false);
    maxWatched = Math.max(maxWatched, gate.end);
    v.currentTime = gate.end + 0.05; v.play().catch(() => {});
  });
  ovResume.querySelector('.resume').addEventListener('click', () => {
    maxWatched = +ovResume.dataset.max; gatePassed = !!ovResume.dataset.gate;
    v.currentTime = Math.max(0, +ovResume.dataset.t - 2); show(ovResume, false); play();
  });
  ovResume.querySelector('.restart').addEventListener('click', () => { clear(); show(ovResume, false); v.currentTime = 0; play(); });
  v.addEventListener('ended', () => { show(ovEnd); clear(); exitFs(); });
  ovEnd.querySelector('.big').addEventListener('click', () => {
    show(ovEnd, false); gatePassed = false; maxWatched = 0; v.currentTime = 0; play();
  });

  // ---- 全画面 ----
  const canNative = !!(root.requestFullscreen || root.webkitRequestFullscreen);
  const isFs = () => !!(document.fullscreenElement || document.webkitFullscreenElement) || root.classList.contains('pseudo');
  function enterFs() {
    if (canNative) {
      let p;
      try { p = (root.requestFullscreen || root.webkitRequestFullscreen).call(root); } catch (e) { return pseudoOn(); }
      if (p && p.then) p.then(() => { try { screen.orientation.lock('landscape').catch(() => {}); } catch (e) {} }).catch(pseudoOn);
      // 許可されず何も起きない環境向けの保険
      setTimeout(() => { if (!isFs()) pseudoOn(); }, 700);
    } else pseudoOn();
  }
  function pseudoOn() { root.classList.add('pseudo'); document.body.classList.add('lock'); updFs(); }
  function exitFs() {
    if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    root.classList.remove('pseudo'); document.body.classList.remove('lock'); updFs();
  }
  const updFs = () => { btnFs.textContent = isFs() ? '✕ 戻す' : '⛶ 全画面'; };
  btnFs.addEventListener('click', () => (isFs() ? exitFs() : enterFs()));
  document.addEventListener('fullscreenchange', updFs);
  document.addEventListener('webkitfullscreenchange', updFs);

  // ---- 画面が消えないように ----
  async function lockWake() { try { if ('wakeLock' in navigator && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } } catch (e) {} }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !v.paused) lockWake(); });
})();
