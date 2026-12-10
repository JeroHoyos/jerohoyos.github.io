/* Visor de un post del blog: blog/post/?p=<nombre del PDF sin .pdf>
   Pinta título, fecha y botones, y renderiza las páginas del PDF con pdf.js (como hace GitHub).
   Si pdf.js no carga, cae a un <iframe> con el visor del navegador. */
const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const both = v => (v && typeof v === 'object')
  ? `<span lang="es">${esc(v.es ?? v.en)}</span><span lang="en">${esc(v.en ?? v.es)}</span>`
  : esc(v);
const plain = v => (v && typeof v === 'object') ? (document.documentElement.lang === 'es' ? v.es ?? v.en : v.en ?? v.es) : v;

const slug = new URLSearchParams(location.search).get('p') || '';
const post = (window.POSTS || []).find(p => p.file.replace(/\.pdf$/i, '') === slug);
const head = document.getElementById('pdf-head');
const view = document.getElementById('pdf-pages');

if (!post) {
  head.innerHTML = `<h1 class="article-title"><span lang="es">Este post no existe</span><span lang="en">This post doesn't exist</span></h1>`;
  view.remove();
} else {
  const url = '../pdf/' + post.file;
  document.title = plain(post.title) + ' · Jerónimo Hoyos Botero';
  head.innerHTML = `
    <span class="post-date">${esc(post.date)}</span>
    <h1 class="article-title">${both(post.title)}</h1>
    ${post.summary ? `<p class="article-sub">${both(post.summary)}</p>` : ''}
    <div class="actions">
      <a class="btn-ink" href="${esc(url)}" download><span lang="es">Descargar PDF</span><span lang="en">Download PDF</span></a>
      <a class="btn-ink ghost" href="${esc(url)}" target="_blank" rel="noopener"><span lang="es">Abrir en otra pestaña</span><span lang="en">Open in a new tab</span></a>
    </div>`;
  render(url).catch(() => {
    view.innerHTML = `<iframe class="pdf-frame" src="${esc(url)}" title="PDF"></iframe>`;
  });
}

async function render(url) {
  const pdfjs = await import(PDFJS + 'pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.mjs';
  const doc = await pdfjs.getDocument(url).promise;
  view.innerHTML = '';
  const DPR = Math.min(Math.max(devicePixelRatio || 1, 2), 3);   // nítido también en pantallas normales

  // un hueco por página con su proporción; cada página se pinta al acercarse a la pantalla
  const slots = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const vp = page.getViewport({ scale: 1 });
    const slot = document.createElement('div');
    slot.className = 'pdf-page';
    slot.style.aspectRatio = `${vp.width} / ${vp.height}`;
    slot.dataset.n = n;
    view.appendChild(slot);
    slots.push({ slot, page, done: 0 });
  }

  const paint = async s => {
    const w = s.slot.clientWidth;
    if (!w || s.done === w) return;
    s.done = w;
    const vp = s.page.getViewport({ scale: (w * DPR) / s.page.getViewport({ scale: 1 }).width });
    const cv = document.createElement('canvas');
    cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
    await s.page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
    s.slot.replaceChildren(cv);
  };
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) paint(slots[e.target.dataset.n - 1]);
  }), { rootMargin: '600px 0px' });
  slots.forEach(s => io.observe(s.slot));

  // al cambiar el ancho, repintar las páginas visibles con la nueva resolución
  let t;
  addEventListener('resize', () => {
    clearTimeout(t);
    t = setTimeout(() => slots.forEach(s => {
      const r = s.slot.getBoundingClientRect();
      if (r.bottom > -600 && r.top < innerHeight + 600) paint(s);
    }), 200);
  });
}
