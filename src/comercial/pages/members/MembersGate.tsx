import { useEffect } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router-dom';
import { Building2, CircleUser, FileText, FolderOpen, LayoutDashboard, LogOut, Users } from 'lucide-react';
import { YesWordmark } from '../../chrome';
import { useStore } from '../../store';
import { NotificationBell } from '../../notify';
import { InstallAppButton, usePwaArea } from '../../pwa';
import { GuidedTour, HelpButton } from '../../tour';
import { ThemeToggle, useAreaTheme } from '../../theme';
import { authApi, getAuthToken, googleClientId } from '../../googleAuth';
import { Wordmark } from '../../chrome';
import { fieldClass, labelClass, primaryBtn, secondaryBtn } from '../../chrome';
import { useState } from 'react';
import { BRAND } from '../../../data/developments';

const NAV = [
  { to: '/membros', tour: 'nav-inicio', label: 'Início', icon: LayoutDashboard, end: true },
  { to: '/membros/carteira', tour: 'nav-clientes', label: 'Clientes', icon: Users },
  { to: '/membros/propostas', tour: 'nav-propostas', label: 'Propostas', icon: FileText },
  { to: '/membros/unidades', tour: 'nav-unidades', label: 'Unidades', icon: Building2 },
  { to: '/membros/material', tour: 'nav-material', label: 'Material', icon: FolderOpen },
  { to: '/membros/conta', tour: 'nav-conta', label: 'Conta', icon: CircleUser },
];

export function MembersGate() {
  const { session, currentRep, loginGoogle, logout } = useStore();
  const location = useLocation();
  usePwaArea('membros');
  useAreaTheme();
  // login Google: atualiza aprovação/bloqueio feitos pela gestão desde o último acesso
  useEffect(() => {
    if (!getAuthToken()) return;
    void authApi.me().then((r) => {
      if (r && 'expired' in r) logout();
      else if (r) loginGoogle(r.user, r.token);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // só com sessão Google validada no servidor (corretor ou gestão); a senha geral da gestão não abre esta área
  if (!session || !currentRep || (googleClientId() && !getAuthToken())) {
    if (session?.staff) return <StaffBlocked />;
    return <Navigate to="/membros/entrar" replace state={{ from: `${location.pathname}${location.search}` }} />;
  }
  if (currentRep.status !== 'aprovado') return <PendingAccess />;
  return <MembersLayout />;
}

/** Conta da gestão tentando abrir a área do corretor: as áreas são separadas. */
function StaffBlocked() {
  const { logout } = useStore();
  return (
    <div className="grid min-h-dvh place-items-center px-5">
      <div className="ov-card max-w-lg p-8">
        <Wordmark />
        <h1 className="ov-serif mt-6 text-3xl">Entre com a sua conta Google</h1>
        <p className="mt-3 text-sm text-[color:var(--ov-muted)]">A senha geral da gestão não abre a área do corretor. Saia e entre com a sua conta Google.</p>
        <button type="button" className={`${primaryBtn} mt-6`} onClick={logout}>
          Sair
        </button>
      </div>
    </div>
  );
}

/** Corretor que entrou com Google e ainda não foi aprovado (ou foi bloqueado) pela YES. */
function PendingAccess() {
  const { currentRep, loginGoogle, logout } = useStore();
  const [phone, setPhone] = useState(currentRep?.phone ?? '');
  const [creci, setCreci] = useState(currentRep?.creci ?? '');
  const [fullName, setFullName] = useState(currentRep?.fullName ?? '');
  const [msg, setMsg] = useState('');
  const blocked = currentRep?.status === 'recusado';
  const save = async () => {
    const r = await authApi.profile({ fullName, phone, creci });
    if (r.ok) {
      loginGoogle(r.data.user, r.data.token);
      setMsg('Dados enviados. Assim que a YES aprovar, o acesso libera.');
    } else setMsg(r.error);
  };
  const check = async () => {
    const r = await authApi.me();
    if (r && !('expired' in r)) {
      loginGoogle(r.user, r.token);
      setMsg(r.user.status === 'aprovado' ? '' : 'Ainda aguardando aprovação.');
    }
  };
  return (
    <div className="grid min-h-dvh place-items-center px-5 py-10">
      <div className="ov-card w-full max-w-md space-y-4 p-7">
        <YesWordmark sub="Corretores" />
        <h1 className="ov-serif text-3xl">{blocked ? 'Acesso bloqueado' : 'Cadastro em análise'}</h1>
        <p className="text-sm text-[color:var(--ov-muted)]">
          {blocked
            ? 'A YES bloqueou este acesso. Fale com o comercial se for um engano.'
            : `Olá${currentRep?.fullName ? `, ${currentRep.fullName.split(' ')[0]}` : ''}! Recebemos seu acesso (${currentRep?.email}). Complete os dados abaixo; a YES aprova e você já pode vender.`}
        </p>
        {!blocked ? (
          <div className="space-y-3">
            <label className="block">
              <span className={labelClass}>Nome completo</span>
              <input className={fieldClass} value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </label>
            <label className="block">
              <span className={labelClass}>WhatsApp</span>
              <input className={fieldClass} value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" />
            </label>
            <label className="block">
              <span className={labelClass}>CRECI</span>
              <input className={fieldClass} value={creci} onChange={(e) => setCreci(e.target.value)} placeholder="00000-F/SC" />
            </label>
            <button type="button" className={`${primaryBtn} w-full`} onClick={() => void save()}>
              Enviar dados
            </button>
            <button type="button" className={`${secondaryBtn} w-full`} onClick={() => void check()}>
              Já fui aprovado? Verificar
            </button>
          </div>
        ) : null}
        {msg ? <p className="text-sm text-[color:var(--ov-gold-2)]">{msg}</p> : null}
        <div className="flex justify-between text-xs">
          <a href={`https://wa.me/${BRAND.whatsapp}`} target="_blank" rel="noreferrer" className="text-[color:var(--ov-gold)]">
            Falar com o comercial
          </a>
          <button type="button" onClick={logout} className="text-[color:var(--ov-muted)]">
            Sair
          </button>
        </div>
      </div>
    </div>
  );
}

function MembersLayout() {
  const { currentRep, logout, followupsOf } = useStore();
  const followups = currentRep ? followupsOf(currentRep.id) : [];

  useEffect(() => {
    document.title = 'Área do corretor — YES Construtora';
  }, []);

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[248px_1fr]">
      <aside className="print:hidden hidden flex-col border-r border-[color:var(--ov-line)] bg-[color:var(--ov-bg-2)] px-4 pb-6 pt-6 lg:flex lg:sticky lg:top-0 lg:h-dvh">
        <div className="flex items-start justify-between gap-2">
          <Link to="/membros" className="px-2">
            <YesWordmark sub="Corretores" />
          </Link>
          <NotificationBell area="membros" />
        </div>
        <p className="mt-6 truncate px-2 text-xs text-[color:var(--ov-muted)]">{currentRep?.fullName}</p>
        {currentRep?.creci ? <p className="px-2 text-[10px] uppercase tracking-widest text-[color:var(--ov-gold)]">CRECI {currentRep.creci}</p> : null}
        <nav className="mt-6 flex-1 space-y-1">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              data-tour={item.tour}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold ${
                  isActive
                    ? 'bg-[color:var(--ov-gold)] text-[#14110c]'
                    : 'text-[color:var(--ov-muted)] hover:bg-white/5 hover:text-[color:var(--ov-cream)]'
                }`
              }
            >
              <item.icon size={16} />
              {item.label}
            </NavLink>
          ))}
        </nav>
        <InstallAppButton area="membros" always className="mx-2 mb-3 self-start" />
        <ThemeToggle className="mx-2 mb-2 self-start" />
        <button type="button" onClick={logout} className="flex items-center gap-2 px-3 py-2 text-sm text-[color:var(--ov-muted)] hover:text-[color:var(--ov-cream)]">
          <LogOut size={16} /> Sair
        </button>
      </aside>
      <div className="min-w-0">
        <div className="print:hidden sticky top-0 z-30 border-b border-[color:var(--ov-line)] bg-[color:var(--ov-bg-2)]/95 backdrop-blur lg:hidden">
          <div className="flex items-center justify-between gap-2 px-4 pt-[max(0.75rem,env(safe-area-inset-top))]">
            <Link to="/membros">
              <YesWordmark sub="Corretores" />
            </Link>
            <span className="ml-auto" />
            <NotificationBell area="membros" />
            <InstallAppButton area="membros" className="!px-3 !py-1.5" />
            <ThemeToggle compact />
            <button type="button" onClick={logout} aria-label="Sair" className="grid h-9 w-9 place-items-center rounded-full text-[color:var(--ov-muted)]">
              <LogOut size={17} />
            </button>
          </div>
          <div className="h-3" />
        </div>
        {/* celular: menu fixo embaixo, como um app */}
        <nav className="print:hidden fixed inset-x-0 bottom-0 z-40 grid grid-cols-6 border-t border-[color:var(--ov-line)] bg-[color:var(--ov-bg-2)]/95 px-1 pb-[max(0.35rem,env(safe-area-inset-bottom))] pt-1.5 backdrop-blur lg:hidden">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              data-tour={item.tour}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex min-w-0 flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10px] font-semibold ${
                  isActive ? 'text-[color:var(--ov-gold)]' : 'text-[color:var(--ov-muted)]'
                }`
              }
            >
              <item.icon size={20} strokeWidth={1.8} />
              <span className="w-full truncate text-center">{item.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="max-w-6xl px-4 py-6 pb-28 sm:px-8 sm:py-8 lg:pb-8 print:m-0 print:max-w-none print:p-0">
          {followups.length > 0 ? (
            <div className="print:hidden mb-6 rounded-2xl bg-[color:var(--ov-gold)] px-4 py-3 text-sm font-semibold text-[#14110c]">
              {followups.length} cliente(s) sem contato há 7 dias.{' '}
              <Link to="/membros/carteira" className="underline">
                Abrir clientes
              </Link>
            </div>
          ) : null}
          <Outlet />
          <HelpButton />
          <GuidedTour area="membros" user={currentRep?.email ?? ''} name={currentRep?.fullName} />
        </div>
      </div>
    </div>
  );
}
