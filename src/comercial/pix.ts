// Pix "copia e cola" (BR Code estático, padrão EMV do Banco Central) com valor fixo.

const field = (id: string, value: string) => `${id}${String(value.length).padStart(2, '0')}${value}`;

function crc16(payload: string): string {
  let crc = 0xffff;
  for (const byte of new TextEncoder().encode(payload)) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/** Tira acentos e caracteres fora do padrão do BR Code. */
function clean(value: string, max: number): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9 .\-@]/g, '')
    .trim()
    .slice(0, max);
}

/** Normaliza a chave: telefone vira +55DDDNUMERO, CPF/CNPJ só dígitos; e-mail e chave aleatória ficam como estão. */
export function normalizePixKey(raw: string): string {
  const key = raw.trim();
  if (!key) return '';
  if (key.includes('@')) return key.toLowerCase();
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key)) return key.toLowerCase();
  const digits = key.replace(/\D/g, '');
  if (key.startsWith('+')) return `+${digits}`;
  if (digits.length === 11 && /^\(?\d{2}\)?\s?9/.test(key) && !/[.-]\d{2}$/.test(key)) return `+55${digits}`; // celular com DDD
  return digits; // CPF (11) ou CNPJ (14)
}

export type PixInput = { key: string; name: string; city: string; amount: number; txid?: string; message?: string };

export function pixPayload({ key, name, city, amount, txid = '***', message = '' }: PixInput): string {
  const account = field('00', 'br.gov.bcb.pix') + field('01', normalizePixKey(key)) + (message ? field('02', clean(message, 40)) : '');
  const ref = clean(txid, 25).replace(/[^A-Za-z0-9]/g, '') || '***';
  const body =
    field('00', '01') +
    field('26', account) +
    field('52', '0000') +
    field('53', '986') +
    field('54', amount.toFixed(2)) +
    field('58', 'BR') +
    field('59', clean(name, 25) || 'RECEBEDOR') +
    field('60', clean(city, 15) || 'BRASIL') +
    field('62', field('05', ref)) +
    '6304';
  return body + crc16(body);
}
