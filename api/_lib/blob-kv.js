// Emulação, sobre o Vercel Blob privado, dos comandos Redis que o sistema usa:
// GET/SET (texto), HGET/HSET/HDEL/HGETALL/HMGET (hash) e LPUSH/LTRIM/LRANGE (lista).
// Cada chave é um arquivo JSON em kv/<chave>.json. Gravações usam ETag (ifMatch) e repetem
// em caso de conflito, para dois acessos simultâneos não apagarem um ao outro.

const ACCESS = 'private';
const path = (key) => `kv/${String(key).replace(/[^\w.:-]/g, '_')}.json`;

let sdk;
async function blob() {
  if (!sdk) sdk = await import('@vercel/blob');
  return sdk;
}

// Leitura direta e sem cache (o CDN do Blob guarda a versão antiga por até 60 s depois de uma gravação).
function storeHost() {
  const m = String(process.env.BLOB_READ_WRITE_TOKEN || '').match(/^vercel_blob_rw_([a-z0-9]+)_/i);
  return m ? `${m[1].toLowerCase()}.private.blob.vercel-storage.com` : null;
}

async function readFresh(key) {
  const host = storeHost();
  if (!host) return undefined;
  const res = await fetch(`https://${host}/${path(key)}?v=${Date.now()}${Math.random().toString(36).slice(2, 8)}`, {
    headers: { Authorization: `Bearer ${process.env.BLOB_READ_WRITE_TOKEN}`, 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
    cache: 'no-store',
  });
  if (res.status === 404) return { value: null, etag: null };
  if (!res.ok) return undefined; // cai para o SDK
  const text = await res.text();
  let value = null;
  try {
    value = JSON.parse(text);
  } catch {
    value = null;
  }
  return { value, etag: res.headers.get('etag') };
}

async function readDoc(key) {
  try {
    const fresh = await readFresh(key);
    if (fresh) return fresh;
  } catch {
    /* usa o SDK */
  }
  const { get } = await blob();
  let result = null;
  try {
    result = await get(path(key), { access: ACCESS });
  } catch (error) {
    if (/not.?found/i.test(String(error && (error.name || error.message)))) return { value: null, etag: null };
    throw error;
  }
  if (!result || !result.stream) return { value: null, etag: null };
  const text = await new Response(result.stream).text();
  let value = null;
  try {
    value = JSON.parse(text);
  } catch {
    value = null;
  }
  return { value, etag: (result.blob && result.blob.etag) || null };
}

async function writeDoc(key, value, etag) {
  const { put } = await blob();
  const options = { access: ACCESS, allowOverwrite: true, addRandomSuffix: false, contentType: 'application/json', cacheControlMaxAge: 60 };
  if (etag) options.ifMatch = etag;
  await put(path(key), JSON.stringify(value), options);
}

/** Lê, altera e grava com controle de concorrência. mutate devolve { value, result, changed }. */
async function update(key, mutate) {
  for (let attempt = 0; ; attempt += 1) {
    const { value, etag } = await readDoc(key);
    const out = mutate(value);
    if (!out.changed) return out.result;
    try {
      await writeDoc(key, out.value, etag);
      return out.result;
    } catch (error) {
      const conflict = /precondition|412/i.test(String(error && (error.name + ' ' + error.message)));
      if (!conflict || attempt >= 8) throw error;
      await new Promise((resolve) => setTimeout(resolve, 40 + Math.random() * 160 * (attempt + 1)));
    }
  }
}

const asObject = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const asList = (v) => (Array.isArray(v) ? v : []);
const range = (list, start, stop) => {
  const n = list.length;
  let a = Number(start);
  let b = Number(stop);
  if (a < 0) a = Math.max(0, n + a);
  if (b < 0) b = n + b;
  return list.slice(a, Math.min(b, n - 1) + 1);
};

export async function blobCommand([cmd, key, ...args]) {
  switch (String(cmd).toUpperCase()) {
    case 'GET': {
      const { value } = await readDoc(key);
      return value == null ? null : String(value);
    }
    case 'SET':
      return update(key, () => ({ value: String(args[0]), result: 'OK', changed: true }));
    case 'HGET':
      return asObject((await readDoc(key)).value)[args[0]] ?? null;
    case 'HMGET': {
      const hash = asObject((await readDoc(key)).value);
      return args.map((field) => hash[field] ?? null);
    }
    case 'HGETALL': {
      const hash = asObject((await readDoc(key)).value);
      return Object.entries(hash).flat();
    }
    case 'HSET':
      return update(key, (current) => {
        const hash = { ...asObject(current) };
        let added = 0;
        for (let i = 0; i + 1 < args.length; i += 2) {
          if (!(args[i] in hash)) added += 1;
          hash[args[i]] = String(args[i + 1]);
        }
        return { value: hash, result: added, changed: true };
      });
    case 'HDEL':
      return update(key, (current) => {
        const hash = { ...asObject(current) };
        let removed = 0;
        for (const field of args) if (field in hash) {
          delete hash[field];
          removed += 1;
        }
        return { value: hash, result: removed, changed: removed > 0 };
      });
    case 'LPUSH':
      return update(key, (current) => {
        const list = [...args.map(String).reverse(), ...asList(current)].slice(0, 1000);
        return { value: list, result: list.length, changed: true };
      });
    case 'LTRIM':
      return update(key, (current) => {
        const list = asList(current);
        const next = range(list, args[0], args[1]);
        return { value: next, result: 'OK', changed: next.length !== list.length };
      });
    case 'LRANGE':
      return range(asList((await readDoc(key)).value), args[0], args[1]);
    default:
      throw new Error(`Comando não suportado no Blob: ${cmd}`);
  }
}

/** Diagnóstico (sem expor segredos): de onde vem a leitura e o que ela devolve. */
export async function blobDebug(key) {
  const host = storeHost();
  const out = { tokenPrefix: String(process.env.BLOB_READ_WRITE_TOKEN || '').slice(0, 15), host: Boolean(host) };
  if (host) {
    const res = await fetch(`https://${host}/${path(key)}?v=${Date.now()}`, { headers: { Authorization: `Bearer ${process.env.BLOB_READ_WRITE_TOKEN}` }, cache: 'no-store' });
    out.fresh = { status: res.status, cache: res.headers.get('x-vercel-cache'), age: res.headers.get('age'), body: (await res.text()).slice(0, 60) };
  }
  try {
    const { get } = await blob();
    const r = await get(path(key), { access: ACCESS });
    out.sdk = r ? { body: (await new Response(r.stream).text()).slice(0, 60), url: r.blob && r.blob.url ? new URL(r.blob.url).host.split('.').slice(1).join('.') : null } : null;
  } catch (e) {
    out.sdkError = String(e && e.message);
  }
  return out;
}
