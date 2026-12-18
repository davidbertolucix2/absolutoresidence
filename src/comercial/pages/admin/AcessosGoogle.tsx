// Acessos individuais (login com Google): a gestão convida, aprova, bloqueia, torna gestão ou exclui.
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { authApi, googleClientId, type AuthUser } from '../../googleAuth';
import { fieldClass, labelClass, primaryBtn, secondaryBtn } from '../../chrome';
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
    <>
    <InviteForm onDone={() => void load()} />
    <section className="ov-card mt-8 space-y-3 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="ov-serif text-xl">Acessos {pending ? <span className="ml-2 rounded-full bg-[color:var(--ov-gold)] px-2 py-0.5 text-xs text-[#14110c]">{pending} aguardando</span> : null}</p>
        <button type="button" className={secondaryBtn} onClick={() => void load()}>
          Atualizar
        </button>
      </div>
      {msg ? <p className="text-sm text-[color:var(--ov-gold-2)]">{msg}</p> : null}
      {users === null ? <p className="text-sm text-[color:var(--ov-muted)]">Carregando…</p> : null}
      {users?.length === 0 ? <p className="text-sm text-[color:var(--ov-muted)]">Ninguém convidado ou cadastrado ainda.</p> : null}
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
              <p className="text-[11px] text-[color:var(--ov-muted)]">
                {STATUS_LABEL[u.status]}
                {u.invitedAt && !u.lastLogin ? ' · convidado, ainda não entrou' : ''}
              </p>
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
    </>
  );
}

function inviteText(role: AuthUser['role'], name: string, link: string) {
  const hi = name ? `Olá, ${name.split(' ')[0]}!` : 'Olá!';
  return role === 'gestao'
    ? `${hi} Você foi convidado(a) para o painel da gestão da YES Construtora. Entre com esta conta Google em: ${link}`
    : `${hi} Você foi convidado(a) para a área do corretor da YES Construtora (propostas, reservas e material dos empreendimentos). Entre com esta conta Google em: ${link}`;
}

/** Convite: o e-mail já fica aprovado com o papel escolhido; a pessoa só entra com essa conta Google. */
function InviteForm({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<AuthUser['role']>('corretor');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<{ email: string; name: string; role: AuthUser['role']; link: string } | null>(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (role === 'gestao' && !window.confirm(`Dar acesso ao painel da gestão (CRM, contratos, tabela, comissões) para ${email}?`)) return;
    setBusy(true);
    const r = await authApi.invite(email.trim(), name.trim(), role);
    setBusy(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    const link = `${window.location.origin}${role === 'gestao' ? '/admin/entrar' : '/membros/entrar'}`;
    setSent({ email: r.user.email, name: name.trim(), role, link });
    setEmail('');
    setName('');
    setCopied(false);
    onDone();
  };

  const text = sent ? inviteText(sent.role, sent.name, sent.link) : '';
  return (
    <section className="ov-card mt-8 space-y-4 p-5">
      <div>
        <p className="ov-serif text-xl">Convidar</p>
        <p className="mt-1 text-sm text-[color:var(--ov-muted)]">
          Corretor parceiro ou alguém da equipe YES. O e-mail precisa ser uma conta Google (Gmail ou e-mail da empresa no Google). Quem é convidado já entra aprovado.
        </p>
      </div>
      <form onSubmit={submit} className="grid gap-3 md:grid-cols-[1.2fr_1fr_auto_auto] md:items-end">
        <label className="block">
          <span className={labelClass}>E-mail Google</span>
          <input className={fieldClass} type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nome@gmail.com" required />
        </label>
        <label className="block">
          <span className={labelClass}>Nome (opcional)</span>
          <input className={fieldClass} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="block">
          <span className={labelClass}>Acesso</span>
          <select className={fieldClass} value={role} onChange={(e) => setRole(e.target.value as AuthUser['role'])}>
            <option value="corretor">Corretor</option>
            <option value="gestao">Equipe YES (gestão)</option>
          </select>
        </label>
        <button type="submit" className={primaryBtn} disabled={busy}>
          {busy ? 'Convidando…' : 'Convidar'}
        </button>
      </form>
      {error ? <p className="text-sm text-[color:var(--ov-danger)]">{error}</p> : null}
      {sent ? (
        <div className="space-y-3 rounded-2xl border border-[color:var(--ov-line)] p-4 text-sm">
          <p>
            <b>{sent.email}</b> liberado como <b>{sent.role === 'gestao' ? 'equipe YES (gestão)' : 'corretor'}</b>. Envie o convite:
          </p>
          <p className="rounded-xl bg-white/5 p-3 text-[color:var(--ov-muted)]">{text}</p>
          <div className="flex flex-wrap gap-2">
            <a className={`${primaryBtn} !px-3 !py-1.5 text-xs`} href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">
              WhatsApp
            </a>
            <a
              className={`${secondaryBtn} !px-3 !py-1.5 text-xs`}
              href={`mailto:${sent.email}?subject=${encodeURIComponent('Convite — YES Construtora')}&body=${encodeURIComponent(text)}`}
            >
              E-mail
            </a>
            <button
              type="button"
              className={`${secondaryBtn} !px-3 !py-1.5 text-xs`}
              onClick={() => {
                void navigator.clipboard?.writeText(text).then(() => setCopied(true));
              }}
            >
              {copied ? 'Copiado' : 'Copiar convite'}
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
