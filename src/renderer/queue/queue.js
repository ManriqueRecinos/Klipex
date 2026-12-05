'use strict';

const I18n = window.KlipexI18n;
const track = document.getElementById('track');
const countLabel = document.getElementById('count-label');
let lastItems = [];

function render(items) {
  const list = Array.isArray(items) ? items : [];
  lastItems = list;
  countLabel.textContent = I18n.t('queue.count', { count: list.length });

  track.replaceChildren();
  if (list.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    empty.textContent = I18n.t('queue.empty');
    track.appendChild(empty);
    return;
  }

  const frag = document.createDocumentFragment();
  list.forEach((item, idx) => {
    const card = document.createElement('div');
    card.className = 'card';
    const img = document.createElement('img');
    if (typeof item.dataUrl === 'string' && item.dataUrl.startsWith('data:image/')) img.src = item.dataUrl;
    img.alt = `#${idx + 1}`;
    const badge = document.createElement('span');
    badge.className = 'order-badge';
    badge.textContent = `#${idx + 1}`;
    const actions = document.createElement('div');
    actions.className = 'hover-actions';
    const editBtn = document.createElement('button');
    editBtn.className = 'action-btn edit';
    editBtn.textContent = I18n.t('queue.edit');
    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'action-btn delete';
    deleteBtn.textContent = I18n.t('queue.delete');
    actions.append(editBtn, deleteBtn);
    card.append(img, badge, actions);
    card.addEventListener('click', (e) => {
      if (e.target.closest('.delete')) return;
      window.electronAPI.editQueueItem(item.id);
    });
    deleteBtn.addEventListener('click', (e) => {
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
I18n.onChange(() => render(lastItems));
window.electronAPI.listQueue().then(render);
