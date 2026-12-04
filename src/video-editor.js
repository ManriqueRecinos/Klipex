(function () {
  const params = new URLSearchParams(window.location.search);
  const cachePath = params.get('file') || '';

  const video = document.getElementById('video');
  const overlay = document.getElementById('overlay');
  const ctx = overlay.getContext('2d');
  const scrubber = document.getElementById('scrubber');
  const timeReadout = document.getElementById('time-readout');
  const btnPlay = document.getElementById('btn-play');
  const tracksEl = document.getElementById('tracks');
  const colorInput = document.getElementById('layer-color');
  const exportBtn = document.getElementById('btn-export');
  const exportStatus = document.getElementById('export-status');
  const rulerEl = document.getElementById('ruler');
  const btnMuteVideo = document.getElementById('btn-mute-video');
  const audioFileInput = document.getElementById('audio-file');
  const imageFileInput = document.getElementById('image-file');
  const mediaListEl = document.getElementById('media-list');
  const exportQuality = document.getElementById('export-quality');
  let extraAudioEl = null;
  let mediaAssets = [];

  function renderMediaBin() {
    if (!mediaListEl) return;
    mediaListEl.innerHTML = '';
    mediaAssets.forEach((m) => {
      const item = document.createElement('div');
      item.className = 'media-item';
      item.draggable = true;
      item.innerHTML = `<span title="${m.name}">${m.kind === 'audio' ? '🎵' : '🖼️'} ${m.name}</span><button class="tool-btn" style="padding:1px 5px;font-size:10px;">✕</button>`;
      item.addEventListener('dragstart', (ev) => {
        ev.dataTransfer.setData('text/plain', m.id);
      });
      item.querySelector('button').addEventListener('click', () => {
        mediaAssets = mediaAssets.filter((x) => x.id !== m.id);
        renderMediaBin();
      });
      mediaListEl.appendChild(item);
    });
  }

  btnMuteVideo.addEventListener('click', () => {
    video.muted = !video.muted;
    btnMuteVideo.textContent = video.muted ? '🔇 Audio Video (Off)' : '🔊 Audio Video';
  });

  audioFileInput.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (extraAudioEl) extraAudioEl.pause();
    extraAudioEl = new Audio(URL.createObjectURL(file));
    mediaAssets.push({ id: `${Date.now()}`, kind: 'audio', name: file.name });
    renderMediaBin();
    exportStatus.textContent = `Audio: ${file.name}`;
  });

    if (imageFileInput) {
    imageFileInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.src = url;
      mediaAssets.push({ id: `${Date.now()}`, kind: 'image', name: file.name, url, img });
      renderMediaBin();
    });
  }

  const tlZoomInput = document.getElementById('tl-zoom');
  if (tlZoomInput) {
    tlZoomInput.addEventListener('input', () => {
      const pct = `${Number(tlZoomInput.value) * 100}%`;
      if (rulerEl) rulerEl.style.width = pct;
      if (tracksEl) tracksEl.style.width = pct;
      renderRuler(Number(tlZoomInput.value));
    });
  }

  tracksEl.addEventListener('dragover', (e) => e.preventDefault());
  tracksEl.addEventListener('drop', (e) => {
    e.preventDefault();
    const id = e.dataTransfer.getData('text/plain');
    const asset = mediaAssets.find((m) => m.id === id);
    if (!asset) return;
    pushHistory();
    const t = Number(video.currentTime.toFixed(2));
    const end = Number(Math.min(duration || 10, t + 4).toFixed(2));
    if (asset.kind === 'image') {
      layers.push({
        id: `${Date.now()}`,
        type: 'image',
        img: asset.img,
        startTime: t,
        endTime: end,
        color: '#3b82f6',
        coords: { x1: 80, y1: 80, x2: 320, y2: 260 }
      });
    } else {
      layers.push({
        id: `${Date.now()}`,
        type: 'audio',
        name: asset.name,
        startTime: t,
        endTime: end,
        color: '#22c55e',
        coords: { x: 0, y: 0 }
      });
    }
    renderTracks();
  });

  let activeTool = 'arrow';
  let layers = [];
  let undoStack = [];
  let redoStack = [];
  let duration = 0;
  let drawing = false;
  let startPt = null;
  let draftLayer = null;
  let selectedLayer = null;
  let dragMode = 'move';

  function pushHistory() {
    undoStack.push(JSON.stringify(layers));
    if (undoStack.length > 50) undoStack.shift();
    redoStack = [];
  }
  function undo() {
    if (!undoStack.length) return;
    redoStack.push(JSON.stringify(layers));
    layers = JSON.parse(undoStack.pop());
    renderTracks();
  }
  function redo() {
    if (!redoStack.length) return;
    undoStack.push(JSON.stringify(layers));
    layers = JSON.parse(redoStack.pop());
    renderTracks();
  }
  document.getElementById('btn-undo').addEventListener('click', undo);
  document.getElementById('btn-redo').addEventListener('click', redo);

  video.src = `file://${cachePath.replace(/\\/g, '/')}`;

  video.addEventListener('loadedmetadata', () => {
    if (video.duration === Infinity) {
      video.currentTime = 1e101;
      video.ontimeupdate = () => {
        video.ontimeupdate = null;
        video.currentTime = 0;
        initDimensions();
      };
    } else {
      initDimensions();
    }
  });

  function initDimensions() {
    duration = Number.isFinite(video.duration) ? video.duration : 10;
    overlay.width = video.videoWidth || 1280;
    overlay.height = video.videoHeight || 720;
    scrubber.max = String(duration);
    renderRuler();
    updateReadout();
    renderLoop();
  }

  function renderRuler(zoom = 1) {
    if (!rulerEl) return;
    rulerEl.innerHTML = '';
    const steps = Math.max(6, Math.round(6 * zoom));
    for (let i = 0; i <= steps; i++) {
      const span = document.createElement('span');
      const pct = (i / steps) * 100;
      const tVal = (duration / steps) * i;
      span.style.cssText = `position:absolute;left:${pct}%;border-left:1px solid #64748b;padding-left:3px;height:16px;display:inline-flex;align-items:center;${i === steps ? 'transform:translateX(-100%);' : ''}`;
      if (zoom < 2.5) {
        const s = Math.floor(tVal);
        span.textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
      } else {
        span.textContent = fmt(tVal);
      }
      rulerEl.appendChild(span);
    }
    rulerEl.onclick = (e) => {
      const r = rulerEl.getBoundingClientRect();
      video.currentTime = Math.max(0, Math.min(duration, ((e.clientX - r.left) / r.width) * duration));
      updateReadout();
    };
  }

  function fmt(sec) {
    const total = Math.max(0, sec);
    const m = Math.floor(total / 60);
    const s = Math.floor(total % 60);
    const cs = Math.floor((total % 1) * 100);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
  }

  function updateReadout() {
    timeReadout.textContent = `${fmt(video.currentTime)} / ${fmt(duration)}`;
    scrubber.value = String(video.currentTime);
  }

  document.querySelectorAll('.tool-btn[data-tool]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tool-btn[data-tool]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      activeTool = btn.dataset.tool;
    });
  });

  btnPlay.addEventListener('click', () => {
    if (video.paused) {
      video.play();
      btnPlay.textContent = '⏸ Pausar';
    } else {
      video.pause();
      btnPlay.textContent = '▶ Reproducir';
    }
  });

  scrubber.addEventListener('input', () => {
    video.currentTime = Number(scrubber.value);
    updateReadout();
  });

  function toCanvasCoords(e) {
    const rect = overlay.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * overlay.width,
      y: ((e.clientY - rect.top) / rect.height) * overlay.height
    };
  }

  overlay.addEventListener('mousedown', (e) => {
    const pt = toCanvasCoords(e);
    if (activeTool === 'select') {
      const t = video.currentTime;
      if (selectedLayer && selectedLayer.coords.x2 !== undefined) {
        const c = selectedLayer.coords;
        if (Math.hypot(pt.x - c.x2, pt.y - c.y2) < 18) {
          drawing = true;
          dragMode = 'resize';
          startPt = pt;
          draftLayer = selectedLayer;
          pushHistory();
          return;
        }
      }
      const hit = [...layers].reverse().find((l) => {
        if (t < l.startTime || t > l.endTime) return false;
        const c = l.coords;
        if (c.x !== undefined) return Math.hypot(pt.x - c.x, pt.y - c.y) < 30;
        const minX = Math.min(c.x1, c.x2) - 10, maxX = Math.max(c.x1, c.x2) + 10;
        const minY = Math.min(c.y1, c.y2) - 10, maxY = Math.max(c.y1, c.y2) + 10;
        return pt.x >= minX && pt.x <= maxX && pt.y >= minY && pt.y <= maxY;
      });
      selectedLayer = hit || null;
      if (hit) {
        drawing = true;
        dragMode = 'move';
        startPt = pt;
        draftLayer = hit;
        pushHistory();
      }
      return;
    }
    if (activeTool === 'step') {
      pushHistory();
      const used = new Set(layers.filter((l) => l.type === 'step').map((l) => l.stepNum));
      let n = 1;
      while (used.has(n)) n += 1;
      const t = video.currentTime;
      layers.push({
        id: `${Date.now()}`,
        type: 'step',
        stepNum: n,
        startTime: Number(t.toFixed(1)),
        endTime: Number(Math.min(duration, t + 3).toFixed(1)),
        color: colorInput.value,
        coords: { x: pt.x, y: pt.y }
      });
      renderTracks();
      return;
    }
    if (activeTool === 'text') {
      const txt = window.prompt('Texto de la anotación:', 'Texto');
      if (!txt) return;
      pushHistory();
      const t = video.currentTime;
      layers.push({
        id: `${Date.now()}`,
        type: 'text',
        startTime: Number(t.toFixed(1)),
        endTime: Number(Math.min(duration, t + 3).toFixed(1)),
        color: colorInput.value,
        coords: { x: pt.x, y: pt.y },
        text: txt
      });
      renderTracks();
      return;
    }
    drawing = true;
    startPt = pt;
    draftLayer = {
      id: `${Date.now()}`,
      type: activeTool,
      startTime: Number(video.currentTime.toFixed(1)),
      endTime: Number(Math.min(duration, video.currentTime + 3).toFixed(1)),
      color: colorInput.value,
      coords: { x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y }
    };
  });

  window.addEventListener('mousemove', (e) => {
    if (!drawing || !draftLayer) return;
    const pt = toCanvasCoords(e);
    if (activeTool === 'select' && startPt) {
      const c = draftLayer.coords;
      if (dragMode === 'resize' && c.x2 !== undefined) {
        c.x2 = Math.max(c.x1 + 20, pt.x);
        c.y2 = Math.max(c.y1 + 20, pt.y);
        return;
      }
      const dx = pt.x - startPt.x;
      const dy = pt.y - startPt.y;
      startPt = pt;
      if (c.x !== undefined) { c.x += dx; c.y += dy; }
      else { c.x1 += dx; c.y1 += dy; c.x2 += dx; c.y2 += dy; }
      return;
    }
    draftLayer.coords.x2 = pt.x;
    draftLayer.coords.y2 = pt.y;
  });

  window.addEventListener('mouseup', () => {
    if (!drawing || !draftLayer) return;
    drawing = false;
    if (activeTool === 'select') {
      draftLayer = null;
      return;
    }
    const dx = Math.abs(draftLayer.coords.x2 - draftLayer.coords.x1);
    const dy = Math.abs(draftLayer.coords.y2 - draftLayer.coords.y1);
    if (dx > 8 || dy > 8) {
      pushHistory();
      layers.push(draftLayer);
      renderTracks();
    }
    draftLayer = null;
  });

  function drawLayer(targetCtx, layer) {
    targetCtx.save();
    targetCtx.strokeStyle = layer.color;
    targetCtx.fillStyle = layer.color;
    targetCtx.lineWidth = 4;
    const c = layer.coords;

    if (layer.type === 'line') {
      targetCtx.beginPath();
      targetCtx.moveTo(c.x1, c.y1);
      targetCtx.lineTo(c.x2, c.y2);
      targetCtx.stroke();
    } else if (layer.type === 'rect') {
      targetCtx.strokeRect(c.x1, c.y1, c.x2 - c.x1, c.y2 - c.y1);
    } else if (layer.type === 'image' && layer.img) {
      targetCtx.drawImage(layer.img, c.x1, c.y1, c.x2 - c.x1, c.y2 - c.y1);
    } else if (layer.type === 'audio') {
      // Pista de audio en timeline
    } else if (layer.type === 'frame') {
      const rx = Math.min(c.x1, c.x2);
      const ry = Math.min(c.y1, c.y2);
      const rw = Math.abs(c.x2 - c.x1);
      const rh = Math.abs(c.y2 - c.y1);
      targetCtx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      targetCtx.fillRect(0, 0, targetCtx.canvas.width, ry);
      targetCtx.fillRect(0, ry + rh, targetCtx.canvas.width, targetCtx.canvas.height - (ry + rh));
      targetCtx.fillRect(0, ry, rx, rh);
      targetCtx.fillRect(rx + rw, ry, targetCtx.canvas.width - (rx + rw), rh);
      targetCtx.lineWidth = 4;
      targetCtx.strokeRect(rx, ry, rw, rh);
    } else if (layer.type === 'blur') {
      targetCtx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      targetCtx.fillRect(c.x1, c.y1, c.x2 - c.x1, c.y2 - c.y1);
    } else if (layer.type === 'text') {
      targetCtx.font = 'bold 28px system-ui, sans-serif';
      targetCtx.fillText(layer.text || '', c.x, c.y);
    } else if (layer.type === 'step') {
      targetCtx.beginPath();
      targetCtx.arc(c.x, c.y, 18, 0, Math.PI * 2);
      targetCtx.fill();
      targetCtx.fillStyle = '#ffffff';
      targetCtx.font = 'bold 18px system-ui, sans-serif';
      targetCtx.textAlign = 'center';
      targetCtx.textBaseline = 'middle';
      targetCtx.fillText(String(layer.stepNum || 1), c.x, c.y);
    } else if (layer.type === 'arrow') {
      const head = 16;
      const angle = Math.atan2(c.y2 - c.y1, c.x2 - c.x1);
      targetCtx.beginPath();
      targetCtx.moveTo(c.x1, c.y1);
      targetCtx.lineTo(c.x2, c.y2);
      targetCtx.stroke();
      targetCtx.beginPath();
      targetCtx.moveTo(c.x2, c.y2);
      targetCtx.lineTo(c.x2 - head * Math.cos(angle - Math.PI / 6), c.y2 - head * Math.sin(angle - Math.PI / 6));
      targetCtx.lineTo(c.x2 - head * Math.cos(angle + Math.PI / 6), c.y2 - head * Math.sin(angle + Math.PI / 6));
      targetCtx.closePath();
      targetCtx.fill();
    }
    targetCtx.restore();
  }

  function renderLoop() {
    ctx.clearRect(0, 0, overlay.width, overlay.height);
    const t = video.currentTime;
    layers.forEach((l) => {
      if (t >= l.startTime && t <= l.endTime) {
        drawLayer(ctx, l);
        if (activeTool === 'select' && selectedLayer && selectedLayer.id === l.id && l.coords.x2 !== undefined) {
          ctx.save();
          ctx.strokeStyle = '#3b82f6';
          ctx.setLineDash([4, 4]);
          ctx.lineWidth = 2;
          ctx.strokeRect(l.coords.x1, l.coords.y1, l.coords.x2 - l.coords.x1, l.coords.y2 - l.coords.y1);
          ctx.fillStyle = '#3b82f6';
          ctx.fillRect(l.coords.x2 - 6, l.coords.y2 - 6, 12, 12);
          ctx.restore();
        }
      }
    });
    if (draftLayer) drawLayer(ctx, draftLayer);
    if (!video.paused) updateReadout();
    requestAnimationFrame(renderLoop);
  }

  function renderTracks() {
    tracksEl.innerHTML = '';
    layers.forEach((l, idx) => {
      const row = document.createElement('div');
      row.className = 'track-row';
      const leftPct = duration ? (l.startTime / duration) * 100 : 0;
      const widthPct = duration ? Math.max(2, ((l.endTime - l.startTime) / duration) * 100) : 10;
      row.innerHTML = `
        <span style="width:70px;font-weight:600;">#${idx + 1} ${l.type}</span>
        <button class="tool-btn set-st-btn" title="Fijar inicio al segundo actual">[</button>
        <input type="number" step="0.1" min="0" max="${duration}" value="${l.startTime}" class="st-in" />
        <span>→</span>
        <input type="number" step="0.1" min="0" max="${duration}" value="${l.endTime}" class="en-in" />
        <button class="tool-btn set-en-btn" title="Fijar fin al segundo actual">]</button>
        <div class="track-bar-wrap"><div class="track-bar" style="left:${leftPct}%;width:${widthPct}%;background:${l.color};cursor:grab;display:flex;justify-content:space-between;align-items:center;"><span class="handle-l" style="width:6px;height:100%;cursor:ew-resize;background:rgba(255,255,255,0.45);"></span><span style="font-size:9px;color:#fff;font-weight:700;pointer-events:none;white-space:nowrap;overflow:hidden;">${fmt(l.startTime)}-${fmt(l.endTime)}</span><span class="handle-r" style="width:6px;height:100%;cursor:ew-resize;background:rgba(255,255,255,0.45);"></span></div><div class="playhead" style="position:absolute;top:0;bottom:0;width:2px;background:#ef4444;left:${duration ? (video.currentTime / duration) * 100 : 0}%;pointer-events:none;"></div></div>
        <button class="tool-btn del-btn">✕</button>
      `;
      row.querySelector('.set-st-btn').addEventListener('click', () => {
        l.startTime = Number(Math.min(l.endTime - 0.1, video.currentTime).toFixed(1));
        renderTracks();
      });
      row.querySelector('.set-en-btn').addEventListener('click', () => {
        l.endTime = Number(Math.max(l.startTime + 0.1, video.currentTime).toFixed(1));
        renderTracks();
      });
      const barWrap = row.querySelector('.track-bar-wrap');
      const barEl = row.querySelector('.track-bar');
      const handleL = row.querySelector('.handle-l');
      const handleR = row.querySelector('.handle-r');

      function startBarDrag(mode, startClientX) {
        const rect = barWrap.getBoundingClientRect();
        const origStart = l.startTime;
        const origEnd = l.endTime;
        const span = origEnd - origStart;
        function onMove(mv) {
          const dt = ((mv.clientX - startClientX) / rect.width) * duration;
          if (mode === 'left') {
            l.startTime = Number(Math.max(0, Math.min(origEnd - 0.1, origStart + dt)).toFixed(1));
          } else if (mode === 'right') {
            l.endTime = Number(Math.min(duration, Math.max(origStart + 0.1, origEnd + dt)).toFixed(1));
          } else {
            const ns = Math.max(0, Math.min(duration - span, origStart + dt));
            l.startTime = Number(ns.toFixed(1));
            l.endTime = Number((ns + span).toFixed(1));
          }
          barEl.style.left = `${duration ? (l.startTime / duration) * 100 : 0}%`;
          barEl.style.width = `${duration ? Math.max(2, ((l.endTime - l.startTime) / duration) * 100) : 10}%`;
          row.querySelector('.st-in').value = l.startTime;
          row.querySelector('.en-in').value = l.endTime;
        }
        function onUp() {
          window.removeEventListener('mousemove', onMove);
          window.removeEventListener('mouseup', onUp);
        }
        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
      }

      handleL.addEventListener('mousedown', (ev) => { ev.stopPropagation(); startBarDrag('left', ev.clientX); });
      handleR.addEventListener('mousedown', (ev) => { ev.stopPropagation(); startBarDrag('right', ev.clientX); });
      barEl.addEventListener('mousedown', (ev) => { ev.stopPropagation(); startBarDrag('move', ev.clientX); });
      row.querySelector('.st-in').addEventListener('change', (e) => {
        l.startTime = Math.max(0, Number(e.target.value));
        renderTracks();
      });
      row.querySelector('.en-in').addEventListener('change', (e) => {
        l.endTime = Math.min(duration, Number(e.target.value));
        renderTracks();
      });
      row.querySelector('.del-btn').addEventListener('click', () => {
        layers = layers.filter((item) => item.id !== l.id);
        renderTracks();
      });
      tracksEl.appendChild(row);
    });
  }

  const exportMenu = document.getElementById('export-menu');
  const progressModal = document.getElementById('export-progress-modal');
  const exportBarFill = document.getElementById('export-bar-fill');
  const exportPct = document.getElementById('export-pct');

  exportBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    exportMenu.style.display = exportMenu.style.display === 'flex' ? 'none' : 'flex';
  });
  window.addEventListener('click', () => {
    if (exportMenu) exportMenu.style.display = 'none';
  });

  document.querySelectorAll('.export-opt').forEach((optBtn) => {
    optBtn.addEventListener('click', async () => {
      exportMenu.style.display = 'none';
      const chosenMime = optBtn.dataset.mime;
      exportBtn.disabled = true;
      exportStatus.textContent = 'Exportando...';
      if (progressModal) progressModal.style.display = 'flex';
      if (exportBarFill) exportBarFill.style.width = '0%';
      if (exportPct) exportPct.textContent = '0%';

      const exportCanvas = document.createElement('canvas');
      exportCanvas.width = overlay.width;
      exportCanvas.height = overlay.height;
      const ectx = exportCanvas.getContext('2d');

      const mimeType = MediaRecorder.isTypeSupported(chosenMime)
        ? chosenMime
        : (chosenMime.startsWith('video/mp4') && MediaRecorder.isTypeSupported('video/webm;codecs=h264')
          ? 'video/webm;codecs=h264'
          : 'video/webm');
    const stream = exportCanvas.captureStream(30);
    const bitrates = { low: 1500000, medium: 4000000, high: 8000000 };
    const bps = bitrates[exportQuality ? exportQuality.value : 'medium'] || 4000000;
    const chunks = [];
    const rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: bps });
    rec.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunks.push(e.data); };
    rec.onstop = async () => {
      const blob = new Blob(chunks, { type: mimeType });
      const buf = await blob.arrayBuffer();
      const saved = await window.electronAPI.saveVideoRecording(buf);
      if (progressModal) progressModal.style.display = 'none';
      if (saved && saved.cachePath) {
        const ext = chosenMime.startsWith('video/mp4') ? 'mp4' : 'webm';
        await window.electronAPI.saveVideoFinal(saved.cachePath, ext);
      }
      exportBtn.disabled = false;
      exportStatus.textContent = 'Exportado';
    };

    const hiddenVideo = document.createElement('video');
    hiddenVideo.src = video.src;
    hiddenVideo.muted = true;
    hiddenVideo.playsInline = true;
    await new Promise((r) => { hiddenVideo.onloadedmetadata = r; });
    hiddenVideo.currentTime = 0;
    await new Promise((r) => { hiddenVideo.onseeked = r; });

    rec.start(200);
    hiddenVideo.play();

    function stepExport() {
      ectx.drawImage(hiddenVideo, 0, 0, exportCanvas.width, exportCanvas.height);
      const t = hiddenVideo.currentTime;
      layers.forEach((l) => {
        if (t >= l.startTime && t <= l.endTime) drawLayer(ectx, l);
      });
      const pct = duration ? Math.min(100, Math.round((t / duration) * 100)) : 0;
      if (exportBarFill) exportBarFill.style.width = `${pct}%`;
      if (exportPct) exportPct.textContent = `${pct}%`;

      if (!hiddenVideo.ended && !hiddenVideo.paused) {
        requestAnimationFrame(stepExport);
      } else {
        if (exportBarFill) exportBarFill.style.width = '100%';
        if (exportPct) exportPct.textContent = '100%';
        rec.stop();
      }
    }
    stepExport();
    });
  });

  let toolShortcuts = { select: 'V', arrow: '1', line: 'L', rect: '2', pen: '3', highlight: 'H', text: '4', step: '5', blur: '6' };
  function updateVideoToolTitles() {
    document.querySelectorAll('.tool-btn[data-tool]').forEach((btn) => {
      const tool = btn.getAttribute('data-tool');
      const base = btn.dataset.baseTitle || btn.textContent.trim();
      btn.dataset.baseTitle = base;
      const sc = toolShortcuts[tool];
      btn.title = sc ? `${base} (${sc})` : base;
    });
  }
  if (window.electronAPI && window.electronAPI.getSettings) {
    window.electronAPI.getSettings().then((s) => {
      if (s && s.toolShortcuts) toolShortcuts = { ...toolShortcuts, ...s.toolShortcuts };
      updateVideoToolTitles();
    });
  }
  if (window.electronAPI && window.electronAPI.onSettingsUpdated) {
    window.electronAPI.onSettingsUpdated((s) => {
      if (s && s.toolShortcuts) toolShortcuts = { ...toolShortcuts, ...s.toolShortcuts };
      updateVideoToolTitles();
    });
  }
  window.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
    if (tag === 'input' || tag === 'textarea') return;
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
      e.preventDefault(); undo(); return;
    }
    if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) {
      e.preventDefault(); redo(); return;
    }
    if (!e.ctrlKey && !e.metaKey && !e.altKey) {
      const key = e.key.toLowerCase();
      const matched = Object.keys(toolShortcuts).find(
        (t) => String(toolShortcuts[t] || '').toLowerCase() === key
      );
      if (matched) {
        const btn = document.querySelector(`.tool-btn[data-tool="${matched}"]`);
        if (btn) { e.preventDefault(); btn.click(); }
      }
    }
  });
  const tlResizer = document.getElementById('tl-resizer');
  const tlPanel = document.getElementById('timeline-panel');
  if (tlResizer && tlPanel) {
    tlResizer.addEventListener('mousedown', (e) => {
      e.preventDefault();
      const startY = e.clientY;
      const startH = tlPanel.getBoundingClientRect().height;
      function onMove(mv) {
        const nextH = Math.max(120, Math.min(window.innerHeight - 200, startH + (startY - mv.clientY)));
        tlPanel.style.height = `${nextH}px`;
      }
      function onUp() {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
      }
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    });
  }
})();
