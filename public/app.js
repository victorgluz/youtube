(function () {
  const $ = id => document.getElementById(id);

  /* ── state ── */
  let currentUser = null;
  let allVideos = [];
  let currentVideoId = null;
  let activeFilter = '';
  let viewCountedFor = null;
  let saveTimer = null;

  /* ── elements ── */
  const elGrid             = $('grid');
  const elEmpty            = $('empty');
  const elSearch           = $('search');
  const elSearchForm       = $('search-form');
  const elSidebar          = $('sidebar');
  const elSidebarMini      = $('sidebar-mini');
  const elContent          = document.querySelector('.content');
  const elSidebarToggle    = $('sidebar-toggle');
  const elAuthButtons      = $('auth-buttons');
  const elUserMenu         = $('user-menu');
  const elAvatarBtn        = $('avatar-btn');
  const elDropdown         = $('dropdown');
  const elDropdownName     = $('dropdown-name');
  const elDropdownHandle   = $('dropdown-handle');
  const elDropdownAvatar   = $('dropdown-avatar');
  const elBtnLogout        = $('btn-logout');
  const elPlayer           = $('player');
  const elPlayerWrapper    = $('player-wrapper');
  const elPlayerLoading    = $('player-loading');
  const elPlayerError      = $('player-error');
  const elPlayerErrorMsg   = $('player-error-msg');
  const elBtnRetry         = $('btn-retry');
  const elChips            = $('chips');

  const views = ['home', 'watch', 'login', 'register', 'upload', 'profile'];

  /* ── utilities ── */
  function esc(str) {
    return String(str)
      .replace(/&/g,'&amp;').replace(/</g,'&lt;')
      .replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  function formatSize(bytes) {
    if (bytes >= 1e9) return (bytes / 1e9).toFixed(2) + ' GB';
    if (bytes >= 1e6) return (bytes / 1e6).toFixed(1) + ' MB';
    return (bytes / 1e3).toFixed(0) + ' KB';
  }

  function formatViews(n) {
    n = n || 0;
    if (n >= 1e6) return (n / 1e6).toFixed(1).replace(/\.0$/,'') + ' mi';
    if (n >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/,'') + ' mil';
    return n.toString();
  }

  function formatDuration(sec) {
    if (!sec || !Number.isFinite(sec) || sec <= 0) return '';
    sec = Math.floor(sec);
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    if (h > 0) return `${h}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
    return `${m}:${String(s).padStart(2,'0')}`;
  }

  function timeAgo(str) {
    const d = new Date(str.replace(' ','T') + 'Z');
    const diff = (Date.now() - d.getTime()) / 1000;
    if (diff < 60)       return 'agora mesmo';
    if (diff < 3600)     return `há ${Math.floor(diff/60)} min`;
    if (diff < 86400)    return `há ${Math.floor(diff/3600)} h`;
    if (diff < 604800)   return `há ${Math.floor(diff/86400)} dia${Math.floor(diff/86400) > 1 ? 's' : ''}`;
    if (diff < 2629800)  return `há ${Math.floor(diff/604800)} sem`;
    if (diff < 31557600) return `há ${Math.floor(diff/2629800)} ${Math.floor(diff/2629800) > 1 ? 'meses' : 'mês'}`;
    return `há ${Math.floor(diff/31557600)} ano${Math.floor(diff/31557600) > 1 ? 's' : ''}`;
  }

  function avatarLetter(username) {
    return (username || '?').charAt(0).toUpperCase();
  }

  function isFormatPlayable(filename) {
    const ext = (filename || '').toLowerCase().slice(filename.lastIndexOf('.'));
    return ['.mp4','.webm','.m4v','.mov'].includes(ext);
  }

  function showView(name) {
    views.forEach(v => $('view-' + v).classList.toggle('hidden', v !== name));

    if (name !== 'watch') stopPlayer();

    document.querySelectorAll('.sidebar-item, .sidebar-mini-item').forEach(el => {
      const href = el.getAttribute('href');
      el.classList.toggle('active',
        (name === 'home' && href === '#/') ||
        (name === 'profile' && href === '#/profile'));
    });
  }

  /* ── API helpers ── */
  async function api(method, url, body) {
    const opts = { method, headers: {} };
    if (body && !(body instanceof FormData)) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    } else if (body) {
      opts.body = body;
    }
    const res = await fetch(url, opts);
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || 'Erro desconhecido');
    return json;
  }

  /* ── auth state ── */
  async function loadMe() {
    try {
      currentUser = await api('GET', '/api/auth/me');
    } catch (_) {
      currentUser = null;
    }
    renderTopbarAuth();
  }

  function renderTopbarAuth() {
    if (currentUser) {
      elAuthButtons.classList.add('hidden');
      elUserMenu.classList.remove('hidden');
      elAvatarBtn.textContent = avatarLetter(currentUser.username);
      elDropdownAvatar.textContent = avatarLetter(currentUser.username);
      elDropdownName.textContent = currentUser.username;
      elDropdownHandle.textContent = '@' + currentUser.username;
    } else {
      elAuthButtons.classList.remove('hidden');
      elUserMenu.classList.add('hidden');
      elAvatarBtn.textContent = '';
    }
  }

  /* ── topbar sidebar toggle ── */
  let sidebarMini = window.innerWidth <= 1280;
  applySidebarMode();

  function applySidebarMode() {
    if (sidebarMini) {
      elSidebar.classList.add('hidden-full');
      elSidebarMini.classList.add('active');
      elContent.classList.add('sidebar-mini-mode');
    } else {
      elSidebar.classList.remove('hidden-full');
      elSidebarMini.classList.remove('active');
      elContent.classList.remove('sidebar-mini-mode');
    }
  }

  elSidebarToggle.addEventListener('click', () => {
    sidebarMini = !sidebarMini;
    applySidebarMode();
  });

  window.addEventListener('resize', () => {
    if (window.innerWidth <= 900) {
      elSidebar.classList.add('hidden-full');
      elSidebarMini.classList.add('active');
    } else if (!sidebarMini) {
      elSidebar.classList.remove('hidden-full');
      elSidebarMini.classList.remove('active');
    }
  });

  /* ── avatar dropdown ── */
  elAvatarBtn.addEventListener('click', e => {
    e.stopPropagation();
    elDropdown.classList.toggle('open');
  });
  document.addEventListener('click', () => elDropdown.classList.remove('open'));
  elDropdown.addEventListener('click', e => e.stopPropagation());

  elBtnLogout.addEventListener('click', async () => {
    await api('POST', '/api/auth/logout');
    currentUser = null;
    renderTopbarAuth();
    window.location.hash = '#/';
  });

  /* ── search ── */
  elSearchForm.addEventListener('submit', e => {
    e.preventDefault();
    const hash = window.location.hash || '#/';
    if (hash.startsWith('#/watch')) {
      window.location.hash = '#/';
    } else {
      filterAndRenderHome();
    }
  });

  elSearch.addEventListener('input', () => {
    const hash = window.location.hash || '#/';
    if (!hash.startsWith('#/watch')) {
      filterAndRenderHome();
    }
  });

  /* ── chips ── */
  elChips.addEventListener('click', e => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    elChips.querySelectorAll('.chip').forEach(c => c.classList.remove('chip-active'));
    chip.classList.add('chip-active');
    activeFilter = chip.dataset.filter || '';
    filterAndRenderHome();
  });

  /* ── HOME ── */
  function thumbHtml(video, size) {
    const cls = size === 'small' ? 'next-thumb' : 'card-thumb';
    const placeCls = size === 'small' ? 'next-thumb-placeholder' : 'card-thumb-placeholder';
    if (video.thumb) {
      return `<img class="${cls}" src="/thumbs/${esc(video.thumb)}" alt="" loading="lazy" />`;
    }
    return `<div class="${placeCls}"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg></div>`;
  }

  function createCard(video, showDelete) {
    const card = document.createElement('div');
    card.className = 'card';

    const letter = avatarLetter(video.username);
    const duration = formatDuration(video.duration);
    const views = formatViews(video.views) + ' visualizaç' + ((video.views === 1) ? 'ão' : 'ões');
    const sub = `${views} • ${timeAgo(video.created_at)}`;

    card.innerHTML = `
      <div class="card-thumb-wrap">
        ${thumbHtml(video)}
        ${duration ? `<span class="card-duration">${duration}</span>` : ''}
      </div>
      <div class="card-body">
        <div class="card-avatar" aria-hidden="true">${letter}</div>
        <div class="card-info">
          <div class="card-title">${esc(video.title)}</div>
          <div class="card-channel">@${esc(video.username)}</div>
          <div class="card-meta">${sub}</div>
        </div>
      </div>
      ${showDelete ? `<button class="card-delete" data-id="${video.id}" aria-label="Excluir">Excluir</button>` : ''}
    `;

    card.addEventListener('click', e => {
      if (e.target.closest('.card-delete')) return;
      window.location.hash = '#/watch?v=' + video.id;
    });

    if (showDelete) {
      card.querySelector('.card-delete').addEventListener('click', async e => {
        e.stopPropagation();
        if (!confirm('Excluir este vídeo? Esta ação não pode ser desfeita.')) return;
        try {
          await api('DELETE', '/api/videos/' + video.id);
          allVideos = allVideos.filter(v => v.id !== video.id);
          renderProfile();
        } catch (err) {
          alert(err.message);
        }
      });
    }

    return card;
  }

  function filterAndRenderHome() {
    const q = elSearch.value.toLowerCase().trim();
    let list = q
      ? allVideos.filter(v => v.title.toLowerCase().includes(q) || (v.username || '').toLowerCase().includes(q))
      : allVideos.slice();

    if (activeFilter === 'popular') {
      list.sort((a, b) => (b.views || 0) - (a.views || 0));
    } else if (activeFilter === 'recent') {
      list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    }

    elGrid.innerHTML = '';
    if (list.length === 0) {
      elEmpty.classList.remove('hidden');
      return;
    }
    elEmpty.classList.add('hidden');
    list.forEach(v => elGrid.appendChild(createCard(v, false)));
  }

  async function loadHome() {
    try {
      allVideos = await api('GET', '/api/videos');
    } catch (_) {
      allVideos = [];
    }
    filterAndRenderHome();
  }

  /* ── PLAYER ── */
  function stopPlayer() {
    try { elPlayer.pause(); } catch (_) {}
    elPlayer.removeAttribute('src');
    elPlayer.load();
    elPlayerLoading.classList.add('hidden');
    elPlayerError.classList.add('hidden');
    if (saveTimer) { clearInterval(saveTimer); saveTimer = null; }
    currentVideoId = null;
    viewCountedFor = null;
  }

  function showPlayerLoading(show) {
    elPlayerLoading.classList.toggle('hidden', !show);
  }

  function showPlayerError(msg) {
    elPlayerLoading.classList.add('hidden');
    elPlayerErrorMsg.textContent = msg;
    elPlayerError.classList.remove('hidden');
  }

  /* ── SVG icon snippets ── */
  const SVG_PLAY  = '<path d="M8 5v14l11-7z"/>';
  const SVG_PAUSE = '<path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/>';
  const SVG_VOL   = '<path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/>';
  const SVG_MUTE  = '<path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"/>';
  const SVG_FS    = '<path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z"/>';
  const SVG_FS_X  = '<path d="M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-11V5h-2v5h5V8h-3z"/>';

  function syncPlayIcon() {
    $('ctrl-play-icon').innerHTML = elPlayer.paused ? SVG_PLAY : SVG_PAUSE;
    $('ctrl-play').setAttribute('aria-label', elPlayer.paused ? 'Reproduzir' : 'Pausar');
  }

  function syncVolIcon() {
    $('ctrl-vol-icon').innerHTML = (elPlayer.muted || elPlayer.volume === 0) ? SVG_MUTE : SVG_VOL;
    $('ctrl-vol').value = elPlayer.muted ? 0 : elPlayer.volume;
  }

  function syncFsIcon() {
    $('ctrl-fs-icon').innerHTML = document.fullscreenElement ? SVG_FS_X : SVG_FS;
  }

  function syncProgress() {
    if (!elPlayer.duration) return;
    const pct = (elPlayer.currentTime / elPlayer.duration * 100).toFixed(3) + '%';
    $('player-prog-fill').style.width = pct;
    $('player-prog-knob').style.left = pct;

    if (elPlayer.buffered.length) {
      const buf = elPlayer.buffered.end(elPlayer.buffered.length - 1);
      $('player-prog-buf').style.width = (buf / elPlayer.duration * 100).toFixed(3) + '%';
    }

    $('ctrl-time').textContent = formatDuration(elPlayer.currentTime) + ' / ' + formatDuration(elPlayer.duration);
  }

  function setupPlayerListenersOnce() {
    if (elPlayer.dataset.boundEvents) return;
    elPlayer.dataset.boundEvents = '1';

    elPlayer.addEventListener('waiting', () => showPlayerLoading(true));
    elPlayer.addEventListener('stalled', () => showPlayerLoading(true));
    elPlayer.addEventListener('loadstart', () => showPlayerLoading(true));
    elPlayer.addEventListener('canplay', () => showPlayerLoading(false));
    elPlayer.addEventListener('playing', () => { showPlayerLoading(false); syncPlayIcon(); });
    elPlayer.addEventListener('pause', () => { showPlayerLoading(false); syncPlayIcon(); });
    elPlayer.addEventListener('volumechange', syncVolIcon);
    elPlayer.addEventListener('durationchange', syncProgress);
    elPlayer.addEventListener('ended', syncPlayIcon);

    elPlayer.addEventListener('error', () => {
      const err = elPlayer.error;
      let msg = 'Não foi possível reproduzir o vídeo.';
      if (err) {
        if (err.code === 4) msg = 'Formato não suportado pelo navegador. Use MP4 ou WebM para melhor compatibilidade.';
        else if (err.code === 3) msg = 'Erro ao decodificar o vídeo.';
        else if (err.code === 2) msg = 'Falha de rede ao carregar.';
      }
      showPlayerError(msg);
    });

    elPlayer.addEventListener('timeupdate', () => {
      syncProgress();
      if (!currentVideoId || !elPlayer.duration) return;
      const pct = elPlayer.currentTime / elPlayer.duration;
      if (pct >= 0.1 && viewCountedFor !== currentVideoId) {
        viewCountedFor = currentVideoId;
        api('POST', '/api/videos/' + currentVideoId + '/view').catch(() => {});
      }
    });

    elBtnRetry.addEventListener('click', () => {
      if (!currentVideoId) return;
      elPlayerError.classList.add('hidden');
      const src = elPlayer.dataset.lastSrc;
      if (src) {
        elPlayer.src = src;
        elPlayer.load();
        elPlayer.play().catch(() => {});
      }
    });

    /* keyboard shortcuts */
    document.addEventListener('keydown', e => {
      const inWatch = (window.location.hash || '#/').startsWith('#/watch');
      if (!inWatch) return;
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      if (!elPlayer.src) return;

      switch (e.key) {
        case ' ':
        case 'k':
          e.preventDefault();
          if (elPlayer.paused) elPlayer.play(); else elPlayer.pause();
          break;
        case 'ArrowLeft':
          e.preventDefault();
          elPlayer.currentTime = Math.max(0, elPlayer.currentTime - 5);
          break;
        case 'ArrowRight':
          e.preventDefault();
          elPlayer.currentTime = Math.min(elPlayer.duration || 0, elPlayer.currentTime + 5);
          break;
        case 'j':
          elPlayer.currentTime = Math.max(0, elPlayer.currentTime - 10); break;
        case 'l':
          elPlayer.currentTime = Math.min(elPlayer.duration || 0, elPlayer.currentTime + 10); break;
        case 'm':
          elPlayer.muted = !elPlayer.muted; break;
        case 'f':
          if (document.fullscreenElement) document.exitFullscreen();
          else elPlayerWrapper.requestFullscreen?.();
          break;
      }
    });

    document.addEventListener('fullscreenchange', syncFsIcon);

    $('btn-share').addEventListener('click', async () => {
      const url = window.location.href;
      try {
        if (navigator.share) await navigator.share({ url, title: $('watch-title').textContent });
        else {
          await navigator.clipboard.writeText(url);
          $('btn-share').querySelector('span').textContent = 'Copiado!';
          setTimeout(() => { $('btn-share').querySelector('span').textContent = 'Compartilhar'; }, 1500);
        }
      } catch (_) {}
    });

    $('btn-like').addEventListener('click', () => {
      const btn = $('btn-like');
      const cur = parseInt($('like-count').textContent, 10) || 0;
      const liked = btn.classList.toggle('liked');
      $('like-count').textContent = liked ? cur + 1 : Math.max(0, cur - 1);
      if (currentVideoId) {
        const key = 'movies:like:' + currentVideoId;
        if (liked) localStorage.setItem(key, '1'); else localStorage.removeItem(key);
      }
    });
  }
  setupPlayerListenersOnce();

  /* ── Custom controls wiring ── */
  function setupCustomControls() {
    if ($('ctrl-play').dataset.bound) return;
    $('ctrl-play').dataset.bound = '1';

    /* play / pause */
    $('ctrl-play').addEventListener('click', () => {
      if (elPlayer.paused) elPlayer.play(); else elPlayer.pause();
    });

    /* click on video toggles play/pause */
    elPlayer.addEventListener('click', () => {
      if (elPlayer.paused) elPlayer.play(); else elPlayer.pause();
    });

    /* mute toggle */
    $('ctrl-mute').addEventListener('click', () => {
      elPlayer.muted = !elPlayer.muted;
    });

    /* volume slider */
    $('ctrl-vol').addEventListener('input', () => {
      elPlayer.volume = parseFloat($('ctrl-vol').value);
      elPlayer.muted = elPlayer.volume === 0;
      localStorage.setItem('movies:vol', String(elPlayer.volume));
    });

    /* restore volume */
    const savedVol = parseFloat(localStorage.getItem('movies:vol') || '1');
    elPlayer.volume = isNaN(savedVol) ? 1 : Math.max(0, Math.min(1, savedVol));
    $('ctrl-vol').value = elPlayer.volume;

    /* speed */
    $('ctrl-speed').addEventListener('change', () => {
      elPlayer.playbackRate = parseFloat($('ctrl-speed').value);
      localStorage.setItem('movies:speed', $('ctrl-speed').value);
    });

    /* restore speed */
    const savedSpeed = localStorage.getItem('movies:speed') || '1';
    $('ctrl-speed').value = savedSpeed;
    elPlayer.playbackRate = parseFloat(savedSpeed);

    /* fullscreen */
    $('ctrl-fs').addEventListener('click', () => {
      if (document.fullscreenElement) document.exitFullscreen();
      else elPlayerWrapper.requestFullscreen?.();
    });

    /* PiP */
    $('btn-pip').addEventListener('click', async () => {
      try {
        if (document.pictureInPictureElement) await document.exitPictureInPicture();
        else if (elPlayer.requestPictureInPicture) await elPlayer.requestPictureInPicture();
      } catch (_) {}
    });

    /* ── seek bar ── */
    let isSeeking = false;

    function seekPct(e) {
      const rect = $('player-prog-track').getBoundingClientRect();
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    }

    function applySeekVisual(pct) {
      const w = (pct * 100).toFixed(3) + '%';
      $('player-prog-fill').style.width = w;
      $('player-prog-knob').style.left = w;
    }

    $('player-prog-area').addEventListener('mousedown', e => {
      if (!elPlayer.duration) return;
      isSeeking = true;
      elPlayerWrapper.classList.add('seeking', 'ctrl-visible');
      applySeekVisual(seekPct(e));
    });

    $('player-prog-area').addEventListener('touchstart', e => {
      if (!elPlayer.duration) return;
      isSeeking = true;
      elPlayerWrapper.classList.add('seeking', 'ctrl-visible');
      applySeekVisual(seekPct(e));
    }, { passive: true });

    document.addEventListener('mousemove', e => {
      if (!isSeeking) return;
      applySeekVisual(seekPct(e));
    });

    document.addEventListener('touchmove', e => {
      if (!isSeeking) return;
      applySeekVisual(seekPct(e));
    }, { passive: true });

    function commitSeek(e) {
      if (!isSeeking) return;
      isSeeking = false;
      elPlayerWrapper.classList.remove('seeking');
      elPlayer.currentTime = seekPct(e) * elPlayer.duration;
    }

    document.addEventListener('mouseup', commitSeek);
    document.addEventListener('touchend', commitSeek);

    /* ── auto-hide controls ── */
    let hideTimer = null;

    function showControls() {
      elPlayerWrapper.classList.add('ctrl-visible');
      clearTimeout(hideTimer);
      if (!elPlayer.paused) {
        hideTimer = setTimeout(() => elPlayerWrapper.classList.remove('ctrl-visible'), 3000);
      }
    }

    elPlayerWrapper.addEventListener('mousemove', showControls);
    elPlayerWrapper.addEventListener('touchstart', showControls, { passive: true });

    elPlayerWrapper.addEventListener('mouseleave', () => {
      if (!elPlayer.paused) {
        clearTimeout(hideTimer);
        elPlayerWrapper.classList.remove('ctrl-visible');
      }
    });

    elPlayer.addEventListener('pause', () => {
      clearTimeout(hideTimer);
      elPlayerWrapper.classList.add('ctrl-visible');
    });

    elPlayer.addEventListener('play', () => {
      hideTimer = setTimeout(() => elPlayerWrapper.classList.remove('ctrl-visible'), 3000);
    });
  }
  setupCustomControls();

  function loadPlayerSource(video) {
    const src = '/stream/' + encodeURIComponent(video.filename);
    elPlayerError.classList.add('hidden');
    showPlayerLoading(true);

    /* reset progress UI */
    $('player-prog-fill').style.width = '0%';
    $('player-prog-knob').style.left = '0%';
    $('player-prog-buf').style.width = '0%';
    $('ctrl-time').textContent = '0:00 / 0:00';

    try { elPlayer.pause(); } catch (_) {}
    elPlayer.removeAttribute('src');
    elPlayer.load();

    elPlayer.dataset.lastSrc = src;
    elPlayer.src = src;
    elPlayer.load();

    /* restore saved speed */
    const savedSpeed = parseFloat(localStorage.getItem('movies:speed') || '1');
    elPlayer.playbackRate = isNaN(savedSpeed) ? 1 : savedSpeed;
    const ctrlSpeed = $('ctrl-speed');
    if (ctrlSpeed) ctrlSpeed.value = String(isNaN(savedSpeed) ? 1 : savedSpeed);

    if (!isFormatPlayable(video.filename)) {
      const ext = video.filename.slice(video.filename.lastIndexOf('.'));
      showPlayerError(`Formato ${ext} pode não tocar no navegador. Recomendado: MP4 ou WebM.`);
    }

    const resumeKey = 'movies:resume:' + video.id;
    const resumeAt = parseFloat(localStorage.getItem(resumeKey) || '0');

    const onMeta = () => {
      if (resumeAt > 5 && elPlayer.duration && resumeAt < elPlayer.duration - 5) {
        elPlayer.currentTime = resumeAt;
      }
      elPlayer.removeEventListener('loadedmetadata', onMeta);
    };
    elPlayer.addEventListener('loadedmetadata', onMeta);

    elPlayer.play().catch(() => {});

    if (saveTimer) clearInterval(saveTimer);
    saveTimer = setInterval(() => {
      if (currentVideoId && elPlayer.currentTime > 5 && !elPlayer.ended) {
        localStorage.setItem('movies:resume:' + currentVideoId, String(elPlayer.currentTime));
      } else if (currentVideoId && elPlayer.ended) {
        localStorage.removeItem('movies:resume:' + currentVideoId);
      }
    }, 5000);
  }

  /* ── WATCH ── */
  async function renderWatch(id) {
    let video;
    try {
      video = await api('GET', '/api/videos/' + id);
    } catch (_) {
      window.location.hash = '#/';
      return;
    }

    currentVideoId = video.id;
    viewCountedFor = null;

    loadPlayerSource(video);

    $('watch-title').textContent = video.title;
    $('watch-avatar').textContent = avatarLetter(video.username);
    $('watch-channel-name').textContent = video.username;
    $('watch-channel-sub').textContent = '@' + video.username;

    const meta = [
      formatViews(video.views) + ' visualizaç' + ((video.views === 1) ? 'ão' : 'ões'),
      timeAgo(video.created_at),
      formatSize(video.size),
    ].join(' • ');
    $('watch-desc-meta').textContent = meta;

    const desc = video.description || 'Sem descrição.';
    $('watch-desc-content').textContent = desc;

    const card = $('watch-desc-card');
    const toggle = $('watch-desc-toggle');
    card.classList.remove('expanded');

    requestAnimationFrame(() => {
      const content = $('watch-desc-content');
      const overflows = content.scrollHeight > content.clientHeight + 4;
      toggle.classList.toggle('hidden', !overflows);
      toggle.textContent = 'Mostrar mais';
    });

    if (!card.dataset.bound) {
      card.dataset.bound = '1';
      card.addEventListener('click', e => {
        if (e.target === toggle) return;
        if (!card.classList.contains('expanded')) {
          card.classList.add('expanded');
          toggle.textContent = 'Mostrar menos';
        }
      });
      toggle.addEventListener('click', e => {
        e.stopPropagation();
        const expanded = card.classList.toggle('expanded');
        toggle.textContent = expanded ? 'Mostrar menos' : 'Mostrar mais';
      });
    }

    const liked = !!localStorage.getItem('movies:like:' + video.id);
    $('btn-like').classList.toggle('liked', liked);
    $('like-count').textContent = liked ? 1 : 0;

    const nextList = $('next-list');
    nextList.innerHTML = '';

    let others = allVideos;
    if (others.length <= 1) {
      try { others = await api('GET', '/api/videos'); allVideos = others; } catch (_) { others = []; }
    }
    others.filter(v => v.id !== video.id).forEach(v => {
      const item = document.createElement('div');
      item.className = 'next-item';
      const dur = formatDuration(v.duration);
      item.innerHTML = `
        <div class="next-thumb-wrap">
          ${thumbHtml(v, 'small')}
          ${dur ? `<span class="next-duration">${dur}</span>` : ''}
        </div>
        <div class="next-info">
          <div class="next-title">${esc(v.title)}</div>
          <div class="next-channel">@${esc(v.username)}</div>
          <div class="next-meta">${formatViews(v.views)} visualizações • ${timeAgo(v.created_at)}</div>
        </div>
      `;
      item.addEventListener('click', () => { window.location.hash = '#/watch?v=' + v.id; });
      nextList.appendChild(item);
    });
  }

  /* ── LOGIN ── */
  function renderLogin() {
    const form = $('login-form');
    const errEl = $('login-error');
    form.onsubmit = async e => {
      e.preventDefault();
      errEl.classList.add('hidden');
      const email = $('login-email').value;
      const password = $('login-password').value;
      try {
        currentUser = await api('POST', '/api/auth/login', { email, password });
        renderTopbarAuth();
        await loadHome();
        window.location.hash = '#/';
      } catch (err) {
        errEl.textContent = err.message;
        errEl.classList.remove('hidden');
      }
    };
  }

  /* ── REGISTER ── */
  function renderRegister() {
    const form = $('register-form');
    const errEl = $('register-error');
    form.onsubmit = async e => {
      e.preventDefault();
      errEl.classList.add('hidden');
      const username = $('reg-username').value;
      const email = $('reg-email').value;
      const password = $('reg-password').value;
      try {
        currentUser = await api('POST', '/api/auth/register', { username, email, password });
        renderTopbarAuth();
        await loadHome();
        window.location.hash = '#/';
      } catch (err) {
        errEl.textContent = err.message;
        errEl.classList.remove('hidden');
      }
    };
  }

  /* ── UPLOAD ── */
  function renderUpload() {
    if (!currentUser) { window.location.hash = '#/login'; return; }

    const form         = $('upload-form');
    const dropZone     = $('drop-zone');
    const videoInput   = $('video-input');
    const errEl        = $('upload-error');
    const progressWrap = $('progress-wrap');
    const progressFill = $('progress-fill');
    const progressText = $('progress-text');
    const submitBtn    = $('btn-upload-submit');
    const thumbInput   = $('thumb-input');
    const thumbPreview = $('thumb-preview');
    const thumbPreviewWrap = $('thumb-preview-wrap');
    const durationInput = $('upload-duration');

    dropZone.ondragover  = e => { e.preventDefault(); dropZone.classList.add('drag-over'); };
    dropZone.ondragleave = () => dropZone.classList.remove('drag-over');
    dropZone.ondrop = e => {
      e.preventDefault();
      dropZone.classList.remove('drag-over');
      const file = e.dataTransfer.files[0];
      if (file) {
        const dt = new DataTransfer();
        dt.items.add(file);
        videoInput.files = dt.files;
        onVideoSelected(file);
      }
    };

    videoInput.onchange = () => {
      if (videoInput.files[0]) onVideoSelected(videoInput.files[0]);
    };

    function onVideoSelected(file) {
      $('drop-filename').textContent = `${file.name} • ${formatSize(file.size)}`;
      $('drop-filename').classList.remove('hidden');

      const probe = document.createElement('video');
      probe.preload = 'metadata';
      const url = URL.createObjectURL(file);
      probe.src = url;
      probe.onloadedmetadata = () => {
        if (Number.isFinite(probe.duration) && probe.duration > 0) {
          durationInput.value = probe.duration.toFixed(2);
        }
        URL.revokeObjectURL(url);
      };
      probe.onerror = () => URL.revokeObjectURL(url);
    }

    thumbInput.onchange = () => {
      const file = thumbInput.files[0];
      if (file) {
        const url = URL.createObjectURL(file);
        thumbPreview.src = url;
        thumbPreview.classList.remove('hidden');
        thumbPreviewWrap.classList.add('hidden');
      }
    };

    form.onsubmit = e => {
      e.preventDefault();
      errEl.classList.add('hidden');

      if (!videoInput.files[0]) {
        errEl.textContent = 'Selecione um arquivo de vídeo.';
        errEl.classList.remove('hidden');
        return;
      }

      const fd = new FormData(form);
      const xhr = new XMLHttpRequest();

      progressWrap.classList.remove('hidden');
      submitBtn.disabled = true;
      submitBtn.textContent = 'Enviando...';

      xhr.upload.onprogress = ev => {
        if (ev.lengthComputable) {
          const pct = Math.round((ev.loaded / ev.total) * 100);
          progressFill.style.width = pct + '%';
          progressText.textContent = pct + '%';
        }
      };

      xhr.onload = () => {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Enviar';
        progressWrap.classList.add('hidden');
        progressFill.style.width = '0%';
        if (xhr.status === 201) {
          const video = JSON.parse(xhr.responseText);
          allVideos.unshift(video);
          form.reset();
          window.location.hash = '#/watch?v=' + video.id;
        } else {
          let msg = 'Erro ao enviar';
          try { msg = JSON.parse(xhr.responseText).error || msg; } catch (_) {}
          errEl.textContent = msg;
          errEl.classList.remove('hidden');
        }
      };

      xhr.onerror = () => {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Enviar';
        progressWrap.classList.add('hidden');
        errEl.textContent = 'Falha na conexão.';
        errEl.classList.remove('hidden');
      };

      xhr.open('POST', '/api/videos');
      xhr.send(fd);
    };
  }

  /* ── PROFILE ── */
  async function renderProfile() {
    if (!currentUser) { window.location.hash = '#/login'; return; }

    $('profile-avatar').textContent = avatarLetter(currentUser.username);
    $('profile-username').textContent = currentUser.username;
    $('profile-handle').textContent = '@' + currentUser.username;

    let userVideos;
    try {
      userVideos = await api('GET', '/api/videos?userId=' + currentUser.id);
    } catch (_) { userVideos = []; }

    const totalViews = userVideos.reduce((s, v) => s + (v.views || 0), 0);
    $('profile-count').textContent =
      userVideos.length + ' vídeo' + (userVideos.length !== 1 ? 's' : '')
      + ' • ' + formatViews(totalViews) + ' visualizações';

    const grid = $('profile-grid');
    const emptyEl = $('profile-empty');
    grid.innerHTML = '';

    if (userVideos.length === 0) {
      emptyEl.classList.remove('hidden');
      return;
    }
    emptyEl.classList.add('hidden');
    userVideos.forEach(v => grid.appendChild(createCard(v, true)));
  }

  /* ── ROUTER ── */
  async function route() {
    const hash = window.location.hash || '#/';

    if (hash.startsWith('#/watch')) {
      const params = new URLSearchParams(hash.replace('#/watch?', ''));
      const id = params.get('v');
      showView('watch');
      if (allVideos.length === 0) {
        try { allVideos = await api('GET', '/api/videos'); } catch (_) {}
      }
      await renderWatch(id);

    } else if (hash === '#/login') {
      showView('login');
      renderLogin();

    } else if (hash === '#/register') {
      showView('register');
      renderRegister();

    } else if (hash === '#/upload') {
      showView('upload');
      renderUpload();

    } else if (hash === '#/profile') {
      showView('profile');
      await renderProfile();

    } else {
      showView('home');
      await loadHome();
    }

    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  }

  window.addEventListener('hashchange', route);

  async function init() {
    await loadMe();
    await route();
  }

  init();
})();
