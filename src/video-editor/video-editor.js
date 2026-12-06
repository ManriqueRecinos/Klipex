'use strict';

/**
 * Editor de video de Klipex, con la forma de un NLE (Vegas / After Effects) pero ligero.
 *
 *  - Visor con transporte de precisión: fotograma a fotograma, código de tiempo editable.
 *  - Línea de tiempo con regla adaptativa, zoom hasta nivel de fotograma, imán (cabezal, bordes,
 *    área de trabajo) y todos los tiempos redondeados al milisegundo y ajustados a fotograma.
 *  - Capas de anotación, imagen y audio con entrada/salida exactas desde el inspector.
 *  - Área de trabajo (In/Out): lo único que se exporta. La exportación mezcla el audio del video
 *    y las pistas de audio añadidas.
 */
(function () {
  const T = window.KlipexTimecode;
  const I18n = window.KlipexI18n;
  const api = window.electronAPI;
  const t = (key, params) => I18n.t(key, params);
  const $ = (id) => document.getElementById(id);

  const videoId = new URLSearchParams(window.location.search).get('video') || '';
  const video = $('video');
  const overlay = $('overlay');
  const octx = overlay.getContext('2d');

  // ---------------------------------------------------------------- estado
  const state = {
    ready: false,
    duration: 0,
    fps: 30,
    mode: 'time',
    pps: 100,              // píxeles por segundo en la línea de tiempo
    snap: true,
    loop: false,
    videoAudio: true,
    playhead: 0,           // autoridad cuando está en pausa
    workIn: 0,
    workOut: 0,
    tool: 'select',
    color: '#ef4444',
    layers: [],
    selectedId: null,
    srcDuration: 0,        // duración del archivo de video
    // Clips de la pista de video: tramo del archivo [src0, src1) colocado en `start` de la
    // línea de tiempo. Se cortan, se mueven libremente y se pueden quitar (cut).
    vclips: [],
    videoSel: null,        // id del clip de video seleccionado
    playing: false,
    clockBase: 0,          // tiempo de la línea al empezar a reproducir
    clockStart: 0,         // performance.now() al empezar a reproducir
    hidden: new Set(),
    assets: new Map()      // id → { id, kind, name, url, img?, duration?, peaks? }
  };
  const TYPES_BOX = ['rect', 'frame', 'blur', 'image'];
  const TYPES_LINE = ['arrow', 'line'];
  const TYPES_POINT = ['text', 'step'];
  const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  const minLen = () => T.ms(1 / state.fps);
  const selected = () => state.layers.find((l) => l.id === state.selectedId) || null;
  const quantize = (sec, free) => (free ? T.ms(sec) : T.snapToFrame(sec, state.fps));
  const fmt = (sec) => T.format(sec, state.mode, state.fps);
  const vEnd = (c) => T.ms(c.start + (c.src1 - c.src0));
  /** Clip de video que se ve en `sec` (el último de la lista gana si se solapan), o null. */
  const vclipAt = (sec) => [...state.vclips].reverse().find((c) => !c.cut && sec >= c.start - 1e-4 && sec < vEnd(c) - 1e-4) || null;
  const mediaAt = (c, sec) => c.src0 + (sec - c.start);
  /**
   * Duración del proyecto: hasta donde llega el último clip o capa. El área de trabajo
   * que llegaba al final la sigue al crecer o encoger.
   */
  function updateDuration() {
    const old = state.duration;
    const ends = [...state.vclips.filter((c) => !c.cut).map(vEnd), ...state.layers.map((l) => l.end)];
    state.duration = T.ms(Math.max(minLen(), ...ends));
    if (Math.abs(state.workOut - old) < 1e-3 || state.workOut > state.duration) state.workOut = state.duration;
    if (state.workIn >= state.workOut - minLen()) state.workIn = 0;
  }
  /** Espacio para arrastrar más allá del final: crece con el proyecto (la mitad, mínimo 10 s). */
  const limit = () => T.ms(state.duration + Math.max(10, state.duration * 0.5));

  // ---------------------------------------------------------------- historial
  const undoStack = [];
  let redoStack = [];
  const snapshot = () => JSON.stringify({ layers: state.layers, workIn: state.workIn, workOut: state.workOut, vclips: state.vclips, videoAudio: state.videoAudio });
  function restore(json) {
    const data = JSON.parse(json);
    state.layers = data.layers;
    state.workIn = data.workIn;
    state.workOut = data.workOut;
    state.vclips = data.vclips || state.vclips;
    if (typeof data.videoAudio === 'boolean') { state.videoAudio = data.videoAudio; updateMuteButton(); }
    state.videoSel = null;
    if (!selected()) state.selectedId = null;
    renderAll();
  }
  function pushHistory() {
    undoStack.push(snapshot());
    if (undoStack.length > 100) undoStack.shift();
    redoStack = [];
    updateHistoryButtons();
  }
  function undo() {
    if (!undoStack.length) return;
    redoStack.push(snapshot());
    restore(undoStack.pop());
    updateHistoryButtons();
  }
  function redo() {
    if (!redoStack.length) return;
    undoStack.push(snapshot());
    restore(redoStack.pop());
    updateHistoryButtons();
  }
  function updateHistoryButtons() {
    $('btn-undo').disabled = !undoStack.length;
    $('btn-redo').disabled = !redoStack.length;
  }
  $('btn-undo').addEventListener('click', undo);
  $('btn-redo').addEventListener('click', redo);

  // ---------------------------------------------------------------- carga del video
  video.crossOrigin = 'anonymous';
  video.src = api.videoUrl(videoId);
  video.addEventListener('loadedmetadata', () => {
    // Las grabaciones WebM de MediaRecorder no traen duración: se fuerza su cálculo.
    if (video.duration === Infinity || Number.isNaN(video.duration)) {
      video.currentTime = 1e101;
      video.addEventListener('timeupdate', function probe() {
        video.removeEventListener('timeupdate', probe);
        video.currentTime = 0;
        init();
      });
    } else {
      init();
    }
  });

  function init() {
    if (state.ready) return;
    state.ready = true;
    state.srcDuration = T.ms(Number.isFinite(video.duration) ? video.duration : 10);
    state.duration = state.srcDuration;
    state.vclips = [{ id: uid(), src0: 0, src1: state.srcDuration, start: 0 }];
    state.workIn = 0;
    state.workOut = state.duration;
    overlay.width = video.videoWidth || 1280;
    overlay.height = video.videoHeight || 720;
    layoutStage();
    zoomToFit();
    renderAll();
    requestAnimationFrame(frameLoop);
  }

  // ---------------------------------------------------------------- tiempo y transporte
  // La línea de tiempo tiene su propio reloj: el video solo se muestra donde hay un clip,
  // y en los huecos se ve negro. El elemento <video> se lleva al tiempo del clip.
  const isPlaying = () => state.playing;
  const now = () => (state.playing ? T.ms(state.clockBase + (performance.now() - state.clockStart) / 1000) : state.playhead);

  /** Lleva el <video> al fotograma de la línea en `sec`; sin clip, lo oculta y lo pausa. */
  function showVideoAt(sec, playing) {
    const c = vclipAt(sec);
    video.style.visibility = c ? 'visible' : 'hidden';
    if (!c) {
      if (!video.paused) video.pause();
      return;
    }
    const want = mediaAt(c, sec);
    if (!playing) {
      if (!video.paused) video.pause();
      // Medio milisegundo dentro del fotograma para que el decodificador muestre el correcto.
      if (Math.abs(video.currentTime - (want + 0.0005)) > 0.0002) video.currentTime = Math.min(state.srcDuration, want + 0.0005);
      return;
    }
    if (video.paused || video.ended) {
      video.currentTime = want;
      video.play().catch(() => {});
    } else if (Math.abs(video.currentTime - want) > 0.2) {
      video.currentTime = want;
    }
  }

  function seek(sec, { free = false } = {}) {
    const target = T.clamp(quantize(sec, free), 0, state.duration);
    state.playhead = target;
    if (state.playing) {
      state.clockBase = target;
      state.clockStart = performance.now();
    }
    showVideoAt(target, state.playing);
    syncAudio(target, state.playing);
    renderPlayhead();
  }
  function stepFrames(n) {
    const frame = T.toFrame(now(), state.fps) + n;
    pause();
    seek(T.frameToTime(frame, state.fps));
  }
  function play() {
    if (!state.ready || state.playing) return;
    const start = now();
    if (start >= state.workOut - 1e-3 || start < state.workIn - 1e-3) seek(state.workIn);
    video.muted = !state.videoAudio;
    state.clockBase = state.playhead;
    state.clockStart = performance.now();
    state.playing = true;
    showVideoAt(state.playhead, true);
    updatePlayButton();
  }
  function pause() {
    if (!state.playing) return;
    state.playhead = now();
    state.playing = false;
    video.pause();
    showVideoAt(state.playhead, false);
    syncAudio(state.playhead, false);
    updatePlayButton();
  }
  const togglePlay = () => (isPlaying() ? pause() : play());
  function updatePlayButton() {
    $('btn-play').textContent = isPlaying() ? '❚❚' : '▶';
  }
  $('btn-play').addEventListener('click', togglePlay);
  $('btn-start').addEventListener('click', () => { pause(); seek(state.workIn > 0 && now() > state.workIn ? state.workIn : 0); });
  $('btn-end').addEventListener('click', () => { pause(); seek(state.workOut < state.duration && now() < state.workOut ? state.workOut : state.duration); });
  $('btn-prev-frame').addEventListener('click', () => stepFrames(-1));
  $('btn-next-frame').addEventListener('click', () => stepFrames(1));
  $('btn-loop').addEventListener('click', () => {
    state.loop = !state.loop;
    $('btn-loop').classList.toggle('on', state.loop);
  });
  function updateMuteButton() {
    video.muted = !state.videoAudio;
    $('btn-mute-video').classList.toggle('on', state.videoAudio);
    $('btn-mute-video').textContent = state.videoAudio ? '🔊' : '🔇';
  }
  $('btn-mute-video').addEventListener('click', () => {
    state.videoAudio = !state.videoAudio;
    updateMuteButton();
  });

  document.querySelectorAll('.tc-mode .seg').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.mode = btn.dataset.mode;
      document.querySelectorAll('.tc-mode .seg').forEach((b) => b.classList.toggle('on', b === btn));
      renderAll();
    });
  });
  $('fps-select').addEventListener('change', (e) => {
    state.fps = Number(e.target.value) || 30;
    renderAll();
  });

  // Código de tiempo editable: escribe "1:23.5", "00:01:23:12" o "120f" y Enter.
  const tcCurrent = $('tc-current');
  function bindTimecodeInput(input, onCommit) {
    const commit = () => {
      const value = T.parse(input.value, state.fps);
      if (value === null) {
        input.classList.add('invalid');
        return;
      }
      input.classList.remove('invalid');
      onCommit(value);
    };
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') { commit(); input.blur(); }
      if (e.key === 'Escape') { input.classList.remove('invalid'); input.blur(); renderAll(); }
    });
    input.addEventListener('change', commit);
    input.addEventListener('focus', () => input.select());
  }
  bindTimecodeInput(tcCurrent, (v) => { pause(); seek(v); });

  // ---------------------------------------------------------------- bucle de fotogramas
  let lastDrawnTime = -1;
  function frameLoop() {
    if (isPlaying()) {
      const cur = now();
      if (cur >= state.workOut - 0.5 / state.fps) {
        if (state.loop && state.workOut - state.workIn > minLen()) {
          seek(state.workIn);
        } else {
          pause();
          seek(state.workOut);
        }
      } else {
        state.playhead = cur;
        showVideoAt(cur, true);
        syncAudio(cur, true);
        renderPlayhead(true);
      }
    }
    const cur = now();
    if (cur !== lastDrawnTime || needsDraw) {
      drawOverlay(cur);
      lastDrawnTime = cur;
      needsDraw = false;
    }
    requestAnimationFrame(frameLoop);
  }
  let needsDraw = true;
  const redraw = () => { needsDraw = true; };

  // ---------------------------------------------------------------- audio de capas
  const previewAudio = new Map(); // layerId → HTMLAudioElement
  function audioFor(layer, pool) {
    let el = pool.get(layer.id);
    const asset = state.assets.get(layer.assetId);
    if (!asset) return null;
    if (!el) {
      el = new Audio();
      // El audio separado del video viene del protocolo propio: sin CORS se exportaría mudo.
      if (!asset.url.startsWith('blob:')) el.crossOrigin = 'anonymous';
      el.src = asset.url;
      el.preload = 'auto';
      pool.set(layer.id, el);
    }
    return el;
  }
  function syncAudio(time, playing, pool = previewAudio) {
    const live = new Set();
    state.layers.forEach((l) => {
      if (l.type !== 'audio') return;
      live.add(l.id);
      const el = audioFor(l, pool);
      if (!el) return;
      el.volume = T.clamp(l.volume ?? 1, 0, 1);
      const inside = playing && !state.hidden.has(l.id) && time >= l.start && time < l.end;
      if (!inside) {
        if (!el.paused) el.pause();
        return;
      }
      const want = time - l.start + (l.offset || 0);
      if (el.paused) {
        el.currentTime = want;
        el.play().catch(() => {});
      } else if (Math.abs(el.currentTime - want) > 0.12) {
        el.currentTime = want;
      }
    });
    pool.forEach((el, id) => {
      if (!live.has(id)) { el.pause(); pool.delete(id); }
    });
  }

  // ---------------------------------------------------------------- visor
  const stageWrap = $('stage-wrap');
  const stage = $('stage');
  function layoutStage() {
    const r = stageWrap.getBoundingClientRect();
    const aw = Math.max(50, r.width - 24);
    const ah = Math.max(50, r.height - 24);
    const ratio = (overlay.width || 16) / (overlay.height || 9);
    const w = Math.min(aw, ah * ratio);
    stage.style.width = `${Math.floor(w)}px`;
    stage.style.height = `${Math.floor(w / ratio)}px`;
  }
  new ResizeObserver(() => { layoutStage(); renderTimeline(); }).observe(document.body);

  const scaleK = () => overlay.width / 1280;
  function layerVisibleAt(l, time) {
    return !state.hidden.has(l.id) && l.type !== 'audio' && time >= l.start && time < l.end;
  }
  function normBox(c) {
    return { x: Math.min(c.x1, c.x2), y: Math.min(c.y1, c.y2), w: Math.abs(c.x2 - c.x1), h: Math.abs(c.y2 - c.y1) };
  }
  function textFont(l) {
    return `600 ${Math.round((14 + (l.size || 4) * 4) * scaleK())}px ${getComputedStyle(document.body).fontFamily}`;
  }

  function drawLayer(ctx, l) {
    const k = scaleK();
    const c = l.coords;
    ctx.save();
    ctx.strokeStyle = l.color;
    ctx.fillStyle = l.color;
    ctx.lineWidth = Math.max(1, (l.size || 4) * 1.4 * k);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (l.type === 'line' || l.type === 'arrow') {
      ctx.beginPath();
      ctx.moveTo(c.x1, c.y1);
      ctx.lineTo(c.x2, c.y2);
      ctx.stroke();
      if (l.type === 'arrow') {
        const head = Math.max(10, ctx.lineWidth * 3.4);
        const a = Math.atan2(c.y2 - c.y1, c.x2 - c.x1);
        ctx.beginPath();
        ctx.moveTo(c.x2, c.y2);
        ctx.lineTo(c.x2 - head * Math.cos(a - Math.PI / 6), c.y2 - head * Math.sin(a - Math.PI / 6));
        ctx.lineTo(c.x2 - head * Math.cos(a + Math.PI / 6), c.y2 - head * Math.sin(a + Math.PI / 6));
        ctx.closePath();
        ctx.fill();
      }
    } else if (l.type === 'rect') {
      const b = normBox(c);
      ctx.strokeRect(b.x, b.y, b.w, b.h);
    } else if (l.type === 'frame') {
      const b = normBox(c);
      const W = ctx.canvas.width;
      const H = ctx.canvas.height;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(0, 0, W, b.y);
      ctx.fillRect(0, b.y + b.h, W, H - b.y - b.h);
      ctx.fillRect(0, b.y, b.x, b.h);
      ctx.fillRect(b.x + b.w, b.y, W - b.x - b.w, b.h);
      ctx.strokeRect(b.x, b.y, b.w, b.h);
    } else if (l.type === 'blur') {
      const b = normBox(c);
      if (b.w > 1 && b.h > 1) {
        // Pixelado real del fotograma (no un simple recuadro opaco).
        const block = Math.max(6, Math.round(14 * k));
        const sw = Math.max(1, Math.round(b.w / block));
        const sh = Math.max(1, Math.round(b.h / block));
        const tmp = pixelCanvas(sw, sh);
        const tctx = tmp.getContext('2d');
        tctx.clearRect(0, 0, sw, sh);
        try {
          const src = ctx === octx ? video : ctx.canvas;
          const sx = ctx === octx ? (b.x / overlay.width) * (video.videoWidth || overlay.width) : b.x;
          const sy = ctx === octx ? (b.y / overlay.height) * (video.videoHeight || overlay.height) : b.y;
          const sW = ctx === octx ? (b.w / overlay.width) * (video.videoWidth || overlay.width) : b.w;
          const sH = ctx === octx ? (b.h / overlay.height) * (video.videoHeight || overlay.height) : b.h;
          tctx.drawImage(src, sx, sy, sW, sH, 0, 0, sw, sh);
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(tmp, 0, 0, sw, sh, b.x, b.y, b.w, b.h);
        } catch (_e) {
          ctx.fillStyle = 'rgba(15,23,42,0.92)';
          ctx.fillRect(b.x, b.y, b.w, b.h);
        }
      }
    } else if (l.type === 'image') {
      const asset = state.assets.get(l.assetId);
      const b = normBox(c);
      if (asset && asset.img && asset.img.complete) ctx.drawImage(asset.img, b.x, b.y, b.w, b.h);
    } else if (l.type === 'text') {
      ctx.font = textFont(l);
      ctx.textBaseline = 'top';
      const lh = parseInt(ctx.font.match(/(\d+)px/)[1], 10) * 1.2;
      String(l.text || '').split('\n').forEach((line, i) => {
        ctx.lineWidth = Math.max(2, lh / 9);
        ctx.strokeStyle = 'rgba(0,0,0,0.65)';
        ctx.strokeText(line, c.x, c.y + i * lh);
        ctx.fillText(line, c.x, c.y + i * lh);
      });
    } else if (l.type === 'step') {
      const r = (12 + (l.size || 4) * 2) * k;
      ctx.beginPath();
      ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = `700 ${Math.round(r * 1.1)}px ${getComputedStyle(document.body).fontFamily}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(l.stepNum || 1), c.x, c.y + 1);
    }
    ctx.restore();
  }
  let pixelTmp = null;
  function pixelCanvas(w, h) {
    if (!pixelTmp) pixelTmp = document.createElement('canvas');
    if (pixelTmp.width < w) pixelTmp.width = w;
    if (pixelTmp.height < h) pixelTmp.height = h;
    return pixelTmp;
  }

  /** Caja envolvente en coordenadas del lienzo (para selección y asas). */
  function bounds(l) {
    const c = l.coords;
    if (TYPES_BOX.includes(l.type) || TYPES_LINE.includes(l.type)) return normBox(c);
    if (l.type === 'step') {
      const r = (12 + (l.size || 4) * 2) * scaleK();
      return { x: c.x - r, y: c.y - r, w: r * 2, h: r * 2 };
    }
    if (l.type === 'text') {
      octx.save();
      octx.font = textFont(l);
      const lines = String(l.text || ' ').split('\n');
      const size = parseInt(octx.font.match(/(\d+)px/)[1], 10);
      const w = Math.max(...lines.map((s) => octx.measureText(s).width), size);
      octx.restore();
      return { x: c.x, y: c.y, w, h: lines.length * size * 1.2 };
    }
    return { x: 0, y: 0, w: 0, h: 0 };
  }
  function handlesOf(l) {
    const c = l.coords;
    if (TYPES_LINE.includes(l.type)) return [{ id: 'p1', x: c.x1, y: c.y1 }, { id: 'p2', x: c.x2, y: c.y2 }];
    if (TYPES_BOX.includes(l.type)) {
      const b = normBox(c);
      return [
        { id: 'nw', x: b.x, y: b.y }, { id: 'ne', x: b.x + b.w, y: b.y },
        { id: 'sw', x: b.x, y: b.y + b.h }, { id: 'se', x: b.x + b.w, y: b.y + b.h }
      ];
    }
    return [];
  }

  function drawOverlay(time) {
    octx.clearRect(0, 0, overlay.width, overlay.height);
    state.layers.forEach((l) => { if (layerVisibleAt(l, time)) drawLayer(octx, l); });
    if (draft) drawLayer(octx, draft);
    const sel = selected();
    if (sel && layerVisibleAt(sel, time) && state.tool === 'select') {
      const k = scaleK();
      const b = bounds(sel);
      octx.save();
      octx.strokeStyle = '#3499cb';
      octx.lineWidth = Math.max(1, 1.5 * k);
      octx.setLineDash([6 * k, 4 * k]);
      octx.strokeRect(b.x - 4 * k, b.y - 4 * k, b.w + 8 * k, b.h + 8 * k);
      octx.setLineDash([]);
      octx.fillStyle = '#fff';
      handlesOf(sel).forEach((h) => {
        octx.fillRect(h.x - 5 * k, h.y - 5 * k, 10 * k, 10 * k);
        octx.strokeRect(h.x - 5 * k, h.y - 5 * k, 10 * k, 10 * k);
      });
      octx.restore();
    }
  }

  // ---------------------------------------------------------------- herramientas sobre el visor
  let toolShortcuts = { select: 'V', arrow: '1', line: 'L', rect: '2', text: '4', step: '5', blur: '6', highlight: 'H', vsnap: 'M', vsplit: 'S', vcut: 'X', vdetach: 'A' };
  // Acciones de la línea de tiempo con atajo configurable (Configuración → Video).
  const TIMELINE_ACTIONS = { vsnap: 'btn-snap', vsplit: 'btn-split', vcut: 'btn-cut-segment', vdetach: 'btn-detach-audio' };
  const TOOL_ALIAS = { highlight: 'frame' };
  function setTool(tool) {
    state.tool = tool;
    document.querySelectorAll('.tool[data-tool]').forEach((b) => b.classList.toggle('active', b.dataset.tool === tool));
    overlay.classList.toggle('select', tool === 'select');
    redraw();
  }
  document.querySelectorAll('.tool[data-tool]').forEach((btn) => btn.addEventListener('click', () => setTool(btn.dataset.tool)));
  function updateToolTitles() {
    document.querySelectorAll('.tool[data-tool]').forEach((btn) => {
      const tool = btn.dataset.tool;
      const shortcutTool = Object.keys(TOOL_ALIAS).find((k) => TOOL_ALIAS[k] === tool) || tool;
      const sc = toolShortcuts[shortcutTool];
      const base = t(btn.dataset.i18nTitle);
      btn.title = sc ? `${base} (${sc})` : base;
    });
    Object.entries(TIMELINE_ACTIONS).forEach(([action, id]) => {
      const btn = $(id);
      const base = t(btn.dataset.i18nTitle);
      btn.title = toolShortcuts[action] ? `${base} (${toolShortcuts[action]})` : base;
    });
  }
  $('layer-color').addEventListener('input', (e) => {
    state.color = e.target.value;
  });

  function toCanvas(e) {
    const r = overlay.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * overlay.width, y: ((e.clientY - r.top) / r.height) * overlay.height };
  }
  function defaultRange() {
    const start = T.clamp(quantize(now()), 0, Math.max(0, limit() - minLen()));
    const end = T.clamp(quantize(start + 3), start + minLen(), limit());
    return { start, end };
  }
  function addLayer(layer, { select = true } = {}) {
    pushHistory();
    state.layers.push(layer);
    if (select) state.selectedId = layer.id;
    renderAll();
    return layer;
  }
  function hitTest(pt, time) {
    const k = scaleK();
    const sel = selected();
    if (sel && layerVisibleAt(sel, time)) {
      const h = handlesOf(sel).find((hd) => Math.abs(hd.x - pt.x) <= 9 * k && Math.abs(hd.y - pt.y) <= 9 * k);
      if (h) return { layer: sel, handle: h.id };
    }
    const hit = [...state.layers].reverse().find((l) => {
      if (!layerVisibleAt(l, time)) return false;
      if (TYPES_LINE.includes(l.type)) {
        const c = l.coords;
        const len = Math.hypot(c.x2 - c.x1, c.y2 - c.y1) || 1;
        const u = T.clamp(((pt.x - c.x1) * (c.x2 - c.x1) + (pt.y - c.y1) * (c.y2 - c.y1)) / (len * len), 0, 1);
        return Math.hypot(pt.x - (c.x1 + u * (c.x2 - c.x1)), pt.y - (c.y1 + u * (c.y2 - c.y1))) <= 10 * k;
      }
      const b = bounds(l);
      const pad = 6 * k;
      return pt.x >= b.x - pad && pt.x <= b.x + b.w + pad && pt.y >= b.y - pad && pt.y <= b.y + b.h + pad;
    });
    return hit ? { layer: hit, handle: null } : null;
  }

  let draft = null;
  let canvasDrag = null;
  overlay.addEventListener('mousedown', (e) => {
    if (e.button !== 0 || !state.ready) return;
    pause();
    const pt = toCanvas(e);
    const time = now();
    if (state.tool === 'select') {
      const hit = hitTest(pt, time);
      state.selectedId = hit ? hit.layer.id : null;
      if (hit) canvasDrag = { layer: hit.layer, handle: hit.handle, last: pt, pushed: false };
      renderAll();
      return;
    }
    const { start, end } = defaultRange();
    const base = { id: uid(), type: state.tool, start, end, color: state.color, size: 4 };
    if (state.tool === 'step') {
      const used = new Set(state.layers.filter((l) => l.type === 'step').map((l) => l.stepNum));
      let n = 1;
      while (used.has(n)) n += 1;
      addLayer({ ...base, stepNum: n, coords: { x: pt.x, y: pt.y } });
      return;
    }
    if (state.tool === 'text') {
      addLayer({ ...base, text: t('videoEditor.default_text'), coords: { x: pt.x, y: pt.y } });
      const area = $('ly-text');
      area.focus();
      area.select();
      return;
    }
    draft = { ...base, coords: { x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y } };
  });
  window.addEventListener('mousemove', (e) => {
    if (draft) {
      const pt = toCanvas(e);
      draft.coords.x2 = pt.x;
      draft.coords.y2 = pt.y;
      if (e.shiftKey && TYPES_LINE.includes(draft.type)) {
        // Shift: ángulos de 45°.
        const dx = pt.x - draft.coords.x1;
        const dy = pt.y - draft.coords.y1;
        const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
        const len = Math.hypot(dx, dy);
        draft.coords.x2 = draft.coords.x1 + Math.cos(a) * len;
        draft.coords.y2 = draft.coords.y1 + Math.sin(a) * len;
      }
      redraw();
      return;
    }
    if (!canvasDrag) return;
    const pt = toCanvas(e);
    const { layer, handle } = canvasDrag;
    if (!canvasDrag.pushed) { pushHistory(); canvasDrag.pushed = true; }
    const c = layer.coords;
    if (handle === 'p1') { c.x1 = pt.x; c.y1 = pt.y; }
    else if (handle === 'p2') { c.x2 = pt.x; c.y2 = pt.y; }
    else if (handle) {
      const b = normBox(c);
      let x1 = b.x; let y1 = b.y; let x2 = b.x + b.w; let y2 = b.y + b.h;
      if (handle.includes('w')) x1 = pt.x; else x2 = pt.x;
      if (handle.includes('n')) y1 = pt.y; else y2 = pt.y;
      if (layer.type === 'image' && !e.shiftKey && layer.aspect) {
        // Mantiene la proporción de la imagen (Shift para deformar).
        const w = Math.abs(x2 - x1);
        const h = w / layer.aspect;
        if (handle.includes('n')) y1 = y2 - h; else y2 = y1 + h;
      }
      Object.assign(c, { x1, y1, x2, y2 });
    } else {
      const dx = pt.x - canvasDrag.last.x;
      const dy = pt.y - canvasDrag.last.y;
      if (c.x !== undefined) { c.x += dx; c.y += dy; }
      else { c.x1 += dx; c.y1 += dy; c.x2 += dx; c.y2 += dy; }
    }
    canvasDrag.last = pt;
    redraw();
  });
  window.addEventListener('mouseup', () => {
    if (draft) {
      const c = draft.coords;
      if (Math.abs(c.x2 - c.x1) > 6 || Math.abs(c.y2 - c.y1) > 6) {
        if (TYPES_BOX.includes(draft.type)) {
          const b = normBox(c);
          draft.coords = { x1: b.x, y1: b.y, x2: b.x + b.w, y2: b.y + b.h };
        }
        addLayer(draft);
      }
      draft = null;
      redraw();
    }
    if (canvasDrag) {
      const c = canvasDrag.layer.coords;
      if (TYPES_BOX.includes(canvasDrag.layer.type)) {
        const b = normBox(c);
        canvasDrag.layer.coords = { x1: b.x, y1: b.y, x2: b.x + b.w, y2: b.y + b.h };
      }
      canvasDrag = null;
    }
  });

  // ---------------------------------------------------------------- medios del proyecto
  const mediaList = $('media-list');
  function renderMediaBin() {
    mediaList.replaceChildren();
    state.assets.forEach((asset) => {
      const item = document.createElement('div');
      item.className = 'media-item';
      item.draggable = true;
      const thumb = document.createElement('div');
      thumb.className = 'thumb';
      if (asset.kind === 'image') thumb.style.backgroundImage = `url("${asset.url}")`;
      else thumb.textContent = '♪';
      const info = document.createElement('div');
      info.style.minWidth = '0';
      const name = document.createElement('div');
      name.className = 'name';
      name.textContent = asset.name;
      name.title = asset.name;
      const meta = document.createElement('div');
      meta.className = 'meta';
      meta.textContent = asset.kind === 'audio'
        ? (asset.duration ? T.formatClock(asset.duration) : '…')
        : (asset.img && asset.img.naturalWidth ? `${asset.img.naturalWidth} × ${asset.img.naturalHeight}` : '…');
      info.append(name, meta);
      const remove = document.createElement('button');
      remove.textContent = '✕';
      remove.title = t('videoEditor.remove_media');
      remove.addEventListener('click', () => {
        const used = state.layers.some((l) => l.assetId === asset.id);
        if (used) {
          pushHistory();
          state.layers = state.layers.filter((l) => l.assetId !== asset.id);
        }
        state.assets.delete(asset.id);
        URL.revokeObjectURL(asset.url);
        renderAll();
      });
      item.append(thumb, info, remove);
      item.addEventListener('dragstart', (ev) => ev.dataTransfer.setData('application/x-klipex-asset', asset.id));
      item.addEventListener('dblclick', () => insertAsset(asset, now()));
      mediaList.appendChild(item);
    });
  }

  $('image-file').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    const asset = { id: uid(), kind: 'image', name: file.name, url, img };
    img.onload = () => { renderMediaBin(); redraw(); };
    img.src = url;
    state.assets.set(asset.id, asset);
    renderMediaBin();
  });
  $('audio-file').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('audio/')) return;
    const asset = { id: uid(), kind: 'audio', name: file.name, url: URL.createObjectURL(file), duration: 0, peaks: null };
    state.assets.set(asset.id, asset);
    renderMediaBin();
    try {
      const ctx = new AudioContext();
      const buffer = await ctx.decodeAudioData(await file.arrayBuffer());
      asset.duration = T.ms(buffer.duration);
      asset.peaks = computePeaks(buffer, 4000);
      ctx.close();
    } catch (_err) {
      const probe = new Audio(asset.url);
      await new Promise((r) => { probe.onloadedmetadata = r; probe.onerror = r; });
      asset.duration = Number.isFinite(probe.duration) ? T.ms(probe.duration) : 10;
    }
    setStatus(t('videoEditor.audio_added', { name: file.name }));
    renderAll();
  });
  function computePeaks(buffer, buckets) {
    const data = buffer.getChannelData(0);
    const size = Math.max(1, Math.floor(data.length / buckets));
    const peaks = new Float32Array(buckets);
    for (let i = 0; i < buckets; i += 1) {
      let max = 0;
      const from = i * size;
      for (let j = from; j < from + size && j < data.length; j += 4) max = Math.max(max, Math.abs(data[j]));
      peaks[i] = max;
    }
    return peaks;
  }

  function insertAsset(asset, at) {
    if (!state.ready) return;
    const start = T.clamp(quantize(at), 0, Math.max(0, limit() - minLen()));
    if (asset.kind === 'image') {
      const iw = asset.img.naturalWidth || 400;
      const ih = asset.img.naturalHeight || 300;
      const w = overlay.width * 0.32;
      const h = (w * ih) / iw;
      const x = (overlay.width - w) / 2;
      const y = (overlay.height - h) / 2;
      addLayer({
        id: uid(), type: 'image', assetId: asset.id, name: asset.name, start,
        end: T.clamp(quantize(start + 4), start + minLen(), limit()),
        color: '#7c5cff', aspect: iw / ih, coords: { x1: x, y1: y, x2: x + w, y2: y + h }
      });
    } else {
      const len = asset.duration || 5;
      addLayer({
        id: uid(), type: 'audio', assetId: asset.id, name: asset.name, start, offset: 0, volume: 1,
        end: T.clamp(T.ms(start + len), start + minLen(), limit()), color: '#2f8f62'
      });
    }
  }

  // ---------------------------------------------------------------- línea de tiempo
  const scroll = $('tl-scroll');
  const content = $('tl-content');
  const lanes = $('tl-lanes');
  const ruler = $('tl-ruler');
  const rctx = ruler.getContext('2d');
  const playheadEl = $('tl-playhead');
  const snapLine = $('tl-snapline');
  const heads = $('tl-heads');
  const headsList = document.createElement('div');
  heads.appendChild(headsList);
  $('tl-workarea').hidden = true; // el área de trabajo se dibuja en la regla
  const PAD = 12; // margen izquierdo del tiempo 0, en px

  const xOf = (sec) => PAD + sec * state.pps;
  const timeOfClientX = (clientX) => (clientX - scroll.getBoundingClientRect().left + scroll.scrollLeft - PAD) / state.pps;

  // Zoom logarítmico: del "todo el video" a ~40 px por fotograma.
  const minPps = () => Math.max(0.5, (scroll.clientWidth - PAD * 2) / Math.max(0.1, state.duration));
  const maxPps = () => Math.max(minPps() * 2, state.fps * 40);
  const zoomSlider = $('tl-zoom');
  function ppsFromSlider(v) {
    const lo = Math.log(minPps());
    const hi = Math.log(maxPps());
    return Math.exp(lo + (hi - lo) * (v / 1000));
  }
  function sliderFromPps(pps) {
    const lo = Math.log(minPps());
    const hi = Math.log(maxPps());
    return Math.round(((Math.log(pps) - lo) / (hi - lo)) * 1000);
  }
  function setZoom(pps, anchorClientX) {
    const clamped = T.clamp(pps, minPps(), maxPps());
    const rect = scroll.getBoundingClientRect();
    const anchorX = anchorClientX !== undefined ? anchorClientX - rect.left : xOf(now()) - scroll.scrollLeft;
    const anchorTime = (scroll.scrollLeft + anchorX - PAD) / state.pps;
    state.pps = clamped;
    zoomSlider.value = String(sliderFromPps(clamped));
    renderTimeline();
    scroll.scrollLeft = Math.max(0, PAD + anchorTime * state.pps - anchorX);
    drawRuler();
  }
  function zoomToFit() {
    state.pps = minPps();
    zoomSlider.value = '0';
    scroll.scrollLeft = 0;
    renderTimeline();
  }
  zoomSlider.addEventListener('input', () => setZoom(ppsFromSlider(Number(zoomSlider.value))));
  $('btn-zoom-in').addEventListener('click', () => setZoom(state.pps * 1.5));
  $('btn-zoom-out').addEventListener('click', () => setZoom(state.pps / 1.5));
  $('btn-zoom-fit').addEventListener('click', zoomToFit);
  scroll.addEventListener('wheel', (e) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      setZoom(state.pps * (e.deltaY < 0 ? 1.2 : 1 / 1.2), e.clientX);
    } else if (!e.shiftKey && Math.abs(e.deltaY) > Math.abs(e.deltaX) && lanes.offsetHeight <= scroll.clientHeight - 30) {
      // Sin scroll vertical que hacer: la rueda desplaza en horizontal, como en un NLE.
      e.preventDefault();
      scroll.scrollLeft += e.deltaY;
    }
  }, { passive: false });
  scroll.addEventListener('scroll', () => {
    headsList.style.transform = `translateY(${-scroll.scrollTop}px)`;
    drawRuler();
  });

  $('btn-snap').addEventListener('click', () => {
    state.snap = !state.snap;
    $('btn-snap').classList.toggle('on', state.snap);
  });

  function drawRuler() {
    const w = scroll.clientWidth;
    const dpr = window.devicePixelRatio || 1;
    if (ruler.width !== Math.round(w * dpr)) {
      ruler.width = Math.round(w * dpr);
      ruler.height = Math.round(30 * dpr);
      ruler.style.width = `${w}px`;
    }
    rctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    rctx.clearRect(0, 0, w, 30);
    if (!state.ready) return;
    const left = scroll.scrollLeft;
    const t0 = Math.max(0, (left - PAD) / state.pps);
    const t1 = Math.min(limit(), (left + w - PAD) / state.pps);
    const { major, minor } = T.rulerSteps(state.pps, state.fps);
    // Área de trabajo.
    const wx1 = xOf(state.workIn) - left;
    const wx2 = xOf(state.workOut) - left;
    rctx.fillStyle = 'rgba(52,153,203,0.16)';
    rctx.fillRect(wx1, 0, wx2 - wx1, 30);
    rctx.fillStyle = '#3499cb';
    rctx.fillRect(wx1, 0, wx2 - wx1, 3);
    [[wx1, 1], [wx2, -1]].forEach(([x, dir]) => {
      rctx.beginPath();
      rctx.moveTo(x, 0);
      rctx.lineTo(x + 9 * dir, 0);
      rctx.lineTo(x, 12);
      rctx.closePath();
      rctx.fill();
    });
    // Fuera del video.
    rctx.fillStyle = 'rgba(0,0,0,0.35)';
    const endX = xOf(state.duration) - left;
    if (endX < w) rctx.fillRect(endX, 0, w - endX, 30);
    // Marcas.
    rctx.strokeStyle = '#4a505a';
    rctx.fillStyle = '#9aa0a9';
    rctx.font = '10px Consolas, "Cascadia Mono", monospace';
    rctx.textBaseline = 'top';
    rctx.beginPath();
    const firstMinor = Math.floor(t0 / minor) * minor;
    for (let s = firstMinor; s <= t1 + 1e-9; s += minor) {
      const x = Math.round(xOf(s) - left) + 0.5;
      const isMajor = Math.abs(s / major - Math.round(s / major)) < 1e-6;
      rctx.moveTo(x, isMajor ? 14 : 22);
      rctx.lineTo(x, 30);
      if (isMajor) rctx.fillText(T.formatRuler(s, major, state.mode, state.fps), x + 3, 4);
    }
    rctx.stroke();
    // Cabeza del cabezal.
    const px = xOf(now()) - left;
    rctx.fillStyle = '#ff4d4f';
    rctx.beginPath();
    rctx.moveTo(px - 6, 16);
    rctx.lineTo(px + 6, 16);
    rctx.lineTo(px + 6, 24);
    rctx.lineTo(px, 30);
    rctx.lineTo(px - 6, 24);
    rctx.closePath();
    rctx.fill();
    $('tl-info').textContent = t('videoEditor.zoom_info', { px: (state.pps / state.fps).toFixed(state.pps / state.fps < 1 ? 2 : 1) });
  }

  function renderPlayhead(follow) {
    const cur = now();
    playheadEl.style.transform = `translateX(${xOf(cur)}px)`;
    if (document.activeElement !== tcCurrent) tcCurrent.value = fmt(cur);
    if (follow) {
      // Mientras reproduce, la vista sigue al cabezal por páginas.
      const x = xOf(cur) - scroll.scrollLeft;
      if (x > scroll.clientWidth - 40 || x < 0) scroll.scrollLeft = xOf(cur) - 60;
    }
    drawRuler();
    redraw();
  }

  const KIND_ICON = { video: '🎞', audio: '♪', image: '🖼', text: 'T', step: '#', arrow: '↗', line: '╱', rect: '▭', frame: '◧', blur: '▦' };
  const layerLabel = (l) => {
    if (l.type === 'audio' || l.type === 'image') return l.name || t(`videoEditor.layer_${l.type}`);
    if (l.type === 'text') return (l.text || '').split('\n')[0] || t('tools.text');
    if (l.type === 'step') return `${t('tools.step')} ${l.stepNum}`;
    if (l.type === 'frame') return t('videoEditor.tool_spotlight');
    return t(`tools.${l.type}`);
  };
  const clipColor = (l) => (l.type === 'image' ? '#6d4fd8' : l.type === 'audio' ? '' : l.color);

  function renderTimeline() {
    if (!state.ready) return;
    const width = Math.max(scroll.clientWidth, xOf(limit()) + PAD + 40);
    content.style.width = `${width}px`;
    const { major } = T.rulerSteps(state.pps, state.fps);
    lanes.style.setProperty('--grid', `${Math.max(8, major * state.pps)}px`);
    lanes.replaceChildren();
    headsList.replaceChildren();
    const ordered = [...state.layers].reverse();
    // Pista de video (fija abajo de las capas, como el clip base).
    [...ordered, null].forEach((l) => {
      const lane = document.createElement('div');
      lane.className = 'tl-lane';
      const head = document.createElement('div');
      head.className = 'tl-head';
      const kind = document.createElement('span');
      kind.className = 'kind';
      const label = document.createElement('span');
      label.className = 'label';
      head.append(kind, label);
      if (!l) {
        kind.textContent = KIND_ICON.video;
        label.textContent = t('videoEditor.video_track');
        // Un clip por tramo: se arrastra para moverlo a cualquier tiempo y sus bordes recortan.
        // Los quitados se ven rayados y no se reproducen.
        state.vclips.forEach((c) => {
          const clip = document.createElement('div');
          const isSel = state.videoSel === c.id;
          clip.className = `clip video${c.cut ? ' cut' : ''}${isSel ? ' selected' : ''}`;
          positionVClip(clip, c);
          clip.title = `${fmt(c.start)} → ${fmt(vEnd(c))}${c.cut ? `\n${t('videoEditor.segment_removed')}` : ''}`;
          const name = document.createElement('span');
          name.className = 'clip-label';
          name.textContent = c.cut ? t('videoEditor.segment_removed') : `${t('videoEditor.video_track')} · ${T.formatClock(c.src1 - c.src0)}`;
          const tl = document.createElement('div');
          tl.className = 'trim l';
          const tr = document.createElement('div');
          tr.className = 'trim r';
          clip.append(tl, name, tr);
          clip.addEventListener('mousedown', (e) => startVideoDrag(e, c, e.target === tl ? 'l' : e.target === tr ? 'r' : 'move'));
          lane.appendChild(clip);
        });
        [[0, state.workIn], [state.workOut, state.duration]].forEach(([a, b]) => {
          if (b - a <= 0) return;
          const out = document.createElement('div');
          out.className = 'outside';
          out.style.left = `${xOf(a)}px`;
          out.style.width = `${(b - a) * state.pps}px`;
          lane.appendChild(out);
        });
      } else {
        const isSel = l.id === state.selectedId;
        lane.classList.toggle('selected', isSel);
        head.classList.toggle('selected', isSel);
        kind.textContent = KIND_ICON[l.type] || '•';
        label.textContent = layerLabel(l);
        const eye = document.createElement('button');
        eye.className = `eye${state.hidden.has(l.id) ? ' off' : ''}`;
        eye.textContent = l.type === 'audio' ? '🔈' : '👁';
        eye.title = t('videoEditor.toggle_visible');
        eye.addEventListener('click', (ev) => {
          ev.stopPropagation();
          if (state.hidden.has(l.id)) state.hidden.delete(l.id); else state.hidden.add(l.id);
          renderAll();
        });
        head.appendChild(eye);
        head.addEventListener('click', () => { state.selectedId = l.id; renderAll(); });
        lane.appendChild(buildClip(l, isSel));
      }
      lanes.appendChild(lane);
      headsList.appendChild(head);
    });
    renderPlayhead();
  }

  function buildClip(l, isSel) {
    const clip = document.createElement('div');
    clip.className = `clip ${l.type === 'audio' ? 'audio' : ''}${isSel ? ' selected' : ''}`;
    clip.dataset.id = l.id;
    if (clipColor(l)) clip.style.background = `linear-gradient(${clipColor(l)}, ${shade(clipColor(l))})`;
    if (state.hidden.has(l.id)) clip.style.opacity = '0.4';
    positionClip(clip, l);
    if (l.type === 'image') {
      const asset = state.assets.get(l.assetId);
      if (asset) {
        clip.classList.add('thumbs');
        clip.style.backgroundImage = `url("${asset.url}"), linear-gradient(#6d4fd8, #4b34a3)`;
      }
    }
    if (l.type === 'audio') {
      const wave = document.createElement('canvas');
      wave.className = 'wave';
      clip.appendChild(wave);
      requestAnimationFrame(() => drawWave(wave, l));
    }
    const name = document.createElement('span');
    name.className = 'clip-label';
    name.textContent = layerLabel(l);
    const tl = document.createElement('div');
    tl.className = 'trim l';
    const tr = document.createElement('div');
    tr.className = 'trim r';
    clip.append(tl, name, tr);
    clip.title = `${layerLabel(l)}\n${fmt(l.start)} → ${fmt(l.end)} (${fmt(l.end - l.start)})`;
    clip.addEventListener('mousedown', (e) => startClipDrag(e, l, e.target === tl ? 'l' : e.target === tr ? 'r' : 'move'));
    return clip;
  }
  function positionClip(clip, l) {
    clip.style.left = `${xOf(l.start)}px`;
    clip.style.width = `${Math.max(3, (l.end - l.start) * state.pps)}px`;
  }
  function positionVClip(clip, c) {
    clip.style.left = `${xOf(c.start)}px`;
    clip.style.width = `${Math.max(3, (c.src1 - c.src0) * state.pps)}px`;
  }
  /** Arrastre de un clip de video: mover a cualquier tiempo, o recortar sus bordes. */
  function startVideoDrag(e, c, mode) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    pause();
    state.selectedId = null;
    state.videoSel = c.id;
    const clipEl = e.currentTarget;
    document.querySelectorAll('.clip.selected').forEach((x) => x.classList.remove('selected'));
    clipEl.classList.add('selected', 'dragging');
    const before = snapshot();
    const origin = { start: c.start, src0: c.src0, src1: c.src1, x: e.clientX };
    let moved = false;
    const onMove = (mv) => {
      if (!moved && Math.abs(mv.clientX - origin.x) <= 2) return;
      moved = true;
      const dt = (mv.clientX - origin.x) / state.pps;
      const len = origin.src1 - origin.src0;
      let snappedAt = null;
      if (mode === 'move') {
        const a = snapTime(origin.start + dt, mv, c.id);
        const b = snapTime(origin.start + len + dt, mv, c.id);
        const useEnd = b.snapped && (!a.snapped || Math.abs(b.time - (origin.start + len + dt)) < Math.abs(a.time - (origin.start + dt)));
        c.start = T.ms(T.clamp(useEnd ? b.time - len : a.time, 0, limit() - len));
        if (a.snapped || b.snapped) snappedAt = useEnd ? vEnd(c) : c.start;
      } else if (mode === 'l') {
        // El borde izquierdo no puede ir antes del inicio del archivo ni antes del tiempo 0.
        const s = snapTime(origin.start + dt, mv, c.id);
        const lowest = Math.max(0, origin.start - origin.src0);
        const start = T.clamp(s.time, lowest, origin.start + len - minLen());
        c.start = T.ms(start);
        c.src0 = T.ms(origin.src0 + (start - origin.start));
        if (s.snapped) snappedAt = c.start;
      } else {
        const s = snapTime(origin.start + len + dt, mv, c.id);
        const end = T.clamp(s.time, origin.start + minLen(), origin.start + (state.srcDuration - origin.src0));
        c.src1 = T.ms(origin.src0 + (end - origin.start));
        if (s.snapped) snappedAt = vEnd(c);
      }
      showSnap(snappedAt, snappedAt !== null);
      positionVClip(clipEl, c);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      showSnap(0, false);
      if (moved) {
        undoStack.push(before);
        redoStack = [];
        updateHistoryButtons();
      } else {
        seek(timeOfClientX(e.clientX), { free: e.altKey });
      }
      renderAll();
      showVideoAt(now(), false);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }
  function shade(hex) {
    const n = parseInt(String(hex).replace('#', ''), 16);
    if (Number.isNaN(n)) return hex;
    const f = (v) => Math.max(0, Math.round(v * 0.68));
    return `rgb(${f(n >> 16)}, ${f((n >> 8) & 255)}, ${f(n & 255)})`;
  }
  function drawWave(canvas, l) {
    const asset = state.assets.get(l.assetId);
    if (!asset || !asset.peaks || !asset.duration) return;
    const w = Math.min(4000, Math.max(1, Math.round(canvas.clientWidth)));
    const h = Math.max(1, canvas.clientHeight);
    canvas.width = w;
    canvas.height = h;
    const c = canvas.getContext('2d');
    c.fillStyle = 'rgba(255,255,255,0.9)';
    const len = l.end - l.start;
    for (let x = 0; x < w; x += 1) {
      const srcT = (l.offset || 0) + (x / w) * len;
      const idx = Math.floor((srcT / asset.duration) * asset.peaks.length);
      const p = asset.peaks[idx] || 0;
      const ph = Math.max(1, p * h * 0.9);
      c.fillRect(x, (h - ph) / 2, 1, ph);
    }
  }

  // Imán: cabezal, área de trabajo, inicio/fin y bordes de otras capas.
  function snapTargets(excludeId) {
    const list = [{ time: 0 }, { time: state.duration }, { time: now() }, { time: state.workIn }, { time: state.workOut }, ...state.vclips.flatMap((c) => (c.id === excludeId ? [] : [{ time: c.start }, { time: vEnd(c) }]))];
    state.layers.forEach((l) => {
      if (l.id !== excludeId) list.push({ time: l.start }, { time: l.end });
    });
    return list;
  }
  function snapTime(time, e, excludeId) {
    const free = e.altKey;
    if (state.snap && !e.shiftKey) {
      const res = T.snap(time, snapTargets(excludeId), 8 / state.pps);
      if (res.target) return { time: res.time, snapped: true };
    }
    return { time: quantize(time, free), snapped: false };
  }
  function showSnap(time, on) {
    snapLine.hidden = !on;
    if (on) snapLine.style.transform = `translateX(${xOf(time)}px)`;
  }

  function startClipDrag(e, l, mode) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    pause();
    state.selectedId = l.id;
    state.videoSel = null;
    renderInspector();
    document.querySelectorAll('.clip.selected').forEach((c) => c.classList.remove('selected'));
    const clipEl = e.currentTarget;
    clipEl.classList.add('selected', 'dragging');
    const origin = { start: l.start, end: l.end, offset: l.offset || 0, x: e.clientX };
    const asset = l.type === 'audio' ? state.assets.get(l.assetId) : null;
    let pushed = false;
    const onMove = (mv) => {
      const dt = (mv.clientX - origin.x) / state.pps;
      if (!pushed && Math.abs(mv.clientX - origin.x) > 2) {
        undoStack.push(JSON.stringify({ layers: state.layers.map((x) => (x.id === l.id ? { ...x, start: origin.start, end: origin.end, offset: origin.offset } : x)), workIn: state.workIn, workOut: state.workOut }));
        redoStack = [];
        pushed = true;
        updateHistoryButtons();
      }
      if (!pushed) return;
      let snappedAt = null;
      if (mode === 'move') {
        const len = origin.end - origin.start;
        const a = snapTime(origin.start + dt, mv, l.id);
        const b = snapTime(origin.end + dt, mv, l.id);
        const useEnd = b.snapped && (!a.snapped || Math.abs(b.time - (origin.end + dt)) < Math.abs(a.time - (origin.start + dt)));
        let start = useEnd ? b.time - len : a.time;
        start = T.clamp(start, 0, limit() - len);
        l.start = T.ms(start);
        l.end = T.ms(start + len);
        if (a.snapped || b.snapped) snappedAt = useEnd ? l.end : l.start;
      } else if (mode === 'l') {
        const s = snapTime(origin.start + dt, mv, l.id);
        let lowest = 0;
        if (asset) lowest = origin.start - origin.offset; // no se puede tirar más allá del inicio del audio
        l.start = T.ms(T.clamp(s.time, Math.max(0, lowest), l.end - minLen()));
        if (asset) l.offset = T.ms(Math.max(0, origin.offset + (l.start - origin.start)));
        if (s.snapped) snappedAt = l.start;
      } else {
        const s = snapTime(origin.end + dt, mv, l.id);
        let highest = limit();
        if (asset && asset.duration) highest = Math.min(highest, l.start + asset.duration - (l.offset || 0));
        l.end = T.ms(T.clamp(s.time, l.start + minLen(), highest));
        if (s.snapped) snappedAt = l.end;
      }
      showSnap(snappedAt, snappedAt !== null);
      positionClip(clipEl, l);
      renderInspector();
      redraw();
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      showSnap(0, false);
      renderAll();
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }

  // Regla: arrastrar = recorrer (scrub); asas azules = área de trabajo.
  ruler.addEventListener('mousedown', (e) => {
    if (e.button !== 0 || !state.ready) return;
    e.preventDefault();
    const r = ruler.getBoundingClientRect();
    const y = e.clientY - r.top;
    const x = e.clientX - r.left + scroll.scrollLeft;
    let target = 'scrub';
    if (y <= 14 && Math.abs(x - xOf(state.workIn)) <= 9) target = 'in';
    else if (y <= 14 && Math.abs(x - xOf(state.workOut)) <= 9) target = 'out';
    pause();
    if (target !== 'scrub') pushHistory();
    const apply = (ev) => {
      const raw = timeOfClientX(ev.clientX);
      if (target === 'scrub') {
        const s = state.snap && !ev.shiftKey ? T.snap(raw, snapTargets(null).filter((p) => p.time !== now()), 6 / state.pps) : { time: raw };
        seek(s.time, { free: ev.altKey });
        return;
      }
      const s = snapTime(raw, ev, null);
      if (target === 'in') state.workIn = T.ms(T.clamp(s.time, 0, state.workOut - minLen()));
      else state.workOut = T.ms(T.clamp(s.time, state.workIn + minLen(), state.duration));
      showSnap(s.time, s.snapped);
      renderTimeline();
      renderInspector();
    };
    apply(e);
    const onUp = () => {
      window.removeEventListener('mousemove', apply);
      window.removeEventListener('mouseup', onUp);
      showSnap(0, false);
    };
    window.addEventListener('mousemove', apply);
    window.addEventListener('mouseup', onUp);
  });
  // Clic en el fondo de las pistas: deselecciona y lleva el cabezal.
  lanes.addEventListener('mousedown', (e) => {
    if (e.button !== 0 || e.target.closest('.clip:not(.video)')) return;
    pause();
    state.selectedId = null;
    state.videoSel = null;
    seek(timeOfClientX(e.clientX), { free: e.altKey });
    renderAll();
  });
  lanes.addEventListener('dragover', (e) => e.preventDefault());
  lanes.addEventListener('drop', (e) => {
    e.preventDefault();
    const asset = state.assets.get(e.dataTransfer.getData('application/x-klipex-asset'));
    if (asset) insertAsset(asset, Math.max(0, timeOfClientX(e.clientX)));
  });

  // ---------------------------------------------------------------- inspector
  const lyIn = $('ly-in');
  const lyOut = $('ly-out');
  const lyLen = $('ly-len');
  const waIn = $('wa-in');
  const waOut = $('wa-out');
  function editLayerTimes(fn) {
    const l = selected();
    if (!l) return;
    pushHistory();
    fn(l);
    const r = T.clampRange(l.start, l.end, limit(), minLen());
    l.start = r.start;
    l.end = r.end;
    renderAll();
  }
  bindTimecodeInput(lyIn, (v) => editLayerTimes((l) => {
    const len = l.end - l.start;
    if (l.type === 'audio') l.offset = T.ms(Math.max(0, (l.offset || 0) + (v - l.start)));
    l.start = T.ms(Math.min(v, l.end - minLen()));
    if (l.start >= l.end) l.end = l.start + len;
  }));
  bindTimecodeInput(lyOut, (v) => editLayerTimes((l) => { l.end = T.ms(Math.max(v, l.start + minLen())); }));
  bindTimecodeInput(lyLen, (v) => editLayerTimes((l) => { l.end = T.ms(l.start + Math.max(minLen(), v)); }));
  $('ly-in-set').addEventListener('click', () => editLayerTimes((l) => { l.start = T.ms(Math.min(now(), l.end - minLen())); }));
  $('ly-out-set').addEventListener('click', () => editLayerTimes((l) => { l.end = T.ms(Math.max(now(), l.start + minLen())); }));
  bindTimecodeInput(waIn, (v) => { pushHistory(); state.workIn = T.ms(T.clamp(v, 0, state.workOut - minLen())); renderAll(); });
  bindTimecodeInput(waOut, (v) => { pushHistory(); state.workOut = T.ms(T.clamp(v, state.workIn + minLen(), state.duration)); renderAll(); });
  $('wa-in-set').addEventListener('click', () => setWorkPoint('in'));
  $('wa-out-set').addEventListener('click', () => setWorkPoint('out'));
  $('wa-reset').addEventListener('click', () => { pushHistory(); state.workIn = 0; state.workOut = state.duration; renderAll(); });
  function setWorkPoint(which) {
    pushHistory();
    if (which === 'in') state.workIn = T.ms(T.clamp(now(), 0, state.workOut - minLen()));
    else state.workOut = T.ms(T.clamp(now(), state.workIn + minLen(), state.duration));
    renderAll();
  }

  $('ly-color').addEventListener('input', (e) => {
    const l = selected();
    if (!l) return;
    l.color = e.target.value;
    renderTimeline();
  });
  $('ly-color').addEventListener('change', () => pushHistory());
  $('ly-text').addEventListener('focus', () => pushHistory());
  $('ly-text').addEventListener('input', (e) => {
    const l = selected();
    if (!l) return;
    l.text = e.target.value;
    redraw();
    const head = headsList.querySelector('.tl-head.selected .label');
    if (head) head.textContent = layerLabel(l);
  });
  $('ly-text').addEventListener('keydown', (e) => e.stopPropagation());
  $('ly-size').addEventListener('input', (e) => {
    const l = selected();
    if (!l) return;
    l.size = Number(e.target.value);
    redraw();
  });
  $('ly-size').addEventListener('pointerdown', () => pushHistory());
  $('ly-volume').addEventListener('input', (e) => {
    const l = selected();
    if (!l) return;
    l.volume = Number(e.target.value);
  });
  $('ly-volume').addEventListener('pointerdown', () => pushHistory());
  $('ly-del').addEventListener('click', deleteSelected);
  $('ly-dup').addEventListener('click', duplicateSelected);

  function renderInspector() {
    const l = selected();
    $('inspector-empty').hidden = Boolean(l);
    $('inspector-layer').hidden = !l;
    if (!l) {
      if (document.activeElement !== waIn) waIn.value = fmt(state.workIn);
      if (document.activeElement !== waOut) waOut.value = fmt(state.workOut);
      $('wa-len').value = fmt(state.workOut - state.workIn);
      return;
    }
    const title = $('insp-title');
    title.replaceChildren();
    const chip = document.createElement('span');
    chip.className = 'chip';
    chip.style.background = l.type === 'audio' ? '#2f8f62' : clipColor(l);
    title.append(chip, document.createTextNode(layerLabel(l)));
    if (document.activeElement !== lyIn) lyIn.value = fmt(l.start);
    if (document.activeElement !== lyOut) lyOut.value = fmt(l.end);
    if (document.activeElement !== lyLen) lyLen.value = fmt(l.end - l.start);
    [lyIn, lyOut, lyLen].forEach((i) => i.classList.remove('invalid'));
    const hasColor = !['image', 'audio', 'blur'].includes(l.type);
    $('ly-color-field').hidden = !hasColor;
    if (hasColor) $('ly-color').value = l.color;
    $('ly-text-field').hidden = l.type !== 'text';
    if (l.type === 'text' && document.activeElement !== $('ly-text')) $('ly-text').value = l.text || '';
    $('ly-size-field').hidden = !['arrow', 'line', 'rect', 'frame', 'text', 'step'].includes(l.type);
    $('ly-size').value = String(l.size || 4);
    $('ly-volume-field').hidden = l.type !== 'audio';
    $('ly-volume').value = String(l.volume ?? 1);
  }

  /** Quita el clip de video seleccionado (queda un hueco negro), o lo restaura. */
  function toggleVideoSegment() {
    const c = state.vclips.find((x) => x.id === state.videoSel);
    if (!c) {
      setStatus(t('videoEditor.segment_hint'));
      return;
    }
    pushHistory();
    c.cut = !c.cut;
    renderAll();
    showVideoAt(now(), false);
  }
  /** Corta en el cabezal el clip de video que está debajo. */
  function splitVideo() {
    const at = quantize(now());
    const c = vclipAt(at);
    if (!c || at <= c.start + minLen() / 2 || at >= vEnd(c) - minLen() / 2) {
      setStatus(t('videoEditor.split_hint'));
      return;
    }
    pushHistory();
    const cutSrc = T.ms(mediaAt(c, at));
    const second = { id: uid(), src0: cutSrc, src1: c.src1, start: at };
    c.src1 = cutSrc;
    state.vclips.splice(state.vclips.indexOf(c) + 1, 0, second);
    state.videoSel = second.id;
    renderAll();
  }
  /**
   * Pasa el audio del video a pistas aparte (una por clip, en su mismo sitio) que se pueden
   * cortar, mover y silenciar con independencia del video.
   */
  function detachAudio() {
    if (!state.ready) return;
    if (!state.videoAudio) {
      setStatus(t('videoEditor.audio_already_detached'));
      return;
    }
    pushHistory();
    const asset = { id: uid(), kind: 'audio', name: t('videoEditor.video_audio_name'), url: video.src, duration: state.srcDuration, peaks: null };
    state.assets.set(asset.id, asset);
    const made = state.vclips.filter((c) => !c.cut).map((c) => ({
      id: uid(), type: 'audio', assetId: asset.id, name: asset.name, start: c.start, offset: c.src0, volume: 1, end: vEnd(c), color: '#2f8f62'
    }));
    state.layers.push(...made);
    state.videoAudio = false;
    updateMuteButton();
    state.selectedId = made.length ? made[0].id : null;
    state.videoSel = null;
    renderAll();
    setStatus(t('videoEditor.audio_detached'));
  }
  $('btn-detach-audio').addEventListener('click', detachAudio);
  $('btn-cut-segment').addEventListener('click', toggleVideoSegment);

  function deleteSelected() {
    const l = selected();
    if (!l) { if (state.videoSel !== null) toggleVideoSegment(); return; }
    pushHistory();
    state.layers = state.layers.filter((x) => x.id !== l.id);
    state.selectedId = null;
    renderAll();
  }
  function duplicateSelected() {
    const l = selected();
    if (!l) return;
    const len = l.end - l.start;
    const copy = JSON.parse(JSON.stringify(l));
    copy.id = uid();
    copy.start = T.ms(Math.min(l.end, limit() - len));
    copy.end = T.ms(copy.start + len);
    if (copy.type === 'step') {
      const used = new Set(state.layers.filter((x) => x.type === 'step').map((x) => x.stepNum));
      let n = 1;
      while (used.has(n)) n += 1;
      copy.stepNum = n;
    }
    addLayer(copy);
  }
  function splitSelected() {
    const l = selected();
    if (!l) { splitVideo(); return; }
    const at = quantize(now());
    if (at <= l.start + minLen() / 2 || at >= l.end - minLen() / 2) {
      setStatus(t('videoEditor.split_hint'));
      return;
    }
    pushHistory();
    const second = JSON.parse(JSON.stringify(l));
    second.id = uid();
    second.start = at;
    if (second.type === 'audio') second.offset = T.ms((l.offset || 0) + (at - l.start));
    l.end = at;
    state.layers.splice(state.layers.indexOf(l) + 1, 0, second);
    state.selectedId = second.id;
    renderAll();
  }
  $('btn-split').addEventListener('click', splitSelected);

  // ---------------------------------------------------------------- teclado
  window.addEventListener('keydown', (e) => {
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();
    if (mod && key === 'z' && !e.shiftKey) { e.preventDefault(); undo(); return; }
    if (mod && (key === 'y' || (key === 'z' && e.shiftKey))) { e.preventDefault(); redo(); return; }
    if (mod && key === 'd') { e.preventDefault(); duplicateSelected(); return; }
    if (mod) return;
    if (e.code === 'Space') { e.preventDefault(); togglePlay(); return; }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const dir = e.key === 'ArrowLeft' ? -1 : 1;
      if (e.shiftKey) { pause(); seek(now() + dir); } else stepFrames(dir);
      return;
    }
    if (e.key === 'Home') { e.preventDefault(); pause(); seek(0); return; }
    if (e.key === 'End') { e.preventDefault(); pause(); seek(state.duration); return; }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteSelected(); return; }
    if (e.key === 'Escape') { draft = null; state.selectedId = null; state.videoSel = null; renderAll(); return; }
    if (e.key === '+' || e.key === '=') { setZoom(state.pps * 1.5); return; }
    if (e.key === '-') { setZoom(state.pps / 1.5); return; }
    const toolKey = Object.keys(toolShortcuts).find((tool) => String(toolShortcuts[tool] || '').toLowerCase() === key);
    if (toolKey) {
      const tool = TOOL_ALIAS[toolKey] || toolKey;
      if (document.querySelector(`.tool[data-tool="${tool}"]`)) { e.preventDefault(); setTool(tool); return; }
    }
    if (key === 'i' || key === 'o') {
      e.preventDefault();
      const l = selected();
      if (l) {
        if (key === 'i') editLayerTimes((x) => { x.start = T.ms(Math.min(now(), x.end - minLen())); });
        else editLayerTimes((x) => { x.end = T.ms(Math.max(now(), x.start + minLen())); });
      } else setWorkPoint(key === 'i' ? 'in' : 'out');
      return;
    }
    const action = Object.keys(TIMELINE_ACTIONS).find((a) => String(toolShortcuts[a] || '').toLowerCase() === key);
    if (action) { e.preventDefault(); $(TIMELINE_ACTIONS[action]).click(); }
  });

  // ---------------------------------------------------------------- redimensionar la línea de tiempo
  $('tl-resizer').addEventListener('mousedown', (e) => {
    e.preventDefault();
    const startY = e.clientY;
    const startH = $('timeline').getBoundingClientRect().height;
    const onMove = (mv) => {
      const h = T.clamp(startH + (startY - mv.clientY), 150, window.innerHeight - 280);
      document.body.style.setProperty('--tl-h', `${h}px`);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      layoutStage();
      drawRuler();
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  });

  // ---------------------------------------------------------------- exportación
  const exportBtn = $('btn-export');
  const exportMenu = $('export-menu');
  const statusEl = $('export-status');
  let statusTimer = 0;
  function setStatus(text) {
    statusEl.textContent = text;
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => { statusEl.textContent = ''; }, 6000);
  }
  exportBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    exportMenu.hidden = !exportMenu.hidden;
  });
  window.addEventListener('click', () => { exportMenu.hidden = true; });

  function pickMime(wanted, withAudio) {
    const options = wanted.startsWith('video/mp4')
      ? [withAudio ? 'video/mp4;codecs=avc1,mp4a.40.2' : 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=h264', 'video/webm']
      : [withAudio ? `${wanted},opus` : wanted, wanted, 'video/webm'];
    return options.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';
  }

  let exportJob = null;
  $('export-cancel').addEventListener('click', () => { if (exportJob) exportJob.cancel(); });

  document.querySelectorAll('.export-opt').forEach((opt) => {
    opt.addEventListener('click', () => {
      exportMenu.hidden = true;
      if (state.ready && !exportJob) runExport(opt.dataset.mime).catch((err) => {
        console.error(err);
        finishExport();
        setStatus(t('videoEditor.export_failed'));
      });
    });
  });

  function finishExport() {
    exportJob = null;
    exportBtn.disabled = false;
    $('export-progress-modal').hidden = true;
  }

  async function runExport(wanted) {
    pause();
    exportBtn.disabled = true;
    $('export-progress-modal').hidden = false;
    $('export-bar-fill').style.width = '0%';
    $('export-pct').textContent = '0%';

    const from = state.workIn;
    const to = state.workOut;
    const canvas = document.createElement('canvas');
    canvas.width = overlay.width;
    canvas.height = overlay.height;
    const ectx = canvas.getContext('2d');

    const src = document.createElement('video');
    src.crossOrigin = 'anonymous';
    src.playsInline = true;
    src.src = video.src;
    await new Promise((r, j) => { src.onloadedmetadata = r; src.onerror = () => j(new Error('load')); });

    // Mezcla de audio: video (si está activo) + pistas de audio visibles.
    const audioLayers = state.layers.filter((l) => l.type === 'audio' && !state.hidden.has(l.id) && l.end > from && l.start < to);
    const withAudio = state.videoAudio || audioLayers.length > 0;
    let actx = null;
    const exportPool = new Map();
    const tracks = [...canvas.captureStream(state.fps).getVideoTracks()];
    if (withAudio) {
      actx = new AudioContext();
      const dest = actx.createMediaStreamDestination();
      if (state.videoAudio) actx.createMediaElementSource(src).connect(dest);
      else src.muted = true;
      audioLayers.forEach((l) => {
        const el = audioFor(l, exportPool);
        if (el) actx.createMediaElementSource(el).connect(dest);
      });
      tracks.push(...dest.stream.getAudioTracks());
    } else {
      src.muted = true;
    }

    const mimeType = pickMime(wanted, withAudio);
    const bitrates = { low: 1500000, medium: 4000000, high: 8000000 };
    const recorder = new MediaRecorder(new MediaStream(tracks), {
      mimeType,
      videoBitsPerSecond: bitrates[$('export-quality').value] || 4000000,
      audioBitsPerSecond: 160000
    });
    const chunks = [];
    recorder.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };

    let cancelled = false;
    let done = false;
    const stopped = new Promise((r) => { recorder.onstop = r; });
    exportJob = { cancel: () => { cancelled = true; stop(); } };
    function stop() {
      if (done) return;
      done = true;
      src.pause();
      syncAudio(0, false, exportPool);
      if (recorder.state !== 'inactive') recorder.stop();
    }

    // Reloj propio de la línea de tiempo: avanza en tiempo real salvo mientras el video
    // busca otro punto (entonces la grabación se pausa). Los huecos sin clip salen en negro.
    let time = from;
    let last = performance.now();
    let seeking = false;
    let currentClip = null;
    const drawAt = (at, withVideo) => {
      ectx.fillStyle = '#000';
      ectx.fillRect(0, 0, canvas.width, canvas.height);
      if (withVideo) ectx.drawImage(src, 0, 0, canvas.width, canvas.height);
      state.layers.forEach((l) => { if (layerVisibleAt(l, at)) drawLayer(ectx, l); });
      const pct = Math.round(T.clamp((at - from) / Math.max(0.001, to - from), 0, 1) * 100);
      $('export-bar-fill').style.width = `${pct}%`;
      $('export-pct').textContent = `${pct}%`;
    };
    const seekSrc = (at) => {
      seeking = true;
      if (recorder.state === 'recording') recorder.pause();
      src.pause();
      syncAudio(0, false, exportPool);
      src.addEventListener('seeked', () => {
        if (done) return;
        src.play().catch(() => {}).finally(() => {
          seeking = false;
          last = performance.now();
          if (!done && recorder.state === 'paused') recorder.resume();
        });
      }, { once: true });
      src.currentTime = Math.min(state.srcDuration, at + 0.0005);
    };
    drawAt(from, false);
    recorder.start(250);

    const tick = () => {
      if (done) return;
      const p = performance.now();
      if (!seeking) time += (p - last) / 1000;
      last = p;
      if (time >= to - 0.5 / state.fps) {
        drawAt(Math.min(time, to), Boolean(currentClip));
        stop();
        return;
      }
      if (!seeking) {
        const c = vclipAt(time);
        if (c) {
          const want = mediaAt(c, time);
          if (c !== currentClip || src.paused || Math.abs(src.currentTime - want) > 0.3) {
            currentClip = c;
            seekSrc(want);
          }
        } else {
          currentClip = null;
          if (!src.paused) src.pause();
        }
        if (!seeking) {
          syncAudio(time, true, exportPool);
          drawAt(time, Boolean(currentClip));
        }
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);

    await stopped;
    if (actx) actx.close();
    exportPool.forEach((el) => { el.pause(); el.removeAttribute('src'); });
    src.removeAttribute('src');
    if (cancelled) {
      finishExport();
      setStatus(t('videoEditor.export_cancelled'));
      return;
    }
    const blob = new Blob(chunks, { type: mimeType });
    $('export-progress-modal').hidden = true;
    const res = await api.exportVideo(await blob.arrayBuffer(), mimeType.startsWith('video/mp4') ? 'mp4' : 'webm');
    finishExport();
    if (res && res.ok) setStatus(t('videoEditor.export_done'));
    else if (!(res && res.canceled)) setStatus(t('videoEditor.export_failed'));
  }

  // ---------------------------------------------------------------- render general e idioma
  function renderAll() {
    if (state.ready) updateDuration();
    renderTimeline();
    renderInspector();
    renderMediaBin();
    $('tc-duration').textContent = fmt(state.duration);
    redraw();
  }
  I18n.onChange(() => { updateToolTitles(); renderAll(); });
  if (api.getSettings) {
    api.getSettings().then((s) => {
      if (s && s.toolShortcuts) toolShortcuts = { ...toolShortcuts, ...s.toolShortcuts };
      if (s && [15, 24, 25, 30, 60].includes(Number(s.fps))) {
        state.fps = Number(s.fps);
        const sel = $('fps-select');
        if (![...sel.options].some((o) => Number(o.value) === state.fps)) sel.add(new Option(`${state.fps} fps`, String(state.fps)), 0);
        sel.value = String(state.fps);
      }
      updateToolTitles();
      renderAll();
    });
  }
  if (api.onSettingsUpdated) {
    api.onSettingsUpdated((s) => {
      if (s && s.toolShortcuts) toolShortcuts = { ...toolShortcuts, ...s.toolShortcuts };
      updateToolTitles();
    });
  }
  setTool('select');
  updateHistoryButtons();
  updateToolTitles();
  // i18n traduce los títulos al cargar el DOM y borraría el atajo: se vuelve a poner después.
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', updateToolTitles);
})();
