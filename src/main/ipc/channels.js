'use strict';

/**
 * Contrato IPC. El preload (sandbox, no puede hacer require de archivos locales)
 * repite estos nombres; tests/ipc-contract.test.js comprueba que coincidan.
 */

/** Renderer → main sin respuesta (ipcRenderer.send). */
const SEND = Object.freeze({
  TRIGGER_CAPTURE: 'trigger-capture',
  TRIGGER_FULLSCREEN: 'trigger-fullscreen',
  CHECK_UPDATES: 'check-updates',
  MINIMIZE_TOOLBAR: 'minimize-toolbar',
  QUIT_APP: 'quit-app',
  CLOSE_EDITOR: 'close-editor',
  EDITOR_MINIMIZE: 'editor-minimize',
  EDITOR_MAXIMIZE: 'editor-maximize',
  CROP_READY: 'crop-ready',
  CROP_COMPLETE: 'crop-complete',
  CROP_CANCEL: 'crop-cancel',
  QUEUE_ADD: 'queue-add',
  QUEUE_REMOVE: 'queue-remove',
  QUEUE_CLEAR: 'queue-clear',
  PICKER_SELECT: 'picker-select',
  PICKER_CANCEL: 'picker-cancel',
  SETTINGS_OPEN: 'settings:open',
  SETTINGS_PAUSE_SHORTCUTS: 'settings:pause-shortcuts',
  QUEUE_OPEN: 'queue:open',
  EDITOR_OPEN: 'editor:open',
  VIDEO_START_SCREEN: 'video:start-screen',
  VIDEO_START_REGION: 'video:start-region',
  VIDEO_BEGIN_NOW: 'video:begin-now',
  VIDEO_PAUSE: 'video:pause',
  VIDEO_REGION_SELECTED: 'video:region-selected',
  VIDEO_REGION_CANCEL: 'video:region-cancel',
  VIDEO_STOP: 'video:stop',
  VIDEO_OPEN_EDITOR: 'video:open-editor',
  UPDATE_READY: 'update:ready',
  UPDATE_ACTION: 'update:action'
});

/** Renderer → main con respuesta (ipcRenderer.invoke). */
const INVOKE = Object.freeze({
  COPY_IMAGE: 'copy-image',
  SAVE_IMAGE: 'save-image',
  COPY_TEXT: 'clipboard:write-text',
  OCR_EXTRACT: 'ocr:extract',
  SETTINGS_GET: 'settings:get',
  SETTINGS_UPDATE: 'settings:update',
  SETTINGS_DEFAULTS: 'settings:defaults',
  BUG_SUBMIT: 'bug:submit',
  QUEUE_LIST: 'queue:list',
  QUEUE_EDIT: 'queue:edit',
  QUEUE_DELETE: 'queue:remove',
  VIDEO_SAVE: 'video:save',
  VIDEO_SAVE_FINAL: 'video:save-final',
  VIDEO_DISCARD: 'video:discard',
  VIDEO_EXPORT: 'video:export'
});

/** Main → renderer. */
const EVENTS = Object.freeze({
  SCREENSHOT_CAPTURED: 'screenshot-captured',
  CROP_INIT: 'crop-init',
  QUEUE_UPDATED: 'queue-updated',
  PICKER_INIT: 'picker-init',
  SETTINGS_UPDATED: 'settings:updated',
  VIDEO_STATUS: 'video:status',
  RECORDER_START: 'recorder:start',
  RECORDER_PAUSE: 'recorder:pause',
  RECORDER_STOP: 'recorder:stop',
  UPDATE_INIT: 'update:init',
  UPDATE_STATE: 'update:state'
});

const MEDIA_SCHEME = 'klipex-media';

module.exports = { SEND, INVOKE, EVENTS, MEDIA_SCHEME };
