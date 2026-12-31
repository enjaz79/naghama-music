(() => {
  'use strict';

  const DB_NAME = 'naghama_db_v1';
  const DB_VERSION = 1;
  const STORE_TRACKS = 'tracks';
  const STORE_PLAYLISTS = 'playlists';

  const COVER_GRADIENTS = [
    'linear-gradient(135deg, #0d9488 0%, #0f172a 100%)',
    'linear-gradient(135deg, #10b981 0%, #064e3b 100%)',
    'linear-gradient(135deg, #d97706 0%, #451a03 100%)',
    'linear-gradient(135deg, #0284c7 0%, #082f49 100%)',
    'linear-gradient(135deg, #e11d48 0%, #4c0519 100%)',
    'linear-gradient(135deg, #059669 0%, #1e293b 100%)',
    'linear-gradient(135deg, #ea580c 0%, #1c1917 100%)',
  ];

  const FREE_SOURCES = [
    {
      name: 'Internet Archive Audio',
      desc: 'مكتبة صوتية وموسيقية مفتوحة بتنزيل MP3 مباشر.',
      url: 'https://archive.org/details/audio',
    },
    {
      name: 'Pixabay Music',
      desc: 'مقطوعات موسيقية مجانية بدون حقوق بتنزيل سريع.',
      url: 'https://pixabay.com/music/',
    },
    {
      name: 'Jamendo Music',
      desc: 'آلاف الألبومات المستقلة المجانية للاستماع والتنزيل.',
      url: 'https://www.jamendo.com/start',
    },
    {
      name: 'Free Music Archive',
      desc: 'أرشيف موسيقى مرخصة ومجانية بصيغة MP3.',
      url: 'https://freemusicarchive.org/',
    },
  ];

  const ICON_PLAY = `<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" style="margin-right:-2px;"><polygon points="6 4 20 12 6 20 6 4"/></svg>`;
  const ICON_PAUSE = `<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4.2" height="16" rx="1.2"/><rect x="13.8" y="4" width="4.2" height="16" rx="1.2"/></svg>`;
  const ICON_HEART_OFF = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`;
  const ICON_HEART_ON = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`;

  const state = {
    db: null,
    tracks: [],
    playlists: [],
    queue: [],
    currentTrackId: null,
    currentObjectUrl: null,
    isPlaying: false,
    shuffle: false,
    repeat: 'off', // 'off' | 'all' | 'one'
    speed: 1,
    filter: 'all',
    search: '',
    activePlaylistId: null,
    sleepTimerId: null,
    sleepMinutes: 0,
  };

  const audio = document.getElementById('audioEl');
  const $ = (id) => document.getElementById(id);

  /* ---------------- IndexedDB ---------------- */
  function openDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_TRACKS)) {
          db.createObjectStore(STORE_TRACKS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_PLAYLISTS)) {
          db.createObjectStore(STORE_PLAYLISTS, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  function dbGetAll(storeName) {
    return new Promise((resolve, reject) => {
      const tx = state.db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  function dbPut(storeName, item) {
    return new Promise((resolve, reject) => {
      const tx = state.db.transaction(storeName, 'readwrite');
      const req = tx.objectStore(storeName).put(item);
      req.onsuccess = () => resolve(item);
      req.onerror = () => reject(req.error);
    });
  }

  function dbDelete(storeName, id) {
    return new Promise((resolve, reject) => {
      const tx = state.db.transaction(storeName, 'readwrite');
      const req = tx.objectStore(storeName).delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  /* ---------------- Built-in Synthesized Demo WAV Generator ---------------- */
  function createDemoWavBlob(notes, bpm = 92, durationSec = 10) {
    const sampleRate = 22050;
    const totalSamples = sampleRate * durationSec;
    const buffer = new ArrayBuffer(44 + totalSamples * 2);
    const view = new DataView(buffer);

    const writeStr = (offset, s) => {
      for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
    };
    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + totalSamples * 2, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, totalSamples * 2, true);

    const beatSec = 60 / bpm;
    for (let i = 0; i < totalSamples; i++) {
      const t = i / sampleRate;
      const idx = Math.floor(t / beatSec) % notes.length;
      const localT = t % beatSec;
      const freq = notes[idx];
      const env = Math.min(1, localT / 0.035) * Math.exp(-localT * 2.4);
      const tone =
        0.55 * Math.sin(2 * Math.PI * freq * t) +
        0.22 * Math.sin(2 * Math.PI * (freq * 1.5) * t) +
        0.12 * Math.sin(2 * Math.PI * (freq * 0.5) * t);
      const fadeOut = t > durationSec - 0.8 ? Math.max(0, (durationSec - t) / 0.8) : 1;
      const sample = Math.max(-1, Math.min(1, tone * env * 0.36 * fadeOut));
      view.setInt16(44 + i * 2, sample * 32767, true);
    }

    return new Blob([buffer], { type: 'audio/wav' });
  }

  async function seedDemoTracksIfEmpty() {
    if (localStorage.getItem('naghama_seeded_v1')) return;
    const demos = [
      {
        id: 'demo-1',
        title: 'نسيم المساء (تجريبي)',
        artist: 'نغمة • لحن هادئ',
        notes: [261.63, 329.63, 392.0, 493.88, 392.0, 329.63, 293.66, 349.23],
        bpm: 84,
        duration: 12,
        gradient: COVER_GRADIENTS[0],
        glyph: '♪',
      },
      {
        id: 'demo-2',
        title: 'سكون الليل (تجريبي)',
        artist: 'نغمة • أجواء ليلية',
        notes: [220.0, 261.63, 329.63, 293.66, 246.94, 293.66, 392.0, 329.63],
        bpm: 76,
        duration: 12,
        gradient: COVER_GRADIENTS[2],
        glyph: '♫',
      },
      {
        id: 'demo-3',
        title: 'بداية الصباح (تجريبي)',
        artist: 'نغمة • إيقاع خفيف',
        notes: [293.66, 369.99, 440.0, 587.33, 493.88, 440.0, 369.99, 329.63],
        bpm: 100,
        duration: 10,
        gradient: COVER_GRADIENTS[3],
        glyph: '♩',
      },
    ];

    for (let i = 0; i < demos.length; i++) {
      const d = demos[i];
      const blob = createDemoWavBlob(d.notes, d.bpm, d.duration);
      const track = {
        id: d.id,
        title: d.title,
        artist: d.artist,
        duration: d.duration,
        size: blob.size,
        mime: blob.type,
        blob,
        favorite: i === 0,
        isDemo: true,
        gradient: d.gradient,
        glyph: d.glyph,
        createdAt: Date.now() - (demos.length - i) * 1000,
      };
      await dbPut(STORE_TRACKS, track);
    }

    const defaultPlaylist = {
      id: 'pl-favorites-chill',
      name: 'مزاج هادئ',
      trackIds: ['demo-1', 'demo-2'],
      gradient: COVER_GRADIENTS[1],
      createdAt: Date.now(),
    };
    await dbPut(STORE_PLAYLISTS, defaultPlaylist);
    localStorage.setItem('naghama_seeded_v1', '1');
  }

  /* ---------------- Utils ---------------- */
  function fmtTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  function fmtSize(bytes) {
    if (!bytes) return '0 KB';
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function escapeHtml(str) {
    return String(str || '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[c]);
  }

  function makeId(prefix = 'id') {
    return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  }

  function cleanFilenameToTitle(name) {
    return decodeURIComponent(name || 'أغنية جديدة')
      .replace(/\.[^.]+$/, '')
      .replace(/[_-]+/g, ' ')
      .trim() || 'أغنية جديدة';
  }

  let toastTimer = null;
  function toast(msg, duration = 2600) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), duration);
  }

  function probeDuration(blob) {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(blob);
      const a = new Audio();
      const done = (val) => {
        URL.revokeObjectURL(url);
        resolve(Number.isFinite(val) ? val : 0);
      };
      a.preload = 'metadata';
      a.onloadedmetadata = () => done(a.duration);
      a.onerror = () => done(0);
      a.src = url;
      setTimeout(() => done(0), 3500);
    });
  }

  /* ---------------- Navigation ---------------- */
  function switchView(name) {
    document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${name}`));
    document.querySelectorAll('.nav-item').forEach((b) => b.classList.toggle('active', b.dataset.nav === name));
    if (name !== 'playlists') {
      state.activePlaylistId = null;
      renderPlaylists();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ---------------- Rendering ---------------- */
  function renderStats() {
    const totalBytes = state.tracks.reduce((acc, t) => acc + (t.size || 0), 0);
    const favCount = state.tracks.filter((t) => t.favorite).length;
    $('statTracks').textContent = state.tracks.length;
    $('statFavs').textContent = favCount;
    $('statSize').textContent = totalBytes < 1024 * 1024
      ? `${Math.round(totalBytes / 1024)} KB`
      : `${(totalBytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function trackRowHTML(track) {
    const isCurrent = track.id === state.currentTrackId;
    const isEq = isCurrent && state.isPlaying;
    return `
      <div class="track-item ${isCurrent ? 'playing' : ''}" data-track-id="${escapeHtml(track.id)}">
        <div class="track-cover" data-action="play" style="background:${track.gradient || COVER_GRADIENTS[0]}">
          ${isEq
            ? `<div class="eq-bars"><span></span><span></span><span></span></div>`
            : `<span>${escapeHtml(track.glyph || '♪')}</span>`}
        </div>
        <div class="track-meta" data-action="play">
          <div class="track-title">${escapeHtml(track.title)}</div>
          <div class="track-sub">
            <span>${escapeHtml(track.artist || 'فنان غير معروف')}</span>
            <span>•</span>
            <span>${fmtTime(track.duration)}</span>
            <span class="badge offline">أوفلاين</span>
          </div>
        </div>
        <div class="track-actions">
          <button class="t-btn ${track.favorite ? 'fav-active' : ''}" data-action="fav" type="button" title="مفضلة" aria-label="مفضلة">
            ${track.favorite ? ICON_HEART_ON : ICON_HEART_OFF}
          </button>
          <button class="t-btn" data-action="more" type="button" title="خيارات" aria-label="خيارات">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>
          </button>
        </div>
      </div>
    `;
  }

  function renderHome() {
    renderStats();
    const sorted = [...state.tracks].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 6);
    const wrap = $('homeRecentList');
    if (!sorted.length) {
      wrap.innerHTML = `<div class="empty-state"><p>لسه مفيش أغاني في مكتبتك. استورد ملفات أو حمّل من المتصفح.</p><button class="btn btn-primary" type="button" onclick="document.getElementById('fileInput').click()">استيراد أول أغنية</button></div>`;
      return;
    }
    wrap.innerHTML = sorted.map(trackRowHTML).join('');
  }

  function getFilteredTracks() {
    const q = state.search.trim().toLowerCase();
    return [...state.tracks]
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
      .filter((t) => {
        if (state.filter === 'fav' && !t.favorite) return false;
        if (state.filter === 'user' && t.isDemo) return false;
        if (state.filter === 'demo' && !t.isDemo) return false;
        if (q) {
          const hay = `${t.title} ${t.artist}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
  }

  function renderLibrary() {
    const list = getFilteredTracks();
    const wrap = $('libraryList');
    if (!list.length) {
      wrap.innerHTML = `<div class="empty-state"><p>مفيش أغاني مطابقة للبحث أو الفلتر ده.</p></div>`;
      return;
    }
    wrap.innerHTML = list.map(trackRowHTML).join('');
  }

  function renderSources() {
    $('sourcesGrid').innerHTML = FREE_SOURCES.map((s) => `
      <div class="source-card">
        <div class="source-name">${escapeHtml(s.name)}</div>
        <div class="source-desc">${escapeHtml(s.desc)}</div>
        <div class="source-actions">
          <button type="button" data-browse-url="${escapeHtml(s.url)}">معاينة هنا</button>
          <a href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer">سفاري ↗</a>
        </div>
      </div>
    `).join('');
  }

  function renderPlaylists() {
    const home = $('playlistsHome');
    const detail = $('playlistDetail');

    if (state.activePlaylistId) {
      const pl = state.playlists.find((p) => p.id === state.activePlaylistId);
      if (!pl) {
        state.activePlaylistId = null;
        return renderPlaylists();
      }
      home.style.display = 'none';
      detail.style.display = 'block';
      $('playlistDetailTitle').textContent = pl.name;
      const items = (pl.trackIds || []).map((id) => state.tracks.find((t) => t.id === id)).filter(Boolean);
      $('playlistDetailCount').textContent = `${items.length} أغنية`;
      $('playlistTracksList').innerHTML = items.length
        ? items.map(trackRowHTML).join('')
        : `<div class="empty-state"><p>القائمة دي فاضية. افتح أي أغنية من المكتبة واضغط «⋮ ← إضافة لقائمة».</p></div>`;
      return;
    }

    home.style.display = 'block';
    detail.style.display = 'none';

    const grid = $('playlistGrid');
    if (!state.playlists.length) {
      grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;"><p>لسه مفيش قوائم تشغيل. أنشئ أول قائمة ورتب أغانيك.</p></div>`;
      return;
    }

    grid.innerHTML = state.playlists.map((p) => {
      const count = (p.trackIds || []).filter((id) => state.tracks.some((t) => t.id === id)).length;
      return `
        <button type="button" class="playlist-card" data-open-pl="${escapeHtml(p.id)}">
          <div class="playlist-art" style="background:${p.gradient || COVER_GRADIENTS[0]}">♫</div>
          <div class="playlist-name">${escapeHtml(p.name)}</div>
          <div class="playlist-count">${count} أغنية</div>
        </button>
      `;
    }).join('');
  }

  function renderPlayerChrome() {
    const track = state.tracks.find((t) => t.id === state.currentTrackId);
    const mini = $('miniPlayer');
    if (!track) {
      mini.classList.add('hidden');
      return;
    }
    mini.classList.remove('hidden');
    $('miniCover').style.background = track.gradient || COVER_GRADIENTS[0];
    $('miniCover').textContent = track.glyph || '♪';
    $('miniTitle').textContent = track.title;
    $('miniArtist').textContent = track.artist || 'فنان غير معروف';
    $('miniPlayBtn').innerHTML = state.isPlaying ? ICON_PAUSE : ICON_PLAY;

    $('fullCover').style.background = track.gradient || COVER_GRADIENTS[0];
    $('fullCover').classList.toggle('is-playing', state.isPlaying);
    $('fullCover').innerHTML = state.isPlaying
      ? `<div class="eq-bars" style="height:34px;gap:5px;"><span style="width:6px;"></span><span style="width:6px;"></span><span style="width:6px;"></span></div>`
      : `<span style="font-size:4rem;color:rgba(255,255,255,0.92);">${escapeHtml(track.glyph || '♪')}</span>`;
    $('fullTitle').textContent = track.title;
    $('fullArtist').textContent = track.artist || 'فنان غير معروف';
    $('fullFavBtn').innerHTML = track.favorite ? ICON_HEART_ON : ICON_HEART_OFF;
    $('fullFavBtn').classList.toggle('fav-active', !!track.favorite);
    $('btnPlayPause').innerHTML = state.isPlaying ? ICON_PAUSE : ICON_PLAY;
    $('btnShuffle').classList.toggle('active-mode', state.shuffle);
    $('btnRepeat').classList.toggle('active-mode', state.repeat !== 'off');
    $('btnRepeat').title = state.repeat === 'one' ? 'تكرار أغنية واحدة' : state.repeat === 'all' ? 'تكرار الكل' : 'بدون تكرار';
    $('speedLabel').textContent = `${state.speed}x`;
    $('sleepLabel').textContent = state.sleepMinutes ? `${state.sleepMinutes} د` : 'مغلق';
  }

  function renderAll() {
    renderHome();
    renderLibrary();
    renderPlaylists();
    renderPlayerChrome();
  }

  /* ---------------- Audio Playback ---------------- */
  function updateMediaSession(track) {
    if (!('mediaSession' in navigator) || !track) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title,
      artist: track.artist || 'نغمة',
      album: 'مكتبة نغمة أوفلاين',
      artwork: [
        { src: './icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: './icon-512.png', sizes: '512x512', type: 'image/png' },
      ],
    });
    navigator.mediaSession.setActionHandler('play', () => audio.play().catch(() => {}));
    navigator.mediaSession.setActionHandler('pause', () => audio.pause());
    navigator.mediaSession.setActionHandler('previoustrack', playPrev);
    navigator.mediaSession.setActionHandler('nexttrack', playNext);
  }

  async function playTrack(trackId, queueIds = null) {
    const track = state.tracks.find((t) => t.id === trackId);
    if (!track) return;

    if (queueIds && queueIds.length) {
      state.queue = [...queueIds];
    } else if (!state.queue.includes(trackId)) {
      state.queue = state.tracks.map((t) => t.id);
    }

    if (state.currentTrackId === trackId && audio.src) {
      togglePlay();
      return;
    }

    if (state.currentObjectUrl) {
      URL.revokeObjectURL(state.currentObjectUrl);
      state.currentObjectUrl = null;
    }

    state.currentTrackId = trackId;
    state.currentObjectUrl = URL.createObjectURL(track.blob);
    audio.src = state.currentObjectUrl;
    audio.playbackRate = state.speed;
    updateMediaSession(track);

    try {
      await audio.play();
      state.isPlaying = true;
    } catch {
      state.isPlaying = false;
      toast('اضغط زر التشغيل للاستماع.');
    }
    renderAll();
  }

  function togglePlay() {
    if (!state.currentTrackId) {
      if (state.tracks.length) playTrack(state.tracks[0].id);
      return;
    }
    if (audio.paused) {
      audio.play().then(() => {
        state.isPlaying = true;
        renderAll();
      }).catch(() => {});
    } else {
      audio.pause();
      state.isPlaying = false;
      renderAll();
    }
  }

  function getActiveQueue() {
    const valid = state.queue.filter((id) => state.tracks.some((t) => t.id === id));
    return valid.length ? valid : state.tracks.map((t) => t.id);
  }

  function playNext() {
    const q = getActiveQueue();
    if (!q.length) return;
    if (state.shuffle && q.length > 1) {
      const others = q.filter((id) => id !== state.currentTrackId);
      playTrack(others[Math.floor(Math.random() * others.length)], q);
      return;
    }
    const idx = q.indexOf(state.currentTrackId);
    if (idx === -1 || idx === q.length - 1) {
      if (state.repeat === 'all' || idx === -1) {
        playTrack(q[0], q);
      } else {
        state.isPlaying = false;
        audio.pause();
        audio.currentTime = 0;
        renderAll();
      }
      return;
    }
    playTrack(q[idx + 1], q);
  }

  function playPrev() {
    const q = getActiveQueue();
    if (!q.length) return;
    if (audio.currentTime > 3) {
      audio.currentTime = 0;
      return;
    }
    const idx = q.indexOf(state.currentTrackId);
    const prevIdx = idx <= 0 ? q.length - 1 : idx - 1;
    playTrack(q[prevIdx], q);
  }

  /* ---------------- Import & Download ---------------- */
  async function importFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;

    let added = 0;
    for (const file of files) {
      const blob = file.slice(0, file.size, file.type || 'audio/mpeg');
      const duration = await probeDuration(blob);
      const track = {
        id: makeId('trk'),
        title: cleanFilenameToTitle(file.name),
        artist: 'ملف محلي',
        duration,
        size: file.size,
        mime: file.type || 'audio/mpeg',
        blob,
        favorite: false,
        isDemo: false,
        gradient: COVER_GRADIENTS[Math.floor(Math.random() * COVER_GRADIENTS.length)],
        glyph: '♫',
        createdAt: Date.now() + added,
      };
      await dbPut(STORE_TRACKS, track);
      state.tracks.unshift(track);
      added++;
    }
    renderAll();
    toast(`تم حفظ ${added} ملف صوتي أوفلاين في مكتبتك.`);
  }

  async function downloadFromUrl() {
    const url = $('dlUrlInput').value.trim();
    const customTitle = $('dlTitleInput').value.trim();
    if (!url || !/^https?:\/\//i.test(url)) {
      toast('من فضلك أدخل رابطًا صحيحًا يبدأ بـ https://');
      return;
    }

    const wrap = $('dlProgressWrap');
    const fill = $('dlProgressFill');
    const txt = $('dlProgressText');
    wrap.classList.add('show');
    fill.style.width = '12%';
    txt.textContent = 'جاري الاتصال بالرابط...';

    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const contentLen = Number(res.headers.get('content-length')) || 0;
      const reader = res.body && res.body.getReader ? res.body.getReader() : null;
      let blob;

      if (reader) {
        const chunks = [];
        let received = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(value);
          received += value.byteLength;
          if (contentLen) {
            const pct = Math.min(96, Math.round((received / contentLen) * 100));
            fill.style.width = `${pct}%`;
            txt.textContent = `جاري التحميل... ${pct}% (${fmtSize(received)})`;
          } else {
            fill.style.width = '60%';
            txt.textContent = `جاري التحميل... ${fmtSize(received)}`;
          }
        }
        const mime = res.headers.get('content-type') || 'audio/mpeg';
        blob = new Blob(chunks, { type: mime });
      } else {
        blob = await res.blob();
      }

      if (!blob.size) throw new Error('الملف فارغ');
      fill.style.width = '100%';
      txt.textContent = 'جاري الحفظ في مكتبة الأوفلاين...';

      const duration = await probeDuration(blob);
      const urlName = url.split('?')[0].split('/').pop() || 'audio.mp3';
      const track = {
        id: makeId('dl'),
        title: customTitle || cleanFilenameToTitle(urlName),
        artist: 'تحميل من رابط',
        duration,
        size: blob.size,
        mime: blob.type || 'audio/mpeg',
        blob,
        favorite: false,
        isDemo: false,
        gradient: COVER_GRADIENTS[Math.floor(Math.random() * COVER_GRADIENTS.length)],
        glyph: '♪',
        createdAt: Date.now(),
      };
      await dbPut(STORE_TRACKS, track);
      state.tracks.unshift(track);
      $('dlUrlInput').value = '';
      $('dlTitleInput').value = '';
      renderAll();
      toast('تم تحميل الأغنية وحفظها أوفلاين بنجاح.');
      setTimeout(() => wrap.classList.remove('show'), 1400);
    } catch {
      fill.style.width = '100%';
      txt.textContent = 'الموقع يمنع السحب المباشر (CORS). تقدر تفتحه في سفاري وتنزله، وبعدين تضغط «استيراد ملفات».';
      openModal(
        'تعذّر السحب التلقائي',
        `<p class="panel-desc" style="margin-bottom:0;">الموقع اللي عليه الملف مانع التطبيقات التانية تسحبه مباشر. تقدر تحمّله من سفاري بضغطة واحدة وبعدها تستورده جوه «نغمة» ويشتغل أوفلاين للأبد.</p>`,
        [
          { label: 'إغلاق', cls: 'btn-secondary' },
          {
            label: 'فتح الرابط في سفاري',
            cls: 'btn-primary',
            onClick: () => window.open(url, '_blank', 'noopener'),
          },
        ]
      );
    }
  }

  /* ---------------- Browser Frame ---------------- */
  function loadInBrowser(rawInput) {
    const val = rawInput.trim();
    if (!val) return;
    let target = val;
    if (!/^https?:\/\//i.test(val)) {
      if (val.includes('.') && !val.includes(' ')) {
        target = `https://${val}`;
      } else {
        target = `https://archive.org/search?query=${encodeURIComponent(val)}&and[]=mediatype%3A%22audio%22`;
      }
    }
    $('browserUrlInput').value = target;
    $('openExternalLink').href = target;
    const frame = $('browserFrame');
    frame.style.display = 'block';
    $('browserPlaceholder').style.display = 'none';
    frame.src = target;
  }

  /* ---------------- Modal ---------------- */
  function openModal(title, bodyHtml, buttons) {
    $('modalTitle').textContent = title;
    $('modalBody').innerHTML = bodyHtml;
    const actions = $('modalActions');
    actions.innerHTML = '';
    buttons.forEach((b) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `btn ${b.cls || 'btn-secondary'}`;
      btn.textContent = b.label;
      btn.onclick = () => {
        if (b.onClick && b.onClick() === false) return;
        closeModal();
      };
      actions.appendChild(btn);
    });
    $('modalBackdrop').classList.add('open');
  }

  function closeModal() {
    $('modalBackdrop').classList.remove('open');
  }

  /* ---------------- Track Actions ---------------- */
  async function toggleFavorite(trackId) {
    const track = state.tracks.find((t) => t.id === trackId);
    if (!track) return;
    track.favorite = !track.favorite;
    await dbPut(STORE_TRACKS, track);
    renderAll();
  }

  function exportTrack(trackId) {
    const track = state.tracks.find((t) => t.id === trackId);
    if (!track) return;
    const ext = (track.mime || '').includes('wav') ? 'wav' : (track.mime || '').includes('mp4') ? 'm4a' : 'mp3';
    const url = URL.createObjectURL(track.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${track.title}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    toast('بدأ تنزيل الملف لجهازك.');
  }

  function openAddToPlaylistModal(trackId) {
    if (!state.playlists.length) {
      openNewPlaylistModal(trackId);
      return;
    }
    const items = state.playlists.map((p) => {
      const checked = (p.trackIds || []).includes(trackId);
      return `
        <label class="check-item">
          <span>${escapeHtml(p.name)}</span>
          <input type="checkbox" value="${escapeHtml(p.id)}" ${checked ? 'checked' : ''} style="accent-color:var(--accent);width:18px;height:18px;" />
        </label>
      `;
    }).join('');

    openModal('إضافة إلى قائمة تشغيل', `<div class="check-list">${items}</div>`, [
      { label: 'إلغاء', cls: 'btn-secondary' },
      {
        label: 'حفظ',
        cls: 'btn-primary',
        onClick: async () => {
          const boxes = $('modalBody').querySelectorAll('input[type="checkbox"]');
          for (const box of boxes) {
            const pl = state.playlists.find((p) => p.id === box.value);
            if (!pl) continue;
            pl.trackIds = (pl.trackIds || []).filter((id) => id !== trackId);
            if (box.checked) pl.trackIds.push(trackId);
            await dbPut(STORE_PLAYLISTS, pl);
          }
          renderPlaylists();
          toast('تم تحديث القوائم.');
        },
      },
    ]);
  }

  function openTrackMenu(trackId) {
    const track = state.tracks.find((t) => t.id === trackId);
    if (!track) return;

    openModal(
      track.title,
      `<div style="display:flex;flex-direction:column;gap:8px;">
        <button id="mAddPl" type="button" class="btn btn-secondary btn-block">إضافة إلى قائمة تشغيل</button>
        <button id="mEdit" type="button" class="btn btn-secondary btn-block">تعديل الاسم والفنان</button>
        <button id="mExport" type="button" class="btn btn-secondary btn-block">تصدير / حفظ الملف للجهاز</button>
        <button id="mDel" type="button" class="btn btn-danger btn-block">حذف من المكتبة</button>
      </div>`,
      [{ label: 'إغلاق', cls: 'btn-secondary' }]
    );

    $('mAddPl').onclick = () => { closeModal(); openAddToPlaylistModal(trackId); };
    $('mExport').onclick = () => { closeModal(); exportTrack(trackId); };
    $('mEdit').onclick = () => {
      openModal(
        'تعديل البيانات',
        `<div class="field"><label>اسم الأغنية</label><input id="edTitle" class="input" value="${escapeHtml(track.title)}" /></div>
         <div class="field"><label>الفنان</label><input id="edArtist" class="input" value="${escapeHtml(track.artist || '')}" /></div>`,
        [
          { label: 'إلغاء', cls: 'btn-secondary' },
          {
            label: 'حفظ',
            cls: 'btn-primary',
            onClick: async () => {
              const t = $('edTitle').value.trim();
              if (!t) return false;
              track.title = t;
              track.artist = $('edArtist').value.trim() || 'غير معروف';
              await dbPut(STORE_TRACKS, track);
              renderAll();
              toast('تم حفظ التعديلات.');
            },
          },
        ]
      );
    };
    $('mDel').onclick = async () => {
      if (state.currentTrackId === trackId) {
        audio.pause();
        state.currentTrackId = null;
        state.isPlaying = false;
      }
      await dbDelete(STORE_TRACKS, trackId);
      state.tracks = state.tracks.filter((t) => t.id !== trackId);
      for (const pl of state.playlists) {
        if ((pl.trackIds || []).includes(trackId)) {
          pl.trackIds = pl.trackIds.filter((id) => id !== trackId);
          await dbPut(STORE_PLAYLISTS, pl);
        }
      }
      closeModal();
      renderAll();
      toast('تم حذف الأغنية.');
    };
  }

  function openNewPlaylistModal(initialTrackId = null) {
    openModal(
      'إنشاء قائمة تشغيل جديدة',
      `<div class="field"><label>اسم القائمة</label><input id="newPlName" class="input" placeholder="مثلًا: مشوار الشغل" /></div>`,
      [
        { label: 'إلغاء', cls: 'btn-secondary' },
        {
          label: 'إنشاء',
          cls: 'btn-primary',
          onClick: async () => {
            const name = $('newPlName').value.trim();
            if (!name) return false;
            const pl = {
              id: makeId('pl'),
              name,
              trackIds: initialTrackId ? [initialTrackId] : [],
              gradient: COVER_GRADIENTS[Math.floor(Math.random() * COVER_GRADIENTS.length)],
              createdAt: Date.now(),
            };
            await dbPut(STORE_PLAYLISTS, pl);
            state.playlists.unshift(pl);
            renderPlaylists();
            toast('تم إنشاء القائمة.');
          },
        },
      ]
    );
    setTimeout(() => $('newPlName')?.focus(), 50);
  }

  /* ---------------- Sleep Timer & Speed ---------------- */
  function cycleSpeed() {
    const speeds = [0.75, 1, 1.25, 1.5, 2];
    const next = speeds[(speeds.indexOf(state.speed) + 1) % speeds.length];
    state.speed = next;
    audio.playbackRate = next;
    renderPlayerChrome();
  }

  function cycleSleepTimer() {
    const options = [0, 5, 15, 30, 60];
    const next = options[(options.indexOf(state.sleepMinutes) + 1) % options.length];
    state.sleepMinutes = next;
    clearTimeout(state.sleepTimerId);
    if (next > 0) {
      state.sleepTimerId = setTimeout(() => {
        audio.pause();
        state.isPlaying = false;
        state.sleepMinutes = 0;
        renderAll();
        toast('توقف التشغيل تلقائيًا حسب مؤقت النوم.');
      }, next * 60 * 1000);
      toast(`سيتوقف التشغيل بعد ${next} دقيقة.`);
    } else {
      toast('تم إيقاف مؤقت النوم.');
    }
    renderPlayerChrome();
  }

  /* ---------------- Events ---------------- */
  function bindEvents() {
    // Nav
    document.querySelectorAll('[data-nav]').forEach((el) => {
      el.addEventListener('click', () => switchView(el.dataset.nav));
    });

    // Banner close
    if (localStorage.getItem('naghama_banner_closed') || window.matchMedia('(display-mode: standalone)').matches) {
      $('installBanner').classList.add('hidden');
    }
    $('btnCloseBanner').addEventListener('click', () => {
      $('installBanner').classList.add('hidden');
      localStorage.setItem('naghama_banner_closed', '1');
    });

    // Import triggers
    const triggerImport = () => $('fileInput').click();
    $('btnHeaderImport').addEventListener('click', triggerImport);
    $('quickImport').addEventListener('click', triggerImport);
    $('btnLibraryImport').addEventListener('click', triggerImport);
    $('fileInput').addEventListener('change', (e) => {
      importFiles(e.target.files);
      e.target.value = '';
    });

    $('quickDownload').addEventListener('click', () => {
      switchView('browser');
      setTimeout(() => $('dlUrlInput').focus(), 220);
    });
    $('quickBrowser').addEventListener('click', () => switchView('browser'));

    // Browser & Downloader
    $('btnDownloadUrl').addEventListener('click', downloadFromUrl);
    $('browserForm').addEventListener('submit', (e) => {
      e.preventDefault();
      loadInBrowser($('browserUrlInput').value);
    });
    $('sourcesGrid').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-browse-url]');
      if (btn) loadInBrowser(btn.dataset.browseUrl);
    });

    // Library search & filter
    $('librarySearch').addEventListener('input', (e) => {
      state.search = e.target.value;
      renderLibrary();
    });
    document.querySelectorAll('.chip[data-filter]').forEach((chip) => {
      chip.addEventListener('click', () => {
        document.querySelectorAll('.chip[data-filter]').forEach((c) => c.classList.remove('active'));
        chip.classList.add('active');
        state.filter = chip.dataset.filter;
        renderLibrary();
      });
    });

    // Track lists delegation
    ['homeRecentList', 'libraryList', 'playlistTracksList'].forEach((listId) => {
      $(listId).addEventListener('click', (e) => {
        const row = e.target.closest('.track-item');
        if (!row) return;
        const id = row.dataset.trackId;
        const actionEl = e.target.closest('[data-action]');
        const action = actionEl ? actionEl.dataset.action : 'play';
        if (action === 'play') {
          const ids = Array.from($(listId).querySelectorAll('.track-item')).map((el) => el.dataset.trackId);
          playTrack(id, ids);
        } else if (action === 'fav') {
          toggleFavorite(id);
        } else if (action === 'more') {
          openTrackMenu(id);
        }
      });
    });

    // Playlists
    $('btnNewPlaylist').addEventListener('click', () => openNewPlaylistModal());
    $('playlistGrid').addEventListener('click', (e) => {
      const card = e.target.closest('[data-open-pl]');
      if (!card) return;
      state.activePlaylistId = card.dataset.openPl;
      renderPlaylists();
    });
    $('btnBackPlaylists').addEventListener('click', () => {
      state.activePlaylistId = null;
      renderPlaylists();
    });
    $('btnPlayPlaylist').addEventListener('click', () => {
      const pl = state.playlists.find((p) => p.id === state.activePlaylistId);
      const valid = (pl?.trackIds || []).filter((id) => state.tracks.some((t) => t.id === id));
      if (valid.length) playTrack(valid[0], valid);
      else toast('القائمة فاضية حاليًا.');
    });
    $('btnDeletePlaylist').addEventListener('click', async () => {
      const plId = state.activePlaylistId;
      if (!plId) return;
      await dbDelete(STORE_PLAYLISTS, plId);
      state.playlists = state.playlists.filter((p) => p.id !== plId);
      state.activePlaylistId = null;
      renderPlaylists();
      toast('تم حذف القائمة.');
    });

    // Mini Player
    const openSheet = () => {
      if (!state.currentTrackId) return;
      $('playerSheetOverlay').classList.add('open');
      $('playerSheetOverlay').setAttribute('aria-hidden', 'false');
    };
    const closeSheet = () => {
      $('playerSheetOverlay').classList.remove('open');
      $('playerSheetOverlay').setAttribute('aria-hidden', 'true');
    };
    $('miniCover').addEventListener('click', openSheet);
    $('miniInfo').addEventListener('click', openSheet);
    $('miniPlayBtn').addEventListener('click', togglePlay);
    $('miniNextBtn').addEventListener('click', playNext);
    $('btnCloseSheet').addEventListener('click', closeSheet);
    $('playerSheetOverlay').addEventListener('click', (e) => {
      if (e.target === $('playerSheetOverlay')) closeSheet();
    });

    // Full Player Controls
    $('btnPlayPause').addEventListener('click', togglePlay);
    $('btnNext').addEventListener('click', playNext);
    $('btnPrev').addEventListener('click', playPrev);
    $('fullFavBtn').addEventListener('click', () => state.currentTrackId && toggleFavorite(state.currentTrackId));
    $('btnSheetAddPl').addEventListener('click', () => state.currentTrackId && openAddToPlaylistModal(state.currentTrackId));
    $('btnShuffle').addEventListener('click', () => {
      state.shuffle = !state.shuffle;
      renderPlayerChrome();
      toast(state.shuffle ? 'تم تفعيل التشغيل العشوائي.' : 'تم إيقاف التشغيل العشوائي.');
    });
    $('btnRepeat').addEventListener('click', () => {
      state.repeat = state.repeat === 'off' ? 'all' : state.repeat === 'all' ? 'one' : 'off';
      renderPlayerChrome();
    });
    $('btnSpeed').addEventListener('click', cycleSpeed);
    $('btnSleep').addEventListener('click', cycleSleepTimer);
    $('btnExportTrack').addEventListener('click', () => state.currentTrackId && exportTrack(state.currentTrackId));

    // Scrubber & Audio Events
    let seeking = false;
    $('scrubber').addEventListener('input', (e) => {
      seeking = true;
      const pct = Number(e.target.value);
      const dur = audio.duration || 0;
      $('timeCurrent').textContent = fmtTime((pct / 100) * dur);
    });
    $('scrubber').addEventListener('change', (e) => {
      const pct = Number(e.target.value);
      if (audio.duration) audio.currentTime = (pct / 100) * audio.duration;
      seeking = false;
    });

    audio.addEventListener('timeupdate', () => {
      const dur = audio.duration || 0;
      const cur = audio.currentTime || 0;
      const pct = dur ? (cur / dur) * 100 : 0;
      $('miniProgressFill').style.width = `${pct}%`;
      if (!seeking) {
        $('scrubber').value = pct;
        $('timeCurrent').textContent = fmtTime(cur);
        $('timeTotal').textContent = fmtTime(dur);
      }
    });
    audio.addEventListener('play', () => {
      state.isPlaying = true;
      renderAll();
    });
    audio.addEventListener('pause', () => {
      state.isPlaying = false;
      renderAll();
    });
    audio.addEventListener('ended', () => {
      if (state.repeat === 'one') {
        audio.currentTime = 0;
        audio.play().catch(() => {});
      } else {
        playNext();
      }
    });

    $('modalBackdrop').addEventListener('click', (e) => {
      if (e.target === $('modalBackdrop')) closeModal();
    });
  }

  /* ---------------- Init ---------------- */
  async function init() {
    state.db = await openDB();
    await seedDemoTracksIfEmpty();
    state.tracks = await dbGetAll(STORE_TRACKS);
    state.playlists = await dbGetAll(STORE_PLAYLISTS);
    state.queue = state.tracks.map((t) => t.id);

    renderSources();
    bindEvents();
    renderAll();

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  init().catch(() => toast('تعذر تهيئة قاعدة البيانات المحلية.'));
})();
