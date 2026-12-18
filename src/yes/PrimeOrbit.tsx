// Vídeo do Prime (órbita de 10 s em volta do prédio) controlado pelo usuário:
// - rolar a página gira a câmera (a seção fica presa enquanto o vídeo avança);
// - arrastar para os lados (dedo no celular, botão esquerdo do mouse no computador) também gira.
// Usa uma sequência de quadros em canvas (100 quadros), que fica lisa em qualquer celular,
// inclusive iPhone, onde pular dentro de um <video> engasga.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Hand } from 'lucide-react';

const FRAMES = 100;
const src = (set: 'hd' | 'sd', i: number) => `/prime/orbita/${set}/${String(i + 1).padStart(3, '0')}.webp`;

export function PrimeOrbit({ children }: { children: ReactNode }) {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hint, setHint] = useState(true);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const section = sectionRef.current;
    const canvas = canvasRef.current;
    if (!section || !canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const set: 'hd' | 'sd' = window.innerWidth >= 768 ? 'hd' : 'sd';
    const imgs: (HTMLImageElement | null)[] = Array(FRAMES).fill(null);
    let alive = true;
    let dirty = true;

    // carrega o 1º quadro, depois os demais intercalados (a órbita fica utilizável cedo)
    const order: number[] = [0];
    for (let step = 32; step >= 1; step = Math.floor(step / 2)) for (let i = 0; i < FRAMES; i += step) if (!order.includes(i)) order.push(i);
    let next = 0;
    const loadOne = () => {
      if (!alive || next >= order.length) return;
      const i = order[next++];
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        imgs[i] = img;
        if (i === 0) setReady(true);
        dirty = true;
        loadOne();
      };
      img.onerror = () => loadOne();
      img.src = src(set, i);
    };
    for (let k = 0; k < 6; k++) loadOne();

    // posição: rolagem + arrasto, em quadros
    let target = 0;
    let shown = 0;
    let lastProgress = 0;
    const progress = () => {
      const r = section.getBoundingClientRect();
      const total = section.offsetHeight - window.innerHeight;
      return total > 0 ? Math.min(1, Math.max(0, -r.top / total)) : 0;
    };
    lastProgress = progress();
    target = lastProgress * (FRAMES - 1);
    const clamp = (v: number) => Math.min(FRAMES - 1, Math.max(0, v));

    const onScroll = () => {
      const p = progress();
      target = clamp(target + (p - lastProgress) * (FRAMES - 1));
      // no começo e no fim da seção a rolagem manda (volta ao quadro certo)
      if (p <= 0) target = 0;
      if (p >= 1) target = FRAMES - 1;
      lastProgress = p;
    };

    let dragging = false;
    let lastX = 0;
    const onDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      dragging = true;
      lastX = e.clientX;
      canvas.setPointerCapture(e.pointerId);
      canvas.style.cursor = 'grabbing';
      setHint(false);
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      // arrastar a largura do quadro ≈ a órbita inteira; arrastar para a esquerda gira para a frente
      target = clamp(target - (dx / Math.max(240, canvas.clientWidth)) * (FRAMES - 1));
    };
    const onUp = (e: PointerEvent) => {
      dragging = false;
      canvas.style.cursor = 'grab';
      if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    };

    const nearest = (i: number) => {
      if (imgs[i]) return imgs[i];
      for (let d = 1; d < FRAMES; d++) {
        if (imgs[i - d]) return imgs[i - d];
        if (imgs[i + d]) return imgs[i + d];
      }
      return null;
    };

    let raf = 0;
    let lastDrawn = -1;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      shown += (target - shown) * 0.25;
      if (Math.abs(target - shown) < 0.01) shown = target;
      const i = Math.round(shown);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.round(canvas.clientWidth * dpr);
      const h = Math.round(canvas.clientHeight * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        dirty = true;
      }
      if (i === lastDrawn && !dirty) return;
      const img = nearest(i);
      if (!img) return;
      // "cover": preenche o quadro sem distorcer
      const s = Math.max(w / img.naturalWidth, h / img.naturalHeight);
      const dw = img.naturalWidth * s;
      const dh = img.naturalHeight * s;
      ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
      lastDrawn = i;
      dirty = false;
    };
    raf = requestAnimationFrame(draw);

    window.addEventListener('scroll', onScroll, { passive: true });
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    const hideHint = () => setHint(false);
    const hintTimer = window.setTimeout(() => window.addEventListener('scroll', hideHint, { once: true, passive: true }), 1200);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      window.clearTimeout(hintTimer);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('scroll', hideHint);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
    };
  }, []);

  return (
    <section ref={sectionRef} className="relative h-[260vh] md:h-[300vh]">
      <div className="sticky top-0 h-[100dvh] overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_75%_15%,rgba(201,169,110,.22),transparent_55%),#0b0d12]" />
        <div className="ov-wrap relative z-10 grid h-full items-end gap-8 pb-10 pt-24 md:grid-cols-[1fr_minmax(0,440px)] md:items-center md:pb-0">
          {/* no celular o prédio fica de fundo; no computador, num painel ao lado do texto */}
          <div className="absolute inset-0 md:relative md:inset-auto md:order-2 md:h-[min(84vh,780px)] md:overflow-hidden md:rounded-[28px] md:border md:border-[color:var(--ov-line)] md:shadow-2xl">
            <img src="/prime/orbita/poster.jpg" alt="" aria-hidden="true" className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ${ready ? 'opacity-0' : 'opacity-100'}`} />
            <canvas
              ref={canvasRef}
              role="img"
              aria-label="Prime Residence em 3D: role a página ou arraste para girar o prédio"
              className="absolute inset-0 h-full w-full cursor-grab select-none"
              style={{ touchAction: 'pan-y' }}
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[color:var(--ov-bg)] via-black/55 to-black/10 md:from-black/40 md:via-transparent md:to-transparent" />
            <div
              className={`pointer-events-none absolute left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full bg-black/55 px-4 py-2 text-xs font-semibold text-white backdrop-blur transition-opacity duration-700 top-[14%] md:top-auto md:bottom-5 ${
                hint ? 'opacity-100' : 'opacity-0'
              }`}
            >
              <Hand size={14} /> Role ou arraste para girar
            </div>
          </div>
          <div className="pointer-events-none relative md:order-1">
            <div className="pointer-events-auto">{children}</div>
          </div>
        </div>
      </div>
    </section>
  );
}
