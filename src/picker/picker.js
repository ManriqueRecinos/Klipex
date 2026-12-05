'use strict';

const grid = document.getElementById('screens-grid');

window.electronAPI.onPickerInit((screens) => {
  grid.innerHTML = '';
  screens.forEach((scr, idx) => {
    const card = document.createElement('div');
    card.className = 'card';
    const imgEl = document.createElement('img');
    if (typeof scr.thumbnail === 'string' && scr.thumbnail.startsWith('data:image/png;base64,')) {
      imgEl.src = scr.thumbnail;
    }
    const labelText = typeof scr.name === 'string' && scr.name.trim() ? scr.name : `Pantalla ${idx + 1}`;
    imgEl.alt = labelText;
    const spanEl = document.createElement('span');
    spanEl.textContent = labelText;
    card.appendChild(imgEl);
    card.appendChild(spanEl);
    card.addEventListener('click', () => {
      window.electronAPI.selectDisplay(scr.id);
    });
    grid.appendChild(card);
  });
});

document.getElementById('btn-cancel').addEventListener('click', () => {
  window.electronAPI.cancelPicker();
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    window.electronAPI.cancelPicker();
  }
});
