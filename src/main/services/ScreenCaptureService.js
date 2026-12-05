'use strict';

/**
 * Acceso a las pantallas (desktopCapturer) y al permiso de grabación en macOS.
 * No conoce ventanas: el controlador decide qué ocultar antes de capturar.
 */
class ScreenCaptureService {
  constructor({ desktopCapturer, screen, systemPreferences, dialog, shell, t = (k) => k, platform = process.platform }) {
    Object.assign(this, { desktopCapturer, screen, systemPreferences, dialog, shell, t, platform });
  }

  async ensurePermission() {
    if (this.platform !== 'darwin') return true;
    if (this.systemPreferences.getMediaAccessStatus('screen') === 'granted') return true;
    const { response } = await this.dialog.showMessageBox({
      type: 'info',
      title: this.t('dialogs.mac_permission_title'),
      message: this.t('dialogs.mac_permission_message'),
      detail: this.t('dialogs.mac_permission_detail'),
      buttons: [this.t('dialogs.mac_permission_open'), this.t('common.cancel')],
      defaultId: 0,
      cancelId: 1
    });
    if (response === 0) {
      this.shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture');
    }
    return false;
  }

  displayUnderCursor() {
    return this.screen.getDisplayNearestPoint(this.screen.getCursorScreenPoint());
  }

  displayCount() {
    return this.screen.getAllDisplays().length;
  }

  async getSources(thumbnailSize = { width: 0, height: 0 }) {
    return (await this.desktopCapturer.getSources({ types: ['screen'], thumbnailSize })) || [];
  }

  /** Captura un monitor a resolución nativa y devuelve un data URL JPEG. */
  async captureDisplay(display = this.screen.getPrimaryDisplay(), sourceId = null) {
    const scale = display.scaleFactor || 1;
    const sources = await this.getSources({
      width: Math.round(display.size.width * scale),
      height: Math.round(display.size.height * scale)
    });
    const match =
      (sourceId && sources.find((s) => s.id === sourceId)) ||
      sources.find((s) => String(s.display_id) === String(display.id)) ||
      sources[0];
    if (!match || match.thumbnail.isEmpty()) return null;
    return `data:image/jpeg;base64,${match.thumbnail.toJPEG(95).toString('base64')}`;
  }

  /** Miniaturas para el selector de pantallas. */
  async listScreens(thumbnailSize = { width: 420, height: 260 }) {
    const sources = await this.getSources(thumbnailSize);
    return sources.map((s) => ({ id: s.id, name: s.name, thumbnail: s.thumbnail.toDataURL() }));
  }
}

module.exports = { ScreenCaptureService };
