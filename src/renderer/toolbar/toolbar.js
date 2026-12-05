'use strict';

const queueBadge = document.getElementById('queue-badge');
function updateBadge(items) {
  const count = Array.isArray(items) ? items.length : 0;
  queueBadge.textContent = count > 9 ? '9+' : String(count);
  queueBadge.hidden = count === 0;
}

document.getElementById('btn-capture').addEventListener('click', () => window.electronAPI.triggerCapture());
const btnRecord = document.getElementById('btn-record');
btnRecord.addEventListener('click', () => window.electronAPI.startVideoScreen());
if (window.electronAPI.onVideoStatus) {
  window.electronAPI.onVideoStatus((st) => {
    const rec = Boolean(st && st.recording);
    btnRecord.style.background = rec ? '#dc2626' : '';
    btnRecord.style.borderColor = rec ? '#ef4444' : '';
    btnRecord.style.color = rec ? '#ffffff' : '';
    btnRecord.title = rec ? 'Detener grabación' : 'Grabar video / Detener';
  });
}
document.getElementById('btn-editor').addEventListener('click', () => window.electronAPI.openEditor());
document.getElementById('btn-queue').addEventListener('click', () => window.electronAPI.openQueue());
document.getElementById('btn-settings').addEventListener('click', () => window.electronAPI.openSettings());
document.getElementById('btn-minimize').addEventListener('click', () => window.electronAPI.minimizeToolbar());
document.getElementById('btn-quit').addEventListener('click', () => window.electronAPI.quitApp());

window.electronAPI.onQueueUpdated(updateBadge);
window.electronAPI.onSettingsUpdated((s) => window.applyKlipexI18n(s?.language || 'es'));
window.electronAPI.getSettings().then((s) => window.applyKlipexI18n(s?.language || 'es'));
window.electronAPI.listQueue().then(updateBadge);
