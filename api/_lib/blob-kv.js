// Emulação, sobre o Vercel Blob privado, dos comandos Redis que o sistema usa:
// GET/SET/INCR (texto), HGET/HSET/HDEL/HGETALL/HMGET (hash) e LPUSH/LTRIM/LRANGE (lista).
// Cada chave é um arquivo JSON em kv/<chave>.json. Gravações usam ETag (ifMatch) e repetem
// em caso de conflito, para dois acessos simultâneos não apagarem um ao outro.

const ACCESS = 'private';
const path = (key) => `kv/${String(key).replace(/[^\w.:-]/g, '_')}.json`;

let sdk;
async function blob() {
  if (!sdk) sdk = await import('@vercel/blob');
  return sdk;
}

async function readDoc(key) {
  const { get } = await blob();
  let result = null;
  try {
    // useCache: false lê da origem: a gravação feita um instante antes já aparece
    result = await get(path(key), { access: ACCESS, useCache: false });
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
  // a leitura comprimida devolve ETag fraco (W/"…"); a gravação condicional compara com o forte
  const etag = (result.blob && result.blob.etag) || null;
  return { value, etag: etag ? etag.replace(/^W\//, '') : null };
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
    case 'INCR':
      return update(key, (current) => {
        const next = (Number(current) || 0) + 1;
        return { value: String(next), result: next, changed: true };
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

