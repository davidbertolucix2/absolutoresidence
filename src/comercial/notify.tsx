// Sino de avisos (com som) e avisos no celular (Web Push).
// Corretor: só as propostas DELE, quando a gestão faz alguma ação (etapa, contraproposta, sinal).
// Gestão: quando um corretor envia proposta, informa o Pix, ou o cliente responde à contraproposta.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, BellRing } from 'lucide-react';
import { crmApi } from './crmApi';
import { useStore } from './store';
import type { ContractRecord } from './types';
import { getDevelopment } from '../data/developments';

export type Area = 'membros' | 'admin';

const keyOf = (area: Area, email: string) => `yes:seen:${area}:${(email || 'gestao').toLowerCase()}`;

type Seen = { since: string; ids: Record<string, string> };

function readSeen(area: Area, email: string): Seen {
  try {
    const raw = localStorage.getItem(keyOf(area, email));
    if (raw) return JSON.parse(raw) as Seen;
    // primeiro uso neste aparelho: o que já aconteceu antes não toca o sino
    const fresh = { since: new Date().toISOString(), ids: {} };
    localStorage.setItem(keyOf(area, email), JSON.stringify(fresh));
    return fresh;
  } catch {
    return { since: new Date(0).toISOString(), ids: {} };
  }
}

function writeSeen(area: Area, email: string, seen: Seen) {
  try {
    localStorage.setItem(keyOf(area, email), JSON.stringify(seen));
  } catch {
    /* sem storage */
  }
  window.dispatchEvent(new Event('yes-seen'));
}

const stampOf = (area: Area, record: ContractRecord) => (area === 'membros' ? record.adminUpdatedAt : record.repUpdatedAt) || '';
export const actionOf = (area: Area, record: ContractRecord) => (area === 'membros' ? record.adminAction : record.repAction) || 'Proposta atualizada';

export function isUnread(area: Area, email: string, record: ContractRecord): boolean {
  const stamp = stampOf(area, record);
  if (!stamp) return false;
  const seen = readSeen(area, email);
  return stamp > seen.since && stamp > (seen.ids[record.id] || '');
}

export function markSeen(area: Area, email: string, id: string) {
  const seen = readSeen(area, email);
  seen.ids[id] = new Date().toISOString();
  writeSeen(area, email, seen);
}

function markAll(area: Area, email: string) {
  writeSeen(area, email, { since: new Date().toISOString(), ids: {} });
}

/** Som curto de aviso (dois toques), gerado no navegador. */
export function chime() {
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AC();
    [880, 1318.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const t = ctx.currentTime + i * 0.16;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.5);
    });
    window.setTimeout(() => void ctx.close(), 1200);
  } catch {
    /* sem áudio */
  }
}

const b64ToBytes = (b64: string) => {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

export const pushSupported = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

/** Pede permissão e inscreve este aparelho para receber avisos mesmo com o app fechado. */
export async function enablePush(area: Area): Promise<string | null> {
  if (!pushSupported()) return 'Este navegador não recebe avisos. No iPhone, instale o app na tela de início primeiro.';
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return 'Avisos bloqueados. Libere as notificações deste site nas configurações do navegador.';
  try {
    const reg = (await navigator.serviceWorker.getRegistration(`/${area}`)) || (await navigator.serviceWorker.register(`/sw-${area}.js`, { scope: `/${area}` }));
    await navigator.serviceWorker.ready;
    const keyRes = await crmApi.vapid();
    if (!keyRes.ok) return 'Avisos indisponíveis agora.';
    const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(keyRes.data.key) }));
    const saved = await crmApi.pushSubscribe(sub.toJSON(), area);
    return saved.ok ? null : saved.error;
  } catch (error) {
    return `Não foi possível ativar os avisos (${String(error).slice(0, 80)}).`;
  }
}

// o sino aparece no menu do computador e no topo do celular: só um deles consulta o servidor e toca o som
let pollingOwner = false;

/** Sino do topo: lista o que mudou, toca o som quando chega algo novo e consulta o servidor a cada minuto. */
export function NotificationBell({ area, className = '' }: { area: Area; className?: string }) {
  const { data, mergeRemote } = useStore();
  const navigate = useNavigate();
  const email = area === 'membros' ? data.session?.email ?? '' : 'gestao';
  const [open, setOpen] = useState(false);
  const [, bump] = useState(0);
  const [pushState, setPushState] = useState<'on' | 'off' | 'na'>(() =>
    !pushSupported() ? 'na' : Notification.permission === 'granted' ? 'on' : 'off',
  );
  const [pushMsg, setPushMsg] = useState('');
  const mergeRef = useRef(mergeRemote);
  mergeRef.current = mergeRemote;
  const lastCount = useRef<number | null>(null);
  const owner = useRef(false);

  const mine = data.contracts.filter((r) => (area === 'membros' ? r.repId === data.session?.repId : true));
  const unread = mine.filter((r) => isUnread(area, email, r)).sort((a, b) => stampOf(area, b).localeCompare(stampOf(area, a)));

  const poll = useCallback(async () => {
    const res = area === 'membros' ? await crmApi.mine() : await crmApi.list();
    if (res.ok) mergeRef.current(res.data.entries);
  }, [area]);

  useEffect(() => {
    const onSeen = () => bump((n) => n + 1);
    window.addEventListener('yes-seen', onSeen);
    if (pollingOwner) return () => window.removeEventListener('yes-seen', onSeen);
    pollingOwner = true;
    owner.current = true;
    void poll();
    const t = window.setInterval(() => void poll(), 60_000);
    const onFocus = () => void poll();
    window.addEventListener('focus', onFocus);
    return () => {
      pollingOwner = false;
      owner.current = false;
      window.clearInterval(t);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('yes-seen', onSeen);
    };
  }, [poll]);

  // som quando aumenta o número de novidades (não toca ao abrir o app)
  useEffect(() => {
    if (owner.current && lastCount.current != null && unread.length > lastCount.current) chime();
    lastCount.current = unread.length;
  }, [unread.length]);

  // celular já autorizado: renova a inscrição em silêncio (o servidor guarda o aparelho)
  useEffect(() => {
    if (pushState === 'on') void enablePush(area);
  }, [pushState, area]);

  const go = (record: ContractRecord) => {
    markSeen(area, email, record.id);
    setOpen(false);
    navigate(area === 'membros' ? `/membros/propostas?ver=${record.id}` : `/admin/propostas?ver=${record.id}`);
  };

  const Icon = unread.length ? BellRing : Bell;
  return (
    <div className={`relative ${className}`}>
      <button
        type="button"
        aria-label={unread.length ? `${unread.length} novidade(s)` : 'Avisos'}
        onClick={() => setOpen((v) => !v)}
        className="relative grid h-9 w-9 place-items-center rounded-full text-[color:var(--ov-muted)] hover:text-[color:var(--ov-cream)]"
      >
        <Icon size={18} className={unread.length ? 'text-[color:var(--ov-gold)]' : ''} />
        {unread.length ? (
          <span className="absolute -right-0.5 -top-0.5 min-w-4 rounded-full bg-[color:var(--ov-danger)] px-1 text-center text-[9px] font-bold leading-4 text-white">{unread.length}</span>
        ) : null}
      </button>
      {open ? (
        <>
          <button type="button" aria-label="Fechar avisos" className="fixed inset-0 z-40 cursor-default" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-11 z-50 w-[min(20rem,calc(100vw-2rem))] rounded-2xl border border-[color:var(--ov-line)] bg-[color:var(--ov-bg-2)] p-2 shadow-2xl lg:left-0 lg:right-auto">
            <div className="flex items-center justify-between px-2 py-1.5">
              <p className="text-sm font-semibold">Avisos</p>
              {unread.length ? (
                <button type="button" className="text-[11px] font-semibold text-[color:var(--ov-gold-2)]" onClick={() => markAll(area, email)}>
                  Marcar todos como vistos
                </button>
              ) : null}
            </div>
            <ul className="max-h-80 overflow-y-auto">
              {unread.length === 0 ? <li className="px-2 py-3 text-xs text-[color:var(--ov-muted)]">Nenhuma novidade.</li> : null}
              {unread.slice(0, 30).map((r) => (
                <li key={r.id}>
                  <button type="button" onClick={() => go(r)} className="w-full rounded-xl px-2 py-2 text-left hover:bg-white/5">
                    <p className="text-sm font-semibold">{actionOf(area, r)}</p>
                    <p className="text-xs text-[color:var(--ov-muted)]">
                      {r.number} · {getDevelopment(r.development).short} {r.unitId} · {new Date(stampOf(area, r)).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
            {pushState !== 'na' ? (
              <div className="border-t border-[color:var(--ov-line)] px-2 pt-2">
                {pushState === 'on' ? (
                  <p className="text-[11px] text-[color:var(--ov-muted)]">Avisos no celular ligados neste aparelho.</p>
                ) : (
                  <button
                    type="button"
                    className="text-xs font-semibold text-[color:var(--ov-gold-2)]"
                    onClick={async () => {
                      const error = await enablePush(area);
                      setPushMsg(error ?? 'Pronto: este aparelho recebe os avisos.');
                      if (!error) setPushState('on');
                    }}
                  >
                    Receber avisos neste aparelho
                  </button>
                )}
                {pushMsg ? <p className="mt-1 text-[11px] text-[color:var(--ov-muted)]">{pushMsg}</p> : null}
              </div>
            ) : null}
          </div>
        </>
      ) : null}
    </div>
  );
}
