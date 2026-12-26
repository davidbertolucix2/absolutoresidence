// Galeria do lazer em tela cheia: abre na imagem tocada e passa para os lados (dedo, setas ou teclado).
import { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';

export type LazerImage = { key: string; title: string };

/** Renders do lazer (public/img/lazer/<key>.webp e <key>-sm.webp). */
export const LAZER_IMAGES: LazerImage[] = [
  { key: 'piscina-raia', title: 'Piscina adulto com raia' },
  { key: 'prainha', title: 'Prainha' },
  { key: 'bar-molhado', title: 'Bar molhado' },
  { key: 'bangalos', title: 'Bangalôs' },
  { key: 'deck-solarium', title: 'Deck solarium' },
  { key: 'fireplace', title: 'Fireplace' },
  { key: 'pergolado', title: 'Estar com pergolado' },
  { key: 'gourmet-externo', title: 'Gourmet externo' },
  { key: 'estar-externo', title: 'Estar externo' },
  { key: 'pizza-wine-bar', title: 'Pizza wine bar' },
  { key: 'salao-festas', title: 'Salão de festas' },
  { key: 'espaco-gourmet', title: 'Espaço gourmet' },
  { key: 'academia', title: 'Academia' },
  { key: 'brinquedoteca', title: 'Brinquedoteca' },
  { key: 'smart-market', title: 'Smart market' },
  { key: 'hall', title: 'Hall social' },
];

/** Botão de comodidade → imagem que mostra exatamente aquele espaço. */
export const AMENITY_IMAGE: Record<string, string> = {
  'Piscina adulto com raia': 'piscina-raia',
  Prainha: 'prainha',
  'Bar molhado': 'bar-molhado',
  Bangalôs: 'bangalos',
  'Deck solarium': 'deck-solarium',
  Academia: 'academia',
  'Salão de festas': 'salao-festas',
  'Gourmet externo': 'gourmet-externo',
  'Pizza wine bar': 'pizza-wine-bar',
  Fireplace: 'fireplace',
  'Estar com pergolado': 'pergolado',
  'Smart market': 'smart-market',
  Brinquedoteca: 'brinquedoteca',
};

export const lazerSrc = (key: string, small = false) => `/img/lazer/${key}${small ? '-sm' : ''}.webp`;

export function LazerViewer({ start, onClose }: { start: number; onClose: () => void }) {
  const track = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = track.current;
    if (el) el.scrollTo({ left: el.clientWidth * start, behavior: 'auto' });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const go = (dir: number) => {
    const el = track.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth, behavior: 'smooth' });
  };
  return (
    <div className="fixed inset-0 z-[80] bg-black/95" role="dialog" aria-modal="true" aria-label="Galeria do lazer">
      <div ref={track} className="no-scrollbar flex h-full snap-x snap-mandatory overflow-x-auto">
        {LAZER_IMAGES.map((img, i) => (
          <figure key={img.key} className="relative flex h-full w-full shrink-0 snap-center flex-col items-center justify-center px-3 sm:px-16">
            <img
              src={lazerSrc(img.key, true)}
              srcSet={`${lazerSrc(img.key, true)} 900w, ${lazerSrc(img.key)} 1920w`}
              sizes="100vw"
              alt={img.title}
              loading={Math.abs(i - start) <= 1 ? 'eager' : 'lazy'}
              className="max-h-[80vh] w-full max-w-6xl rounded-xl object-contain"
            />
            <figcaption className="mt-4 text-center text-sm text-white/85">
              <span className="text-white/50">
                {i + 1}/{LAZER_IMAGES.length} ·{' '}
              </span>
              {img.title}
              <span className="block text-[11px] text-white/45">Perspectiva artística · deslize para o lado</span>
            </figcaption>
          </figure>
        ))}
      </div>
      <button type="button" onClick={onClose} aria-label="Fechar galeria" className="absolute right-4 top-4 grid h-11 w-11 place-items-center rounded-full bg-white/10 text-white">
        <X size={20} />
      </button>
      <button type="button" onClick={() => go(-1)} aria-label="Imagem anterior" className="absolute left-3 top-1/2 hidden h-12 w-12 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white sm:grid">
        <ChevronLeft size={22} />
      </button>
      <button type="button" onClick={() => go(1)} aria-label="Próxima imagem" className="absolute right-3 top-1/2 hidden h-12 w-12 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white sm:grid">
        <ChevronRight size={22} />
      </button>
    </div>
  );
}
