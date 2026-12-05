'use strict';

// Cuenta regresiva visual previa a la grabación (el proceso principal controla el tiempo real).
const params = new URLSearchParams(window.location.search);
let count = Math.min(9, Math.max(1, Number(params.get('from')) || 3));
const el = document.getElementById('n');
el.textContent = String(count);
const timer = setInterval(() => {
  count -= 1;
  if (count <= 0) {
    clearInterval(timer);
    return;
  }
  el.textContent = String(count);
}, 1000);
