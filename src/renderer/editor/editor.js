const canvas = document.getElementById('editor-canvas');
const ctx = canvas.getContext('2d');
const stage = document.getElementById('canvas-stage');
const wrapper = document.getElementById('canvas-wrapper');
const textInput = document.getElementById('text-input');
const toastEl = document.getElementById('toast');
const strokeInput = document.getElementById('stroke-width');
const queueBar = document.getElementById('queue-bar');
const queueListEl = document.getElementById('queue-list');
const queueCountEl = document.getElementById('queue-count');

let baseImage = null;
let currentTool = 'arrow';
let currentColor = '#3499cb';
let currentWidth = 4;

let zoom = 1;
let baseDisplayW = 0;
let baseDisplayH = 0;

let annotations = [];
const history = [[]];
const redoStack = [];
let activeQueueId = null;
const perItemAnnotations = new Map();

function getNextStepNumber(list) {
  const used = new Set(list.filter((s) => s.type === 'step').map((s) => s.number));
  let n = 1;
  while (used.has(n)) n++;
  return n;
}

let selectedId = null;
let isDrawing = false;
let dragMode = null; // 'move' | 'handle' | 'draw'
let activeHandle = null;
let dragStart = { x: 0, y: 0 };
let draftShape = null;
let snapshotBeforeDrag = null;

function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.remove('hidden');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    toastEl.classList.add('hidden');
  }, 2200);
}

function cloneAnnotations(list) {
  return JSON.parse(JSON.stringify(list));
}

function saveHistory() {
  history.push(cloneAnnotations(annotations));
  redoStack.length = 0;
  if (history.length > 40) history.shift();
}

function undo() {
  if (history.length > 1) {
    redoStack.push(history.pop());
    annotations = cloneAnnotations(history[history.length - 1]);
    selectedId = null;
    render();
  }
}

function redo() {
  if (redoStack.length > 0) {
    const next = redoStack.pop();
    history.push(cloneAnnotations(next));
    annotations = cloneAnnotations(next);
    selectedId = null;
    render();
  }
}

function clearAnnotations() {
  annotations = [];
  selectedId = null;
  saveHistory();
  render();
}

function getCanvasCoords(e) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  return {
    x: (e.clientX - rect.left) * scaleX,
    y: (e.clientY - rect.top) * scaleY
  };
}

function getBounds(shape) {
  if (shape.type === 'arrow' || shape.type === 'line' || shape.type === 'rect' || shape.type === 'blur') {
    const minX = Math.min(shape.x1, shape.x2);
    const minY = Math.min(shape.y1, shape.y2);
    const maxX = Math.max(shape.x1, shape.x2);
    const maxY = Math.max(shape.y1, shape.y2);
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  }
  if (shape.type === 'step') {
    const r = shape.radius || 18;
    return { x: shape.x - r, y: shape.y - r, w: r * 2, h: r * 2 };
  }
  if (shape.type === 'pen' || shape.type === 'highlighter') {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of shape.points) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    return { x: minX, y: minY, w: Math.max(10, maxX - minX), h: Math.max(10, maxY - minY) };
  }
  if (shape.type === 'text') {
    ctx.save();
    ctx.font = `600 ${shape.fontSize}px sans-serif`;
    const w = ctx.measureText(shape.text).width;
    ctx.restore();
    return { x: shape.x, y: shape.y - shape.fontSize, w: Math.max(20, w), h: shape.fontSize * 1.2 };
  }
  return { x: 0, y: 0, w: 0, h: 0 };
}

function getHandles(shape) {
  if (shape.type === 'arrow' || shape.type === 'line') {
    return [
      { id: 'start', x: shape.x1, y: shape.y1 },
      { id: 'end', x: shape.x2, y: shape.y2 }
    ];
  }
  const b = getBounds(shape);
  return [
    { id: 'nw', x: b.x, y: b.y },
    { id: 'ne', x: b.x + b.w, y: b.y },
    { id: 'sw', x: b.x, y: b.y + b.h },
    { id: 'se', x: b.x + b.w, y: b.y + b.h }
  ];
}

function hitTestHandle(shape, x, y) {
  const handles = getHandles(shape);
  const r = 10;
  for (const h of handles) {
    if (Math.hypot(x - h.x, y - h.y) <= r) return h.id;
  }
  return null;
}

function hitTestShape(shape, x, y) {
  const pad = 10;
  const b = getBounds(shape);
  return x >= b.x - pad && x <= b.x + b.w + pad && y >= b.y - pad && y <= b.y + b.h + pad;
}

function drawShape(shape) {
  ctx.save();
  ctx.strokeStyle = shape.color;
  ctx.fillStyle = shape.color;
  ctx.lineWidth = shape.width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (shape.type === 'line') {
    ctx.beginPath();
    ctx.moveTo(shape.x1, shape.y1);
    ctx.lineTo(shape.x2, shape.y2);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (shape.type === 'arrow') {
    const headLength = Math.max(14, shape.width * 3.8);
    const angle = Math.atan2(shape.y2 - shape.y1, shape.x2 - shape.x1);
    const len = Math.hypot(shape.x2 - shape.x1, shape.y2 - shape.y1);
    if (len > 4) {
      const baseX = shape.x2 - (headLength * 0.75) * Math.cos(angle);
      const baseY = shape.y2 - (headLength * 0.75) * Math.sin(angle);
      ctx.beginPath();
      ctx.moveTo(shape.x1, shape.y1);
      ctx.lineTo(baseX, baseY);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(shape.x2, shape.y2);
      ctx.lineTo(
        shape.x2 - headLength * Math.cos(angle - Math.PI / 7),
        shape.y2 - headLength * Math.sin(angle - Math.PI / 7)
      );
      ctx.lineTo(
        shape.x2 - headLength * 0.65 * Math.cos(angle),
        shape.y2 - headLength * 0.65 * Math.sin(angle)
      );
      ctx.lineTo(
        shape.x2 - headLength * Math.cos(angle + Math.PI / 7),
        shape.y2 - headLength * Math.sin(angle + Math.PI / 7)
      );
      ctx.closePath();
      ctx.fill();
    }
  } else if (shape.type === 'rect') {
    ctx.strokeRect(shape.x1, shape.y1, shape.x2 - shape.x1, shape.y2 - shape.y1);
  } else if (shape.type === 'pen' || shape.type === 'highlighter') {
    if (shape.type === 'highlighter') {
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = shape.width * 3;
    }
    if (shape.points.length > 0) {
      ctx.beginPath();
      ctx.moveTo(shape.points[0].x, shape.points[0].y);
      for (let i = 1; i < shape.points.length; i++) {
        ctx.lineTo(shape.points[i].x, shape.points[i].y);
      }
      ctx.stroke();
    }
  } else if (shape.type === 'text') {
    ctx.font = `600 ${shape.fontSize}px sans-serif`;
    ctx.fillText(shape.text, shape.x, shape.y);
  } else if (shape.type === 'step') {
    const r = shape.radius || 18;
    ctx.beginPath();
    ctx.arc(shape.x, shape.y, r, 0, Math.PI * 2);
    ctx.fillStyle = shape.color;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${Math.round(r * 1.05)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(shape.number), shape.x, shape.y + 1);
  } else if (shape.type === 'blur' && baseImage) {
    const bx = Math.min(shape.x1, shape.x2);
    const by = Math.min(shape.y1, shape.y2);
    const bw = Math.abs(shape.x2 - shape.x1);
    const bh = Math.abs(shape.y2 - shape.y1);
    if (bw > 4 && bh > 4) {
      const pixelSize = Math.max(8, shape.width * 3);
      const smallW = Math.max(1, Math.floor(bw / pixelSize));
      const smallH = Math.max(1, Math.floor(bh / pixelSize));
      const off = document.createElement('canvas');
      off.width = smallW;
      off.height = smallH;
      const octx = off.getContext('2d');
      octx.drawImage(baseImage, bx, by, bw, bh, 0, 0, smallW, smallH);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(off, 0, 0, smallW, smallH, bx, by, bw, bh);
      ctx.imageSmoothingEnabled = true;
    }
  }
  ctx.restore();
}

function drawSelectionUI(shape) {
  const b = getBounds(shape);
  ctx.save();
  ctx.strokeStyle = '#3b82f6';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([5, 4]);
  if (shape.type !== 'arrow') {
    ctx.strokeRect(b.x - 4, b.y - 4, b.w + 8, b.h + 8);
  }
  ctx.setLineDash([]);

  for (const h of getHandles(shape)) {
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#3b82f6';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(h.x, h.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function render(includeSelection = true) {
  if (!baseImage) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(baseImage, 0, 0);

  for (const shape of annotations) {
    drawShape(shape);
  }
  if (draftShape) {
    drawShape(draftShape);
  }
  if (includeSelection && selectedId) {
    const sel = annotations.find((s) => s.id === selectedId);
    if (sel) drawSelectionUI(sel);
  }
}

function fitBaseCanvasSize() {
  if (!baseImage || !stage || !wrapper) return;
  const maxW = Math.max(200, stage.clientWidth - 40);
  const maxH = Math.max(200, stage.clientHeight - 40);
  const ratio = Math.min(maxW / baseImage.width, maxH / baseImage.height, 1);
  baseDisplayW = Math.round(baseImage.width * ratio);
  baseDisplayH = Math.round(baseImage.height * ratio);
  applyEditorZoom(1);
}

function applyEditorZoom(nextZoom) {
  zoom = Math.min(5, Math.max(0.25, nextZoom));
  if (wrapper && baseDisplayW > 0 && baseDisplayH > 0) {
    wrapper.style.width = `${Math.round(baseDisplayW * zoom)}px`;
    wrapper.style.height = `${Math.round(baseDisplayH * zoom)}px`;
  }
}

function loadImageIntoEditor(dataUrl, itemId = null) {
  if (activeQueueId) {
    perItemAnnotations.set(activeQueueId, cloneAnnotations(annotations));
  }
  activeQueueId = itemId;

  const img = new Image();
  img.onload = () => {
    baseImage = img;
    canvas.width = img.width;
    canvas.height = img.height;
    annotations = itemId && perItemAnnotations.has(itemId)
      ? cloneAnnotations(perItemAnnotations.get(itemId))
      : [];
    history.length = 0;
    history.push(cloneAnnotations(annotations));
    redoStack.length = 0;
    selectedId = null;
    fitBaseCanvasSize();
    render();
    renderQueueBar(lastQueueItems);
  };
  img.src = dataUrl;
}

let lastQueueItems = [];
function renderQueueBar(items) {
  lastQueueItems = Array.isArray(items) ? items : [];
  if (!queueBar || !queueListEl || !queueCountEl) return;
  queueCountEl.textContent = String(lastQueueItems.length);
  queueBar.classList.toggle('hidden', lastQueueItems.length <= 1);
  queueListEl.innerHTML = '';

  lastQueueItems.forEach((item, idx) => {
    const card = document.createElement('div');
    card.className = `queue-item${item.id === activeQueueId ? ' active' : ''}`;
    card.title = `Captura #${idx + 1}`;
    const thumb = document.createElement('img');
    thumb.src = item.dataUrl;
    thumb.alt = `Captura ${idx + 1}`;
    const removeBtn = document.createElement('button');
    removeBtn.className = 'queue-remove';
    removeBtn.textContent = '×';
    removeBtn.title = window.KlipexI18n.t('editor.remove_from_queue');
    removeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      perItemAnnotations.delete(item.id);
      if (window.electronAPI.removeFromQueue) {
        window.electronAPI.removeFromQueue(item.id);
      }
    });
    card.appendChild(thumb);
    card.appendChild(removeBtn);
    card.addEventListener('click', () => {
      loadImageIntoEditor(item.dataUrl, item.id);
    });
    queueListEl.appendChild(card);
  });
}

window.electronAPI.onScreenshotCaptured((dataUrl, itemId) => {
  loadImageIntoEditor(dataUrl, itemId || null);
});

if (window.electronAPI.onQueueUpdated) {
  window.electronAPI.onQueueUpdated((items) => {
    renderQueueBar(items);
  });
}

const clearQueueBtn = document.getElementById('btn-queue-clear');
if (clearQueueBtn) {
  clearQueueBtn.addEventListener('click', () => {
    perItemAnnotations.clear();
    if (window.electronAPI.clearQueue) window.electronAPI.clearQueue();
  });
}

function setActiveTool(tool) {
  currentTool = tool;
  document.querySelectorAll('.tool-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.tool === tool);
  });
  canvas.style.cursor = tool === 'select' ? 'default' : 'crosshair';
  if (tool !== 'select') {
    selectedId = null;
    render();
  }
}

document.querySelectorAll('.tool-btn').forEach((btn) => {
  btn.addEventListener('click', () => setActiveTool(btn.dataset.tool));
});

document.querySelectorAll('.color-dot').forEach((dot) => {
  dot.addEventListener('click', () => {
    document.querySelectorAll('.color-dot').forEach((d) => d.classList.remove('active'));
    dot.classList.add('active');
    currentColor = dot.dataset.color;
    if (selectedId) {
      const sel = annotations.find((s) => s.id === selectedId);
      if (sel) {
        sel.color = currentColor;
        saveHistory();
        render();
      }
    }
  });
});

strokeInput.addEventListener('input', (e) => {
  currentWidth = Number(e.target.value);
  if (selectedId) {
    const sel = annotations.find((s) => s.id === selectedId);
    if (sel) {
      if (sel.type === 'text') {
        sel.fontSize = Math.max(16, currentWidth * 4);
      } else {
        sel.width = currentWidth;
      }
      render();
    }
  }
});

strokeInput.addEventListener('change', () => {
  if (selectedId) saveHistory();
});

canvas.addEventListener('mousedown', (e) => {
  const { x, y } = getCanvasCoords(e);

  if (currentTool === 'select') {
    if (selectedId) {
      const sel = annotations.find((s) => s.id === selectedId);
      if (sel) {
        const handleId = hitTestHandle(sel, x, y);
        if (handleId) {
          isDrawing = true;
          dragMode = 'handle';
          activeHandle = handleId;
          dragStart = { x, y };
          snapshotBeforeDrag = cloneAnnotations(sel);
          return;
        }
      }
    }

    let found = null;
    for (let i = annotations.length - 1; i >= 0; i--) {
      if (hitTestShape(annotations[i], x, y)) {
        found = annotations[i];
        break;
      }
    }

    if (found) {
      selectedId = found.id;
      isDrawing = true;
      dragMode = 'move';
      dragStart = { x, y };
      snapshotBeforeDrag = cloneAnnotations(found);
      render();
    } else {
      selectedId = null;
      render();
    }
    return;
  }

  if (currentTool === 'text') {
    const rect = canvas.getBoundingClientRect();
    textInput.style.left = `${e.clientX - rect.left}px`;
    textInput.style.top = `${e.clientY - rect.top}px`;
    textInput.style.color = currentColor;
    textInput.dataset.canvasX = x;
    textInput.dataset.canvasY = y;
    textInput.value = '';
    textInput.classList.remove('hidden');
    textInput.focus();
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
      x,
      y
    });
    saveHistory();
    render();
    return;
  }

  isDrawing = true;
  dragMode = 'draw';
  const id = Date.now() + Math.random();

  if (currentTool === 'arrow' || currentTool === 'line' || currentTool === 'rect' || currentTool === 'blur') {
    draftShape = { id, type: currentTool, color: currentColor, width: currentWidth, x1: x, y1: y, x2: x, y2: y };
  } else if (currentTool === 'pen' || currentTool === 'highlighter') {
    draftShape = { id, type: currentTool, color: currentColor, width: currentWidth, points: [{ x, y }] };
  }
});

canvas.addEventListener('mousemove', (e) => {
  if (!isDrawing) return;
  const { x, y } = getCanvasCoords(e);

  if (dragMode === 'draw' && draftShape) {
    if (draftShape.type === 'arrow' || draftShape.type === 'line' || draftShape.type === 'rect' || draftShape.type === 'blur') {
      draftShape.x2 = x;
      draftShape.y2 = y;
    } else if (draftShape.type === 'pen' || draftShape.type === 'highlighter') {
      draftShape.points.push({ x, y });
    }
    render();
    return;
  }

  const sel = annotations.find((s) => s.id === selectedId);
  if (!sel || !snapshotBeforeDrag) return;

  if (dragMode === 'move') {
    const dx = x - dragStart.x;
    const dy = y - dragStart.y;
    if (sel.type === 'arrow' || sel.type === 'line' || sel.type === 'rect' || sel.type === 'blur') {
      sel.x1 = snapshotBeforeDrag.x1 + dx;
      sel.y1 = snapshotBeforeDrag.y1 + dy;
      sel.x2 = snapshotBeforeDrag.x2 + dx;
      sel.y2 = snapshotBeforeDrag.y2 + dy;
    } else if (sel.type === 'pen' || sel.type === 'highlighter') {
      sel.points = snapshotBeforeDrag.points.map((p) => ({ x: p.x + dx, y: p.y + dy }));
    } else if (sel.type === 'text' || sel.type === 'step') {
      sel.x = snapshotBeforeDrag.x + dx;
      sel.y = snapshotBeforeDrag.y + dy;
    }
    render();
  } else if (dragMode === 'handle') {
    if (sel.type === 'arrow' || sel.type === 'line') {
      if (activeHandle === 'start') {
        sel.x1 = x;
        sel.y1 = y;
      } else {
        sel.x2 = x;
        sel.y2 = y;
      }
    } else if (sel.type === 'rect' || sel.type === 'blur') {
      const b = getBounds(snapshotBeforeDrag);
      if (activeHandle.includes('w')) sel.x1 = x;
      if (activeHandle.includes('e')) sel.x2 = x;
      if (activeHandle.includes('n')) sel.y1 = y;
      if (activeHandle.includes('s')) sel.y2 = y;
      if (!activeHandle.includes('w') && !activeHandle.includes('e')) { sel.x1 = b.x; sel.x2 = b.x + b.w; }
    } else if (sel.type === 'step') {
      sel.radius = Math.max(12, Math.round(Math.hypot(x - sel.x, y - sel.y)));
    } else if (sel.type === 'text') {
      const dy = Math.abs(y - snapshotBeforeDrag.y);
      sel.fontSize = Math.max(12, Math.round(dy));
    } else if (sel.type === 'pen' || sel.type === 'highlighter') {
      const b = getBounds(snapshotBeforeDrag);
      const scaleX = Math.max(0.2, (x - b.x) / Math.max(1, b.w));
      const scaleY = Math.max(0.2, (y - b.y) / Math.max(1, b.h));
      sel.points = snapshotBeforeDrag.points.map((p) => ({
        x: b.x + (p.x - b.x) * scaleX,
        y: b.y + (p.y - b.y) * scaleY
      }));
    }
    render();
  }
});

canvas.addEventListener('mouseup', () => {
  if (!isDrawing) return;
  isDrawing = false;

  if (dragMode === 'draw' && draftShape) {
    annotations.push(draftShape);
    draftShape = null;
    saveHistory();
    render();
  } else if (dragMode === 'move' || dragMode === 'handle') {
    saveHistory();
  }

  dragMode = null;
  activeHandle = null;
  snapshotBeforeDrag = null;
});

textInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey) {
    const text = textInput.value.trim();
    if (text) {
      annotations.push({
        id: Date.now() + Math.random(),
        type: 'text',
        color: currentColor,
        width: currentWidth,
        fontSize: Math.max(18, currentWidth * 4),
        x: Number(textInput.dataset.canvasX),
        y: Number(textInput.dataset.canvasY),
        text
      });
      saveHistory();
      render();
    }
    textInput.classList.add('hidden');
  } else if (e.key === 'Escape') {
    textInput.classList.add('hidden');
  }
});

/** PNG final: anotaciones sin selección + marco y leyenda del panel Diseño, si están activos. */
function exportDataUrl() {
  render(false);
  const out = window.KlipexDesign ? window.KlipexDesign.exportCanvas(canvas) : canvas;
  const dataUrl = out.toDataURL('image/png');
  render(true);
  return dataUrl;
}

async function handleCopy() {
  const dataUrl = exportDataUrl();
  const res = await window.electronAPI.copyImage(dataUrl);
  showToast(res.ok ? window.KlipexI18n.t('editor.toast_copied') : window.KlipexI18n.t('editor.toast_copy_error'));
}

async function handleSave() {
  const dataUrl = exportDataUrl();
  const res = await window.electronAPI.saveImage(dataUrl);
  if (res.ok) showToast(window.KlipexI18n.t('editor.toast_saved'));
  else if (!res.canceled) showToast(window.KlipexI18n.t('editor.toast_save_error'));
}

document.getElementById('btn-undo')?.addEventListener('click', undo);
document.getElementById('btn-redo')?.addEventListener('click', redo);
document.getElementById('btn-clear')?.addEventListener('click', clearAnnotations);
document.getElementById('btn-copy')?.addEventListener('click', handleCopy);
document.getElementById('btn-save')?.addEventListener('click', handleSave);
document.getElementById('btn-close')?.addEventListener('click', () => {
  window.electronAPI.closeEditor();
});

document.getElementById('win-min')?.addEventListener('click', () => window.electronAPI.windowMinimize());
document.getElementById('win-max')?.addEventListener('click', () => window.electronAPI.windowMaximize());
document.getElementById('win-close')?.addEventListener('click', () => window.electronAPI.closeEditor());

document.getElementById('menu-copy')?.addEventListener('click', handleCopy);
document.getElementById('menu-save')?.addEventListener('click', handleSave);
document.getElementById('menu-close')?.addEventListener('click', () => window.electronAPI.closeEditor());
document.getElementById('menu-undo')?.addEventListener('click', undo);
document.getElementById('menu-redo')?.addEventListener('click', redo);
document.getElementById('menu-clear')?.addEventListener('click', clearAnnotations);

const checkUpdatesBtn = document.getElementById('menu-check-updates');
if (checkUpdatesBtn && window.electronAPI.checkForUpdates) {
  checkUpdatesBtn.addEventListener('click', () => {
    window.electronAPI.checkForUpdates();
  });
}

const appVersionEl = document.getElementById('app-version');
if (appVersionEl && window.electronAPI.version) {
  appVersionEl.textContent = `v${window.electronAPI.version}`;
}

if (window.electronAPI.platform === 'darwin') {
  document.body.classList.add('platform-darwin');
  document.querySelectorAll('.menu-dropdown button span').forEach((el) => {
    el.textContent = el.textContent.replace('Ctrl+', '⌘');
  });
}

// Interactive Menubar (click + hover switch + close on outside click)
const menuItems = document.querySelectorAll('.menu-item');
let menuBarActive = false;

function closeAllMenus() {
  menuBarActive = false;
  menuItems.forEach((item) => item.classList.remove('open'));
}

menuItems.forEach((item) => {
  const trigger = item.querySelector('.menu-trigger');
  trigger.addEventListener('click', (e) => {
    e.stopPropagation();
    const wasOpen = item.classList.contains('open');
    closeAllMenus();
    if (!wasOpen) {
      item.classList.add('open');
      menuBarActive = true;
    }
  });

  item.addEventListener('mouseenter', () => {
    if (menuBarActive) {
      menuItems.forEach((i) => i.classList.remove('open'));
      item.classList.add('open');
    }
  });

  item.querySelectorAll('.menu-dropdown button').forEach((btn) => {
    btn.addEventListener('click', () => closeAllMenus());
  });
});

document.addEventListener('click', () => closeAllMenus());

document.addEventListener('keydown', (e) => {
  if (document.activeElement === textInput) return;

  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    undo();
  } else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) {
    e.preventDefault();
    redo();
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
    e.preventDefault();
    handleCopy();
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault();
    handleSave();
  } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) {
    e.preventDefault();
    annotations = annotations.filter((s) => s.id !== selectedId);
    selectedId = null;
    saveHistory();
    render();
  } else if (e.key.toLowerCase() === 'v') {
    setActiveTool('select');
  } else if ((e.ctrlKey || e.metaKey) && e.key === '0') {
    e.preventDefault();
    applyEditorZoom(1);
    showToast(window.KlipexI18n.t('editor.zoom_reset'));
  } else if (e.key === 'Escape') {
    window.electronAPI.closeEditor();
  }
});

if (stage) {
  stage.addEventListener('wheel', (e) => {
    if (e.ctrlKey) {
      e.preventDefault();
      if (!wrapper || baseDisplayW <= 0) return;

      const rect = wrapper.getBoundingClientRect();
      const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
      const relY = (e.clientY - rect.top) / Math.max(1, rect.height);

      const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
      const prevZoom = zoom;
      applyEditorZoom(zoom * factor);
      if (zoom === prevZoom) return;

      const newRect = wrapper.getBoundingClientRect();
      const targetClientX = newRect.left + relX * newRect.width;
      const targetClientY = newRect.top + relY * newRect.height;
      stage.scrollLeft += targetClientX - e.clientX;
      stage.scrollTop += targetClientY - e.clientY;
    } else if (e.shiftKey) {
      e.preventDefault();
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      stage.scrollLeft += delta;
    }
  }, { passive: false });
}
