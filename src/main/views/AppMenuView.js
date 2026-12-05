'use strict';

/** Menú de aplicación de macOS (en Windows/Linux no hay barra de menú global). */
function installMacAppMenu({ Menu, appName, actions }) {
  const template = [
    {
      label: appName,
      submenu: [
        { role: 'about', label: 'Acerca de Klipex' },
        { type: 'separator' },
        { role: 'hide', label: 'Ocultar Klipex' },
        { role: 'hideOthers', label: 'Ocultar otros' },
        { role: 'unhide', label: 'Mostrar todo' },
        { type: 'separator' },
        { role: 'quit', label: 'Salir de Klipex' }
      ]
    },
    {
      label: 'Captura',
      submenu: [
        { label: 'Capturar recorte', accelerator: 'Alt+S', click: actions.captureRegion },
        { label: 'Capturar pantalla completa', accelerator: 'CommandOrControl+Shift+S', click: actions.captureFullScreen },
        { type: 'separator' },
        { label: 'Mostrar barra flotante', click: actions.showToolbar }
      ]
    },
    {
      label: 'Edición',
      submenu: [
        { role: 'undo', label: 'Deshacer' },
        { role: 'redo', label: 'Rehacer' },
        { type: 'separator' },
        { role: 'copy', label: 'Copiar' },
        { role: 'selectAll', label: 'Seleccionar todo' }
      ]
    },
    {
      label: 'Ventana',
      submenu: [
        { role: 'minimize', label: 'Minimizar' },
        { role: 'zoom', label: 'Zoom' },
        { role: 'close', label: 'Cerrar ventana' }
      ]
    }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

module.exports = { installMacAppMenu };
