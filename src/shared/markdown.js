/**
 * Markdown mínimo y seguro para las notas de versión: encabezados, párrafos, listas, tablas,
 * citas y avisos de GitHub (> [!NOTE]), negrita, cursiva, `código` y enlaces.
 * Crea nodos del DOM (nunca innerHTML), así el texto de la release no puede inyectar HTML.
 * Los enlaces solo se aceptan si son https y se abren con `onLink(url)`.
 */
(function (root) {
  const INLINE = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)\s]+\)|\*[^*\s][^*]*\*|_[^_\s][^_]*_)/;

  /** Divide una línea en piezas { type: text|strong|em|code|link, text, href }. */
  function inline(text) {
    const out = [];
    for (const part of String(text).split(INLINE)) {
      if (!part) continue;
      let m;
      if ((m = /^\*\*(.+)\*\*$/.exec(part))) out.push({ type: 'strong', text: m[1] });
      else if ((m = /^`(.+)`$/.exec(part))) out.push({ type: 'code', text: m[1] });
      else if ((m = /^\[(.+)\]\((.+)\)$/.exec(part))) out.push({ type: 'link', text: m[1], href: m[2] });
      else if ((m = /^[*_](.+)[*_]$/.exec(part))) out.push({ type: 'em', text: m[1] });
      else out.push({ type: 'text', text: part });
    }
    return out;
  }

  const cells = (row) => row.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

  /** Convierte el texto en bloques { type: h|p|ul|ol|table|quote|hr, ... }. */
  function parse(md) {
    const lines = String(md || '').replace(/\r\n?/g, '\n').split('\n');
    const blocks = [];
    for (let i = 0; i < lines.length; ) {
      const line = lines[i];
      let m;
      if (!line.trim()) { i++; continue; }
      if ((m = /^(#{1,6})\s+(.*)$/.exec(line))) { blocks.push({ type: 'h', level: m[1].length, text: m[2] }); i++; continue; }
      if (/^\s*([-*_])\s*\1\s*\1[\s\-*_]*$/.test(line)) { blocks.push({ type: 'hr' }); i++; continue; }
      if (/^\s*\|/.test(line) && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1] || '')) {
        const head = cells(line); const rows = [];
        i += 2;
        while (i < lines.length && /^\s*\|/.test(lines[i])) rows.push(cells(lines[i++]));
        blocks.push({ type: 'table', head, rows });
        continue;
      }
      if (/^\s*>/.test(line)) {
        const body = [];
        while (i < lines.length && /^\s*>/.test(lines[i])) body.push(lines[i++].replace(/^\s*>\s?/, ''));
        const kind = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*$/i.exec(body[0] || '');
        if (kind) body.shift();
        blocks.push({ type: 'quote', kind: kind ? kind[1].toLowerCase() : null, blocks: parse(body.join('\n')) });
        continue;
      }
      if ((m = /^\s*([-*+]|\d+[.)])\s+/.exec(line))) {
        const ordered = /\d/.test(m[1]); const items = [];
        while (i < lines.length && (m = /^\s*([-*+]|\d+[.)])\s+(.*)$/.exec(lines[i])) && /\d/.test(m[1]) === ordered) { items.push(m[2]); i++; }
        blocks.push({ type: ordered ? 'ol' : 'ul', items });
        continue;
      }
      const para = [];
      while (i < lines.length && lines[i].trim() && !/^(#{1,6}\s|\s*>|\s*\||\s*([-*+]|\d+[.)])\s)/.test(lines[i])) para.push(lines[i++].trim());
      if (!para.length) para.push(lines[i++].trim());
      blocks.push({ type: 'p', text: para.join(' ') });
    }
    return blocks;
  }

  function renderInline(doc, parent, text, onLink) {
    for (const piece of inline(text)) {
      if (piece.type === 'text') { parent.appendChild(doc.createTextNode(piece.text)); continue; }
      const tag = { strong: 'strong', em: 'em', code: 'code', link: 'a' }[piece.type];
      const el = doc.createElement(tag);
      renderInline(doc, el, piece.text, onLink);
      if (piece.type === 'code') el.textContent = piece.text;
      if (piece.type === 'link') {
        if (/^https:\/\//i.test(piece.href)) {
          el.href = '#';
          el.title = piece.href;
          el.addEventListener('click', (e) => { e.preventDefault(); if (onLink) onLink(piece.href); });
        } else {
          parent.appendChild(doc.createTextNode(piece.text));
          continue;
        }
      }
      parent.appendChild(el);
    }
  }

  const LABELS = { note: 'Nota', tip: 'Consejo', important: 'Importante', warning: 'Aviso', caution: 'Precaución' };

  /** Pinta `md` dentro de `container` (vacía su contenido antes). */
  function render(container, md, onLink) {
    const doc = container.ownerDocument;
    container.textContent = '';
    const draw = (parent, blocks) => {
      for (const b of blocks) {
        let el;
        if (b.type === 'h') { el = doc.createElement(`h${Math.min(b.level + 2, 6)}`); renderInline(doc, el, b.text, onLink); }
        else if (b.type === 'p') { el = doc.createElement('p'); renderInline(doc, el, b.text, onLink); }
        else if (b.type === 'hr') el = doc.createElement('hr');
        else if (b.type === 'ul' || b.type === 'ol') {
          el = doc.createElement(b.type);
          for (const item of b.items) { const li = doc.createElement('li'); renderInline(doc, li, item, onLink); el.appendChild(li); }
        } else if (b.type === 'table') {
          el = doc.createElement('table');
          const tr = doc.createElement('tr');
          for (const h of b.head) { const th = doc.createElement('th'); renderInline(doc, th, h, onLink); tr.appendChild(th); }
          el.appendChild(doc.createElement('thead')).appendChild(tr);
          const body = el.appendChild(doc.createElement('tbody'));
          for (const row of b.rows) {
            const r = body.appendChild(doc.createElement('tr'));
            for (const c of row) { const td = doc.createElement('td'); renderInline(doc, td, c, onLink); r.appendChild(td); }
          }
        } else if (b.type === 'quote') {
          el = doc.createElement('blockquote');
          if (b.kind) {
            el.className = `md-alert md-${b.kind}`;
            const label = doc.createElement('div');
            label.className = 'md-alert-title';
            label.textContent = (root.KlipexMarkdownLabels || LABELS)[b.kind] || b.kind;
            el.appendChild(label);
          }
          draw(el, b.blocks);
        }
        if (el) parent.appendChild(el);
      }
    };
    draw(container, parse(md));
  }

  const api = { inline, parse, render, LABELS };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.KlipexMarkdown = api;
})(typeof window !== 'undefined' ? window : globalThis);
