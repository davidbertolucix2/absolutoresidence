// Lista as subpastas da pasta "Absoluto Residence SC" do Google Drive, ao vivo.
// Toda pasta nova criada lá aparece na aba Material da área do corretor.
//
// 1) Se a variável GOOGLE_API_KEY estiver configurada na Vercel, usa a API oficial do Drive.
// 2) Sem chave, lê a visualização pública da pasta (precisa estar compartilhada como
//    "Qualquer pessoa com o link").
// Resultado em cache por 5 minutos na Vercel.

const ROOT = '1iK9-QZ55adlVK46H233cpEoIp_W4E7tv';
const FOLDER_MIME = 'application/vnd.google-apps.folder';

function decode(text) {
  return text
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .trim();
}

async function viaApi(key) {
  const params = new URLSearchParams({
    q: `'${ROOT}' in parents and trashed = false`,
    fields: 'files(id,name,mimeType,modifiedTime)',
    orderBy: 'name',
    pageSize: '200',
    key,
  });
  const response = await fetch(`https://www.googleapis.com/drive/v3/files?${params}`);
  if (!response.ok) throw new Error(`Drive API ${response.status}`);
  const body = await response.json();
  return (body.files || []).map((file) => ({
    id: file.id,
    name: file.name,
    folder: file.mimeType === FOLDER_MIME,
    modifiedTime: file.modifiedTime || null,
  }));
}

async function viaEmbed() {
  const response = await fetch(`https://drive.google.com/embeddedfolderview?id=${ROOT}`, {
    headers: { 'user-agent': 'Mozilla/5.0 (compatible; AbsolutoResidence/1.0)', 'accept-language': 'pt-BR' },
  });
  if (!response.ok) throw new Error(`Drive embed ${response.status}`);
  const html = await response.text();
  const items = [];
  const seen = new Set();
  const chunks = html.split(/id="entry-/).slice(1);
  for (const chunk of chunks) {
    const id = chunk.match(/^([\w-]+)"/)?.[1];
    if (!id || seen.has(id)) continue;
    const href = chunk.match(/href="([^"]+)"/)?.[1] || '';
    const title = chunk.match(/class="flip-entry-title"[^>]*>([\s\S]*?)<\/div>/)?.[1];
    if (!title) continue;
    seen.add(id);
    items.push({ id, name: decode(title), folder: /\/folders\//.test(href), modifiedTime: null });
  }
  if (items.length === 0) throw new Error('Pasta vazia ou não pública');
  return items;
}

export default async function handler(req, res) {
  try {
    const key = process.env.GOOGLE_API_KEY;
    let items;
    try {
      items = key ? await viaApi(key) : await viaEmbed();
    } catch (error) {
      if (!key) throw error;
      items = await viaEmbed();
    }
    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=3600');
    res.status(200).json({ root: ROOT, folders: items.filter((item) => item.folder) });
  } catch (error) {
    res.setHeader('Cache-Control', 's-maxage=60');
    res.status(502).json({ error: String(error && error.message ? error.message : error) });
  }
}
