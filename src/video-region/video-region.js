'use strict';

const box = document.getElementById('box');
let sx = 0, sy = 0, dragging = false;

window.addEventListener('mousedown', (e) => {
  if (e.button !== 0) return;
  dragging = true;
  document.body.style.background = 'transparent';
  sx = e.clientX;
  sy = e.clientY;
  box.style.left = `${sx}px`;
  box.style.top = `${sy}px`;
  box.style.width = '0px';
  box.style.height = '0px';
  box.style.display = 'block';
});

window.addEventListener('mousemove', (e) => {
  if (!dragging) return;
  const x = Math.min(sx, e.clientX);
  const y = Math.min(sy, e.clientY);
  const w = Math.abs(e.clientX - sx);
  const h = Math.abs(e.clientY - sy);
  box.style.left = `${x}px`;
  box.style.top = `${y}px`;
  box.style.width = `${w}px`;
  box.style.height = `${h}px`;
});

window.addEventListener('mouseup', (e) => {
  if (!dragging) return;
  dragging = false;
  const x = Math.min(sx, e.clientX);
  const y = Math.min(sy, e.clientY);
  const w = Math.abs(e.clientX - sx);
  const h = Math.abs(e.clientY - sy);
  if (w > 15 && h > 15) {
    document.documentElement.style.background = 'transparent';
    document.body.style.background = 'transparent';
    document.body.style.pointerEvents = 'none';
    document.getElementById('hint').style.display = 'none';
    box.style.background = 'transparent';
    box.style.boxShadow = 'none';
    window.electronAPI.selectVideoRegion({ x, y, w, h });
  } else {
    window.electronAPI.cancelVideoRegion();
  }
});

// Alt no debe activar el menú de la ventana (que permite moverla con el teclado).
const swallowAlt = (e) => { if (e.key === 'Alt') e.preventDefault(); };
window.addEventListener('keydown', swallowAlt, { capture: true });
window.addEventListener('keyup', swallowAlt, { capture: true });

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') window.electronAPI.cancelVideoRegion();
});
