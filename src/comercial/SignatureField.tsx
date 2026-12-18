// Assinatura da reserva: o cliente confirma nome e CPF e escolhe um estilo de assinatura
// (o nome escrito em letra cursiva), ou desenha com o dedo se preferir.
import { useEffect, useMemo, useState } from 'react';
import { primaryBtn } from './chrome';

// o quadro da reserva é sempre "papel" claro, nos dois temas
const paperField = 'w-full rounded-xl border border-black/20 bg-white px-4 py-3 text-sm text-[#16120c] placeholder:text-black/40';
const paperLabel = 'mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#16120c]/60';
import { formatCpf } from './format';
import { SignaturePad } from './SignaturePad';

export type SignatureMeta = { signerName: string; signerCpf: string; signatureMethod: 'estilo' | 'desenho'; signatureFont?: string };

const FONTS = [
  { family: 'Great Vibes', size: 64 },
  { family: 'Allura', size: 66 },
  { family: 'Dancing Script', size: 54 },
  { family: 'Sacramento', size: 66 },
  { family: 'Parisienne', size: 54 },
  { family: 'Mrs Saint Delafield', size: 66 },
];
const FONTS_URL = `https://fonts.googleapis.com/css2?${FONTS.map((f) => `family=${f.family.replace(/ /g, '+')}`).join('&')}&display=swap`;

function loadFonts() {
  if (document.getElementById('yes-signature-fonts')) return;
  const link = document.createElement('link');
  link.id = 'yes-signature-fonts';
  link.rel = 'stylesheet';
  link.href = FONTS_URL;
  document.head.appendChild(link);
}

/** CPF válido pelos dígitos verificadores. */
export function isValidCpf(value: string): boolean {
  const d = value.replace(/\D/g, '');
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const calc = (len: number) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(d[i]) * (len + 1 - i);
    const r = (sum * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return calc(9) === Number(d[9]) && calc(10) === Number(d[10]);
}

/** Desenha o nome na fonte escolhida e devolve um PNG (fundo transparente, tinta azul-escura). */
async function renderSignature(name: string, family: string, size: number): Promise<string> {
  await document.fonts.load(`${size}px "${family}"`, name);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  ctx.font = `${size}px "${family}"`;
  const w = Math.ceil(ctx.measureText(name).width) + 40;
  canvas.width = Math.max(w, 300) * 2;
  canvas.height = Math.round(size * 1.9) * 2;
  ctx.scale(2, 2);
  ctx.font = `${size}px "${family}"`;
  ctx.fillStyle = '#1b2a4a';
  ctx.textBaseline = 'middle';
  ctx.fillText(name, 20, canvas.height / 4);
  return canvas.toDataURL('image/png');
}

export function SignatureField({
  defaultName,
  defaultCpf,
  onSign,
  busy = false,
}: {
  defaultName: string;
  defaultCpf: string;
  onSign: (dataUrl: string, meta: SignatureMeta) => void;
  busy?: boolean;
}) {
  const [name, setName] = useState(defaultName);
  const [cpf, setCpf] = useState(formatCpf(defaultCpf || ''));
  const [mode, setMode] = useState<'estilo' | 'desenho'>('estilo');
  const [font, setFont] = useState(FONTS[0].family);
  const [drawn, setDrawn] = useState('');
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState('');

  useEffect(loadFonts, []);

  const cleanName = name.trim().replace(/\s+/g, ' ');
  const cpfOk = isValidCpf(cpf);
  const nameOk = cleanName.split(' ').length >= 2;
  const ready = nameOk && cpfOk && agree && (mode === 'estilo' ? Boolean(font) : Boolean(drawn));
  const preview = useMemo(() => cleanName || 'Seu nome', [cleanName]);

  const sign = async () => {
    setError('');
    if (!nameOk) return setError('Escreva o nome completo.');
    if (!cpfOk) return setError('CPF inválido. Confira os números.');
    if (!agree) return setError('Marque a confirmação para assinar.');
    if (mode === 'desenho') {
      if (!drawn) return setError('Desenhe a assinatura no quadro.');
      onSign(drawn, { signerName: cleanName, signerCpf: cpf, signatureMethod: 'desenho' });
      return;
    }
    const f = FONTS.find((x) => x.family === font) ?? FONTS[0];
    const dataUrl = await renderSignature(cleanName, f.family, f.size);
    onSign(dataUrl, { signerName: cleanName, signerCpf: cpf, signatureMethod: 'estilo', signatureFont: f.family });
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
        <label className="block">
          <span className={paperLabel}>Nome completo do cliente</span>
          <input className={paperField} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
        </label>
        <label className="block">
          <span className={paperLabel}>CPF</span>
          <input className={paperField} value={cpf} onChange={(e) => setCpf(formatCpf(e.target.value))} inputMode="numeric" placeholder="000.000.000-00" />
          {cpf.replace(/\D/g, '').length === 11 && !cpfOk ? <span className="mt-1 block text-xs text-[color:var(--ov-danger)]">CPF inválido</span> : null}
        </label>
      </div>

      <div className="flex gap-1 rounded-full border border-black/15 p-1 text-xs font-semibold uppercase tracking-wide">
        {(['estilo', 'desenho'] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            className={`flex-1 rounded-full py-2 ${mode === m ? 'bg-[#16120c] text-[#f4efe6]' : 'opacity-60'}`}
          >
            {m === 'estilo' ? 'Escolher estilo' : 'Desenhar'}
          </button>
        ))}
      </div>

      {mode === 'estilo' ? (
        <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Estilo da assinatura">
          {FONTS.map((f) => (
            <button
              key={f.family}
              type="button"
              role="radio"
              aria-checked={font === f.family}
              onClick={() => setFont(f.family)}
              className={`flex h-20 items-center overflow-hidden rounded-xl border bg-white px-4 text-left transition ${font === f.family ? 'border-[#b8955a] ring-2 ring-[#b8955a]' : 'border-black/15'}`}
            >
              <span className="truncate" style={{ fontFamily: `"${f.family}", cursive`, fontSize: Math.round(f.size * 0.5), color: '#1b2a4a', lineHeight: 1.3 }}>
                {preview}
              </span>
            </button>
          ))}
        </div>
      ) : (
        <SignaturePad value={drawn} onChange={setDrawn} />
      )}

      <label className="flex items-start gap-2 text-xs">
        <input type="checkbox" className="mt-0.5" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
        <span>
          Eu, <b>{cleanName || '—'}</b>, CPF <b>{cpf || '—'}</b>, li a reserva acima e concordo com os termos. Esta assinatura eletrônica vale como a minha assinatura.
        </span>
      </label>
      {error ? <p className="text-sm text-[color:var(--ov-danger)]">{error}</p> : null}
      <button type="button" className={`${primaryBtn} w-full`} disabled={!ready || busy} onClick={() => void sign()}>
        Assinar reserva e gerar Pix
      </button>
    </div>
  );
}
