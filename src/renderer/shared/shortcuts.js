'use strict';

/**
 * Atajos de teclado: lógica pura compartida por la vista de Configuraciones y el
 * proceso principal (que vuelve a validar todo lo que recibe).
 * Formato de almacenamiento: acelerador de Electron, p. ej. "CommandOrControl+Shift+S".
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.KlipexShortcuts = api;
})(typeof self !== 'undefined' ? self : this, () => {
  const MODIFIER_ORDER = ['CommandOrControl', 'Alt', 'Shift', 'Super'];
  const MOUSE_KEYS = ['LeftClick', 'MiddleClick', 'RightClick'];
  const FUNCTION_KEY_RE = /^F([1-9]|1\d|2[0-4])$/;

  /** Teclas que usa la barra de grabación mientras está abierta. */
  const RECORDING_KEYS = ['F9', 'F10', 'F11', 'Escape'];
  /** Combinaciones del sistema que no se deben secuestrar de forma global. */
  const SYSTEM_RESERVED = ['CommandOrControl+C', 'CommandOrControl+V', 'CommandOrControl+X', 'CommandOrControl+Z',
    'CommandOrControl+Y', 'CommandOrControl+A', 'CommandOrControl+S', 'CommandOrControl+W', 'CommandOrControl+Q',
    'Alt+F4', 'Alt+Tab', 'CommandOrControl+Alt+Delete'];
  /** Teclas que ya usan el recorte/editor para otras funciones. */
  const TOOL_RESERVED = ['Q', 'Z', 'Delete', 'Backspace', 'Escape', 'Enter', 'Space'];

  const GLOBAL_FIELDS = ['captureShortcut', 'fullScreenShortcut', 'videoScreenShortcut', 'videoRegionShortcut'];

  function parse(accel) {
    const parts = String(accel || '').split('+').map((p) => p.trim()).filter(Boolean);
    const mods = [];
    let key = '';
    parts.forEach((p) => {
      const canon = /^(cmdorctrl|commandorcontrol|ctrl|control|cmd|command)$/i.test(p) ? 'CommandOrControl'
        : /^(alt|option)$/i.test(p) ? 'Alt'
          : /^shift$/i.test(p) ? 'Shift'
            : /^(super|meta|win)$/i.test(p) ? 'Super' : null;
      if (canon) {
        if (!mods.includes(canon)) mods.push(canon);
      } else {
        key = p.length === 1 ? p.toUpperCase() : p;
      }
    });
    mods.sort((a, b) => MODIFIER_ORDER.indexOf(a) - MODIFIER_ORDER.indexOf(b));
    return { mods, key };
  }

  /** Forma canónica para comparar (orden fijo de modificadores, tecla en mayúsculas). */
  function normalize(accel) {
    const { mods, key } = parse(accel);
    return [...mods, key].filter(Boolean).join('+');
  }

  /** Texto legible: "Ctrl + Shift + S" en Windows/Linux, "⌘ ⇧ S" en macOS. */
  function format(accel, platform = 'win32') {
    const { mods, key } = parse(accel);
    const mac = platform === 'darwin';
    const names = mac
      ? { CommandOrControl: '⌘', Alt: '⌥', Shift: '⇧', Super: '⌃' }
      : { CommandOrControl: 'Ctrl', Alt: 'Alt', Shift: 'Shift', Super: 'Win' };
    const keyNames = { LeftClick: '🖱 L', MiddleClick: '🖱 M', RightClick: '🖱 R', Return: 'Enter', Escape: 'Esc', Space: 'Space' };
    const parts = [...mods.map((m) => names[m]), keyNames[key] || key].filter(Boolean);
    return parts.join(mac ? ' ' : ' + ');
  }

  /**
   * Valida un atajo según su tipo. Devuelve null si es válido o una clave i18n de error.
   * kind: 'global' (atajos del sistema), 'queue' (recorte, admite clic), 'tool' (una tecla).
   */
  function validate(accel, kind) {
    const { mods, key } = parse(accel);
    if (!key) return 'shortcuts.error_no_key';
    if (kind === 'tool') {
      if (mods.length) return 'shortcuts.error_tool_single_key';
      if (TOOL_RESERVED.includes(key)) return 'shortcuts.error_reserved';
      return null;
    }
    if (kind === 'queue') {
      if (MOUSE_KEYS.includes(key) && !mods.length) return 'shortcuts.error_needs_modifier';
      return null;
    }
    if (MOUSE_KEYS.includes(key)) return 'shortcuts.error_mouse_not_global';
    if (!mods.length && !FUNCTION_KEY_RE.test(key) && key !== 'PrintScreen') return 'shortcuts.error_needs_modifier';
    const norm = normalize(accel);
    if (RECORDING_KEYS.includes(norm)) return 'shortcuts.error_recording_reserved';
    if (SYSTEM_RESERVED.map(normalize).includes(norm)) return 'shortcuts.error_system_reserved';
    if (mods.length === 1 && mods[0] === 'Shift') return 'shortcuts.error_shift_only';
    return null;
  }

  /** Devuelve { campo: campoConElQueChoca } para atajos repetidos dentro de un mismo grupo. */
  function findConflicts(map) {
    const seen = new Map();
    const conflicts = {};
    Object.entries(map).forEach(([field, accel]) => {
      if (!accel) return;
      const norm = normalize(accel).toLowerCase();
      if (seen.has(norm)) {
        conflicts[field] = seen.get(norm);
        conflicts[seen.get(norm)] = field;
      } else {
        seen.set(norm, field);
      }
    });
    return conflicts;
  }

  /** Convierte un KeyboardEvent en acelerador (null mientras solo hay modificadores). */
  function fromKeyboardEvent(e) {
    const code = e.code || '';
    const special = {
      Space: 'Space', Enter: 'Return', NumpadEnter: 'Return', Escape: 'Escape', Tab: 'Tab', Backspace: 'Backspace',
      Delete: 'Delete', Insert: 'Insert', Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown',
      ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', PrintScreen: 'PrintScreen',
      Minus: '-', Equal: '=', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'",
      BracketLeft: '[', BracketRight: ']', Backslash: '\\', Backquote: '`'
    };
    let key = null;
    if (/^Key[A-Z]$/.test(code)) key = code.slice(3);
    else if (/^Digit\d$/.test(code)) key = code.slice(5);
    else if (/^Numpad\d$/.test(code)) key = `num${code.slice(6)}`;
    else if (/^F\d{1,2}$/.test(code)) key = code;
    else if (special[code]) key = special[code];
    if (!key) return null;
    const mods = [];
    if (e.ctrlKey || e.metaKey) mods.push('CommandOrControl');
    if (e.altKey) mods.push('Alt');
    if (e.shiftKey) mods.push('Shift');
    return [...mods, key].join('+');
  }

  function fromMouseEvent(e) {
    const btn = { 0: 'LeftClick', 1: 'MiddleClick', 2: 'RightClick' }[e.button];
    if (!btn) return null;
    const mods = [];
    if (e.ctrlKey || e.metaKey) mods.push('CommandOrControl');
    if (e.altKey) mods.push('Alt');
    if (e.shiftKey) mods.push('Shift');
    return [...mods, btn].join('+');
  }

  return { GLOBAL_FIELDS, RECORDING_KEYS, parse, normalize, format, validate, findConflicts, fromKeyboardEvent, fromMouseEvent };
});
