'use strict';

if (window.electronAPI && window.electronAPI.version) {
  document.getElementById('splash-version').textContent = `v${window.electronAPI.version}`;
}
