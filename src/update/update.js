'use strict';

const I18N = {
  es: {
    updates: 'Actualizaciones', checking: 'Buscando actualizaciones…', close: 'Cerrar',
    uptodate: 'Klipex está actualizado', uptodateDetail: 'Ya tienes la última versión publicada.',
    title: 'Actualización disponible', notes: 'Novedades', noNotes: 'Sin notas de versión.',
    update: 'Instalar versión', later: 'Más tarde', skip: 'Omitir esta versión', github: 'Ver versión en GitHub',
    cancel: 'Cancelar', retry: 'Reintentar',
    preparing: 'Preparando descarga…', downloading: 'Descargando actualización…',
    verifying: 'Verificando integridad (SHA-256)…',
    installing: 'Instalando… Klipex se cerrará y se abrirá solo al terminar.',
    errorTitle: 'No se pudo actualizar',
    manual: 'Esta instalación no admite actualización automática (versión portable u otro sistema). Descarga la nueva versión desde GitHub.'
  },
  en: {
    updates: 'Updates', checking: 'Checking for updates…', close: 'Close',
    uptodate: 'Klipex is up to date', uptodateDetail: 'You already have the latest published version.',
    title: 'Update available', notes: "What's new", noNotes: 'No release notes.',
    update: 'Install version', later: 'Later', skip: 'Skip this version', github: 'View version on GitHub',
    cancel: 'Cancel', retry: 'Retry',
    preparing: 'Preparing download…', downloading: 'Downloading update…',
    verifying: 'Verifying integrity (SHA-256)…',
    installing: 'Installing… Klipex will close and reopen automatically.',
    errorTitle: 'Update failed',
    manual: 'This installation does not support automatic updates (portable build or other OS). Download the new version from GitHub.'
  },
  pt: {
    updates: 'Atualizações', checking: 'Procurando atualizações…', close: 'Fechar',
    uptodate: 'O Klipex está atualizado', uptodateDetail: 'Você já tem a versão mais recente publicada.',
    title: 'Atualização disponível', notes: 'Novidades', noNotes: 'Sem notas da versão.',
    update: 'Instalar versão', later: 'Mais tarde', skip: 'Ignorar esta versão', github: 'Ver versão no GitHub',
    cancel: 'Cancelar', retry: 'Tentar novamente',
    preparing: 'Preparando download…', downloading: 'Baixando atualização…',
    verifying: 'Verificando integridade (SHA-256)…',
    installing: 'Instalando… O Klipex fechará e abrirá sozinho ao terminar.',
    errorTitle: 'Não foi possível atualizar',
    manual: 'Esta instalação não suporta atualização automática (versão portátil ou outro sistema). Baixe a nova versão no GitHub.'
  },
  de: {
    updates: 'Updates', checking: 'Suche nach Updates…', close: 'Schließen',
    uptodate: 'Klipex ist aktuell', uptodateDetail: 'Du hast bereits die neueste veröffentlichte Version.',
    title: 'Update verfügbar', notes: 'Neuigkeiten', noNotes: 'Keine Versionshinweise.',
    update: 'Version installieren', later: 'Später', skip: 'Diese Version überspringen', github: 'Version auf GitHub ansehen',
    cancel: 'Abbrechen', retry: 'Erneut versuchen',
    preparing: 'Download wird vorbereitet…', downloading: 'Update wird heruntergeladen…',
    verifying: 'Integrität wird geprüft (SHA-256)…',
    installing: 'Installation läuft… Klipex schließt sich und startet danach automatisch neu.',
    errorTitle: 'Update fehlgeschlagen',
    manual: 'Diese Installation unterstützt keine automatischen Updates (portable Version oder anderes System). Lade die neue Version von GitHub herunter.'
  }
};

const $ = (id) => document.getElementById(id);
const ALERTS = {
  es: { note: 'Nota', tip: 'Consejo', important: 'Importante', warning: 'Aviso', caution: 'Precaución' },
  en: { note: 'Note', tip: 'Tip', important: 'Important', warning: 'Warning', caution: 'Caution' },
  pt: { note: 'Nota', tip: 'Dica', important: 'Importante', warning: 'Aviso', caution: 'Cuidado' },
  de: { note: 'Hinweis', tip: 'Tipp', important: 'Wichtig', warning: 'Warnung', caution: 'Vorsicht' },
};

let t = I18N.es;
let currentVersion = '';
let canAuto = false;

function show(id, visible) { $(id).hidden = !visible; }

function fmtMB(bytes) { return (bytes / (1024 * 1024)).toFixed(1); }

function setButtons(list) {
  ['btnSkip', 'btnLater', 'btnClose', 'btnGithub', 'btnCancel', 'btnRetry', 'btnInstall']
    .forEach((id) => show(id, list.includes(id)));
}

function setHeader(title, versions) {
  $('title').textContent = title;
  $('versions').textContent = versions;
}

let retryAction = 'retry';

function render(state) {
  show('notesBox', false);
  show('progressBox', false);
  show('okBox', false);
  show('errorBox', false);

  switch (state.phase) {
    case 'checking':
      setHeader(t.updates, `v${currentVersion}`);
      show('progressBox', true);
      $('status').textContent = t.checking;
      $('fill').className = 'fill indeterminate';
      $('detail').textContent = '';
      setButtons(['btnClose']);
      break;
    case 'uptodate':
      setHeader(t.updates, `v${currentVersion}`);
      show('okBox', true);
      $('okTitle').textContent = '✓ ' + t.uptodate;
      $('okDetail').textContent = t.uptodateDetail;
      setButtons(['btnClose']);
      break;
    case 'available':
      canAuto = Boolean(state.canAutoInstall);
      setHeader(t.title, `v${currentVersion}  →  v${state.next}`);
      show('notesBox', true);
      $('notesTitle').textContent = t.notes;
      // Notas en Markdown; los enlaces abren la release en GitHub (única URL permitida).
      KlipexMarkdown.render($('notes'), canAuto
        ? (state.notes || t.noNotes)
        : `${t.manual}\n\n${state.notes || ''}`.trim(), () => window.electronAPI.updateAction('github'));
      setButtons(canAuto ? ['btnSkip', 'btnGithub', 'btnInstall'] : ['btnSkip', 'btnGithub', 'btnLater']);
      break;
    case 'preparing':
      show('progressBox', true);
      $('status').textContent = t.preparing;
      $('fill').className = 'fill indeterminate';
      $('detail').textContent = '';
      setButtons([]);
      break;
    case 'downloading': {
      show('progressBox', true);
      $('status').textContent = t.downloading;
      const total = state.total || 0;
      if (total > 0) {
        const pct = Math.min(100, Math.round((state.received / total) * 100));
        $('fill').className = 'fill';
        $('fill').style.width = pct + '%';
        $('detail').textContent = `${fmtMB(state.received)} / ${fmtMB(total)} MB — ${pct}%`;
      } else {
        $('fill').className = 'fill indeterminate';
        $('detail').textContent = `${fmtMB(state.received || 0)} MB`;
      }
      setButtons(['btnCancel']);
      break;
    }
    case 'verifying':
      show('progressBox', true);
      $('status').textContent = t.verifying;
      $('fill').className = 'fill';
      $('fill').style.width = '100%';
      $('detail').textContent = '';
      setButtons([]);
      break;
    case 'installing':
      show('progressBox', true);
      $('status').textContent = t.installing;
      $('fill').className = 'fill indeterminate';
      $('detail').textContent = '';
      setButtons([]);
      break;
    case 'error':
      show('errorBox', true);
      $('errorTitle').textContent = t.errorTitle;
      $('errorMsg').textContent = String(state.message || '');
      retryAction = state.retryAction || 'retry';
      setButtons(['btnClose', 'btnGithub', 'btnRetry']);
      break;
    default:
      break;
  }
}

$('btnInstall').addEventListener('click', () => window.electronAPI.updateAction('install'));
$('btnRetry').addEventListener('click', () => window.electronAPI.updateAction(retryAction));
$('btnCancel').addEventListener('click', () => window.electronAPI.updateAction('cancel'));
$('btnLater').addEventListener('click', () => window.electronAPI.updateAction('later'));
$('btnClose').addEventListener('click', () => window.electronAPI.updateAction('close'));
$('btnSkip').addEventListener('click', () => window.electronAPI.updateAction('skip'));
$('btnGithub').addEventListener('click', () => window.electronAPI.updateAction('github'));

window.electronAPI.onUpdateInit((info) => {
  t = I18N[info.lang] || I18N.es;
  window.KlipexMarkdownLabels = ALERTS[info.lang] || ALERTS.es;
  currentVersion = info.current;
  document.documentElement.lang = I18N[info.lang] ? info.lang : 'es';

  $('btnInstall').textContent = t.update;
  $('btnRetry').textContent = t.retry;
  $('btnCancel').textContent = t.cancel;
  $('btnLater').textContent = t.later;
  $('btnClose').textContent = t.close;
  $('btnSkip').textContent = t.skip;
  $('btnGithub').textContent = t.github;
});

window.electronAPI.onUpdateState(render);
window.electronAPI.updateReady();
