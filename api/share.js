// Página pública de um material (/m/<id>): é o link que vai para Facebook, WhatsApp e cópia.
// Tem imagem de prévia (og:image) e leva o cliente ao site do empreendimento.
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export default function handler(req, res) {
  const id = String(req.query.id || '');
  if (!/^[\w-]{10,80}$/.test(id)) {
    res.status(404).send('Não encontrado');
    return;
  }
  const name = String(req.query.t || 'Absoluto Residence').slice(0, 120);
  const kind = String(req.query.k || 'imagem');
  const host = `https://${req.headers['x-forwarded-host'] || req.headers.host}`;
  const image = `${host}/api/drive-file?id=${id}&w=1200`;
  const page = `${host}/m/${id}?t=${encodeURIComponent(name)}&k=${encodeURIComponent(kind)}`;
  const media =
    kind === 'video' || kind === 'pdf'
      ? `<iframe src="https://drive.google.com/file/d/${id}/preview" allow="autoplay; fullscreen" allowfullscreen></iframe>`
      : `<img src="${host}/api/drive-file?id=${id}&w=1600" alt="${esc(name)}">`;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=86400');
  res.status(200).send(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(name)} — YES Construtora</title>
<meta property="og:type" content="website"><meta property="og:title" content="${esc(name)}">
<meta property="og:description" content="Absoluto Residence · YES Construtora. Studios, aptos e lofts em Porto Belo/SC. Até 72x direto com a construtora.">
<meta property="og:image" content="${image}"><meta property="og:url" content="${page}"><meta name="twitter:card" content="summary_large_image">
<style>body{margin:0;background:#0a0f18;color:#efe7d6;font-family:system-ui,sans-serif;text-align:center}main{max-width:900px;margin:0 auto;padding:24px}
img,iframe{width:100%;border:0;border-radius:16px;background:#111}iframe{aspect-ratio:16/9}h1{font-weight:500;font-size:22px}
a{display:inline-block;margin:8px;padding:14px 22px;border-radius:999px;text-decoration:none;font-weight:600}.g{background:#c9a96e;color:#14110c}.w{background:#25d366;color:#0b2716}</style></head>
<body><main><p style="letter-spacing:.3em;font-size:11px;color:#c9a96e">YES CONSTRUTORA · ABSOLUTO RESIDENCE</p>${media}<h1>${esc(name)}</h1>
<a class="g" href="${host}/absoluto">Conhecer o empreendimento</a><a class="w" href="https://wa.me/5551997798693?text=${encodeURIComponent('Olá! Vi o material "' + name + '" e quero saber mais sobre o Absoluto Residence.')}">Falar no WhatsApp</a></main></body></html>`);
}
