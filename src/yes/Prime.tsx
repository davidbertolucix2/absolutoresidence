// Página do Prime Residence (Campo Bom/RS), com o conteúdo do site antigo da YES (construtorayes.com.br/primeresidence).
// Fotos e vídeo: basta colocar os arquivos em public/prime/ e listar em PRIME_MEDIA abaixo; sem eles a página continua completa.
import { FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import { Baby, Bike, Car, Download, Dumbbell, FileText, Flame, Instagram, Leaf, MapPin, MessageCircle, Sun, UtensilsCrossed } from 'lucide-react';
import { fieldClass } from '../comercial/chrome';
import { YesLayout } from './YesSite';

export const PRIME = {
  whatsapp: '5551998403586',
  phoneLabel: '(51) 99840-3586',
  instagram: '@primecampobom',
  instagramUrl: 'https://www.instagram.com/primecampobom/',
  address: 'Av. Independência, 1435 · Campo Bom/RS',
  mapQuery: 'Av. Independência, 1435 - Campo Bom - RS',
  memorial: '/prime/memorial-descritivo.pdf',
};

/** Mídia do empreendimento (arquivos em public/prime/). Vazio = a página usa o fundo gráfico. */
export const PRIME_MEDIA: { video: string; poster: string; gallery: { src: string; label: string }[] } = {
  video: '', // ex.: '/prime/video.mp4' (vídeo de 10 s do site antigo)
  poster: '',
  gallery: [],
};

const primeWhats = (text: string) => `https://wa.me/${PRIME.whatsapp}?text=${encodeURIComponent(text)}`;
const HELLO = 'Olá! Vim pelo site da YES e quero mais informações sobre o Prime Residence.';

const LAZER = [
  { icon: Dumbbell, title: 'Espaço Fitness', text: 'Academia completa para treinar sem sair de casa.' },
  { icon: Baby, title: 'Espaço Kids', text: 'Ambiente colorido e seguro para as crianças.' },
  { icon: Bike, title: 'Bike Lounge', text: 'Com carregador para bicicletas e patinetes elétricos.' },
  { icon: UtensilsCrossed, title: 'Espaço Gourmet', text: 'Salão de festas para receber a família e os amigos.' },
  { icon: Sun, title: 'Deck Solarium', text: 'Um solarium refinado para os dias de sol.' },
  { icon: Leaf, title: 'Green Area', text: 'Área verde para respirar e desacelerar.' },
];

const DIFERENCIAIS = [
  { title: 'Localização', text: 'Próximo ao centro de Campo Bom, à ciclovia e ao eixo de acesso a Novo Hamburgo.' },
  { title: 'Planta e metragem', text: '70 m² com 2 dormitórios, sendo 1 suíte, living integrado com sacada fechada e churrasqueira.' },
  { title: 'Acabamento e automação', text: 'Aberturas em alumínio preto, piso retificado na área social e molhada, pintura externa emborrachada e persianas automatizadas nos dormitórios.' },
];

const FICHA = [
  ['10', 'apartamentos'],
  ['5', 'andares, 2 por andar'],
  ['70 m²', '2 dormitórios · 1 suíte'],
  ['10', 'vagas cobertas'],
];

export function PrimePage() {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    window.open(primeWhats(`Olá! Sou ${name || 'interessado(a)'}${phone ? ` (${phone})` : ''} e quero garantir minha unidade no Prime Residence.`), '_blank', 'noopener');
  };
  const { video, poster, gallery } = PRIME_MEDIA;

  return (
    <YesLayout title="Prime Residence — YES Construtora · Campo Bom/RS">
      <section className="relative flex min-h-[88vh] items-end overflow-hidden">
        {video ? (
          <video className="absolute inset-0 h-full w-full object-cover" src={video} poster={poster || undefined} autoPlay muted loop playsInline />
        ) : (
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_75%_15%,rgba(201,169,110,.28),transparent_55%),radial-gradient(ellipse_at_10%_90%,rgba(201,169,110,.12),transparent_50%),#0b0d12]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[color:var(--ov-bg)] via-black/35 to-black/20" />
        <div className="ov-wrap relative z-10 pb-20 pt-40">
          <p className="ov-kicker">YES Construtora · Campo Bom/RS</p>
          <h1 className="ov-serif mt-4 text-6xl leading-[0.98] sm:text-8xl">Prime Residence</h1>
          <p className="mt-5 max-w-2xl text-xl text-[color:var(--ov-cream)]/85">Inovação e eficiência em viver bem.</p>
          <p className="mt-3 max-w-2xl text-[color:var(--ov-cream)]/70">
            Empreendimento de alto padrão em Campo Bom/RS, pensado a partir do que os clientes mais pedem: qualidade de vida.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <a href={primeWhats(HELLO)} target="_blank" rel="noreferrer" className="ov-btn ov-btn-gold">
              Quero mais informações
            </a>
            <a href={PRIME.memorial} target="_blank" rel="noreferrer" className="ov-btn ov-btn-ghost">
              <FileText size={16} /> Ficha técnica
            </a>
          </div>
        </div>
      </section>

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

      <section className="ov-wrap py-24">
        <p className="ov-kicker">Diferenciais</p>
        <h2 className="ov-serif mt-3 max-w-3xl text-4xl sm:text-5xl">Seis opções Prime de conforto, lazer e convívio com a família.</h2>
        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {LAZER.map(({ icon: Icon, title, text }) => (
            <div key={title} className="ov-card p-6">
              <Icon className="text-[color:var(--ov-gold-2)]" size={28} strokeWidth={1.5} />
              <h3 className="ov-serif mt-4 text-2xl">{title}</h3>
              <p className="mt-2 text-sm text-[color:var(--ov-cream)]/70">{text}</p>
            </div>
          ))}
        </div>
        <div className="mt-14 grid gap-8 md:grid-cols-3">
          {DIFERENCIAIS.map((d) => (
            <div key={d.title} className="border-l border-[color:var(--ov-gold)]/40 pl-5">
              <p className="ov-kicker">{d.title}</p>
              <p className="mt-3 text-[color:var(--ov-cream)]/80">{d.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="border-y border-[color:var(--ov-line)] bg-[#0f1218] py-24">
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
            <h3 className="ov-serif mt-3 text-3xl">Apartamentos de 70 m²</h3>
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
            </ul>
            <a href={PRIME.memorial} target="_blank" rel="noreferrer" className="ov-btn ov-btn-ghost mt-7">
              <Download size={16} /> Memorial descritivo (PDF)
            </a>
          </div>
        </div>
      </section>

      {gallery.length > 0 && (
        <section className="ov-wrap py-24">
          <p className="ov-kicker">Galeria</p>
          <h2 className="ov-serif mt-3 text-4xl sm:text-5xl">Descubra os espaços internos.</h2>
          <div className="mt-10 grid grid-cols-2 gap-3 md:grid-cols-3">
            {gallery.map((g) => (
              <figure key={g.src} className="group relative aspect-[4/3] overflow-hidden rounded-2xl">
                <img src={g.src} alt={g.label} loading="lazy" className="h-full w-full object-cover transition duration-700 group-hover:scale-105" />
                <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-3 text-xs font-semibold uppercase tracking-wider">{g.label}</figcaption>
              </figure>
            ))}
          </div>
          <p className="mt-3 text-xs text-[color:var(--ov-muted)]">Imagens meramente ilustrativas.</p>
        </section>
      )}

      <section className="ov-wrap grid gap-10 py-24 md:grid-cols-2">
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
          className="h-[340px] w-full rounded-3xl border border-[color:var(--ov-line)] grayscale-[40%]"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          src={`https://maps.google.com/maps?q=${encodeURIComponent(PRIME.mapQuery)}&z=16&output=embed`}
        />
      </section>

      <section className="border-t border-[color:var(--ov-line)] bg-[#0f1218] py-24">
        <div className="ov-wrap grid gap-10 md:grid-cols-[1fr_420px]">
          <div>
            <p className="ov-kicker">Agende uma visita</p>
            <h2 className="ov-serif mt-3 text-4xl sm:text-5xl">Garanta já a sua unidade.</h2>
            <p className="mt-4 max-w-xl text-[color:var(--ov-cream)]/75">São só 10 apartamentos. Fale com o comercial do Prime e prepare-se para viver uma experiência nova.</p>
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
