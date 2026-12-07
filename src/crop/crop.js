'use strict';

if (window.lucide) window.lucide.createIcons();

const bgCanvas = document.getElementById('bg-canvas');
const bgCtx = bgCanvas.getContext('2d');
const drawCanvas = document.getElementById('draw-canvas');
const drawCtx = drawCanvas.getContext('2d');
const overlay = document.getElementById('overlay');
const selection = document.getElementById('selection');
const sizeBadge = document.getElementById('size-badge');
const hint = document.getElementById('hint');
const toolbar = document.getElementById('floating-toolbar');
const inlineText = document.getElementById('inline-text');
const strokeSlider = document.getElementById('tb-stroke');

let sourceImg = null;
let phase = 'select'; // 'select' | 'annotate'
let isDragging = false;
let startX = 0, startY = 0;
let selBox = { x: 0, y: 0, w: 0, h: 0 };

let currentTool = 'arrow';
let currentColor = '#3499cb';
let currentWidth = 4;
let cropZoom = 1;
const CROP_ZOOM_LEVELS = [1, 1.5, 2, 3];

function getNextStepNumber(list) {
  const used = new Set(list.filter((s) => s.type === 'step').map((s) => s.number));
  let n = 1;
  while (used.has(n)) n++;
  return n;
}

let annotations = [];
const history = [[]];
const redoStack = [];

let selectedId = null;
let dragMode = null; // 'draw' | 'move' | 'handle'
let activeHandle = null;
let dragStart = { x: 0, y: 0 };
let snapshotBeforeDrag = null;
let draft = null;
let editingTextId = null;

function cloneList(list) {
  return JSON.parse(JSON.stringify(list));
}

function saveHistory() {
  history.push(cloneList(annotations));
  redoStack.length = 0;
  if (history.length > 40) history.shift();
}

function undo() {
  if (history.length > 1) {
    redoStack.push(history.pop());
    annotations = cloneList(history[history.length - 1]);
    selectedId = null;
    renderAnnotations();
  }
}

function redo() {
  if (redoStack.length > 0) {
    const next = redoStack.pop();
    history.push(cloneList(next));
    annotations = cloneList(next);
    selectedId = null;
    renderAnnotations();
  }
}

if (window.electronAPI && window.electronAPI.onCropInit) {
  window.electronAPI.onCropInit((dataUrl) => {
    const img = new Image();
    img.onload = () => {
      sourceImg = img;
      bgCanvas.width = img.width;
      bgCanvas.height = img.height;
      drawCanvas.width = img.width;
      drawCanvas.height = img.height;
      bgCtx.drawImage(img, 0, 0);
      requestAnimationFrame(() => {
        if (window.electronAPI && window.electronAPI.notifyCropReady) {
          window.electronAPI.notifyCropReady();
        }
      });
    };
    img.onerror = () => {
      if (window.electronAPI && window.electronAPI.cancelCrop) {
        window.electronAPI.cancelCrop();
      } else {
        window.close();
      }
    };
    img.src = dataUrl;
  });
}

function toCanvas(cx, cy) {
  const rect = bgCanvas.getBoundingClientRect();
  return {
    x: ((cx - rect.left) / rect.width) * bgCanvas.width,
    y: ((cy - rect.top) / rect.height) * bgCanvas.height
  };
}

function applyCropZoom(nextZoom) {
  cropZoom = nextZoom;
  const lbl = document.getElementById('zoom-label');
  const btn = document.getElementById('btn-zoom');
  if (lbl) lbl.textContent = `${cropZoom}x`;
  if (btn) btn.classList.toggle('active', cropZoom > 1);
  if (cropZoom <= 1) {
    bgCanvas.style.transform = '';
    drawCanvas.style.transform = '';
    bgCanvas.style.transformOrigin = '';
    drawCanvas.style.transformOrigin = '';
  } else {
    const ox = selBox.x + selBox.w / 2;
    const oy = selBox.y + selBox.h / 2;
    const origin = `${ox}px ${oy}px`;
    const tf = `scale(${cropZoom})`;
    bgCanvas.style.transformOrigin = origin;
    drawCanvas.style.transformOrigin = origin;
    bgCanvas.style.transform = tf;
    drawCanvas.style.transform = tf;
  }
}

function getCropBoundsCanvas() {
  const scaleX = bgCanvas.width / window.innerWidth;
  const scaleY = bgCanvas.height / window.innerHeight;
  return {
    x: selBox.x * scaleX,
    y: selBox.y * scaleY,
    w: selBox.w * scaleX,
    h: selBox.h * scaleY
  };
}

function getBounds(s) {
  if (s.type === 'arrow' || s.type === 'line' || s.type === 'rect' || s.type === 'blur') {
    const minX = Math.min(s.x1, s.x2);
    const minY = Math.min(s.y1, s.y2);
    return { x: minX, y: minY, w: Math.abs(s.x2 - s.x1), h: Math.abs(s.y2 - s.y1) };
  }
  if (s.type === 'step') {
    const r = s.radius || 18;
    return { x: s.x - r, y: s.y - r, w: r * 2, h: r * 2 };
  }
  if (s.type === 'pen' && s.points.length) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of s.points) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    return { x: minX, y: minY, w: Math.max(10, maxX - minX), h: Math.max(10, maxY - minY) };
  }
  if (s.type === 'text') {
    drawCtx.save();
    const fs = s.fontSize || 22;
    drawCtx.font = `600 ${fs}px sans-serif`;
    const { w, h } = KlipexText.measure(drawCtx, s.text, fs);
    drawCtx.restore();
    return { x: s.x, y: s.y - fs, w: Math.max(20, w), h };
  }
  return { x: 0, y: 0, w: 0, h: 0 };
}

function getHandles(s) {
  if (s.type === 'arrow' || s.type === 'line') {
    return [
      { id: 'start', x: s.x1, y: s.y1 },
      { id: 'end', x: s.x2, y: s.y2 }
    ];
  }
  const b = getBounds(s);
  return [
    { id: 'nw', x: b.x, y: b.y },
    { id: 'ne', x: b.x + b.w, y: b.y },
    { id: 'sw', x: b.x, y: b.y + b.h },
    { id: 'se', x: b.x + b.w, y: b.y + b.h }
  ];
}

function hitTestHandle(s, x, y) {
  for (const h of getHandles(s)) {
    if (Math.hypot(x - h.x, y - h.y) <= 10) return h.id;
  }
  return null;
}

function hitTestShape(s, x, y) {
  const pad = 10;
  const b = getBounds(s);
  return x >= b.x - pad && x <= b.x + b.w + pad && y >= b.y - pad && y <= b.y + b.h + pad;
}

function renderAnnotations(includeSelection = true) {
  drawCtx.clearRect(0, 0, drawCanvas.width, drawCanvas.height);
  const cb = getCropBoundsCanvas();
  drawCtx.save();
  drawCtx.beginPath();
  drawCtx.rect(cb.x, cb.y, cb.w, cb.h);
  drawCtx.clip();

  const all = draft ? [...annotations, draft] : annotations;
  for (const s of all) {
    drawCtx.save();
    drawCtx.strokeStyle = s.color;
    drawCtx.fillStyle = s.color;
    drawCtx.lineWidth = s.width || 4;
    drawCtx.lineCap = 'round';
    drawCtx.lineJoin = 'round';

    if (s.type === 'line') {
      drawCtx.beginPath();
      drawCtx.moveTo(s.x1, s.y1);
      drawCtx.lineTo(s.x2, s.y2);
      drawCtx.stroke();
    } else if (s.type === 'arrow') {
      const head = Math.max(14, (s.width || 4) * 3.8);
      const ang = Math.atan2(s.y2 - s.y1, s.x2 - s.x1);
      const len = Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
      if (len > 4) {
        const baseX = s.x2 - (head * 0.75) * Math.cos(ang);
        const baseY = s.y2 - (head * 0.75) * Math.sin(ang);
        drawCtx.beginPath();
        drawCtx.moveTo(s.x1, s.y1);
        drawCtx.lineTo(baseX, baseY);
        drawCtx.stroke();

        drawCtx.beginPath();
        drawCtx.moveTo(s.x2, s.y2);
        drawCtx.lineTo(s.x2 - head * Math.cos(ang - Math.PI / 7), s.y2 - head * Math.sin(ang - Math.PI / 7));
        drawCtx.lineTo(s.x2 - head * 0.65 * Math.cos(ang), s.y2 - head * 0.65 * Math.sin(ang));
        drawCtx.lineTo(s.x2 - head * Math.cos(ang + Math.PI / 7), s.y2 - head * Math.sin(ang + Math.PI / 7));
        drawCtx.closePath();
        drawCtx.fill();
      }
    } else if (s.type === 'rect') {
      drawCtx.strokeRect(s.x1, s.y1, s.x2 - s.x1, s.y2 - s.y1);
    } else if ((s.type === 'pen' || s.type === 'highlighter') && s.points && s.points.length) {
      if (s.type === 'highlighter') {
        drawCtx.globalAlpha = 0.35;
        drawCtx.lineWidth = (s.width || 4) * 3;
      }
      drawCtx.beginPath();
      drawCtx.moveTo(s.points[0].x, s.points[0].y);
      for (let i = 1; i < s.points.length; i++) drawCtx.lineTo(s.points[i].x, s.points[i].y);
      drawCtx.stroke();
    } else if (s.type === 'text') {
      drawCtx.font = `600 ${s.fontSize || 22}px sans-serif`;
      KlipexText.draw(drawCtx, s.text, s.x, s.y, s.fontSize || 22);
    } else if (s.type === 'step') {
      const r = s.radius || 18;
      drawCtx.beginPath();
      drawCtx.arc(s.x, s.y, r, 0, Math.PI * 2);
      drawCtx.fill();
      drawCtx.lineWidth = 2;
      drawCtx.strokeStyle = '#fff';
      drawCtx.stroke();
      drawCtx.fillStyle = '#fff';
      drawCtx.font = `700 ${Math.round(r * 1.05)}px sans-serif`;
      drawCtx.textAlign = 'center';
      drawCtx.textBaseline = 'middle';
      drawCtx.fillText(String(s.number), s.x, s.y + 1);
    } else if (s.type === 'blur' && sourceImg) {
      const bx = Math.min(s.x1, s.x2), by = Math.min(s.y1, s.y2);
      const bw = Math.abs(s.x2 - s.x1), bh = Math.abs(s.y2 - s.y1);
      if (bw > 4 && bh > 4) {
        const px = Math.max(8, (s.width || 4) * 3);
        const sw = Math.max(1, Math.floor(bw / px)), sh = Math.max(1, Math.floor(bh / px));
        const off = document.createElement('canvas');
        off.width = sw; off.height = sh;
        off.getContext('2d').drawImage(sourceImg, bx, by, bw, bh, 0, 0, sw, sh);
        drawCtx.imageSmoothingEnabled = false;
        drawCtx.drawImage(off, 0, 0, sw, sh, bx, by, bw, bh);
        drawCtx.imageSmoothingEnabled = true;
      }
    }
    drawCtx.restore();
  }

  if (includeSelection && selectedId) {
    const sel = annotations.find((item) => item.id === selectedId);
    if (sel) {
      const b = getBounds(sel);
      drawCtx.save();
      drawCtx.strokeStyle = '#5facd3';
      drawCtx.lineWidth = 1.5;
      drawCtx.setLineDash([5, 4]);
      if (sel.type !== 'arrow') {
        drawCtx.strokeRect(b.x - 4, b.y - 4, b.w + 8, b.h + 8);
      }
      drawCtx.setLineDash([]);
      for (const h of getHandles(sel)) {
        drawCtx.fillStyle = '#d9eaf2';
        drawCtx.strokeStyle = '#113e55';
        drawCtx.lineWidth = 2;
        drawCtx.fillRect(h.x - 5, h.y - 5, 10, 10);
        drawCtx.strokeRect(h.x - 5, h.y - 5, 10, 10);
      }
      drawCtx.restore();
    }
  }

  drawCtx.restore();
}

function exportCroppedDataUrl() {
  renderAnnotations(false);
  const scaleX = bgCanvas.width / window.innerWidth;
  const scaleY = bgCanvas.height / window.innerHeight;
  const out = document.createElement('canvas');
  out.width = Math.round(selBox.w * scaleX);
  out.height = Math.round(selBox.h * scaleY);
  const octx = out.getContext('2d');
  const sx = Math.round(selBox.x * scaleX);
  const sy = Math.round(selBox.y * scaleY);
  octx.drawImage(bgCanvas, sx, sy, out.width, out.height, 0, 0, out.width, out.height);
  octx.drawImage(drawCanvas, sx, sy, out.width, out.height, 0, 0, out.width, out.height);
  renderAnnotations(true);
  return out.toDataURL('image/png');
}

function setActiveTool(tool) {
  currentTool = tool;
  document.querySelectorAll('#floating-toolbar [data-tool]').forEach((b) => {
    b.classList.toggle('active', b.dataset.tool === tool);
  });
  document.body.style.cursor = tool === 'select' ? 'default' : 'var(--crop-cursor)';
  if (tool !== 'select') {
    selectedId = null;
    renderAnnotations();
  }
}

window.addEventListener('dblclick', (e) => {
  if (phase !== 'annotate' || e.target.closest('#floating-toolbar')) return;
  const pt = toCanvas(e.clientX, e.clientY);
  for (let i = annotations.length - 1; i >= 0; i--) {
    const s = annotations[i];
    if (s.type === 'text' && hitTestShape(s, pt.x, pt.y)) {
      editingTextId = s.id;
      inlineText.style.display = 'block';
      KlipexText.open(inlineText, e.clientX, e.clientY - 14, s.color, s.text);
      return;
    }
  }
});

// Tiradores del recuadro: aparecen al terminar la selección y permiten ajustarla sin volver a dibujarla.
const selHandles = [...document.querySelectorAll('.sel-handle')];
const HANDLE_CURSORS = { nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize', n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize' };
const MIN_SELECTION = 12;
let resizeHandle = null;
let resizeSnap = null;
let resizeStart = { x: 0, y: 0 };

function layoutSelHandles() {
  const { x, y, w, h } = selBox;
  const at = { nw: [x, y], n: [x + w / 2, y], ne: [x + w, y], e: [x + w, y + h / 2], se: [x + w, y + h], s: [x + w / 2, y + h], sw: [x, y + h], w: [x, y + h / 2] };
  const show = phase === 'annotate' ? 'block' : 'none';
  for (const el of selHandles) {
    const [px, py] = at[el.dataset.h];
    el.style.left = `${px}px`;
    el.style.top = `${py}px`;
    el.style.cursor = HANDLE_CURSORS[el.dataset.h];
    el.style.display = show;
  }
}

function resizeSelection(e) {
  const d = resizeSnap;
  const dx = e.clientX - resizeStart.x;
  const dy = e.clientY - resizeStart.y;
  let l = d.x;
  let t = d.y;
  let r = d.x + d.w;
  let b = d.y + d.h;
  if (resizeHandle.includes('w')) l = Math.min(d.x + dx, r - MIN_SELECTION);
  if (resizeHandle.includes('e')) r = Math.max(d.x + d.w + dx, l + MIN_SELECTION);
  if (resizeHandle.includes('n')) t = Math.min(d.y + dy, b - MIN_SELECTION);
  if (resizeHandle.includes('s')) b = Math.max(d.y + d.h + dy, t + MIN_SELECTION);
  l = Math.max(0, l);
  t = Math.max(0, t);
  r = Math.min(window.innerWidth, r);
  b = Math.min(window.innerHeight, b);
  selBox = { x: l, y: t, w: r - l, h: b - t };
  selection.style.left = `${selBox.x}px`;
  selection.style.top = `${selBox.y}px`;
  selection.style.width = `${selBox.w}px`;
  selection.style.height = `${selBox.h}px`;
  sizeBadge.textContent = `${Math.round(selBox.w)} × ${Math.round(selBox.h)}`;
  sizeBadge.style.left = `${selBox.x}px`;
  sizeBadge.style.top = `${Math.max(8, selBox.y - 28)}px`;
  layoutSelHandles();
}

window.addEventListener('mousedown', (e) => {
  const handle = e.target.closest ? e.target.closest('.sel-handle') : null;
  if (handle && phase === 'annotate') {
    e.preventDefault();
    resizeHandle = handle.dataset.h;
    resizeSnap = { ...selBox };
    resizeStart = { x: e.clientX, y: e.clientY };
    isDragging = true;
    return;
  }
  if (e.target.closest('#floating-toolbar') || e.target === inlineText) return;

  if (phase === 'select') {
    isDragging = true;
    startX = e.clientX;
    startY = e.clientY;
    overlay.style.display = 'none';
    selection.style.display = 'block';
    selection.style.left = `${startX}px`;
    selection.style.top = `${startY}px`;
    selection.style.width = '0px';
    selection.style.height = '0px';
    return;
  }

  if (
    e.clientX < selBox.x ||
    e.clientX > selBox.x + selBox.w ||
    e.clientY < selBox.y ||
    e.clientY > selBox.y + selBox.h
  ) {
    selectedId = null;
    renderAnnotations();
    return;
  }

  const pt = toCanvas(e.clientX, e.clientY);

  if (currentTool === 'select') {
    if (selectedId) {
      const sel = annotations.find((s) => s.id === selectedId);
      if (sel) {
        const hId = hitTestHandle(sel, pt.x, pt.y);
        if (hId) {
          isDragging = true;
          dragMode = 'handle';
          activeHandle = hId;
          dragStart = pt;
          snapshotBeforeDrag = cloneList(sel);
          return;
        }
      }
    }

    let found = null;
    for (let i = annotations.length - 1; i >= 0; i--) {
      if (hitTestShape(annotations[i], pt.x, pt.y)) {
        found = annotations[i];
        break;
      }
    }

    if (found) {
      selectedId = found.id;
      isDragging = true;
      dragMode = 'move';
      dragStart = pt;
      snapshotBeforeDrag = cloneList(found);
      renderAnnotations();
    } else {
      selectedId = null;
      renderAnnotations();
    }
    return;
  }

  if (currentTool === 'step') {
    annotations.push({
      id: Date.now() + Math.random(),
      type: 'step',
      color: currentColor,
      width: currentWidth,
      radius: Math.max(14, currentWidth * 3.5),
      number: getNextStepNumber(annotations),
      x: pt.x,
      y: pt.y
    });
    saveHistory();
    renderAnnotations();
    return;
  }

  if (currentTool === 'text') {
    editingTextId = null;
    inlineText.dataset.cx = pt.x;
    inlineText.dataset.cy = pt.y;
    inlineText.style.display = 'block';
    KlipexText.open(inlineText, e.clientX, e.clientY, currentColor, '');
    return;
  }

  isDragging = true;
  dragMode = 'draw';
  const id = Date.now() + Math.random();
  if (currentTool === 'pen' || currentTool === 'highlighter') {
    draft = { id, type: currentTool, color: currentColor, width: currentWidth, points: [pt] };
  } else {
    draft = { id, type: currentTool, color: currentColor, width: currentWidth, x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y };
  }
});

window.addEventListener('mousemove', (e) => {
  if (!isDragging) return;
  if (resizeHandle) { resizeSelection(e); return; }
  if (phase === 'select') {
    const x = Math.min(startX, e.clientX);
    const y = Math.min(startY, e.clientY);
    const w = Math.abs(e.clientX - startX);
    const h = Math.abs(e.clientY - startY);
    selection.style.left = `${x}px`;
    selection.style.top = `${y}px`;
    selection.style.width = `${w}px`;
    selection.style.height = `${h}px`;
    sizeBadge.style.display = 'block';
    sizeBadge.style.left = `${x}px`;
    sizeBadge.style.top = `${Math.max(8, y - 28)}px`;
    sizeBadge.textContent = `${w} × ${h}`;
    return;
  }

  const clampedX = Math.min(selBox.x + selBox.w, Math.max(selBox.x, e.clientX));
  const clampedY = Math.min(selBox.y + selBox.h, Math.max(selBox.y, e.clientY));
  const pt = toCanvas(clampedX, clampedY);

  if (dragMode === 'draw' && draft) {
    if (draft.type === 'pen' || draft.type === 'highlighter') draft.points.push(pt);
    else { draft.x2 = pt.x; draft.y2 = pt.y; }
    renderAnnotations();
    return;
  }

  const sel = annotations.find((s) => s.id === selectedId);
  if (!sel || !snapshotBeforeDrag) return;

  if (dragMode === 'move') {
    const dx = pt.x - dragStart.x;
    const dy = pt.y - dragStart.y;
    if (sel.type === 'arrow' || sel.type === 'line' || sel.type === 'rect' || sel.type === 'blur') {
      sel.x1 = snapshotBeforeDrag.x1 + dx;
      sel.y1 = snapshotBeforeDrag.y1 + dy;
      sel.x2 = snapshotBeforeDrag.x2 + dx;
      sel.y2 = snapshotBeforeDrag.y2 + dy;
    } else if (sel.type === 'pen') {
      sel.points = snapshotBeforeDrag.points.map((p) => ({ x: p.x + dx, y: p.y + dy }));
    } else if (sel.type === 'text' || sel.type === 'step') {
      sel.x = snapshotBeforeDrag.x + dx;
      sel.y = snapshotBeforeDrag.y + dy;
    }
    renderAnnotations();
  } else if (dragMode === 'handle') {
    if (sel.type === 'arrow') {
      if (activeHandle === 'start') { sel.x1 = pt.x; sel.y1 = pt.y; }
      else { sel.x2 = pt.x; sel.y2 = pt.y; }
    } else if (sel.type === 'rect' || sel.type === 'blur') {
      const b = getBounds(snapshotBeforeDrag);
      if (activeHandle.includes('w')) sel.x1 = pt.x;
      if (activeHandle.includes('e')) sel.x2 = pt.x;
      if (activeHandle.includes('n')) sel.y1 = pt.y;
      if (activeHandle.includes('s')) sel.y2 = pt.y;
      if (!activeHandle.includes('w') && !activeHandle.includes('e')) { sel.x1 = b.x; sel.x2 = b.x + b.w; }
    } else if (sel.type === 'step') {
      sel.radius = Math.max(12, Math.round(Math.hypot(pt.x - sel.x, pt.y - sel.y)));
    } else if (sel.type === 'text') {
      sel.fontSize = Math.max(12, Math.round(Math.abs(pt.y - snapshotBeforeDrag.y)));
    } else if (sel.type === 'pen') {
      const b = getBounds(snapshotBeforeDrag);
      const sx = Math.max(0.2, (pt.x - b.x) / Math.max(1, b.w));
      const sy = Math.max(0.2, (pt.y - b.y) / Math.max(1, b.h));
      sel.points = snapshotBeforeDrag.points.map((p) => ({
        x: b.x + (p.x - b.x) * sx,
        y: b.y + (p.y - b.y) * sy
      }));
    }
    renderAnnotations();
  }
});

window.addEventListener('mouseup', (e) => {
  if (!isDragging) return;
  isDragging = false;
  if (resizeHandle) {
    resizeHandle = null;
    resizeSnap = null;
    return;
  }

  if (phase === 'select') {
    const x = Math.min(startX, e.clientX);
    const y = Math.min(startY, e.clientY);
    const w = Math.abs(e.clientX - startX);
    const h = Math.abs(e.clientY - startY);
    if (w < 12 || h < 12) {
      window.electronAPI.cancelCrop();
      return;
    }
    selBox = { x, y, w, h };
    phase = 'annotate';
    layoutSelHandles();
    hint.style.display = 'none';
    toolbar.style.display = 'flex';
    const tbTop = y + h + 10 + 46 < window.innerHeight ? y + h + 10 : Math.max(10, y - 52);
    toolbar.style.left = `${Math.min(window.innerWidth - toolbar.offsetWidth - 10, Math.max(10, x))}px`;
    toolbar.style.top = `${tbTop}px`;
    return;
  }

  if (dragMode === 'draw' && draft) {
    annotations.push(draft);
    draft = null;
    saveHistory();
    renderAnnotations();
  } else if (dragMode === 'move' || dragMode === 'handle') {
    saveHistory();
  }

  dragMode = null;
  activeHandle = null;
  snapshotBeforeDrag = null;
});

// Enter confirma; Ctrl+Enter o Shift+Enter hacen salto de línea; Esc cancela.
const closeInlineText = () => {
  editingTextId = null;
  inlineText.style.display = 'none';
};
KlipexText.bind(inlineText, (txt) => {
    if (txt) {
      if (editingTextId) {
        const target = annotations.find((s) => s.id === editingTextId);
        if (target) target.text = txt;
      } else {
        annotations.push({
          id: Date.now() + Math.random(),
          type: 'text',
          color: currentColor,
          width: currentWidth,
          fontSize: Math.max(18, currentWidth * 4.5),
          x: Number(inlineText.dataset.cx),
          y: Number(inlineText.dataset.cy),
          text: txt
        });
      }
      saveHistory();
      renderAnnotations();
    }
    closeInlineText();
}, closeInlineText);

document.querySelectorAll('#floating-toolbar [data-tool]').forEach((btn) => {
  btn.addEventListener('click', () => setActiveTool(btn.dataset.tool));
});

document.querySelectorAll('#floating-toolbar .color-dot').forEach((dot) => {
  dot.addEventListener('click', () => {
    document.querySelectorAll('#floating-toolbar .color-dot').forEach((d) => d.classList.remove('active'));
    dot.classList.add('active');
    currentColor = dot.dataset.color;
    if (selectedId) {
      const sel = annotations.find((s) => s.id === selectedId);
      if (sel) {
        sel.color = currentColor;
        saveHistory();
        renderAnnotations();
      }
    }
  });
});

strokeSlider.addEventListener('input', (e) => {
  currentWidth = Number(e.target.value);
  if (selectedId) {
    const sel = annotations.find((s) => s.id === selectedId);
    if (sel) {
      if (sel.type === 'text') sel.fontSize = Math.max(14, currentWidth * 4.5);
      else if (sel.type === 'step') sel.radius = Math.max(12, currentWidth * 3.5);
      else sel.width = currentWidth;
      renderAnnotations();
    }
  }
});

strokeSlider.addEventListener('change', () => {
  if (selectedId) saveHistory();
});

document.getElementById('btn-undo').addEventListener('click', undo);
document.getElementById('btn-redo').addEventListener('click', redo);
document.getElementById('btn-zoom').addEventListener('click', () => {
  if (phase !== 'annotate') return;
  const idx = CROP_ZOOM_LEVELS.indexOf(cropZoom);
  const next = CROP_ZOOM_LEVELS[(idx + 1) % CROP_ZOOM_LEVELS.length];
  applyCropZoom(next);
});

window.addEventListener('wheel', (e) => {
  if (phase !== 'annotate' || !e.ctrlKey) return;
  e.preventDefault();
  const idx = CROP_ZOOM_LEVELS.indexOf(cropZoom);
  const nextIdx = e.deltaY < 0
    ? Math.min(CROP_ZOOM_LEVELS.length - 1, idx + 1)
    : Math.max(0, idx - 1);
  applyCropZoom(CROP_ZOOM_LEVELS[nextIdx]);
}, { passive: false });

document.getElementById('btn-queue').addEventListener('click', () => {
  if (window.electronAPI && window.electronAPI.addToQueue) {
    window.electronAPI.addToQueue(exportCroppedDataUrl());
  }
  if (window.electronAPI && window.electronAPI.cancelCrop) {
    window.electronAPI.cancelCrop();
  }
});

const btnCropOcr = document.getElementById('btn-crop-ocr');
if (btnCropOcr) {
  // OCR: abre el selector de texto sobre el área recortada (no copia todo automáticamente).
  btnCropOcr.addEventListener('click', () => {
    if (!window.KlipexOcrOverlay || selBox.w < 2 || selBox.h < 2) return;
    if (cropZoom !== 1) applyCropZoom(1);
    window.KlipexOcrOverlay.open({
      dataUrl: exportCroppedDataUrl(),
      getTargetRect: () => ({ left: selBox.x, top: selBox.y, width: selBox.w, height: selBox.h })
    });
  });
}

let configuredQueueShortcut = 'Alt+LeftClick';
let configuredToolShortcuts = { select: 'V', arrow: '1', line: 'L', rect: '2', pen: '3', highlight: 'H', text: '4', step: '5', blur: '6' };
/** Título base traducido (sin el atajo entre paréntesis que se añade después). */
function baseTitleOf(btn) {
  const source = btn.dataset.i18nTitle && window.KlipexI18n ? window.KlipexI18n.t(btn.dataset.i18nTitle) : (btn.dataset.baseTitle || btn.title);
  return source.replace(/\s*\([^)]*\)$/, '');
}
if (window.KlipexI18n) window.KlipexI18n.onChange(() => updateShortcutTitles());

function updateShortcutTitles() {
  document.querySelectorAll('[data-tool]').forEach((btn) => {
    const rawTool = btn.getAttribute('data-tool');
    const tool = rawTool === 'highlighter' ? 'highlight' : rawTool;
    const base = baseTitleOf(btn);
    btn.dataset.baseTitle = base;
    const sc = configuredToolShortcuts[tool];
    btn.title = sc ? `${base} (${sc})` : base;
  });
  const qBtn = document.getElementById('btn-queue');
  if (qBtn) {
    const base = baseTitleOf(qBtn);
    qBtn.dataset.baseTitle = base;
    qBtn.title = configuredQueueShortcut ? `${base} (${configuredQueueShortcut})` : base;
  }
}

const cropRgbPicker = document.getElementById('crop-rgb-picker');
if (cropRgbPicker) {
  cropRgbPicker.addEventListener('input', (e) => {
    const activeDot = document.querySelector('.color-dot.active') || document.querySelector('.color-dot');
    if (activeDot) {
      activeDot.dataset.color = e.target.value;
      activeDot.style.background = e.target.value;
      activeDot.click();
    }
  });
}
if (window.electronAPI && window.electronAPI.getSettings) {
  window.electronAPI.getSettings().then((s) => {
    if (s && s.queueShortcut) configuredQueueShortcut = s.queueShortcut;
    if (s && s.toolShortcuts) configuredToolShortcuts = { ...configuredToolShortcuts, ...s.toolShortcuts };
    updateShortcutTitles();
  });
}
if (window.electronAPI && window.electronAPI.onSettingsUpdated) {
  window.electronAPI.onSettingsUpdated((s) => {
    if (s && s.queueShortcut) configuredQueueShortcut = s.queueShortcut;
    if (s && s.toolShortcuts) configuredToolShortcuts = { ...configuredToolShortcuts, ...s.toolShortcuts };
    updateShortcutTitles();
  });
}

function matchesMouseShortcut(e, shortcut) {
  const btnMap = { 0: 'LeftClick', 1: 'MiddleClick', 2: 'RightClick' };
  const btn = btnMap[e.button];
  if (!btn) return false;
  const mods = [];
  if (e.ctrlKey || e.metaKey) mods.push('CommandOrControl');
  if (e.altKey) mods.push('Alt');
  if (e.shiftKey) mods.push('Shift');
  const current = mods.length ? `${mods.join('+')}+${btn}` : btn;
  return current === shortcut;
}

window.addEventListener('mousedown', (e) => {
  if (e.target && e.target.closest('#floating-toolbar')) return;
  if (matchesMouseShortcut(e, configuredQueueShortcut) && selBox && selBox.w > 5 && selBox.h > 5) {
    e.preventDefault();
    e.stopPropagation();
    document.getElementById('btn-queue').click();
  }
}, { capture: true });

// Alt solo sirve para atajos: si el navegador lo toma, Windows activa el menú de la ventana
// y permite moverla con las flechas. Se anula en ambas fases.
const swallowAlt = (e) => { if (e.key === 'Alt') e.preventDefault(); };
window.addEventListener('keydown', swallowAlt, { capture: true });
window.addEventListener('keyup', swallowAlt, { capture: true });

window.addEventListener('keydown', (e) => {
  const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
  if (tag === 'input' || tag === 'textarea' || (e.target && e.target.isContentEditable)) return;

  if (!e.ctrlKey && !e.metaKey && !e.altKey) {
    const key = e.key.toLowerCase();
    const matchedTool = Object.keys(configuredToolShortcuts).find(
      (tool) => String(configuredToolShortcuts[tool] || '').toLowerCase() === key
    );
    if (matchedTool) {
      const selector = matchedTool === 'highlight'
        ? '[data-tool="highlight"], [data-tool="highlighter"]'
        : `[data-tool="${matchedTool}"]`;
      const btn = document.querySelector(selector);
      if (btn) { e.preventDefault(); btn.click(); }
      return;
    }
    if (key === 'q') {
      const btn = document.getElementById('btn-queue');
      if (btn) { e.preventDefault(); btn.click(); }
      return;
    }
    if (key === 'z') {
      const btn = document.getElementById('btn-zoom');
      if (btn) { e.preventDefault(); btn.click(); }
      return;
    }
  }
});

async function doCopy() {
  await window.electronAPI.copyImage(exportCroppedDataUrl());
  window.electronAPI.cancelCrop();
}

async function doSave() {
  const res = await window.electronAPI.saveImage(exportCroppedDataUrl());
  if (res.ok) window.electronAPI.cancelCrop();
}

document.getElementById('btn-copy').addEventListener('click', doCopy);
document.getElementById('btn-save').addEventListener('click', doSave);
document.getElementById('btn-close').addEventListener('click', () => window.electronAPI.cancelCrop());

// Drag floating toolbar freely
let isDraggingToolbar = false;
let tbOffsetX = 0;
let tbOffsetY = 0;

toolbar.addEventListener('mousedown', (e) => {
  if ((e.target.closest('button') && !e.target.closest('#tb-drag')) || e.target === strokeSlider) return;
  isDraggingToolbar = true;
  toolbar.style.cursor = 'grabbing';
  const rect = toolbar.getBoundingClientRect();
  tbOffsetX = e.clientX - rect.left;
  tbOffsetY = e.clientY - rect.top;
  e.stopPropagation();
});

window.addEventListener('mousemove', (e) => {
  if (!isDraggingToolbar) return;
  const newLeft = Math.min(window.innerWidth - toolbar.offsetWidth - 8, Math.max(8, e.clientX - tbOffsetX));
  const newTop = Math.min(window.innerHeight - toolbar.offsetHeight - 8, Math.max(8, e.clientY - tbOffsetY));
  toolbar.style.left = `${newLeft}px`;
  toolbar.style.top = `${newTop}px`;
});

window.addEventListener('mouseup', () => {
  if (isDraggingToolbar) {
    isDraggingToolbar = false;
    toolbar.style.cursor = 'grab';
  }
});

window.addEventListener('keydown', (e) => {
  if (document.activeElement === inlineText) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    undo();
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
    e.preventDefault();
    redo();
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
    e.preventDefault();
    doCopy();
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault();
    doSave();
  } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) {
    e.preventDefault();
    annotations = annotations.filter((s) => s.id !== selectedId);
    selectedId = null;
    saveHistory();
    renderAnnotations();
  } else if (e.key.toLowerCase() === 'v') {
    setActiveTool('select');
  } else if (e.key === 'Escape') {
    if (window.electronAPI && window.electronAPI.cancelCrop) {
      window.electronAPI.cancelCrop();
    } else {
      window.close();
    }
  }
});
