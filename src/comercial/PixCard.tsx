import { useMemo, useState } from 'react';
import { formatBRL } from '../data/units';
import { pixPayload } from './pix';
import { qrSvg } from './qr';
import { whatsappHref } from './format';

type Props = {
  pixKey: string;
  name: string;
  city: string;
  amount: number;
  txid: string;
  message: string;
  shareTitle: string;
  clientPhone?: string;
};

/** Converte o SVG do QR em PNG para compartilhar como imagem (WhatsApp, Instagram, etc.). */
async function svgToPngFile(svg: string, filename: string): Promise<File | null> {
  try {
    const img = new Image();
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('svg'));
      img.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = 720;
    canvas.height = 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 0, 0, 720, 720);
    URL.revokeObjectURL(url);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    return blob ? new File([blob], filename, { type: 'image/png' }) : null;
  } catch {
    return null;
  }
}

export function PixCard({ pixKey, name, city, amount, txid, message, shareTitle, clientPhone = '' }: Props) {
  const [copied, setCopied] = useState(false);
  const [shareNote, setShareNote] = useState('');
  const code = useMemo(() => (pixKey.trim() ? pixPayload({ key: pixKey, name, city, amount, txid, message }) : ''), [pixKey, name, city, amount, txid, message]);
  const svg = useMemo(() => (code ? qrSvg(code) : ''), [code]);

  const text = `${shareTitle}\nSinal de reserva: ${formatBRL(amount, 2)} via Pix para ${name}.\n\nPix copia e cola:\n${code}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  const share = async () => {
    setShareNote('');
    const file = await svgToPngFile(svg, `pix-reserva-${txid}.png`);
    const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
    try {
      if (file && nav.canShare?.({ files: [file] })) {
        await nav.share({ title: shareTitle, text, files: [file] });
        return;
      }
      if (nav.share) {
        await nav.share({ title: shareTitle, text });
        return;
      }
    } catch {
      return; // usuário cancelou
    }
    window.open(whatsappHref(clientPhone, text), '_blank', 'noopener');
    setShareNote('Abrimos o WhatsApp com o Pix copia e cola.');
  };

  if (!code) {
    return (
      <div className="rounded-2xl border border-dashed border-black/20 p-5 text-sm">
        <p className="font-semibold">Pix do sinal ainda não configurado</p>
        <p className="mt-1 opacity-70">A gestão precisa cadastrar a chave Pix de {name} em Gestão → Empresa. A reserva já foi registrada.</p>
      </div>
    );
  }

  return (
    <div className="grid gap-5 rounded-2xl border border-black/10 bg-white p-5 sm:grid-cols-[200px_1fr]">
      <div className="mx-auto w-full max-w-[220px]" aria-label="QR Code Pix" dangerouslySetInnerHTML={{ __html: svg }} />
      <div className="min-w-0 space-y-3 text-sm">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-widest opacity-60">Sinal de reserva via Pix</p>
          <p className="ov-serif mt-1 text-3xl">{formatBRL(amount, 2)}</p>
          <p className="opacity-70">Para {name} · {city}</p>
        </div>
        <p className="break-all rounded-xl bg-black/5 p-3 font-mono text-[11px] leading-relaxed">{code}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="ov-btn ov-btn-gold" onClick={share}>
            Compartilhar Pix
          </button>
          <button type="button" className="ov-btn border border-black/15 text-[#14110c]" onClick={copy}>
            {copied ? 'Copiado ✓' : 'Copiar código'}
          </button>
        </div>
        {shareNote ? <p className="text-xs opacity-60">{shareNote}</p> : null}
        <p className="text-xs opacity-60">O cliente paga pelo app do banco (ler QR ou Pix copia e cola). O valor já vem preenchido.</p>
      </div>
    </div>
  );
}
