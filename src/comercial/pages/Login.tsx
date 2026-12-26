import { FormEvent, useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { fieldClass, labelClass, primaryBtn, YesWordmark } from '../chrome';
import { formatPhone } from '../format';
import { useStore } from '../store';
import { InstallAppButton, usePwaArea, type AppArea } from '../pwa';
import { useAreaTheme } from '../theme';
import { GoogleButton, authApi, getAuthToken, googleClientId } from '../googleAuth';
import { getUnit, KIND_LABEL } from '../../data/units';

export function LoginPage({ area = 'membros' }: { area?: AppArea } = {}) {
  const { session, login, signup, loginGoogle } = useStore();
  const google = Boolean(googleClientId());
  const isAdminArea = area === 'admin';
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const home = isAdminArea ? '/admin' : '/membros';
  const rawFrom = (location.state as { from?: string } | null)?.from || params.get('next') || home;
  const from = rawFrom.startsWith(home) ? rawFrom : home; // cada área só volta para ela mesma
  const unitId = new URLSearchParams(from.split('?')[1] ?? '').get('unidade');
  const unit = isAdminArea ? null : getUnit(unitId);
  const [mode, setMode] = useState<'entrar' | 'cadastro'>(!isAdminArea && (params.get('modo') === 'cadastro' || unit) ? 'cadastro' : 'entrar');
  const [user, setUser] = useState('');
  const [pass, setPass] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [creci, setCreci] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [remember, setRemember] = useState(() => {
    try {
      return localStorage.getItem('yes-admin-remember') !== '0';
    } catch {
      return true;
    }
  });
  const [adminEmail, setAdminEmail] = useState(() => {
    try {
      return localStorage.getItem('yes-admin-email') || '';
    } catch {
      return '';
    }
  });

  useEffect(() => {
    document.title = isAdminArea ? 'Gestão — YES Construtora' : 'Área do corretor — YES Construtora';
  }, [isAdminArea]);
  // dentro do app instalado a tela de login fica no escopo da área (o site continua fora)
  usePwaAreaIf(area);

  // sessão da outra área não serve aqui: mostra o login desta área
  const wrongArea = session && (isAdminArea ? !session.staff : session.staff && !getAuthToken());
  if (session && !wrongArea) return <Navigate to={from} replace />;

  const onGoogle = async (credential: string) => {
    setError('');
    setBusy(true);
    const res = await authApi.google(credential, area);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    if (res.data.user.status === 'bloqueado') {
      setError('Acesso bloqueado pela YES. Fale com o comercial.');
      return;
    }
    loginGoogle(res.data.user, res.data.token);
    navigate(from, { replace: true });
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    const err = isAdminArea
      ? await login('admin', pass)
      : mode === 'entrar'
        ? await login(user, pass)
        : await signup({ fullName, email: user, password: pass, phone, creci });
    setBusy(false);
    if (err) {
      setError(err);
      return;
    }
    if (isAdminArea) {
      try {
        localStorage.setItem('yes-admin-remember', remember ? '1' : '0');
        if (remember && adminEmail.trim()) localStorage.setItem('yes-admin-email', adminEmail.trim());
        else localStorage.removeItem('yes-admin-email');
      } catch {
        /* sem storage */
      }
      // Chrome/Edge: oferece salvar o login no gerenciador de senhas (Safari detecta o formulário enviado)
      const Cred = (window as unknown as { PasswordCredential?: new (data: { id: string; password: string; name?: string }) => Credential }).PasswordCredential;
      if (remember && Cred && adminEmail.trim()) {
        try {
          await navigator.credentials.store(new Cred({ id: adminEmail.trim(), password: pass, name: 'Gestão YES' }));
        } catch {
          /* o navegador recusou: segue normalmente */
        }
      }
    }
    navigate(from, { replace: true });
  };

  const showLocal = isAdminArea || !google; // corretor com Google ligado: só Google

  return (
    <div className="ab-auth">
      <div className="ab-auth-photo" aria-hidden="true" />
      <div className="relative z-10 grid min-h-dvh grid-cols-[minmax(0,1fr)] place-items-center px-4 py-10 sm:px-5">
        <form className="ov-card ab-glass w-full min-w-0 max-w-md p-5 sm:p-8" onSubmit={submit}>
          <YesWordmark sub={isAdminArea ? 'Gestão' : 'Corretores'} />
          <p className="ov-kicker mt-7 !flex">{isAdminArea ? 'Painel da gestão' : 'Área do corretor'}</p>
          <h1 className="ov-serif mt-3 text-3xl">{isAdminArea ? 'Gestão YES' : mode === 'entrar' ? 'Bem-vindo de volta' : 'Crie seu acesso'}</h1>
          <p className="mt-3 text-sm text-[color:var(--ov-muted)]">
            {isAdminArea
              ? 'Acesso exclusivo da equipe YES convidada pela gestão.'
              : mode === 'entrar'
                ? 'Carteira de clientes, propostas e reservas dos empreendimentos YES.'
                : 'Cadastro aberto a corretores e imobiliárias.'}
          </p>
          {unit ? (
            <p className="mt-4 rounded-xl border border-[color:var(--ov-line)] px-4 py-3 text-sm">
              Proposta para a unidade <strong>{unit.id}</strong> · {KIND_LABEL[unit.kind]}
            </p>
          ) : null}

          {google ? (
            <div className="mt-6 min-w-0 space-y-3 rounded-2xl border border-[color:var(--ov-line)] p-4 text-center sm:p-5">
              <p className="text-sm">
                {isAdminArea
                  ? 'Entre com a conta Google que a gestão convidou.'
                  : 'Entre com a sua conta Google: o acesso de corretor é liberado na hora.'}
              </p>
              <GoogleButton onCredential={(c) => void onGoogle(c)} />
              {busy ? <p className="text-xs text-[color:var(--ov-muted)]">Conferindo…</p> : null}
              {error && !showLocal ? <p className="text-sm text-[color:var(--ov-danger)]">{error}</p> : null}
              {error && showLocal && google ? <p className="text-sm text-[color:var(--ov-danger)]">{error}</p> : null}
            </div>
          ) : null}

          {showLocal ? (
            <details className="mt-5" open={!google || (isAdminArea && Boolean(adminEmail))}>
              {google ? (
                <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wide text-[color:var(--ov-muted)]">
                  {isAdminArea ? 'Entrar com a senha da gestão' : 'Entrar com usuário e senha'}
                </summary>
              ) : null}
              {!isAdminArea ? (
                <div className="mt-6 grid grid-cols-2 gap-1 rounded-full border border-[color:var(--ov-line)] p-1 text-xs font-semibold uppercase tracking-wide">
                  {(['entrar', 'cadastro'] as const).map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => {
                        setMode(item);
                        setError('');
                      }}
                      className={`rounded-full py-2 ${mode === item ? 'bg-[color:var(--ov-gold)] text-[#14110c]' : 'text-[color:var(--ov-muted)]'}`}
                    >
                      {item === 'entrar' ? 'Entrar' : 'Criar conta'}
                    </button>
                  ))}
                </div>
              ) : null}

              {!isAdminArea && mode === 'cadastro' ? (
                <>
                  <label className="mt-5 block">
                    <span className={labelClass}>Nome completo</span>
                    <input className={fieldClass} value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="name" required />
                  </label>
                  <div className="mt-4 grid grid-cols-[minmax(0,1fr)] [&>*]:min-w-0 gap-4 sm:grid-cols-2">
                    <label className="block">
                      <span className={labelClass}>WhatsApp</span>
                      <input className={fieldClass} value={phone} onChange={(e) => setPhone(formatPhone(e.target.value))} autoComplete="tel" inputMode="tel" />
                    </label>
                    <label className="block">
                      <span className={labelClass}>CRECI (opcional)</span>
                      <input className={fieldClass} value={creci} onChange={(e) => setCreci(e.target.value)} placeholder="00000-F/SC" />
                    </label>
                  </div>
                </>
              ) : null}
              {isAdminArea ? (
                <label className="mt-4 block">
                  <span className={labelClass}>E-mail</span>
                  <input className={fieldClass} name="username" value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} autoComplete="username" type="email" placeholder="seu@email.com" />
                </label>
              ) : null}
              {!isAdminArea ? (
                <label className="mt-4 block">
                  <span className={labelClass}>{mode === 'entrar' ? 'E-mail' : 'E-mail'}</span>
                  <input className={fieldClass} value={user} onChange={(e) => setUser(e.target.value)} autoComplete={mode === 'entrar' ? 'username' : 'email'} type="email" required />
                </label>
              ) : null}
              <label className="mt-4 block">
                <span className={labelClass}>{isAdminArea ? 'Senha da gestão' : 'Senha'}</span>
                <input
                  className={fieldClass}
                  name="password"
                  type={showPass ? 'text' : 'password'}
                  value={pass}
                  onChange={(e) => setPass(e.target.value)}
                  autoComplete={mode === 'entrar' ? 'current-password' : 'new-password'}
                  minLength={!isAdminArea && mode === 'cadastro' ? 6 : undefined}
                  required
                />
              </label>
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-[color:var(--ov-muted)]">
                <label className="flex items-center gap-2">
                  <input type="checkbox" className="h-4 w-4 accent-[#c9a96e]" checked={showPass} onChange={(e) => setShowPass(e.target.checked)} />
                  Mostrar senha
                </label>
                {isAdminArea ? (
                  <label className="flex items-center gap-2">
                    <input type="checkbox" className="h-4 w-4 accent-[#c9a96e]" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
                    Lembrar meus dados neste aparelho
                  </label>
                ) : null}
              </div>
              {error && !google ? <p className="mt-3 text-sm text-[color:var(--ov-danger)]">{error}</p> : null}
              <button type="submit" className={`${primaryBtn} mt-6 w-full`} disabled={busy}>
                {busy ? 'Aguarde…' : isAdminArea ? 'Entrar no painel' : mode === 'entrar' ? 'Entrar' : 'Criar conta e continuar'}
              </button>
            </details>
          ) : null}
          <p className="mt-4 text-xs leading-relaxed text-[color:var(--ov-muted)]">
            <Link to="/privacidade" className="underline">
              Política de privacidade
            </Link>
          </p>
        </form>
        <InstallAppButton area={area} always className="mt-4" />
      </div>
    </div>
  );
}

function usePwaAreaIf(area: AppArea) {
  usePwaArea(area, true);
  useAreaTheme(true);
}
