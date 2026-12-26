import { useEffect } from 'react';
import { Link, NavLink, Navigate, Outlet } from 'react-router-dom';
import { Building2, ClipboardCheck, Eraser, FileText, LayoutDashboard, LogOut, Sheet, Trophy, Users } from 'lucide-react';
import { primaryBtn, Wordmark, YesWordmark } from '../../chrome';
import { getAdminKey } from '../../crmApi';
import { getAuthToken } from '../../googleAuth';
import { useStore } from '../../store';
import { NotificationBell } from '../../notify';
import { InstallAppButton, usePwaArea } from '../../pwa';
import { GuidedTour, HelpButton } from '../../tour';
import { ThemeToggle, useAreaTheme } from '../../theme';

const NAV = [
  { to: '/admin', tour: 'nav-painel', label: 'Painel', icon: LayoutDashboard, end: true },
  { to: '/admin/propostas', tour: 'nav-propostas', label: 'Propostas · CRM', icon: FileText },
  { to: '/admin/tabela', tour: 'nav-tabela', label: 'Tabela de vendas', icon: Sheet },
  { to: '/admin/cadastros', tour: 'nav-corretores', label: 'Corretores', icon: ClipboardCheck },
  { to: '/admin/clientes', tour: 'nav-clientes', label: 'Clientes', icon: Users },
  { to: '/admin/ranking', tour: 'nav-ranking', label: 'Ranking', icon: Trophy },
  { to: '/admin/empresa', tour: 'nav-empresa', label: 'Empresa', icon: Building2 },
  { to: '/admin/testes', tour: 'nav-testes', label: 'Dados de teste', icon: Eraser },
];

export function AdminGate() {
  const { session, isStaff, logout, data } = useStore();
  const reps = data.reps.filter((rep) => rep.id !== 'rep-admin');

  useEffect(() => {
    document.title = 'Gestão comercial — YES Construtora';
  }, []);
  usePwaArea('admin');
  useAreaTheme();

  if (!session) return <Navigate to="/admin/entrar" replace state={{ from: '/admin' }} />;
  // gestão: senha da gestão ou conta Google de gestão; conta de corretor nunca abre o painel
  if (!isStaff || (!getAdminKey() && !getAuthToken())) {
    return (
      <div className="grid min-h-dvh place-items-center px-5">
        <div className="ov-card max-w-lg p-8">
          <Wordmark />
          <h1 className="ov-serif mt-6 text-3xl">Sem acesso</h1>
          <p className="mt-3 text-sm text-[color:var(--ov-muted)]">O painel da gestão é exclusivo da equipe YES. Contas de corretor não abrem esta área.</p>
          <div className="mt-6 flex gap-3">
            <button type="button" className={primaryBtn} onClick={logout}>
              Sair
            </button>
          </div>
        </div>
      </div>
    );
  }

  const pending = reps.filter((rep) => rep.status === 'pendente').length;

  return (
    <div className="min-h-dvh overflow-x-clip lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
      <aside className="print:hidden hidden flex-col border-r border-[color:var(--ov-line)] bg-[color:var(--ov-bg-2)] px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] lg:sticky lg:top-0 lg:flex lg:h-dvh lg:overflow-y-auto">
        <div className="flex items-start justify-between gap-2">
          <Link to="/admin" className="px-2">
            <YesWordmark sub="Gestão" />
          </Link>
          <NotificationBell area="admin" />
        </div>
        <p className="mt-6 truncate px-2 text-xs text-[color:var(--ov-muted)]">{session.name}</p>
        <p className="px-2 text-[10px] font-semibold uppercase tracking-widest text-[color:var(--ov-gold)]">Gestão</p>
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
                    ? 'bg-[color:var(--ov-gold)] text-[#16120c]'
                    : 'text-[color:var(--ov-muted)] hover:bg-white/5 hover:text-[color:var(--ov-cream)]'
                }`
              }
            >
              <item.icon size={16} />
              {item.label}
              {item.to === '/admin/cadastros' && pending > 0 ? (
                <span className="ml-auto min-w-5 rounded-full bg-[color:var(--ov-cream)] px-1.5 py-0.5 text-center text-[10px] text-[#16120c]">
                  {pending}
                </span>
              ) : null}
            </NavLink>
          ))}
        </nav>
        <InstallAppButton area="admin" always className="mx-2 mb-3 self-start" />
        <ThemeToggle className="mx-2 mb-2 self-start" />
        <button type="button" onClick={logout} className="flex items-center gap-2 px-3 py-2 text-sm text-[color:var(--ov-muted)] hover:text-[color:var(--ov-cream)]">
          <LogOut size={16} /> Sair
        </button>
      </aside>
      <div className="min-w-0">
        <div className="print:hidden sticky top-0 z-30 border-b border-[color:var(--ov-line)] bg-[color:var(--ov-bg-2)]/95 backdrop-blur lg:hidden">
          <div className="flex items-center gap-2 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
            <Link to="/admin">
              <YesWordmark sub="Gestão" />
            </Link>
            <span className="ml-auto" />
            <NotificationBell area="admin" />
            <InstallAppButton area="admin" className="!px-3 !py-1.5" />
            <ThemeToggle compact />
            <button type="button" onClick={logout} aria-label="Sair" className="grid h-9 w-9 place-items-center rounded-full text-[color:var(--ov-muted)]">
              <LogOut size={17} />
            </button>
          </div>
        </div>
        {/* celular: barra lateral flutuante só com ícones */}
        <nav
          aria-label="Menu da gestão"
          className="print:hidden no-scrollbar fixed left-2 top-1/2 z-40 flex max-h-[calc(100dvh-7rem)] -translate-y-1/2 flex-col gap-1 overflow-y-auto rounded-2xl border border-[color:var(--ov-line)] bg-[color:var(--ov-bg-2)]/90 p-1.5 shadow-[0_10px_30px_rgba(0,0,0,.35)] backdrop-blur lg:hidden"
        >
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              data-tour={item.tour}
              to={item.to}
              end={item.end}
              aria-label={item.label}
              title={item.label}
              className={({ isActive }) =>
                `relative grid h-10 w-10 shrink-0 place-items-center rounded-xl transition ${
                  isActive ? 'bg-[color:var(--ov-gold)] text-[#16120c]' : 'text-[color:var(--ov-cream)]/75 active:bg-white/10'
                }`
              }
            >
              <item.icon size={18} />
              {item.to === '/admin/cadastros' && pending > 0 ? (
                <span className="absolute -right-0.5 -top-0.5 min-w-4 rounded-full bg-[color:var(--ov-cream)] px-1 text-center text-[9px] font-bold leading-4 text-[#16120c]">{pending}</span>
              ) : null}
            </NavLink>
          ))}
        </nav>
        <div className="max-w-6xl min-w-0 py-6 pb-28 pl-[4.25rem] pr-4 sm:pr-8 sm:py-8 lg:px-8 lg:pb-8">
          <Outlet />
          <HelpButton />
          <GuidedTour area="admin" user={session.email} name={session.name} />
        </div>
      </div>
    </div>
  );
}
