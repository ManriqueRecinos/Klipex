'use strict';

const { SEND, INVOKE, EVENTS } = require('../ipc/channels');
const { validators: v } = require('../ipc/validators');
const { windowOptions } = require('../views/windowOptions');

const COUNTDOWN_SECONDS = 3;

/**
 * Grabación de video: selección de pantalla/región, barra de control (F9/F10/F11/Esc),
 * cuenta regresiva, grabación en la ventana oculta "recorder" y post-proceso.
 */
class VideoController {
  constructor({ windows, screen, capture, captureController, shortcuts, settings, files, dialog }) {
    Object.assign(this, { windows, screen, capture, captureController, shortcuts, settings, files, dialog });
    this.recording = false;
    this.paused = false;
    this.countingDown = false;
    this.pending = null;
    captureController.onPickVideoSource = (sourceId) => this.prepare({ sourceId, region: null });
  }

  status(payload) {
    this.windows.broadcast(EVENTS.VIDEO_STATUS, payload);
  }

  /** Atajo de inicio: si ya se graba, detiene; si no, inicia el flujo del modo pedido. */
  async start(mode = 'screen') {
    if (this.recording) {
      this.stop();
      return;
    }
    if (mode === 'region') {
      this.openRegionSelector();
      return;
    }
    const sources = await this.capture.getSources({ width: 320, height: 180 });
    if (!sources.length) return;
    if (sources.length > 1) {
      const screens = sources.map((s) => ({ id: s.id, name: s.name, thumbnail: s.thumbnail.toDataURL() }));
      this.captureController.openPicker(screens, 'video');
      return;
    }
    await this.prepare({ sourceId: sources[0].id, region: null });
  }

  openRegionSelector() {
    this.windows.close('videoRegion');
    this.windows.close('recIndicator');
    this.windows.open('videoRegion', { view: 'video-region', options: windowOptions.videoRegion(this.screen.getPrimaryDisplay().bounds) });
  }

  async onRegionSelected(region) {
    const win = this.windows.get('videoRegion');
    if (win) {
      win.setIgnoreMouseEvents(true);
      win.setContentProtection(true);
    }
    const sources = await this.capture.getSources();
    if (!sources.length) return;
    await this.prepare({ sourceId: sources[0].id, region });
  }

  ensureRecorder() {
    const existing = this.windows.get('recorder');
    if (existing) return Promise.resolve(existing);
    return new Promise((resolve) => {
      const win = this.windows.open('recorder', { options: windowOptions.recorder(), webPreferences: { backgroundThrottling: false } });
      win.webContents.on('console-message', (_e, level, msg) => {
        if (level >= 2) console.error('[recorder]', msg);
      });
      win.webContents.once('did-finish-load', () => resolve(win));
    });
  }

  async prepare({ sourceId, region }) {
    await this.ensureRecorder();
    this.pending = { sourceId, region, videoSettings: this.settings.get().videoSettings };
    this.recording = false;
    this.paused = false;
    this.showIndicator();
    this.shortcuts.setTemporary([
      ['F9', () => this.beginCountdown()],
      ['F10', () => this.togglePause()],
      ['F11', () => this.recording && this.stop()],
      ['Escape', () => !this.recording && !this.countingDown && this.dismiss()]
    ]);
  }

  showIndicator() {
    const existing = this.windows.get('recIndicator');
    if (existing) {
      existing.showInactive();
      return;
    }
    const win = this.windows.open('recIndicator', {
      view: 'rec-indicator',
      options: windowOptions.recIndicator(this.screen.getPrimaryDisplay().workArea)
    });
    win.setAlwaysOnTop(true, 'screen-saver');
    win.setContentProtection(true);
  }

  dismiss() {
    this.shortcuts.clearTemporary();
    this.pending = null;
    this.paused = false;
    this.windows.close('recIndicator');
    this.windows.close('videoRegion');
  }

  beginCountdown() {
    if (!this.pending || this.recording || this.countingDown) return;
    this.countingDown = true;
    const area = this.screen.getPrimaryDisplay().workArea;
    const reg = this.pending.region;
    const point = reg
      ? { x: Math.round(reg.x + (reg.w - 180) / 2), y: Math.round(reg.y + (reg.h - 180) / 2) }
      : { x: area.x + Math.round((area.width - 180) / 2), y: area.y + Math.round((area.height - 180) / 2) };
    const cd = this.windows.open('countdown', { query: { from: String(COUNTDOWN_SECONDS) }, options: windowOptions.countdown(point) });
    cd.setAlwaysOnTop(true, 'screen-saver');
    cd.setIgnoreMouseEvents(true);
    cd.setContentProtection(true);
    this.status({ countdown: COUNTDOWN_SECONDS });
    setTimeout(() => {
      this.windows.close('countdown');
      this.countingDown = false;
      if (!this.pending) return;
      this.recording = true;
      this.paused = false;
      this.status({ recording: true, paused: false });
      this.windows.send('recorder', EVENTS.RECORDER_START, this.pending);
    }, COUNTDOWN_SECONDS * 1000);
  }

  togglePause() {
    if (!this.recording) return;
    this.paused = !this.paused;
    this.windows.send('recorder', EVENTS.RECORDER_PAUSE);
    this.status({ recording: true, paused: this.paused });
  }

  stop() {
    this.windows.send('recorder', EVENTS.RECORDER_STOP);
    this.recording = false;
    this.dismiss();
    this.status({ recording: false });
  }

  async onRecordingSaved(buffer) {
    this.recording = false;
    this.dismiss();
    if (!buffer) {
      this.status({ recording: false });
      this.dialog.showMessageBox({ type: 'info', title: 'Klipex', message: 'No se ha capturado nada (grabación menor a 1 segundo).' });
      return { ok: false, tooShort: true };
    }
    const videoId = await this.files.store(buffer);
    this.status({ recording: false, videoId });
    const win = this.windows.open('videoPreview', { view: 'video-preview', query: { video: videoId }, options: windowOptions.videoPreview() });
    win.setMenuBarVisibility(false);
    return { ok: true, videoId };
  }

  openEditor(videoId) {
    const win = this.windows.open(`videoEditor:${videoId}`, { view: 'video-editor', query: { video: videoId }, options: windowOptions.videoEditor() });
    win.setMenuBarVisibility(false);
  }

  parentOf(event) {
    return this.windows.get(this.windows.nameOf(event.sender)) || undefined;
  }

  register(router) {
    router.on(SEND.VIDEO_START_SCREEN, [], () => this.start('screen'));
    router.on(SEND.VIDEO_START_REGION, [], () => this.start('region'));
    router.on(SEND.VIDEO_BEGIN_NOW, [], () => this.beginCountdown());
    router.on(SEND.VIDEO_PAUSE, [], () => this.togglePause());
    router.on(SEND.VIDEO_STOP, [], () => this.recording && this.stop());
    router.on(SEND.VIDEO_REGION_SELECTED, [v.region], (_e, region) => this.onRegionSelected(region), { from: ['videoRegion'] });
    router.on(SEND.VIDEO_REGION_CANCEL, [], () => this.windows.close('videoRegion'), { from: ['videoRegion'] });
    router.on(SEND.VIDEO_OPEN_EDITOR, [v.videoId], (_e, id) => this.openEditor(id), { from: ['videoPreview'] });
    router.handle(INVOKE.VIDEO_SAVE, [v.videoBuffer], (_e, buffer) => this.onRecordingSaved(buffer), { from: ['recorder'] });
    router.handle(INVOKE.VIDEO_SAVE_FINAL, [v.videoId, v.videoExtension], (e, id, ext) => this.files.saveAs(id, ext, this.parentOf(e)));
    router.handle(INVOKE.VIDEO_DISCARD, [v.videoId], (_e, id) => this.files.discard(id), { rejected: false });
    router.handle(INVOKE.VIDEO_EXPORT, [v.requiredVideoBuffer, v.videoExtension], (e, buffer, ext) => this.files.exportBuffer(buffer, ext, this.parentOf(e)));
  }
}

module.exports = { VideoController };
