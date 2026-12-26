// Site institucional da YES Construtora: página inicial e páginas de empreendimento.
// Cada empreendimento de DEVELOPMENTS (src/data/developments.ts) ganha um card aqui e uma página:
// a do Absoluto é a landing própria (/absoluto); os demais usam a página padrão abaixo (/prime, …).
import { FormEvent, useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, Instagram, Menu, MessageCircle, X } from 'lucide-react';
import { BRAND, DEVELOPMENT_LIST, type Development } from '../data/developments';
import { AVAILABLE_UNITS, formatBRL } from '../data/units';
import { fieldClass } from '../comercial/chrome';
import { PrivacyNotice } from './Privacy';

export const whatsHref = (text: string) => `https://wa.me/${BRAND.whatsapp}?text=${encodeURIComponent(text)}`;

export function WhatsFab({ text }: { text: string }) {
  return (
    <a
      href={whatsHref(text)}
      target="_blank"
      rel="noreferrer"
      aria-label="Falar com o comercial da YES no WhatsApp"
      className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-full bg-[#25d366] px-4 py-3 text-sm font-semibold text-[#0b2716] shadow-2xl transition hover:scale-105"
    >
      <MessageCircle size={18} />
      <span className="hidden sm:inline">Comercial YES</span>
    </a>
  );
}

/** Logo oficial (kit de marca): branca sobre fundo transparente, sem alteração do desenho. */
function YesLogo({ height = 34 }: { height?: number }) {
  return <img src="/img/marca/yes-logo-branca.png" alt="YES Construtora" style={{ height, width: 'auto' }} />;
}

export function YesLayout({ children, title }: { children: ReactNode; title: string }) {
  const [scrolled, setScrolled] = useState(false);
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => setMenuOpen(false), [pathname]);
  useEffect(() => {
    document.title = title;
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [title]);
  return (
    <div className="ab-site yes-site min-h-screen bg-[color:var(--ov-bg)] text-[color:var(--ov-cream)]">
      <header className={`ov-nav ${scrolled || pathname !== '/' ? 'is-scrolled' : ''}`}>
        <div className="ov-wrap flex h-[72px] items-center justify-between gap-4">
          <Link to="/" aria-label="YES Construtora — início">
            <YesLogo />
          </Link>
          <nav className="hidden items-center gap-7 text-[13px] font-medium tracking-wide text-[color:var(--ov-cream)]/80 md:flex">
            <a href="/#empreendimentos" className="ab-navlink">
              Empreendimentos
            </a>
            <a href="/#sobre" className="ab-navlink">
              A construtora
            </a>
            <a href="/#contato" className="ab-navlink">
              Contato
            </a>
          </nav>
          <div className="flex items-center gap-2">
            <Link to="/entrar" className="hidden text-[13px] font-medium text-[color:var(--ov-cream)]/70 hover:text-[color:var(--ov-cream)] md:inline">
              Área do corretor
            </Link>
            <a href={whatsHref('Olá! Vim pelo site da YES Construtora.')} target="_blank" rel="noreferrer" className="ov-btn ov-btn-gold whitespace-nowrap !px-4 !py-2 text-xs sm:text-sm">
              <span className="sm:hidden">Comercial</span>
              <span className="hidden sm:inline">Fale com o comercial</span>
            </a>
            <button
              type="button"
              aria-label={menuOpen ? 'Fechar menu' : 'Abrir menu'}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((v) => !v)}
              className="grid h-10 w-10 place-items-center rounded-full border border-[color:var(--ov-line)] bg-black/30 md:hidden"
            >
              {menuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>
      </header>
      {menuOpen ? (
        <div className="fixed inset-0 z-[25] bg-black/70 backdrop-blur-sm md:hidden" onClick={() => setMenuOpen(false)}>
          <nav
            className="absolute inset-x-3 top-[80px] space-y-1 rounded-3xl border border-[color:var(--ov-line)] bg-[#0f1218] p-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {[
              ...DEVELOPMENT_LIST.map((d) => ({ to: d.path, label: d.name, sub: d.city })),
              { to: '/#sobre', label: 'A construtora', sub: 'Do projeto às chaves' },
              { to: '/#contato', label: 'Contato', sub: `WhatsApp ${BRAND.phoneLabel}` },
              { to: '/entrar', label: 'Área do corretor', sub: 'Propostas, reservas e material' },
              { to: BRAND.instagramUrl, label: 'Instagram', sub: BRAND.instagram },
            ].map((item) =>
              item.to.startsWith('http') ? (
                <a key={item.to} href={item.to} target="_blank" rel="noreferrer" className="block rounded-2xl px-4 py-3 active:bg-white/5">
                  <span className="block text-base font-semibold">{item.label}</span>
                  <span className="block text-xs text-[color:var(--ov-muted)]">{item.sub}</span>
                </a>
              ) :
              item.to.startsWith('/#') ? (
                <a key={item.to} href={item.to} onClick={() => setMenuOpen(false)} className="block rounded-2xl px-4 py-3 active:bg-white/5">
                  <span className="block text-base font-semibold">{item.label}</span>
                  <span className="block text-xs text-[color:var(--ov-muted)]">{item.sub}</span>
                </a>
              ) : (
                <Link key={item.to} to={item.to} onClick={() => setMenuOpen(false)} className="block rounded-2xl px-4 py-3 active:bg-white/5">
                  <span className="block text-base font-semibold">{item.label}</span>
                  <span className="block text-xs text-[color:var(--ov-muted)]">{item.sub}</span>
                </Link>
              ),
            )}
          </nav>
        </div>
      ) : null}
      <main>{children}</main>
      <footer id="contato" className="border-t border-[color:var(--ov-line)] pb-24 pt-14 md:pb-14">
        <div className="ov-wrap grid gap-10 md:grid-cols-[1.2fr_1fr_1fr]">
          <div>
            <YesLogo height={52} />
            <p className="mt-5 max-w-sm text-sm leading-relaxed text-[color:var(--ov-muted)]">
              Construção e incorporação de alto padrão: empreendimentos residenciais, casas de alto padrão, obras comerciais e industriais.
            </p>
            <div className="mt-5 flex gap-2">
              <a href={BRAND.instagramUrl} target="_blank" rel="noreferrer" aria-label="Instagram da YES Construtora" className="grid h-10 w-10 place-items-center rounded-full border border-[color:var(--ov-line)] hover:border-[color:var(--ov-gold)]">
                <Instagram size={18} />
              </a>
              <a href={whatsHref('Olá! Vim pelo site da YES Construtora.')} target="_blank" rel="noreferrer" aria-label="WhatsApp da YES Construtora" className="grid h-10 w-10 place-items-center rounded-full border border-[color:var(--ov-line)] hover:border-[color:var(--ov-gold)]">
                <MessageCircle size={18} />
              </a>
            </div>
          </div>
          <div className="space-y-2 text-sm">
            <p className="ov-kicker">Comercial</p>
            <a href={whatsHref('Olá! Vim pelo site da YES Construtora.')} target="_blank" rel="noreferrer" className="block text-lg text-[color:var(--ov-gold-2)]">
              WhatsApp {BRAND.phoneLabel}
            </a>
            <a href={BRAND.instagramUrl} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-[color:var(--ov-cream)]/80 hover:text-[color:var(--ov-cream)]">
              <Instagram size={15} /> {BRAND.instagram}
            </a>
          </div>
          <div className="space-y-2 text-sm">
            <p className="ov-kicker">Empreendimentos</p>
            {DEVELOPMENT_LIST.map((d) => (
              <Link key={d.id} to={d.path} className="block text-[color:var(--ov-cream)]/80 hover:text-[color:var(--ov-cream)]">
                {d.name}
              </Link>
            ))}
            <Link to="/entrar" className="block text-[color:var(--ov-cream)]/80 hover:text-[color:var(--ov-cream)]">
              Área do corretor
            </Link>
          </div>
        </div>
        <p className="ov-wrap mt-10 text-xs text-[color:var(--ov-muted)]">
          © {new Date().getFullYear()} YES CONSTRUTORA LTDA · CNPJ 12.231.327/0001-53 · Cachoeirinha/RS · Porto Belo/SC. Imagens ilustrativas. ·{' '}
          <Link to="/privacidade" className="underline">
            Política de privacidade
          </Link>{' '}
          ·{' '}
          <Link to="/termos" className="underline">
            Termos de uso
          </Link>
        </p>
      </footer>
      <WhatsFab text="Olá! Vim pelo site da YES Construtora." />
      <PrivacyNotice />
    </div>
  );
}

function fromPrice(dev: Development): string | null {
  if (dev.id !== 'absoluto' || !AVAILABLE_UNITS.length) return null;
  const min = Math.min(...AVAILABLE_UNITS.filter((u) => u.status === 'disponivel').map((u) => u.price ?? Infinity));
  return Number.isFinite(min) ? `a partir de ${formatBRL(min)}` : null;
}

function DevCard({ dev }: { dev: Development }) {
  const price = fromPrice(dev);
  return (
    <Link to={dev.path} className="group relative block min-h-[420px] overflow-hidden rounded-3xl border border-[color:var(--ov-line)] bg-[#11141b]">
      {dev.cover ? (
        <img src={dev.cover} alt={dev.name} className="absolute inset-0 h-full w-full object-cover opacity-80 transition duration-700 group-hover:scale-105" />
      ) : (
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_30%_20%,rgba(201,169,110,.25),transparent_60%)]" />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 p-7">
        <p className="ov-kicker">
          {dev.city} · {dev.status}
        </p>
        <h3 className="ov-serif mt-2 text-4xl">{dev.name}</h3>
        <p className="mt-2 max-w-md text-sm text-[color:var(--ov-cream)]/75">{dev.tagline}</p>
        <p className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-[color:var(--ov-gold-2)]">
          {price ?? 'Conheça'} <ArrowRight size={16} className="transition group-hover:translate-x-1" />
        </p>
      </div>
    </Link>
  );
}

export function YesHome() {
  return (
    <YesLayout title="YES Construtora — construção e incorporação de alto padrão">
      <section className="relative flex min-h-[92vh] items-end overflow-hidden">
        <img src="/img/hero-noturna.jpg" alt="" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-[color:var(--ov-bg)] via-black/40 to-black/30" />
        <div className="ov-wrap relative z-10 pb-14 pt-32 md:pb-20 md:pt-40">
          <p className="ov-kicker">YES Construtora</p>
          <h1 className="ov-serif mt-4 max-w-4xl text-5xl leading-[1.02] sm:text-7xl">Construímos para quem quer mais.</h1>
          <p className="mt-6 max-w-2xl text-lg text-[color:var(--ov-cream)]/80">Referência em construção de alto padrão. Empreendimentos residenciais, casas de alto padrão, obras comerciais e industriais.</p>
          <div className="mt-9 flex flex-wrap gap-3">
            <a href="#empreendimentos" className="ov-btn ov-btn-gold">
              Ver empreendimentos
            </a>
            <a href={whatsHref('Olá! Vim pelo site da YES Construtora.')} target="_blank" rel="noreferrer" className="ov-btn ov-btn-ghost">
              Falar com o comercial
            </a>
          </div>
        </div>
      </section>

      <section id="empreendimentos" className="ov-wrap scroll-mt-24 py-16 md:py-24">
        <p className="ov-kicker">Empreendimentos</p>
        <h2 className="ov-serif mt-3 text-4xl sm:text-5xl">Onde estamos construindo</h2>
        <div className="mt-10 grid gap-6 md:grid-cols-2">
          {DEVELOPMENT_LIST.map((d) => (
            <DevCard key={d.id} dev={d} />
          ))}
        </div>
      </section>

      <section id="sobre" className="scroll-mt-24 border-y border-[color:var(--ov-line)] bg-[#0f1218] py-16 md:py-24">
        <div className="ov-wrap grid gap-12 md:grid-cols-[1fr_1fr]">
          <div>
            <p className="ov-kicker">A construtora</p>
            <h2 className="ov-serif mt-3 text-4xl sm:text-5xl">Do projeto à entrega das chaves.</h2>
          </div>
          <div className="space-y-5 text-[color:var(--ov-cream)]/80">
            <p>
              A YES Construtora incorpora e constrói empreendimentos residenciais, comerciais e industriais, cuidando de cada etapa: terreno, projeto, aprovação, obra e
              entrega.
            </p>
            <p>Também construiu e segue construindo casas de alto padrão sob medida, com o mesmo cuidado de projeto e acabamento dos nossos empreendimentos.</p>
            <div className="grid grid-cols-3 gap-4 pt-4">
              {[
                [String(DEVELOPMENT_LIST.length), 'empreendimentos no site'],
                ['Casas', 'de alto padrão sob medida'],
                ['100x', 'parcelamento direto com a construtora'],
              ].map(([n, l]) => (
                <div key={l}>
                  <p className="ov-serif text-4xl text-[color:var(--ov-gold-2)]">{n}</p>
                  <p className="mt-1 text-xs text-[color:var(--ov-muted)]">{l}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="ov-wrap py-16 md:py-24 text-center">
        <p className="ov-kicker justify-center">Corretores parceiros</p>
        <h2 className="ov-serif mx-auto mt-3 max-w-3xl text-4xl sm:text-5xl">Venda YES com proposta, reserva e Pix na palma da mão.</h2>
        <p className="mx-auto mt-5 max-w-xl text-[color:var(--ov-cream)]/75">Disponibilidade em tempo real e material atualizado do Drive.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link to="/entrar?modo=cadastro" className="ov-btn ov-btn-gold">
            Quero ser parceiro
          </Link>
          <Link to="/entrar" className="ov-btn ov-btn-ghost">
            Já tenho acesso
          </Link>
        </div>
      </section>
    </YesLayout>
  );
}

/** Página padrão de empreendimento (Prime e próximos lançamentos sem landing própria). */
export function DevelopmentPage({ dev }: { dev: Development }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    window.open(whatsHref(`Olá! Sou ${name || 'interessado(a)'}${phone ? ` (${phone})` : ''} e quero receber o material do ${dev.name}.`), '_blank', 'noopener');
  };
  return (
    <YesLayout title={`${dev.name} — YES Construtora`}>
      <section className="relative flex min-h-[80vh] items-end overflow-hidden">
        {dev.cover ? <img src={dev.cover} alt="" className="absolute inset-0 h-full w-full object-cover" /> : <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_70%_20%,rgba(201,169,110,.22),transparent_55%),#0b0d12]" />}
        <div className="absolute inset-0 bg-gradient-to-t from-[color:var(--ov-bg)] via-black/30 to-transparent" />
        <div className="ov-wrap relative z-10 pb-14 pt-32 md:pb-20 md:pt-40">
          <p className="ov-kicker">
            YES Construtora · {dev.city} · {dev.status}
          </p>
          <h1 className="ov-serif mt-4 text-6xl sm:text-8xl">{dev.name}</h1>
          <p className="mt-5 max-w-2xl text-lg text-[color:var(--ov-cream)]/80">{dev.tagline}</p>
        </div>
      </section>
      <section className="ov-wrap grid gap-10 py-14 md:py-20 md:grid-cols-[1fr_420px]">
        <div>
          <p className="ov-kicker">Lista de interesse</p>
          <h2 className="ov-serif mt-3 text-4xl">Seja o primeiro a conhecer.</h2>
          <p className="mt-4 max-w-xl text-[color:var(--ov-cream)]/75">
            Plantas, tabela e condições do {dev.name} saem primeiro para quem está na lista. Deixe seu nome e o comercial da YES te chama no WhatsApp.
          </p>
          <p className="mt-6 text-sm text-[color:var(--ov-muted)]">Corretor parceiro? As propostas do {dev.name} já podem ser feitas na área do corretor.</p>
          <Link to="/membros/propostas?empreendimento=prime" className="ov-btn ov-btn-ghost mt-4">
            Área do corretor
          </Link>
        </div>
        <form onSubmit={submit} className="ov-card space-y-3 p-6">
          <input className={fieldClass} placeholder="Seu nome" value={name} onChange={(e) => setName(e.target.value)} required />
          <input className={fieldClass} placeholder="WhatsApp" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <button type="submit" className="ov-btn ov-btn-gold w-full">
            Quero receber o material
          </button>
          <p className="text-xs text-[color:var(--ov-muted)]">Abre o WhatsApp do comercial YES ({BRAND.phoneLabel}).</p>
        </form>
      </section>
    </YesLayout>
  );
}
