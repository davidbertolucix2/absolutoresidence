// Acessos individuais (login com Google): a gestão aprova, bloqueia, torna gestão ou exclui.
import { useCallback, useEffect, useState } from 'react';
import { authApi, googleClientId, type AuthUser } from '../../googleAuth';
import { primaryBtn, secondaryBtn } from '../../chrome';
import { whatsappHref } from '../../format';

const STATUS_LABEL: Record<AuthUser['status'], string> = { pendente: 'Aguardando aprovação', aprovado: 'Aprovado', bloqueado: 'Bloqueado' };

export function AcessosGoogle() {
  const [users, setUsers] = useState<AuthUser[] | null>(null);
  const [msg, setMsg] = useState('');
  const load = useCallback(async () => {
    const r = await authApi.users();
    if (r.ok) setUsers(r.users);
    else setMsg(r.error);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  if (!googleClientId()) {
    return (
      <section className="ov-card mt-8 p-5 text-sm">
        <p className="ov-serif text-xl">Acessos com Google</p>
        <p className="mt-2 text-[color:var(--ov-muted)]">O login individual com Google ainda não foi ligado (falta o ID do cliente Google na Vercel).</p>
      </section>
    );
  }
  const act = async (u: AuthUser, patch: Parameters<typeof authApi.set>[1], confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return;
    const ok = await authApi.set(u.email, patch);
    setMsg(ok ? '' : 'Não foi possível alterar (sem permissão de gestão?).');
    await load();
  };
  const pending = (users || []).filter((u) => u.status === 'pendente').length;
  return (
    <section className="ov-card mt-8 space-y-3 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="ov-serif text-xl">Acessos com Google {pending ? <span className="ml-2 rounded-full bg-[color:var(--ov-gold)] px-2 py-0.5 text-xs text-[#14110c]">{pending} aguardando</span> : null}</p>
        <button type="button" className={secondaryBtn} onClick={() => void load()}>
          Atualizar
        </button>
      </div>
      {msg ? <p className="text-sm text-[color:var(--ov-gold-2)]">{msg}</p> : null}
      {users === null ? <p className="text-sm text-[color:var(--ov-muted)]">Carregando…</p> : null}
      {users?.length === 0 ? <p className="text-sm text-[color:var(--ov-muted)]">Ninguém entrou com Google ainda.</p> : null}
      <ul className="divide-y divide-[color:var(--ov-line)]">
        {(users || []).map((u) => (
          <li key={u.email} className="flex flex-wrap items-center gap-3 py-3">
            {u.picture ? <img src={u.picture} alt="" className="h-9 w-9 rounded-full" referrerPolicy="no-referrer" /> : <span className="h-9 w-9 rounded-full bg-white/10" />}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">
                {u.fullName || u.name} {u.role === 'gestao' ? <span className="ml-1 text-[10px] uppercase tracking-wide text-[color:var(--ov-gold)]">gestão</span> : null}
              </p>
              <p className="truncate text-xs text-[color:var(--ov-muted)]">
                {u.email}
                {u.creci ? ` · CRECI ${u.creci}` : ''}
                {u.phone ? ' · ' : ''}
                {u.phone ? (
                  <a href={whatsappHref(u.phone, 'Olá! Aqui é da YES Construtora.')} target="_blank" rel="noreferrer" className="text-[color:var(--ov-gold)]">
                    {u.phone}
                  </a>
                ) : null}
              </p>
              <p className="text-[11px] text-[color:var(--ov-muted)]">{STATUS_LABEL[u.status]}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {u.status !== 'aprovado' ? (
                <button type="button" className={`${primaryBtn} !px-3 !py-1.5 text-xs`} onClick={() => void act(u, { status: 'aprovado' })}>
                  Aprovar
                </button>
              ) : null}
              {u.status !== 'bloqueado' ? (
                <button type="button" className={`${secondaryBtn} !px-3 !py-1.5 text-xs`} onClick={() => void act(u, { status: 'bloqueado' }, `Bloquear ${u.email}?`)}>
                  Bloquear
                </button>
              ) : null}
              <button
                type="button"
                className={`${secondaryBtn} !px-3 !py-1.5 text-xs`}
                onClick={() => void act(u, { role: u.role === 'gestao' ? 'corretor' : 'gestao', status: 'aprovado' }, u.role === 'gestao' ? `Tirar ${u.email} da gestão?` : `Dar acesso de gestão (painel, CRM, contratos) a ${u.email}?`)}
              >
                {u.role === 'gestao' ? 'Tirar da gestão' : 'Tornar gestão'}
              </button>
              <button type="button" className={`${secondaryBtn} !px-3 !py-1.5 text-xs`} onClick={() => void act(u, { remove: true }, `Excluir o acesso de ${u.email}? (teste)`)}>
                Excluir
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
