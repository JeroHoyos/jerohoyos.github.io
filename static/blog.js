/* Blog: pinta la lista de PDFs de blog/posts.js en cualquier <ol data-posts>.
   data-base: ruta hasta la carpeta blog/ desde la página ("" en /blog/, "blog/" en el inicio)
   data-limit: cuántos mostrar (opcional) */
(() => {
  const posts = (window.POSTS || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // un texto puede ser "igual en los dos idiomas" o { es: "...", en: "..." }
  const both = v => (v && typeof v === 'object')
    ? `<span lang="es">${esc(v.es ?? v.en)}</span><span lang="en">${esc(v.en ?? v.es)}</span>`
    : esc(v);

  document.querySelectorAll('[data-posts]').forEach(list => {
    const base = list.dataset.base || '';
    const limit = +list.dataset.limit || posts.length;
    if (!posts.length) {
      list.outerHTML = '<p class="pdf-empty"><span lang="es">Todavía no hay nada aquí. Los primeros posts llegan pronto.</span><span lang="en">Nothing here yet. The first posts are coming soon.</span></p>';
      return;
    }
    list.innerHTML = posts.slice(0, limit).map(p => `
      <li><a class="pdf-row" href="${esc(base + 'post/?p=' + encodeURIComponent(p.file.replace(/\.pdf$/i, '')))}">
        <span class="post-date">${esc(p.date)}</span>
        <span class="pdf-main">
          <span class="pdf-title">${both(p.title)}</span>
          ${p.summary ? `<span class="pdf-desc">${both(p.summary)}</span>` : ''}
        </span>
        <span class="tag">PDF</span>
      </a></li>`).join('');
  });
})();
