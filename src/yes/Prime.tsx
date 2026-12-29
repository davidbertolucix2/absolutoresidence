// Página do Prime Residence (Campo Bom/RS), com o conteúdo do site antigo da YES (construtorayes.com.br/primeresidence).
// Abertura: órbita do prédio controlada pela rolagem e pelo arrasto (PrimeOrbit, quadros em public/prime/orbita/).
import { FormEvent, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Archive, Baby, Bike, Car, ChevronLeft, ChevronRight, Download, Dumbbell, FileText, Flame, Instagram, Leaf, MapPin, MessageCircle, Sun, UtensilsCrossed, X } from 'lucide-react';
import { formatBRL } from '../data/units';
import { PRIME_AREA, PRIME_DELIVERY, PRIME_PAYMENT, PRIME_UNITS, primeAvailable, primeMinPrice } from '../data/prime';
import { fieldClass } from '../comercial/chrome';
import { YesLayout } from './YesSite';
import { PrimeOrbit } from './PrimeOrbit';

export const PRIME = {
  whatsapp: '5551998403586',
  phoneLabel: '(51) 99840-3586',
  instagram: '@primecampobom',
  instagramUrl: 'https://www.instagram.com/primecampobom/',
  address: 'Av. Independência, 1435 · Campo Bom/RS',
  mapQuery: 'Av. Independência, 1435 - Campo Bom - RS',
  memorial: '/prime/memorial-descritivo.pdf',
};

/** Galeria: renders da pasta "Prime Residence" do Drive da YES (public/prime/galeria/, WebP; -sm = versão leve). */
const g = (name: string, label: string) => ({ src: `/prime/galeria/${name}.webp`, sm: `/prime/galeria/${name}-sm.webp`, label });
export const PRIME_MEDIA = {
  gallery: [
    g('fachada-rua', 'Fachada'),
    g('fachada-perspectiva', 'Fachada · perspectiva'),
    g('fachada-frontal', 'Fachada · frontal'),
    g('gourmet', 'Espaço gourmet'),
    g('gourmet-2', 'Espaço gourmet'),
    g('fitness', 'Espaço fitness'),
    g('kids', 'Espaço kids'),
    g('kids-2', 'Espaço kids'),
    g('solarium', 'Deck solarium'),
    g('solarium-2', 'Deck solarium'),
    g('bike', 'Bike lounge'),
    g('garagem', 'Garagem coberta'),
  ],
};

const primeWhats = (text: string) => `https://wa.me/${PRIME.whatsapp}?text=${encodeURIComponent(text)}`;
const HELLO = 'Olá! Vim pelo site da YES e quero mais informações sobre o Prime Residence.';

const LAZER = [
  { icon: Dumbbell, title: 'Espaço Fitness', text: 'Academia completa para treinar sem sair de casa.', img: '/prime/galeria/fitness-sm.webp' },
  { icon: Baby, title: 'Espaço Kids', text: 'Ambiente colorido e seguro para as crianças.', img: '/prime/galeria/kids-sm.webp' },
  { icon: Bike, title: 'Bike Lounge', text: 'Com carregador para bicicletas e patinetes elétricos.', img: '/prime/galeria/bike-sm.webp' },
  { icon: UtensilsCrossed, title: 'Espaço Gourmet', text: 'Salão de festas para receber a família e os amigos.', img: '/prime/galeria/gourmet-sm.webp' },
  { icon: Sun, title: 'Deck Solarium', text: 'Um solarium refinado para os dias de sol.', img: '/prime/galeria/solarium-sm.webp' },
  { icon: Leaf, title: 'Green Area', text: 'Área verde e paisagismo para respirar e desacelerar.', img: '' },
];

const DIFERENCIAIS = [
  { title: 'Localização', text: 'Próximo ao centro de Campo Bom, à ciclovia e ao eixo de acesso a Novo Hamburgo.' },
  { title: 'Planta e metragem', text: 'Aprox. 69,55 m² com 2 dormitórios, sendo 1 suíte, living integrado com sacada e churrasqueira, depósito privativo e box coberto.' },
  { title: 'Acabamento e automação', text: 'Aberturas em alumínio anodizado, piso cerâmico retificado, espera para split, pintura externa emborrachada e persianas automatizadas nos dormitórios.' },
];

const FICHA = [
  ['10', 'apartamentos · 2 por andar'],
  ['69,55 m²', '2 dormitórios · 1 suíte'],
  ['Dez/2027', 'entrega prevista'],
  ['+ depósito', 'e box coberto por unidade'],
];

/** Visualizador em tela cheia da galeria (setas, toque e Esc). */
function Lightbox({ items, index, onClose, onMove }: { items: { src: string; label: string }[]; index: number; onClose: () => void; onMove: (i: number) => void }) {
  const go = (d: number) => onMove((index + d + items.length) % items.length);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', key);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', key);
      document.body.style.overflow = '';
    };
  });
  const item = items[index];
  let startX = 0;
  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/95"
      role="dialog"
      aria-label={item.label}
      onClick={onClose}
      onTouchStart={(e) => (startX = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        const dx = e.changedTouches[0].clientX - startX;
        if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
      }}
    >
      <img src={item.src} alt={item.label} className="max-h-[86vh] max-w-[94vw] object-contain" onClick={(e) => e.stopPropagation()} />
      <p className="absolute bottom-5 left-0 right-0 text-center text-sm text-white/80">
        {item.label} · {index + 1}/{items.length}
      </p>
      <button type="button" aria-label="Fechar" className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white" onClick={onClose}>
        <X size={22} />
      </button>
      <button type="button" aria-label="Anterior" className="absolute left-3 top-1/2 hidden -translate-y-1/2 rounded-full bg-white/10 p-2 text-white sm:block" onClick={(e) => (e.stopPropagation(), go(-1))}>
        <ChevronLeft size={26} />
      </button>
      <button type="button" aria-label="Próxima" className="absolute right-3 top-1/2 hidden -translate-y-1/2 rounded-full bg-white/10 p-2 text-white sm:block" onClick={(e) => (e.stopPropagation(), go(1))}>
        <ChevronRight size={26} />
      </button>
    </div>
  );
}

export function PrimePage() {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    window.open(primeWhats(`Olá! Sou ${name || 'interessado(a)'}${phone ? ` (${phone})` : ''} e quero garantir minha unidade no Prime Residence.`), '_blank', 'noopener');
  };
  const { gallery } = PRIME_MEDIA;
  const [shown, setShown] = useState<number | null>(null);
  const available = primeAvailable();
  const from = primeMinPrice();

  return (
    <YesLayout title="Prime Residence — YES Construtora · Campo Bom/RS">
      <PrimeOrbit>
        <p className="ov-kicker">YES Construtora · Campo Bom/RS</p>
        <h1 className="ov-serif mt-4 text-5xl leading-[0.98] sm:text-7xl lg:text-8xl">Prime Residence</h1>
        <p className="mt-5 max-w-xl text-xl text-[color:var(--ov-cream)]/85">Inovação e eficiência em viver bem.</p>
        <p className="mt-3 hidden max-w-xl text-[color:var(--ov-cream)]/70 sm:block">
          Empreendimento de alto padrão em Campo Bom/RS, pensado a partir do que os clientes mais pedem: qualidade de vida.
        </p>
        <p className="mt-4 text-sm font-semibold uppercase tracking-widest text-[color:var(--ov-gold-2)]">
          Entrega prevista {PRIME_DELIVERY}
          {from ? ` · a partir de ${formatBRL(from)}` : ''}
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <a href={primeWhats(HELLO)} target="_blank" rel="noreferrer" className="ov-btn ov-btn-gold">
            Quero mais informações
          </a>
          <a href={PRIME.memorial} target="_blank" rel="noreferrer" className="ov-btn ov-btn-ghost">
            <FileText size={16} /> Ficha técnica
          </a>
        </div>
      </PrimeOrbit>

      <section className="border-y border-[color:var(--ov-line)] bg-[#0f1218]">
        <div className="ov-wrap grid grid-cols-2 gap-6 py-10 md:grid-cols-4">
          {FICHA.map(([n, l]) => (
            <div key={l}>
              <p className="ov-serif text-4xl text-[color:var(--ov-gold-2)]">{n}</p>
              <p className="mt-1 text-xs uppercase tracking-wider text-[color:var(--ov-muted)]">{l}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="ov-wrap py-16 md:py-24">
        <p className="ov-kicker">Diferenciais</p>
        <h2 className="ov-serif mt-3 max-w-3xl text-4xl sm:text-5xl">Seis opções Prime de conforto, lazer e convívio com a família.</h2>
        <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-5 md:mt-12 lg:grid-cols-3">
          {LAZER.map(({ icon: Icon, title, text, img }) => (
            <div key={title} className="ov-card overflow-hidden">
              {img ? (
                <div className="aspect-[4/3] overflow-hidden">
                  <img src={img} alt={title} loading="lazy" className="h-full w-full object-cover" />
                </div>
              ) : (
                <div className="flex aspect-[4/3] items-center justify-center bg-[radial-gradient(ellipse_at_center,rgba(120,160,110,.25),transparent_70%)]">
                  <Leaf className="text-[color:var(--ov-gold-2)]" size={40} strokeWidth={1.2} />
                </div>
              )}
              <div className="p-4 sm:p-6">
                <Icon className="text-[color:var(--ov-gold-2)]" size={22} strokeWidth={1.5} />
                <h3 className="ov-serif mt-2 text-lg leading-tight sm:mt-3 sm:text-2xl">{title}</h3>
                <p className="mt-1.5 text-xs text-[color:var(--ov-cream)]/70 sm:mt-2 sm:text-sm">{text}</p>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-10 grid gap-6 md:mt-14 md:grid-cols-3 md:gap-8">
          {DIFERENCIAIS.map((d) => (
            <div key={d.title} className="border-l border-[color:var(--ov-gold)]/40 pl-5">
              <p className="ov-kicker">{d.title}</p>
              <p className="mt-3 text-[color:var(--ov-cream)]/80">{d.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="border-y border-[color:var(--ov-line)] bg-[#0f1218] py-16 md:py-24">
        <div className="ov-wrap grid gap-12 md:grid-cols-2">
          <div>
            <p className="ov-kicker">Estilo de vida</p>
            <h2 className="ov-serif mt-3 text-4xl sm:text-5xl">Um refúgio de sofisticação e conforto.</h2>
            <p className="mt-6 text-[color:var(--ov-cream)]/80">
              Academia completa, espaço gourmet com salão de festas, espaço kids, bike lounge com carregador para bicicletas e patinetes elétricos, garagem coberta e um
              solarium refinado. A localização é importante, mas o verdadeiro valor é a experiência que o Prime oferece.
            </p>
          </div>
          <div className="ov-card p-7">
            <p className="ov-kicker">Seu refúgio pessoal</p>
            <h3 className="ov-serif mt-3 text-3xl">Apartamentos de {PRIME_AREA.toLocaleString('pt-BR')} m²</h3>
            <ul className="mt-5 space-y-3 text-[color:var(--ov-cream)]/85">
              <li className="flex items-center gap-3">
                <span className="h-1.5 w-1.5 rounded-full bg-[color:var(--ov-gold-2)]" />2 quartos, sendo 1 suíte
              </li>
              <li className="flex items-center gap-3">
                <Flame size={16} className="text-[color:var(--ov-gold-2)]" />
                Living integrado com sacada fechada e churrasqueira
              </li>
              <li className="flex items-center gap-3">
                <Car size={16} className="text-[color:var(--ov-gold-2)]" />1 vaga de garagem coberta
              </li>
              <li className="flex items-center gap-3">
                <Archive size={16} className="text-[color:var(--ov-gold-2)]" />
                Depósito privativo
              </li>
            </ul>
            <a href={PRIME.memorial} target="_blank" rel="noreferrer" className="ov-btn ov-btn-ghost mt-7">
              <Download size={16} /> Memorial descritivo (PDF)
            </a>
          </div>
        </div>
      </section>

      {gallery.length > 0 && (
        <section className="ov-wrap py-16 md:py-24">
          <p className="ov-kicker">Galeria</p>
          <h2 className="ov-serif mt-3 text-4xl sm:text-5xl">Descubra o Prime.</h2>
          <div className="mt-10 grid grid-cols-2 gap-3 md:grid-cols-3">
            {gallery.map((g, i) => (
              <button
                type="button"
                key={g.src}
                onClick={() => setShown(i)}
                className={`group relative overflow-hidden rounded-2xl text-left ${i === 0 ? 'col-span-2 row-span-2 aspect-square md:aspect-auto' : 'aspect-[4/3]'}`}
              >
                <img src={i === 0 ? g.src : g.sm} alt={g.label} loading="lazy" className="h-full w-full object-cover transition duration-700 group-hover:scale-105" />
                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-3 text-xs font-semibold uppercase tracking-wider">{g.label}</span>
              </button>
            ))}
          </div>
          <p className="mt-3 text-xs text-[color:var(--ov-muted)]">Imagens meramente ilustrativas. Toque para ampliar.</p>
          {shown !== null ? <Lightbox items={gallery} index={shown} onClose={() => setShown(null)} onMove={setShown} /> : null}
        </section>
      )}

      <section className="border-y border-[color:var(--ov-line)] bg-[#0f1218] py-16 md:py-24">
        <div className="ov-wrap">
          <p className="ov-kicker">Planta e unidades</p>
          <h2 className="ov-serif mt-3 text-4xl sm:text-5xl">Dois apartamentos por andar.</h2>
          <button type="button" onClick={() => window.open('/prime/galeria/planta.webp', '_blank', 'noopener')} className="mt-8 block w-full overflow-hidden rounded-2xl bg-white p-2">
            <img src="/prime/galeria/planta-sm.webp" srcSet="/prime/galeria/planta-sm.webp 1200w, /prime/galeria/planta.webp 2400w" sizes="(min-width: 1024px) 1100px, 100vw" alt="Planta baixa humanizada do pavimento tipo" loading="lazy" className="w-full" />
          </button>
          <p className="mt-2 text-xs text-[color:var(--ov-muted)]">Planta humanizada do pavimento tipo, meramente ilustrativa. Toque para ampliar.</p>
          <div className="mt-10 grid gap-8 lg:grid-cols-[1.2fr_1fr]">
            <div>
              <h3 className="ov-serif text-2xl">
                {available.length} de {PRIME_UNITS.length} unidades disponíveis
              </h3>
              <div className="mt-4 overflow-hidden rounded-2xl border border-[color:var(--ov-line)]">
                <table className="w-full text-sm">
                  <thead className="bg-white/[.03] text-left text-[11px] uppercase tracking-wider text-[color:var(--ov-muted)]">
                    <tr>
                      <th className="p-3">Apto</th>
                      <th className="p-3">Posição</th>
                      <th className="hidden p-3 sm:table-cell">Box · depósito</th>
                      <th className="p-3 text-right">Valor</th>
                    </tr>
                  </thead>
                  <tbody>
                    {available.map((u) => (
                      <tr key={u.id} className="border-t border-[color:var(--ov-line)]">
                        <td className="p-3 font-semibold">{u.id}</td>
                        <td className="p-3">
                          {u.floor}º · {u.side.toLowerCase()}
                        </td>
                        <td className="hidden p-3 text-[color:var(--ov-muted)] sm:table-cell">
                          {u.box} · {u.deposit}
                        </td>
                        <td className="p-3 text-right font-semibold text-[color:var(--ov-gold-2)]">{formatBRL(u.price ?? 0)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-2 text-xs text-[color:var(--ov-muted)]">Valores da tabela de vendas 12/2026, corrigidos pelo CUB R16-A. Sujeitos a alteração sem aviso.</p>
            </div>
            <div>
              <h3 className="ov-serif text-2xl">Plano de pagamento</h3>
              <ul className="mt-4 space-y-3">
                {PRIME_PAYMENT.map((p) => (
                  <li key={p.title} className="flex items-baseline gap-3 border-b border-[color:var(--ov-line)] pb-3">
                    <span className="h-1.5 w-1.5 shrink-0 translate-y-[-2px] rounded-full bg-[color:var(--ov-gold-2)]" />
                    <span>
                      <b>{p.title}</b> <span className="text-[color:var(--ov-cream)]/70">{p.text}</span>
                    </span>
                  </li>
                ))}
              </ul>
              <a href={primeWhats('Olá! Quero simular o plano de pagamento do Prime Residence.')} target="_blank" rel="noreferrer" className="ov-btn ov-btn-gold mt-6">
                Simular meu plano
              </a>
            </div>
          </div>
        </div>
      </section>

      <section className="ov-wrap grid gap-10 py-16 md:py-24 md:grid-cols-2">
        <div>
          <p className="ov-kicker">Localização privilegiada</p>
          <h2 className="ov-serif mt-3 text-4xl sm:text-5xl">No coração de Campo Bom.</h2>
          <p className="mt-5 text-[color:var(--ov-cream)]/80">Lazer, comércio e serviços ao seu alcance, perto do centro, da ciclovia e do acesso a Novo Hamburgo.</p>
          <p className="mt-6 flex items-center gap-2 text-[color:var(--ov-gold-2)]">
            <MapPin size={18} /> {PRIME.address}
          </p>
        </div>
        <iframe
          title="Mapa do Prime Residence"
          className="h-[260px] w-full rounded-3xl sm:h-[340px] border border-[color:var(--ov-line)] grayscale-[40%]"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          src={`https://maps.google.com/maps?q=${encodeURIComponent(PRIME.mapQuery)}&z=16&output=embed`}
        />
      </section>

      <section className="border-t border-[color:var(--ov-line)] bg-[#0f1218] py-16 md:py-24">
        <div className="ov-wrap grid gap-10 md:grid-cols-[1fr_420px]">
          <div>
            <p className="ov-kicker">Agende uma visita</p>
            <h2 className="ov-serif mt-3 text-4xl sm:text-5xl">Garanta já a sua unidade.</h2>
            <p className="mt-4 max-w-xl text-[color:var(--ov-cream)]/75">{`Restam ${available.length} apartamentos. Fale com o comercial do Prime e prepare-se para viver uma experiência nova.`}</p>
            <div className="mt-6 flex flex-wrap gap-3 text-sm">
              <a href={primeWhats(HELLO)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-[color:var(--ov-gold-2)]">
                <MessageCircle size={16} /> WhatsApp {PRIME.phoneLabel}
              </a>
              <a href={PRIME.instagramUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-[color:var(--ov-cream)]/80">
                <Instagram size={16} /> {PRIME.instagram}
              </a>
            </div>
            <p className="mt-8 text-sm text-[color:var(--ov-muted)]">Corretor parceiro? As propostas do Prime já podem ser feitas na área do corretor.</p>
            <Link to="/membros/propostas?empreendimento=prime" className="ov-btn ov-btn-ghost mt-4">
              Área do corretor
            </Link>
          </div>
          <form onSubmit={submit} className="ov-card space-y-3 p-6">
            <input className={fieldClass} placeholder="Seu nome" value={name} onChange={(e) => setName(e.target.value)} required />
            <input className={fieldClass} placeholder="WhatsApp" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <button type="submit" className="ov-btn ov-btn-gold w-full">
              Quero garantir minha unidade
            </button>
            <p className="text-xs text-[color:var(--ov-muted)]">Abre o WhatsApp do comercial do Prime ({PRIME.phoneLabel}).</p>
          </form>
        </div>
      </section>
    </YesLayout>
  );
}
