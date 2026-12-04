// Diccionario ligero de internacionalización (ES / EN) para Klipex
window.KLIPEX_I18N = {
  es: {
    toolbar_drag: 'Arrastrar barra',
    toolbar_capture: 'Capturar recorte',
    toolbar_queue: 'Imágenes en cola',
    toolbar_settings: 'Configuraciones',
    toolbar_minimize: 'Minimizar',
    toolbar_quit: 'Salir',
    settings_title: 'Configuraciones',
    settings_shortcut_label: 'Atajo de recorte',
    settings_fullscreen_shortcut_label: 'Atajo de pantalla completa',
    settings_queue_shortcut_label: 'Atajo para enviar a cola',
    settings_shortcut_hint: 'Haz clic y presiona la combinación (ej. Alt+S o Ctrl+Shift+S)',
    settings_shortcut_recording: 'Presiona teclas...',
    settings_language_label: 'Idioma',
    settings_capture_options: 'Opciones al capturar',
    settings_show_dimensions: 'Mostrar dimensiones (px) durante el recorte',
    settings_show_crosshair: 'Mostrar guías de alineación',
    settings_hide_toolbar: 'Ocultar barra flotante al capturar',
    settings_save: 'Guardar',
    settings_cancel: 'Cancelar',
    settings_saved: 'Configuración guardada',
    settings_shortcut_error: 'No se pudo registrar ese atajo. Prueba otra combinación.',
    queue_title: 'Cola de capturas',
    queue_empty: 'No hay imágenes en cola todavía.',
    queue_edit: 'Editar',
    queue_delete: 'Eliminar',
    queue_clear: 'Vaciar cola',
    queue_count_single: '1 captura',
    queue_count_plural: '{n} capturas'
  },
  en: {
    toolbar_drag: 'Drag toolbar',
    toolbar_capture: 'Capture region',
    toolbar_queue: 'Queued images',
    toolbar_settings: 'Settings',
    toolbar_minimize: 'Minimize',
    toolbar_quit: 'Quit',
    settings_title: 'Settings',
    settings_shortcut_label: 'Region capture shortcut',
    settings_fullscreen_shortcut_label: 'Fullscreen capture shortcut',
    settings_queue_shortcut_label: 'Send to queue shortcut',
    settings_shortcut_hint: 'Click and press a combination (e.g. Alt+S or Ctrl+Shift+S)',
    settings_shortcut_recording: 'Press keys...',
    settings_language_label: 'Language',
    settings_capture_options: 'Capture options',
    settings_show_dimensions: 'Show dimensions (px) while cropping',
    settings_show_crosshair: 'Show alignment crosshair',
    settings_hide_toolbar: 'Hide floating toolbar while capturing',
    settings_save: 'Save',
    settings_cancel: 'Cancel',
    settings_saved: 'Settings saved',
    settings_shortcut_error: 'Could not register that shortcut. Try another combination.',
    queue_title: 'Capture Queue',
    queue_empty: 'No queued images yet.',
    queue_edit: 'Edit',
    queue_delete: 'Delete',
    queue_clear: 'Clear queue',
    queue_count_single: '1 capture',
    queue_count_plural: '{n} captures'
  }
};

window.applyKlipexI18n = function applyKlipexI18n(lang) {
  const dict = window.KLIPEX_I18N[lang] || window.KLIPEX_I18N.es;
  document.documentElement.lang = lang === 'en' ? 'en' : 'es';
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (dict[key]) el.textContent = dict[key];
  });
  document.querySelectorAll('[data-i18n-title]').forEach((el) => {
    const key = el.getAttribute('data-i18n-title');
    if (dict[key]) el.title = dict[key];
  });
  return dict;
};
