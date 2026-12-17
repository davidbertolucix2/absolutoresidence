// Serve um arquivo público do Drive pelo próprio site, para abrir, baixar e compartilhar dentro do CRM
// (o celular só compartilha um arquivo no WhatsApp/Instagram se ele vier do mesmo site).
//
// GET /api/drive-file?id=<id>&w=1600   imagem redimensionada (miniatura do Drive em JPEG)
// GET /api/drive-file?id=<id>          arquivo original (até ~4 MB, limite da Vercel)
//     &download=1&name=<nome>          força o download com o nome do arquivo
const LIMIT = 4_300_000;

export default async function handler(req, res) {
  const id = String(req.query.id || '');
  if (!/^[\w-]{10,80}$/.test(id)) {
    res.status(400).json({ error: 'Arquivo inválido.' });
    return;
  }
  const width = Math.min(Math.max(Number(req.query.w) || 0, 0), 2400);
  const name = String(req.query.name || 'arquivo').replace(/[^\w .()-]/g, '_').slice(0, 120);
  const url = width
    ? `https://drive.google.com/thumbnail?id=${id}&sz=w${width}`
    : `https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`;
  try {
    const upstream = await fetch(url, { redirect: 'follow', headers: { 'user-agent': 'Mozilla/5.0 (compatible; YesConstrutora/1.0)' } });
    const type = upstream.headers.get('content-type') || 'application/octet-stream';
    if (!upstream.ok || /text\/html/.test(type)) {
      res.status(upstream.status === 404 ? 404 : 502).json({ error: 'O Drive não liberou este arquivo (verifique se a pasta está compartilhada).' });
      return;
    }
    const length = Number(upstream.headers.get('content-length') || 0);
    if (length > LIMIT) {
      res.status(413).json({ error: 'Arquivo grande demais para passar pelo site.', direct: url });
      return;
    }
    const body = Buffer.from(await upstream.arrayBuffer());
    if (body.length > LIMIT) {
      res.status(413).json({ error: 'Arquivo grande demais para passar pelo site.', direct: url });
      return;
    }
    res.setHeader('Content-Type', width ? 'image/jpeg' : type);
    res.setHeader('Cache-Control', 'public, s-maxage=86400, max-age=3600, stale-while-revalidate=604800');
    if (req.query.download) res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
    res.status(200).send(body);
  } catch (error) {
    res.status(502).json({ error: String(error && error.message ? error.message : error) });
  }
}
