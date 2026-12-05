'use strict';

const dot = document.getElementById('dot');
const recLabel = document.getElementById('rec-label');
const timerEl = document.getElementById('timer');
const btnStart = document.getElementById('btn-start');
const btnPause = document.getElementById('btn-pause');
const btnStop = document.getElementById('btn-stop');

let elapsed = 0;
let intervalId = null;
let paused = false;

function updateTimer() {
  const h = String(Math.floor(elapsed / 3600)).padStart(2, '0');
  const m = String(Math.floor((elapsed % 3600) / 60)).padStart(2, '0');
  const s = String(elapsed % 60).padStart(2, '0');
  timerEl.textContent = `${h}:${m}:${s}`;
}

btnStart.addEventListener('click', () => {
  window.electronAPI.beginPendingVideo();
});
btnPause.addEventListener('click', () => {
  window.electronAPI.pauseVideo();
});
btnStop.addEventListener('click', () => {
  window.electronAPI.stopVideo();
});

window.electronAPI.onVideoStatus((st) => {
  if (!st) return;
  if (st.countdown) {
    btnStart.disabled = true;
    return;
  }
  if (st.recording && !st.paused) {
    dot.className = 'dot recording';
    recLabel.textContent = window.KlipexI18n.t('recIndicator.rec');
    btnStart.disabled = true;
    btnPause.disabled = false;
    btnPause.title = window.KlipexI18n.t('recIndicator.pause');
    btnStop.disabled = false;
    paused = false;
    if (!intervalId) {
      intervalId = setInterval(() => {
        if (!paused) { elapsed += 1; updateTimer(); }
      }, 1000);
    }
  } else if (st.paused) {
    paused = true;
    dot.className = 'dot paused';
    recLabel.textContent = window.KlipexI18n.t('recIndicator.paused');
    btnPause.title = window.KlipexI18n.t('recIndicator.resume');
  }
});
