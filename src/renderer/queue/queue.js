'use strict';

const track = document.getElementById('track');
const countLabel = document.getElementById('count-label');
let currentDict = window.applyKlipexI18n('es');

function render(items) {
  const list = Array.isArray(items) ? items : [];
  countLabel.textContent = list.length === 1
    ? currentDict.queue_count_single
    : currentDict.queue_count_plural.replace('{n}', String(list.length));

  track.innerHTML = '';
  if (list.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    empty.textContent = currentDict.queue_empty;
    track.appendChild(empty);
    return;
  }

  const frag = document.createDocumentFragment();
  list.forEach((item, idx) => {
    const card = document.createElement('div');
    card.className = 'card';
    card.innerHTML = `
      <img src="${item.dataUrl}" alt="#${idx + 1}" />
      <span class="order-badge">#${idx + 1}</span>
      <div class="hover-actions">
        <button class="action-btn edit">${currentDict.queue_edit}</button>
        <button class="action-btn delete">${currentDict.queue_delete}</button>
      </div>
    `;
    card.addEventListener('click', (e) => {
      if (e.target.closest('.delete')) return;
      window.electronAPI.editQueueItem(item.id);
    });
    card.querySelector('.delete').addEventListener('click', (e) => {
      e.stopPropagation();
      window.electronAPI.removeQueueItem(item.id);
    });
    frag.appendChild(card);
  });
  track.appendChild(frag);
}

document.getElementById('btn-prev').addEventListener('click', () => {
  requestAnimationFrame(() => { track.scrollLeft -= 222; });
});
document.getElementById('btn-next').addEventListener('click', () => {
  requestAnimationFrame(() => { track.scrollLeft += 222; });
});

window.electronAPI.onQueueUpdated((items) => render(items));
window.electronAPI.onSettingsUpdated((s) => {
  currentDict = window.applyKlipexI18n(s?.language || 'es');
  window.electronAPI.listQueue().then(render);
});

(async () => {
  const s = await window.electronAPI.getSettings();
  currentDict = window.applyKlipexI18n(s?.language || 'es');
  const items = await window.electronAPI.listQueue();
  render(items);
})();
