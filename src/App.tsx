import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import { MotionConfig } from 'framer-motion';
import { StoreProvider } from './comercial/store';
import { LoginPage } from './comercial/pages/Login';
import { AdminGate } from './comercial/pages/admin/AdminGate';
import { AdminOverview } from './comercial/pages/admin/Overview';
import { AdminCadastros } from './comercial/pages/admin/Cadastros';
import { AdminClientes } from './comercial/pages/admin/Clientes';
import { AdminEmpresa } from './comercial/pages/admin/Empresa';
import { AdminPropostas } from './comercial/pages/admin/Propostas';
import { AdminLimpeza } from './comercial/pages/admin/Limpeza';
import { AdminTabela } from './comercial/pages/admin/Tabela';
import { MembersGate } from './comercial/pages/members/MembersGate';
import { MembersDashboard } from './comercial/pages/members/Dashboard';
import { MembersClients } from './comercial/pages/members/Clients';
import { MembersProposals } from './comercial/pages/members/Proposals';
import { MembersUnits } from './comercial/pages/members/Units';
import { AdminRanking } from './comercial/pages/admin/Ranking';
import { MembersAccount } from './comercial/pages/members/Account';
import { MembersMaterials } from './comercial/pages/members/Materials';
import { HomePage, LazerPage, LocalizacaoPage, ProjetoPage, UnidadesPage } from './Landing';
import { DevelopmentPage, YesHome } from './yes/YesSite';
import { PrimePage } from './yes/Prime';
import { PrivacyPage, TermsPage } from './yes/Privacy';
import { DEVELOPMENT_LIST } from './data/developments';

function ScrollManager() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    const raw = hash.startsWith('#') ? hash.slice(1) : hash;
    if (raw && /^[A-Za-z][\w:-]*$/.test(raw)) {
      document.getElementById(raw)?.scrollIntoView();
      return;
    }
    window.scrollTo(0, 0);
  }, [pathname, hash]);
  return null;
}

function EntrarRedirect() {
  const { search } = useLocation();
  return <Navigate to={`/membros/entrar${search}`} replace />;
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <StoreProvider>
          <ScrollManager />
          <Routes>
            <Route path="/" element={<YesHome />} />
            <Route path="/privacidade" element={<PrivacyPage />} />
            <Route path="/termos" element={<TermsPage />} />
            <Route path="/absoluto" element={<HomePage />} />
            <Route path="/absoluto/projeto" element={<ProjetoPage />} />
            <Route path="/absoluto/lazer" element={<LazerPage />} />
            <Route path="/absoluto/unidades" element={<UnidadesPage />} />
            <Route path="/absoluto/localizacao" element={<LocalizacaoPage />} />
            <Route path="/prime" element={<PrimePage />} />
            {/* endereços do site antigo da YES (construtorayes.com.br) */}
            {['/primeresidence', '/prime-residence'].map((p) => (
              <Route key={p} path={p} element={<Navigate to="/prime" replace />} />
            ))}
            {/* endereços antigos do site do Absoluto */}
            {['projeto', 'lazer', 'unidades', 'localizacao'].map((p) => (
              <Route key={p} path={`/${p}`} element={<Navigate to={`/absoluto/${p}`} replace />} />
            ))}
            {DEVELOPMENT_LIST.filter((d) => !d.customPage).map((d) => (
              <Route key={d.id} path={d.path} element={<DevelopmentPage dev={d} />} />
            ))}
            <Route path="/entrar" element={<EntrarRedirect />} />
            <Route path="/membros/entrar" element={<LoginPage area="membros" />} />
            <Route path="/admin/entrar" element={<LoginPage area="admin" />} />
            <Route path="/proposta" element={<Navigate to="/membros/propostas" replace />} />
            <Route path="/admin" element={<AdminGate />}>
              <Route index element={<AdminOverview />} />
              <Route path="propostas" element={<AdminPropostas />} />
              <Route path="tabela" element={<AdminTabela />} />
              <Route path="cadastros" element={<AdminCadastros />} />
              <Route path="clientes" element={<AdminClientes />} />
              <Route path="comissoes" element={<Navigate to="/admin" replace />} />
              <Route path="empresa" element={<AdminEmpresa />} />
              <Route path="ranking" element={<AdminRanking />} />
              <Route path="testes" element={<AdminLimpeza />} />
            </Route>
            <Route path="/membros" element={<MembersGate />}>
              <Route index element={<MembersDashboard />} />
              <Route path="carteira" element={<MembersClients />} />
              <Route path="propostas" element={<MembersProposals />} />
              <Route path="contratos" element={<Navigate to="/membros/propostas" replace />} />
              <Route path="unidades" element={<MembersUnits />} />
              <Route path="material" element={<MembersMaterials />} />
              <Route path="ranking" element={<Navigate to="/membros" replace />} />
              <Route path="conta" element={<MembersAccount />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </StoreProvider>
      </BrowserRouter>
    </MotionConfig>
  );
}
