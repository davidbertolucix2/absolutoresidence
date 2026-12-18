// Login individual com Google (Google Identity Services). O servidor (api/auth.js) valida o token
// do Google e devolve uma sessão própria; a gestão aprova cada corretor no painel.
import { useEffect, useRef, useState } from 'react';

export type AuthUser = {
  email: string;
  name: string;
  fullName: string;
  picture: string | null;
  role: 'corretor' | 'gestao';
  status: 'pendente' | 'aprovado' | 'bloqueado';
  phone: string;
  creci: string;
  cpf: string;
  city: string;
  pix: string;
  bank: string;
  commercialEmail: string;
  createdAt: string;
  lastLogin: string | null;
  invitedAt?: string | null;
};

const TOKEN_KEY = 'yes-auth-token';
let clientId: string | null = null;

export function getAuthToken(): string {
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}
export function setAuthToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* sem storage */
  }
}
export const googleClientId = () => clientId;

/** Lê a configuração (chamado antes de abrir o app). Devolve true se o login Google está ligado. */
export async function loadAuthConfig(): Promise<boolean> {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    const res = await fetch('/api/auth?config=1', { signal: ctrl.signal });
    clearTimeout(timer);
    const body = (await res.json()) as { googleClientId?: string | null };
    clientId = body.googleClientId || null;
  } catch {
    clientId = null;
  }
  return Boolean(clientId);
}

async function post<T>(body: unknown, auth = false): Promise<{ ok: true; data: T } | { ok: false; error: string; code: number }> {
  try {
    const res = await fetch('/api/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: `Bearer ${getAuthToken()}` } : {}) },
      body: JSON.stringify(body),
    });
    const json = await res.json();
    return res.ok ? { ok: true, data: json as T } : { ok: false, error: json.error || res.statusText, code: res.status };
  } catch (e) {
    return { ok: false, error: String(e), code: 0 };
  }
}

export const authApi = {
  google: (credential: string, area: 'admin' | 'membros') => post<{ token: string; user: AuthUser }>({ action: 'google', credential, area }),
  profile: (patch: Partial<AuthUser>) => post<{ token: string; user: AuthUser }>({ action: 'profile', ...patch }, true),
  me: async () => {
    const token = getAuthToken();
    if (!token) return null;
    try {
      const res = await fetch('/api/auth?me=1', { headers: { Authorization: `Bearer ${token}` } });
      if (res.status === 401) return { expired: true as const };
      const json = await res.json();
      return res.ok ? (json as { token: string; user: AuthUser }) : null;
    } catch {
      return null;
    }
  },
  users: async () => {
    try {
      const res = await fetch('/api/auth?users=1', { headers: authHeaders() });
      const json = await res.json();
      return res.ok ? { ok: true as const, users: json.users as AuthUser[] } : { ok: false as const, error: String(json.error) };
    } catch (e) {
      return { ok: false as const, error: String(e) };
    }
  },
  invite: async (email: string, name: string, role: AuthUser['role']) => {
    try {
      const res = await fetch('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeaders() }, body: JSON.stringify({ action: 'invite', email, name, role }) });
      const json = await res.json();
      return res.ok ? { ok: true as const, user: json.user as AuthUser } : { ok: false as const, error: String(json.error || res.statusText) };
    } catch (e) {
      return { ok: false as const, error: String(e) };
    }
  },
  set: (email: string, patch: { status?: AuthUser['status']; role?: AuthUser['role']; remove?: boolean }) =>
    fetch('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeaders() }, body: JSON.stringify({ action: 'set', email, ...patch }) }).then((r) => r.ok),
};

/** Cabeçalhos de quem está logado: sessão Google e/ou senha geral da gestão. */
export function authHeaders(): Record<string, string> {
  const out: Record<string, string> = {};
  const token = getAuthToken();
  if (token) out.Authorization = `Bearer ${token}`;
  try {
    const key = localStorage.getItem('yes-crm-admin-key');
    if (key) out['x-admin-key'] = key;
  } catch {
    /* sem storage */
  }
  return out;
}

declare global {
  interface Window {
    google?: { accounts: { id: { initialize: (o: unknown) => void; renderButton: (el: HTMLElement, o: unknown) => void } } };
  }
}

let gisLoading: Promise<void> | null = null;
function loadGis() {
  if (window.google?.accounts?.id) return Promise.resolve();
  gisLoading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('não carregou o Google'));
    document.head.appendChild(s);
  });
  return gisLoading;
}

/** Botão oficial "Fazer login com o Google". */
export function GoogleButton({ onCredential }: { onCredential: (credential: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [error, setError] = useState('');
  const cb = useRef(onCredential);
  cb.current = onCredential;
  useEffect(() => {
    if (!clientId) return;
    loadGis()
      .then(() => {
        window.google!.accounts.id.initialize({ client_id: clientId, callback: (r: { credential: string }) => cb.current(r.credential), ux_mode: 'popup', auto_select: false });
        if (ref.current) {
          // largura do botão cabe no cartão (celular estreito não ganha rolagem lateral)
          const w = Math.max(200, Math.min(320, Math.floor(ref.current.parentElement?.clientWidth || 300)));
          window.google!.accounts.id.renderButton(ref.current, { theme: 'filled_black', size: 'large', shape: 'pill', text: 'continue_with', locale: 'pt-BR', width: w });
        }
      })
      .catch((e) => setError(String(e.message || e)));
  }, []);
  if (!clientId) return null;
  return (
    <div className="flex w-full max-w-full flex-col items-center gap-2 overflow-hidden">
      <div ref={ref} className="flex w-full justify-center" />
      {error ? <p className="text-xs text-[color:var(--ov-danger)]">{error}</p> : null}
    </div>
  );
}
