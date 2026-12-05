'use strict';

let mediaRecorder = null;
let recordedChunks = [];
let activeStream = null;
let rafId = null;
let recordStartTime = 0;

const BITRATES = { low: 1500000, medium: 4000000, high: 8000000 };
const RES_MAX = { '720p': { w: 1280, h: 720 }, '1080p': { w: 1920, h: 1080 }, native: null };

async function startRecording({ sourceId, videoSettings, region }) {
  stopRecordingInternal();
  const fps = Number(videoSettings?.fps) || 30;
  const bitrate = BITRATES[videoSettings?.bitrate] || BITRATES.medium;
  const res = RES_MAX[videoSettings?.resolution] || null;

  const videoConstraints = {
    mandatory: {
      chromeMediaSource: 'desktop',
      chromeMediaSourceId: sourceId
    }
  };

  const audioMode = videoSettings?.audio || 'none';
  let audioConstraint = false;
  if (audioMode === 'system') {
    audioConstraint = {
      mandatory: {
        chromeMediaSource: 'desktop',
        chromeMediaSourceId: sourceId
      }
    };
  }

  activeStream = await navigator.mediaDevices.getUserMedia({
    audio: audioConstraint,
    video: videoConstraints
  });

  let recordStream = activeStream;
  if (region && region.w > 10 && region.h > 10) {
    const videoEl = document.createElement('video');
    videoEl.srcObject = activeStream;
    videoEl.muted = true;
    await new Promise((res) => {
      videoEl.onloadedmetadata = () => res();
      videoEl.play().catch(res);
    });

    const dpr = window.devicePixelRatio || 1;
    const rx = Math.round(region.x * dpr);
    const ry = Math.round(region.y * dpr);
    const rw = Math.round(region.w * dpr);
    const rh = Math.round(region.h * dpr);

    const canvas = document.createElement('canvas');
    canvas.width = rw;
    canvas.height = rh;
    const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
    const frameInterval = 1000 / fps;
    let lastDraw = 0;

    function drawFrame(now) {
      if (!lastDraw || now - lastDraw >= frameInterval) {
        lastDraw = now;
        ctx.drawImage(videoEl, rx, ry, rw, rh, 0, 0, rw, rh);
      }
      rafId = requestAnimationFrame(drawFrame);
    }
    rafId = requestAnimationFrame(drawFrame);
    const canvasStream = canvas.captureStream(fps);
    recordStream = new MediaStream([
      ...canvasStream.getVideoTracks(),
      ...activeStream.getAudioTracks()
    ]);
  }

  recordedChunks = [];
  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';

  mediaRecorder = new MediaRecorder(recordStream, { mimeType, videoBitsPerSecond: bitrate });
  mediaRecorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) recordedChunks.push(e.data);
  };
  mediaRecorder.onstop = async () => {
    const elapsed = Date.now() - recordStartTime;
    if (elapsed < 1000 || recordedChunks.length === 0) {
      cleanupStream();
      await window.electronAPI.saveVideoRecording(null);
      return;
    }
    const blob = new Blob(recordedChunks, { type: 'video/webm' });
    const buffer = await blob.arrayBuffer();
    await window.electronAPI.saveVideoRecording(buffer);
    cleanupStream();
  };
  recordStartTime = Date.now();
  mediaRecorder.start(250);
}

function cleanupStream() {
  if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
  if (activeStream) {
    activeStream.getTracks().forEach((t) => t.stop());
    activeStream = null;
  }
  mediaRecorder = null;
}

function stopRecordingInternal() {
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    try { mediaRecorder.requestData(); } catch {}
    mediaRecorder.stop();
  } else {
    cleanupStream();
  }
}

window.electronAPI.onRecorderStart((opts) => {
  startRecording(opts).catch((err) => {
    console.error('Recorder error:', err?.name, err?.message, err);
    cleanupStream();
    window.electronAPI.stopVideo();
  });
});
window.electronAPI.onRecorderPause(() => {
  if (!mediaRecorder) return;
  if (mediaRecorder.state === 'recording') mediaRecorder.pause();
  else if (mediaRecorder.state === 'paused') mediaRecorder.resume();
});
window.electronAPI.onRecorderStop(() => stopRecordingInternal());
