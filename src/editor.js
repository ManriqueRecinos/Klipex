const canvas = document.getElementById('editor-canvas');
const ctx = canvas.getContext('2d');
const textInput = document.getElementById('text-input');
const toastEl = document.getElementById('toast');
const strokeInput = document.getElementById('stroke-width');

let baseImage = null;
let currentTool = 'arrow';
let currentColor = '#ef4444';
let currentWidth = 4;
let isDrawing = false;
let startX = 0;
let startY = 0;
let snapshot = null;
const history = [];
const redoStack = [];

function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.remove('hidden');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    toastEl.classList.add('hidden');
  }, 2200);
}

function saveHistory() {
  if (canvas.width === 0 || canvas.height === 0) return;
  history.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
  redoStack.length = 0;
  if (history.length > 30) {
    history.shift();
  }
}

function undo() {
  if (history.length > 1) {
    const popped = history.pop();
    redoStack.push(popped);
    const prev = history[history.length - 1];
    ctx.putImageData(prev, 0, 0);
  }
}

function redo() {
  if (redoStack.length > 0) {
    const next = redoStack.pop();
    history.push(next);
    ctx.putImageData(next, 0, 0);
  }
}

function clearAnnotations() {
  if (!baseImage) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(baseImage, 0, 0);
  history.length = 0;
  redoStack.length = 0;
  saveHistory();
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

function drawArrow(fromX, fromY, toX, toY) {
  const headLength = Math.max(12, currentWidth * 3.5);
  const angle = Math.atan2(toY - fromY, toX - fromX);

  ctx.save();
  ctx.strokeStyle = currentColor;
  ctx.fillStyle = currentColor;
  ctx.lineWidth = currentWidth;
  ctx.lineCap = 'round';

  ctx.beginPath();
  ctx.moveTo(fromX, fromY);
  ctx.lineTo(toX, toY);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(toX, toY);
  ctx.lineTo(
    toX - headLength * Math.cos(angle - Math.PI / 6),
    toY - headLength * Math.sin(angle - Math.PI / 6)
  );
  ctx.lineTo(
    toX - headLength * Math.cos(angle + Math.PI / 6),
    toY - headLength * Math.sin(angle + Math.PI / 6)
  );
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawRect(x1, y1, x2, y2) {
  ctx.save();
  ctx.strokeStyle = currentColor;
  ctx.lineWidth = currentWidth;
  ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);
  ctx.restore();
}

// Receive screenshot from main process
window.electronAPI.onScreenshotCaptured((dataUrl) => {
  const img = new Image();
  img.onload = () => {
    baseImage = img;
    canvas.width = img.width;
    canvas.height = img.height;
    ctx.drawImage(img, 0, 0);
    history.length = 0;
    saveHistory();
  };
  img.src = dataUrl;
});

// Tool selection
document.querySelectorAll('.tool-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tool-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    currentTool = btn.dataset.tool;
  });
});

// Color selection
document.querySelectorAll('.color-dot').forEach((dot) => {
  dot.addEventListener('click', () => {
    document.querySelectorAll('.color-dot').forEach((d) => d.classList.remove('active'));
    dot.classList.add('active');
    currentColor = dot.dataset.color;
  });
});

strokeInput.addEventListener('input', (e) => {
  currentWidth = Number(e.target.value);
});

// Canvas mouse events
canvas.addEventListener('mousedown', (e) => {
  const { x, y } = getCanvasCoords(e);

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

  isDrawing = true;
  startX = x;
  startY = y;
  snapshot = ctx.getImageData(0, 0, canvas.width, canvas.height);

  if (currentTool === 'pen' || currentTool === 'highlighter') {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.strokeStyle = currentColor;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (currentTool === 'highlighter') {
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = currentWidth * 3;
    } else {
      ctx.lineWidth = currentWidth;
    }
  }
});

canvas.addEventListener('mousemove', (e) => {
  if (!isDrawing) return;
  const { x, y } = getCanvasCoords(e);

  if (currentTool === 'pen' || currentTool === 'highlighter') {
    ctx.lineTo(x, y);
    ctx.stroke();
  } else {
    ctx.putImageData(snapshot, 0, 0);
    if (currentTool === 'arrow') {
      drawArrow(startX, startY, x, y);
    } else if (currentTool === 'rect') {
      drawRect(startX, startY, x, y);
    }
  }
});

canvas.addEventListener('mouseup', () => {
  if (!isDrawing) return;
  isDrawing = false;
  if (currentTool === 'pen' || currentTool === 'highlighter') {
    ctx.restore();
  }
  saveHistory();
});

// Text input commit
textInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    const text = textInput.value.trim();
    if (text) {
      const x = Number(textInput.dataset.canvasX);
      const y = Number(textInput.dataset.canvasY);
      ctx.save();
      ctx.fillStyle = currentColor;
      ctx.font = `600 ${Math.max(18, currentWidth * 4)}px sans-serif`;
      ctx.fillText(text, x, y);
      ctx.restore();
      saveHistory();
    }
    textInput.classList.add('hidden');
  } else if (e.key === 'Escape') {
    textInput.classList.add('hidden');
  }
});

// Actions
async function handleCopy() {
  const dataUrl = canvas.toDataURL('image/png');
  const res = await window.electronAPI.copyImage(dataUrl);
  if (res.ok) {
    showToast('Captura copiada al portapapeles');
  } else {
    showToast('Error al copiar la captura');
  }
}

async function handleSave() {
  const dataUrl = canvas.toDataURL('image/png');
  const res = await window.electronAPI.saveImage(dataUrl);
  if (res.ok) {
    showToast('Captura guardada correctamente');
  } else if (!res.canceled) {
    showToast('Error al guardar la captura');
  }
}

document.getElementById('btn-undo').addEventListener('click', undo);
document.getElementById('btn-clear').addEventListener('click', clearAnnotations);
document.getElementById('btn-copy').addEventListener('click', handleCopy);
document.getElementById('btn-save').addEventListener('click', handleSave);
document.getElementById('btn-close').addEventListener('click', () => {
  window.electronAPI.closeEditor();
});

// Keyboard shortcuts
document.addEventListener('keydown', (e) => {
  if (document.activeElement === textInput) return;

  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    undo();
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
    e.preventDefault();
    redo();
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
    e.preventDefault();
    handleCopy();
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault();
    handleSave();
  } else if (e.key === 'Escape') {
    window.electronAPI.closeEditor();
  }
});
