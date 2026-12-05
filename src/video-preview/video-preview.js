'use strict';

const params = new URLSearchParams(window.location.search);
// Solo se recibe un identificador opaco: el proceso principal resuelve el archivo dentro de video-cache.
const videoId = params.get('video') || '';
const player = document.getElementById('player');
player.crossOrigin = 'anonymous';
player.src = window.electronAPI.videoUrl(videoId);
player.addEventListener('loadedmetadata', () => {
  if (player.duration === Infinity) {
    player.currentTime = 1e101;
    player.ontimeupdate = () => {
      player.ontimeupdate = null;
      player.currentTime = 0;
    };
  }
});

document.getElementById('btn-edit-timeline').addEventListener('click', () => {
  window.electronAPI.openVideoEditor(videoId);
  window.close();
});
document.getElementById('btn-save').addEventListener('click', async () => {
  await window.electronAPI.saveVideoFinal(videoId);
  window.close();
});
document.getElementById('btn-delete').addEventListener('click', async () => {
  await window.electronAPI.discardVideoCache(videoId);
  window.close();
});
