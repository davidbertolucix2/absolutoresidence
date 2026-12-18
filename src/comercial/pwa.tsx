// App instalável (PWA) só para a área do corretor (/membros/) e o painel da YES (/admin/).
// Cada área tem manifesto e service worker com escopo próprio ("/membros" e "/admin", que cobrem
// também /membros/... e /admin/...): o site público (/, /absoluto, /prime)
// não tem manifesto, não é instalável e nunca abre dentro do app — links para o site saem para o navegador.
import { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';

export type AppArea = 'membros' | 'admin';

type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let deferred: PromptEvent | null = null;
const listeners = new Set<() => void>();
if (typeof window !== 'undefined') {
  // evento capturado pelo HTML da área antes do app carregar
  const early = (window as { __yesInstall?: PromptEvent | null }).__yesInstall;
  if (early) deferred = early;
  window.addEventListener('yes-installable', () => {
    deferred = (window as { __yesInstall?: PromptEvent | null }).__yesInstall ?? deferred;
    listeners.forEach((fn) => fn());
  });
  window.addEventListener('beforeinstallprompt', (e) => {
    // só oferecemos instalação dentro das áreas do app
    if (!/^\/(membros|admin)(\/|$)/.test(window.location.pathname)) return;
    e.preventDefault();
    deferred = e as PromptEvent;
    listeners.forEach((fn) => fn());
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    listeners.forEach((fn) => fn());
  });
}

function setTag(selector: string, create: () => HTMLElement, attrs: Record<string, string>) {
  let el = document.head.querySelector<HTMLElement>(selector);
  if (!el) {
    el = create();
    el.dataset.pwa = '1';
    document.head.appendChild(el);
  }
  Object.entries(attrs).forEach(([k, v]) => el!.setAttribute(k, v));
}

/** Liga o manifesto e o service worker da área enquanto ela está aberta. */
export function usePwaArea(area: AppArea, enabled = true) {
  useEffect(() => {
    if (!enabled) return undefined;
    setTag('link[rel="manifest"]', () => document.createElement('link'), { rel: 'manifest', href: `/${area}/manifest.webmanifest` });
    setTag('link[rel="apple-touch-icon"]', () => document.createElement('link'), { rel: 'apple-touch-icon', href: `/${area}/apple-touch-icon.png` });
    setTag('meta[name="apple-mobile-web-app-capable"]', () => document.createElement('meta'), { name: 'apple-mobile-web-app-capable', content: 'yes' });
    setTag('meta[name="mobile-web-app-capable"]', () => document.createElement('meta'), { name: 'mobile-web-app-capable', content: 'yes' });
    setTag('meta[name="apple-mobile-web-app-status-bar-style"]', () => document.createElement('meta'), { name: 'apple-mobile-web-app-status-bar-style', content: 'black-translucent' });
    setTag('meta[name="apple-mobile-web-app-title"]', () => document.createElement('meta'), { name: 'apple-mobile-web-app-title', content: area === 'admin' ? 'YES Gestão' : 'YES Corretor' });
    if ('serviceWorker' in navigator) {
      // limpa o registro da primeira versão (escopo com barra no final)
      navigator.serviceWorker.getRegistrations().then((regs) => regs.filter((r) => /\/(membros|admin)\/$/.test(r.scope)).forEach((r) => r.unregister())).catch(() => undefined);
      navigator.serviceWorker.register(`/sw-${area}.js`, { scope: `/${area}` }).catch(() => undefined);
    }
    return () => {
      // saindo da área (ex.: indo para o site), o site volta a não ser instalável
      document.head.querySelectorAll('[data-pwa="1"]').forEach((el) => el.remove());
      const apple = document.head.querySelector('link[rel="apple-touch-icon"]');
      if (apple) apple.setAttribute('href', '/img/marca/yes-icone-180.png');
    };
  }, [area, enabled]);
}

export const isStandalone = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia('(display-mode: fullscreen)').matches || window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true);

const isIos = () => typeof navigator !== 'undefined' && /iPhone|iPad|iPod/i.test(navigator.userAgent);

/** Botão "Instalar app" (Android/Chrome: instala direto; iPhone: mostra como adicionar à Tela de Início). */
export function InstallAppButton({ area, className = '', always = false }: { area: AppArea; className?: string; always?: boolean }) {
  const [, force] = useState(0);
  const [iosHelp, setIosHelp] = useState(false);
  useEffect(() => {
    const fn = () => force((n) => n + 1);
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }, []);
  const [deskHelp, setDeskHelp] = useState(false);
  if (isStandalone()) return null;
  if (!deferred && !isIos() && !always) return null;
  const label = always ? 'Instalar aplicativo' : area === 'admin' ? 'Instalar app da gestão' : 'Instalar app do corretor';
  const appName = area === 'admin' ? 'YES Gestão' : 'YES Corretor';
  return (
    <>
      <button
        type="button"
        data-tour="install"
        className={`inline-flex items-center gap-2 rounded-full bg-[color:var(--ov-gold)] px-4 py-2 text-xs font-semibold text-[#14110c] ${className}`}
        onClick={async () => {
          // o navegador pode liberar a instalação alguns segundos depois de abrir a página
          if (!deferred && !isIos()) {
            for (let i = 0; i < 15 && !deferred; i++) await new Promise((r) => setTimeout(r, 100));
          }
          if (deferred) {
            const ev = deferred;
            deferred = null;
            (window as { __yesInstall?: PromptEvent | null }).__yesInstall = null;
            await ev.prompt();
            force((n) => n + 1);
          } else if (isIos()) setIosHelp(true);
          else setDeskHelp(true);
        }}
      >
        <Download size={14} /> {label}
      </button>
      {deskHelp ? (
        <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/70 p-4 sm:items-center" onClick={() => setDeskHelp(false)}>
          <div className="ov-card w-full max-w-sm space-y-3 !bg-[color:var(--ov-bg-2)] p-5 text-sm" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <p className="ov-serif text-xl">Instalar o {appName}</p>
              <button type="button" aria-label="Fechar" onClick={() => setDeskHelp(false)}>
                <X size={18} />
              </button>
            </div>
            <ol className="list-decimal space-y-2 pl-5">
              <li>
                No <b>Chrome</b> ou no <b>Edge</b>, clique no ícone de instalar <Download size={14} className="inline" /> no fim da barra de endereço.
              </li>
              <li>
                Se não aparecer: menu <b>⋮</b> → <b>Transmitir, salvar e compartilhar</b> → <b>Instalar página como app</b> (no Edge: <b>Apps</b> → <b>Instalar este site como um aplicativo</b>).
              </li>
              <li>
                No Android: menu <b>⋮</b> → <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.
              </li>
            </ol>
            <p className="text-xs text-[color:var(--ov-muted)]">O {appName} abre direto nesta área, em janela própria. Se o app já estiver instalado, abra-o pelo ícone.</p>
          </div>
        </div>
      ) : null}
      {iosHelp ? (
        <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/70 p-4" onClick={() => setIosHelp(false)}>
          <div className="ov-card w-full max-w-sm space-y-3 !bg-[color:var(--ov-bg-2)] p-5 text-sm" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <p className="ov-serif text-xl">Instalar no iPhone</p>
              <button type="button" aria-label="Fechar" onClick={() => setIosHelp(false)}>
                <X size={18} />
              </button>
            </div>
            <ol className="list-decimal space-y-2 pl-5">
              <li>
                Abra esta página no <b>Safari</b>.
              </li>
              <li>
                Toque em <Share size={14} className="inline" /> <b>Compartilhar</b>.
              </li>
              <li>
                Escolha <b>Adicionar à Tela de Início</b> e toque em <b>Adicionar</b>.
              </li>
            </ol>
            <p className="text-xs text-[color:var(--ov-muted)]">O ícone {area === 'admin' ? 'YES Gestão' : 'YES Corretor'} abre direto nesta área, em tela cheia. O site da YES continua abrindo no navegador.</p>
          </div>
        </div>
      ) : null}
    </>
  );
}
