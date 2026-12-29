import { createRoot } from 'react-dom/client';
import App from './App';
import { applyLiveTable } from './data/units';
import { applyPrimeTable } from './data/prime';
import { loadAuthConfig } from './comercial/googleAuth';
import { setDemoMode } from './comercial/auth';
import './styles.css';

const pixel = (import.meta.env.VITE_META_PIXEL_ID as string | undefined)?.trim();
const ga = (import.meta.env.VITE_GA_ID as string | undefined)?.trim();

if (pixel && !document.getElementById('absoluto-meta-pixel')) {
  const s = document.createElement('script');
  s.id = 'absoluto-meta-pixel';
  s.text = `!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${pixel}');fbq('track','PageView');`;
  document.head.appendChild(s);
}

if (ga && !document.getElementById('absoluto-ga')) {
  const src = document.createElement('script');
  src.id = 'absoluto-ga';
  src.async = true;
  src.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ga)}`;
  document.head.appendChild(src);
  const inline = document.createElement('script');
  inline.text = `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${ga}');`;
  document.head.appendChild(inline);
}

// Tabela de vendas ao vivo (preço e situação de cada unidade). Se o banco não responder em 1,5 s,
// o site abre com a tabela de vendas embutida no código.
async function loadLiveTable() {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 1500);
    const res = await fetch('/api/tables?dev=absoluto', { signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) return;
    const body = await res.json();
    if (body && body.units) applyLiveTable({ units: body.units, updatedAt: body.updatedAt ?? null, cub: body.cub ?? null });
  } catch {
    /* usa a tabela embutida */
  }
}

async function loadPrimeTable() {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 1500);
    const res = await fetch('/api/tables?dev=prime', { signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) return;
    const body = await res.json();
    if (body && body.units && Object.keys(body.units).length) applyPrimeTable({ units: body.units, updatedAt: body.updatedAt ?? null });
  } catch {
    /* usa a tabela embutida */
  }
}

// Sem modo demonstração: cada um entra com a própria conta (corretor ou gestão), sempre.
async function loadAuth() {
  setDemoMode(false);
  await loadAuthConfig();
}

Promise.allSettled([loadLiveTable(), loadPrimeTable(), loadAuth()]).finally(() => createRoot(document.getElementById('root')!).render(<App />));
