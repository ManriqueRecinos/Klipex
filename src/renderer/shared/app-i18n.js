// Traducción global de Klipex (ES / EN / PT / DE) + fuente global para todas las vistas.
(function () {
  const D = {
    'Archivo': ['File', 'Arquivo', 'Datei'],
    'Edición': ['Edit', 'Edição', 'Bearbeiten'],
    'Configuración': ['Settings', 'Configurações', 'Einstellungen'],
    'Configuraciones': ['Settings', 'Configurações', 'Einstellungen'],
    'Capturas': ['Captures', 'Capturas', 'Aufnahmen'],
    'Atajos de teclado': ['Keyboard shortcuts', 'Atalhos de teclado', 'Tastenkürzel'],
    'Nueva captura': ['New capture', 'Nova captura', 'Neue Aufnahme'],
    'Preferencias y atajos': ['Preferences & shortcuts', 'Preferências e atalhos', 'Einstellungen & Kürzel'],
    'Imágenes en cola': ['Queued images', 'Imagens na fila', 'Bilder in Warteschlange'],
    'No hay imágenes en cola todavía.': ['No queued images yet.', 'Nenhuma imagem na fila ainda.', 'Noch keine Bilder in der Warteschlange.'],
    'Configuración guardada': ['Settings saved', 'Configurações salvas', 'Einstellungen gespeichert'],
    'Presiona teclas...': ['Press keys...', 'Pressione teclas...', 'Tasten drücken...'],
    'Exportar': ['Export', 'Exportar', 'Exportieren'],
    'Exportando...': ['Exporting...', 'Exportando...', 'Exportiere...'],
    'Exportado': ['Exported', 'Exportado', 'Exportiert'],
    '+ Imagen': ['+ Image', '+ Imagem', '+ Bild'],
    '+ Audio': ['+ Audio', '+ Áudio', '+ Audio'],
    'Seleccionar': ['Select', 'Selecionar', 'Auswählen'],
    'Seleccionar y modificar': ['Select and edit', 'Selecionar e editar', 'Auswählen und bearbeiten'],
    'Seleccionar y editar': ['Select and edit', 'Selecionar e editar', 'Auswählen und bearbeiten'],
    'Flecha': ['Arrow', 'Seta', 'Pfeil'],
    'Línea': ['Line', 'Linha', 'Linie'],
    'Recuadro': ['Box', 'Retângulo', 'Rahmen'],
    'Rectángulo': ['Rectangle', 'Retângulo', 'Rechteck'],
    'Lápiz': ['Pen', 'Lápis', 'Stift'],
    'Lápiz libre': ['Freehand pen', 'Lápis livre', 'Freihandstift'],
    'Resaltar': ['Highlight', 'Destacar', 'Hervorheben'],
    'Resaltador': ['Highlighter', 'Marcador', 'Textmarker'],
    'Texto': ['Text', 'Texto', 'Text'],
    'Numeración': ['Numbering', 'Numeração', 'Nummerierung'],
    'Numeración 1,2,3': ['Numbering 1,2,3', 'Numeração 1,2,3', 'Nummerierung 1,2,3'],
    'Numeración (1, 2, 3...)': ['Numbering (1, 2, 3...)', 'Numeração (1, 2, 3...)', 'Nummerierung (1, 2, 3...)'],
    'Opacar': ['Blur', 'Desfocar', 'Verwischen'],
    'Opacar / Máscara': ['Blur / Mask', 'Desfocar / Máscara', 'Verwischen / Maske'],
    'Desenfoque': ['Blur', 'Desfoque', 'Unschärfe'],
    'Grosor': ['Thickness', 'Espessura', 'Stärke'],
    'Grosor / Tamaño': ['Thickness / Size', 'Espessura / Tamanho', 'Stärke / Größe'],
    'Deshacer': ['Undo', 'Desfazer', 'Rückgängig'],
    'Rehacer': ['Redo', 'Refazer', 'Wiederholen'],
    'Limpiar': ['Clear', 'Limpar', 'Leeren'],
    'Limpiar todo': ['Clear all', 'Limpar tudo', 'Alles leeren'],
    'Limpiar anotaciones': ['Clear annotations', 'Limpar anotações', 'Anmerkungen leeren'],
    'Limpiar cola': ['Clear queue', 'Limpar fila', 'Warteschlange leeren'],
    'Vaciar cola': ['Empty queue', 'Esvaziar fila', 'Warteschlange leeren'],
    'Copiar': ['Copy', 'Copiar', 'Kopieren'],
    'Copiar al portapapeles': ['Copy to clipboard', 'Copiar para a área de transferência', 'In Zwischenablage kopieren'],
    'Guardar': ['Save', 'Salvar', 'Speichern'],
    'Guardar PNG': ['Save PNG', 'Salvar PNG', 'PNG speichern'],
    'Guardar como PNG': ['Save as PNG', 'Salvar como PNG', 'Als PNG speichern'],
    'Guardar video': ['Save video', 'Salvar vídeo', 'Video speichern'],
    'Cerrar': ['Close', 'Fechar', 'Schließen'],
    'Cerrar editor': ['Close editor', 'Fechar editor', 'Editor schließen'],
    'Cancelar': ['Cancel', 'Cancelar', 'Abbrechen'],
    'Eliminar': ['Delete', 'Excluir', 'Löschen'],
    'Minimizar': ['Minimize', 'Minimizar', 'Minimieren'],
    'Maximizar / Restaurar': ['Maximize / Restore', 'Maximizar / Restaurar', 'Maximieren / Wiederherstellen'],
    'Salir': ['Quit', 'Sair', 'Beenden'],
    'Buscar actualizaciones...': ['Check for updates...', 'Verificar atualizações...', 'Nach Updates suchen...'],
    'Capturas y atajos': ['Captures & shortcuts', 'Capturas e atalhos', 'Aufnahmen & Kürzel'],
    'Colores': ['Colors', 'Cores', 'Farben'],
    'Color': ['Color', 'Cor', 'Farbe'],
    'Color RGB personalizado': ['Custom RGB color', 'Cor RGB personalizada', 'Benutzerdefinierte RGB-Farbe'],
    'Idioma y general': ['Language & general', 'Idioma e geral', 'Sprache & Allgemein'],
    'Idioma': ['Language', 'Idioma', 'Sprache'],
    'General': ['General', 'Geral', 'Allgemein'],
    'Atajos': ['Shortcuts', 'Atalhos', 'Kürzel'],
    'Atajos de herramientas': ['Tool shortcuts', 'Atalhos de ferramentas', 'Werkzeug-Kürzel'],
    'Atajo de recorte': ['Region capture shortcut', 'Atalho de recorte', 'Bereichs-Kürzel'],
    'Atajo de pantalla completa': ['Fullscreen shortcut', 'Atalho de tela cheia', 'Vollbild-Kürzel'],
    'Atajo para enviar a cola': ['Send to queue shortcut', 'Atalho para enviar à fila', 'In Warteschlange senden'],
    'Atajo grabar pantalla': ['Record screen shortcut', 'Atalho gravar tela', 'Bildschirm aufnehmen'],
    'Atajo grabar zona': ['Record region shortcut', 'Atalho gravar região', 'Bereich aufnehmen'],
    'Opciones al capturar': ['Capture options', 'Opções de captura', 'Aufnahmeoptionen'],
    'Mostrar dimensiones (px) durante el recorte': ['Show dimensions (px) while cropping', 'Mostrar dimensões (px) ao recortar', 'Abmessungen (px) beim Zuschneiden anzeigen'],
    'Mostrar guías de alineación': ['Show alignment guides', 'Mostrar guias de alinhamento', 'Ausrichtungslinien anzeigen'],
    'Ocultar barra flotante al capturar': ['Hide floating bar while capturing', 'Ocultar barra flutuante ao capturar', 'Schwebende Leiste bei Aufnahme ausblenden'],
    'Colores predeterminados (Nombre + RGB)': ['Default colors (Name + RGB)', 'Cores padrão (Nome + RGB)', 'Standardfarben (Name + RGB)'],
    'Fuente de prueba (solo este modal)': ['Application font', 'Fonte do aplicativo', 'Anwendungsschrift'],
    'Haz clic y presiona la combinación (ej. Alt+S, Ctrl+Shift+S o Alt+LeftClick)': ['Click and press the combination (e.g. Alt+S, Ctrl+Shift+S or Alt+LeftClick)', 'Clique e pressione a combinação (ex. Alt+S, Ctrl+Shift+S ou Alt+LeftClick)', 'Klicken und Kombination drücken (z. B. Alt+S, Ctrl+Shift+S oder Alt+LeftClick)'],
    'Video': ['Video', 'Vídeo', 'Video'],
    'Resolución': ['Resolution', 'Resolução', 'Auflösung'],
    'Cuadros por segundo (FPS)': ['Frames per second (FPS)', 'Quadros por segundo (FPS)', 'Bilder pro Sekunde (FPS)'],
    'Calidad / Bitrate': ['Quality / Bitrate', 'Qualidade / Bitrate', 'Qualität / Bitrate'],
    'Audio': ['Audio', 'Áudio', 'Audio'],
    'Sin audio': ['No audio', 'Sem áudio', 'Kein Audio'],
    'Audio del sistema': ['System audio', 'Áudio do sistema', 'Systemaudio'],
    'Nativa (Monitor)': ['Native (Monitor)', 'Nativa (Monitor)', 'Nativ (Monitor)'],
    '15 FPS (Liviano)': ['15 FPS (Light)', '15 FPS (Leve)', '15 FPS (Leicht)'],
    '30 FPS (Estándar)': ['30 FPS (Standard)', '30 FPS (Padrão)', '30 FPS (Standard)'],
    '60 FPS (Fluido)': ['60 FPS (Smooth)', '60 FPS (Fluido)', '60 FPS (Flüssig)'],
    'Baja (1.5 Mbps)': ['Low (1.5 Mbps)', 'Baixa (1.5 Mbps)', 'Niedrig (1.5 Mbps)'],
    'Media (4 Mbps)': ['Medium (4 Mbps)', 'Média (4 Mbps)', 'Mittel (4 Mbps)'],
    'Alta (8 Mbps)': ['High (8 Mbps)', 'Alta (8 Mbps)', 'Hoch (8 Mbps)'],
    'Cola de capturas': ['Capture queue', 'Fila de capturas', 'Aufnahme-Warteschlange'],
    'Cola de capturas en memoria': ['In-memory capture queue', 'Fila de capturas em memória', 'Aufnahme-Warteschlange'],
    'Ver imágenes en cola': ['View queued images', 'Ver imagens na fila', 'Warteschlange anzeigen'],
    'Enviar a la cola en memoria': ['Send to queue', 'Enviar para a fila', 'In Warteschlange senden'],
    '+ Cola': ['+ Queue', '+ Fila', '+ Warteschlange'],
    'Capturar recorte': ['Capture region', 'Capturar região', 'Bereich aufnehmen'],
    'Abrir editor principal': ['Open main editor', 'Abrir editor principal', 'Haupteditor öffnen'],
    'Grabar video / Detener': ['Record video / Stop', 'Gravar vídeo / Parar', 'Video aufnehmen / Stopp'],
    'Detener grabación': ['Stop recording', 'Parar gravação', 'Aufnahme stoppen'],
    'Arrastrar barra': ['Drag bar', 'Arrastar barra', 'Leiste ziehen'],
    'Extraer texto (OCR)': ['Extract text (OCR)', 'Extrair texto (OCR)', 'Text extrahieren (OCR)'],
    'Lupa / Zoom': ['Magnifier / Zoom', 'Lupa / Zoom', 'Lupe / Zoom'],
    'Arrastra para seleccionar el área · Esc para cancelar': ['Drag to select the area · Esc to cancel', 'Arraste para selecionar a área · Esc para cancelar', 'Ziehen, um Bereich zu wählen · Esc zum Abbrechen'],
    'Arrastra para seleccionar la zona a grabar': ['Drag to select the area to record', 'Arraste para selecionar a área a gravar', 'Ziehen, um Aufnahmebereich zu wählen'],
    'Selecciona la pantalla a capturar': ['Select the screen to capture', 'Selecione a tela a capturar', 'Bildschirm zum Aufnehmen wählen'],
    'Seleccionar pantalla': ['Select screen', 'Selecionar tela', 'Bildschirm wählen'],
    'Mantén presionado para mover': ['Hold to move', 'Segure para mover', 'Gedrückt halten zum Verschieben'],
    'Escribe y presiona Enter...': ['Type and press Enter...', 'Digite e pressione Enter...', 'Tippen und Enter drücken...'],
    'Escribe y Enter...': ['Type and Enter...', 'Digite e Enter...', 'Tippen und Enter...'],
    'Herramientas de anotación': ['Annotation tools', 'Ferramentas de anotação', 'Anmerkungswerkzeuge'],
    'Captura y Anotación': ['Capture & Annotation', 'Captura e Anotação', 'Aufnahme & Anmerkung'],
    'Captura, edita y pega': ['Capture, edit and paste', 'Capture, edite e cole', 'Aufnehmen, bearbeiten, einfügen'],
    'Iniciar': ['Start', 'Iniciar', 'Starten'],
    'Pausar / Reanudar': ['Pause / Resume', 'Pausar / Retomar', 'Pause / Fortsetzen'],
    'Detener': ['Stop', 'Parar', 'Stopp'],
    'LISTO': ['READY', 'PRONTO', 'BEREIT'],
    'Control de Grabación': ['Recording control', 'Controle de gravação', 'Aufnahmesteuerung'],
    'Editar en Timeline': ['Edit in Timeline', 'Editar na Timeline', 'In Timeline bearbeiten'],
    'Exportando video...': ['Exporting video...', 'Exportando vídeo...', 'Video wird exportiert...'],
    'Exportar ▾': ['Export ▾', 'Exportar ▾', 'Exportieren ▾'],
    'Reproducir': ['Play', 'Reproduzir', 'Abspielen'],
    'Medios': ['Media', 'Mídia', 'Medien'],
    'Arrastra para ajustar altura': ['Drag to resize height', 'Arraste para ajustar a altura', 'Ziehen zum Anpassen der Höhe'],
    'Silenciar / Separar audio del video': ['Mute / Detach video audio', 'Silenciar / Separar áudio do vídeo', 'Stumm / Videoton trennen'],
    'Solo Audio (.webm)': ['Audio only (.webm)', 'Somente áudio (.webm)', 'Nur Audio (.webm)'],
    'MP4 (Compatible universal)': ['MP4 (Universal)', 'MP4 (Universal)', 'MP4 (Universell)'],
    'WebM (VP9 - Alta compresión)': ['WebM (VP9 - High compression)', 'WebM (VP9 - Alta compressão)', 'WebM (VP9 - Hohe Kompression)'],
    'WebM (VP8 - Compatible)': ['WebM (VP8 - Compatible)', 'WebM (VP8 - Compatível)', 'WebM (VP8 - Kompatibel)'],
    'Azul Principal': ['Primary blue', 'Azul principal', 'Primärblau'],
    'Celeste': ['Sky blue', 'Celeste', 'Himmelblau'],
    'Hielo': ['Ice', 'Gelo', 'Eis'],
    'Rojo': ['Red', 'Vermelho', 'Rot'],
    'Amarillo': ['Yellow', 'Amarelo', 'Gelb'],
    'Oscuro': ['Dark', 'Escuro', 'Dunkel'],
    'Nombre (ej. Crítico)': ['Name (e.g. Critical)', 'Nome (ex. Crítico)', 'Name (z. B. Kritisch)']
  };
  const IDX = { en: 0, pt: 1, de: 2 };
  let lang = 'es';

  function tr(orig) {
    if (lang === 'es' || !orig) return orig;
    const i = IDX[lang];
    const lead = orig.match(/^\s*/)[0];
    const trail = orig.match(/\s*$/)[0];
    const core = orig.trim();
    if (!core) return orig;
    const pick = (k) => (D[k] ? D[k][i] : null);
    let out = pick(core);
    if (!out) {
      const m = core.match(/^(.*?)(\s*\([^)]*\))$/);
      if (m && pick(m[1])) out = pick(m[1]) + m[2];
    }
    if (!out) {
      const m = core.match(/^([^A-Za-zÀ-ÿ+]+)(.+)$/);
      if (m && pick(m[2])) out = m[1] + pick(m[2]);
    }
    return out ? lead + out + trail : orig;
  }

  const ORIG = new WeakMap();
  function skip(el) {
    return !el || el.closest('script, style, textarea, [contenteditable="true"]');
  }
  function translateNode(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) {
      if (skip(n.parentElement)) continue;
      if (!ORIG.has(n)) ORIG.set(n, n.nodeValue);
      const next = tr(ORIG.get(n));
      if (n.nodeValue !== next) n.nodeValue = next;
    }
    const els = root.querySelectorAll ? root.querySelectorAll('[title], [placeholder], [aria-label]') : [];
    els.forEach((el) => {
      ['title', 'placeholder', 'aria-label'].forEach((a) => {
        if (!el.hasAttribute(a)) return;
        const key = `i18nOrig_${a.replace('-', '_')}`;
        const cur = el.getAttribute(a);
        if (!el.dataset[key] || (cur !== tr(el.dataset[key]) && cur !== el.dataset[key])) el.dataset[key] = cur;
        const next = tr(el.dataset[key]);
        if (cur !== next) el.setAttribute(a, next);
      });
    });
  }

  let observer = null;
  function applyAll() {
    if (!document.body) return;
    if (observer) observer.disconnect();
    translateNode(document.body);
    if (window.applyKlipexI18n) { try { window.applyKlipexI18n(lang); } catch {} }
    observer = new MutationObserver((muts) => {
      observer.disconnect();
      muts.forEach((m) => {
        if (m.type === 'attributes' && m.target) {
          translateNode(m.target.parentElement || m.target);
        } else {
          m.addedNodes.forEach((node) => {
            if (node.nodeType === 1) translateNode(node);
            else if (node.nodeType === 3 && node.parentElement) translateNode(node.parentElement);
          });
        }
      });
      observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['title'] });
    });
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['title'] });
  }

  function applyFont(font) {
    if (!font) return;
    document.documentElement.style.setProperty('--font-sans', font);
    let st = document.getElementById('klipex-global-font');
    if (!st) {
      st = document.createElement('style');
      st.id = 'klipex-global-font';
      (document.head || document.documentElement).appendChild(st);
    }
    st.textContent = `html, body, button, input, select, textarea, label, span, div { font-family: ${font} !important; }`;
  }

  function applySettings(s) {
    if (!s) return;
    lang = ['es', 'en', 'pt', 'de'].includes(s.language) ? s.language : 'es';
    document.documentElement.lang = lang;
    applyFont(s.fontFamily);
    applyAll();
  }

  window.klipexTranslate = tr;
  const api = window.electronAPI;
  function init() {
    if (!api || !api.getSettings) return;
    api.getSettings().then(applySettings).catch(() => {});
    if (api.onSettingsUpdated) api.onSettingsUpdated(applySettings);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
