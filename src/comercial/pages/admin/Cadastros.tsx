import { useEffect } from 'react';
import { formatDate, whatsappHref } from '../../format';
import { useStore } from '../../store';
import { ADMIN_REP_ID } from '../../auth';
import { formatBRL } from '../../../data/units';
import { closedVolume } from '../../commission';
import { AcessosGoogle } from './AcessosGoogle';

export function AdminCadastros() {
  const { data, setRepStatus } = useStore();
  const reps = data.reps.filter((rep) => rep.id !== ADMIN_REP_ID).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  useEffect(() => {
    document.title = 'Corretores — gestão Absoluto';
  }, []);

  return (
    <div>
      <p className="ov-kicker">Acessos</p>
      <h1 className="ov-serif mt-2 text-3xl sm:text-4xl">Corretores e equipe</h1>
      <p className="mt-3 hidden sm:block max-w-2xl text-[color:var(--ov-muted)]">
        Corretores entram sozinhos com a conta Google, sem precisar de aprovação, e aparecem aqui; bloqueie quem não deve vender. A equipe da gestão entra só por convite. A área do corretor e o painel da gestão são separados: cada conta abre só a sua.
      </p>
      <AcessosGoogle />
      <p className="ov-kicker mt-10">Cadastros antigos (usuário e senha, só neste aparelho)</p>
      <ul className="mt-8 space-y-2">
        {reps.length === 0 ? <li className="text-sm text-[color:var(--ov-muted)]">Nenhum corretor cadastrado neste navegador.</li> : null}
        {reps.map((rep) => {
          const contracts = data.contracts.filter((c) => c.repId === rep.id);
          return (
            <li key={rep.id} className="ov-card flex flex-wrap items-center justify-between gap-3 p-5">
              <div>
                <p className="font-semibold">
                  {rep.fullName}
                  {rep.status === 'recusado' ? <span className="ml-2 text-xs text-[color:var(--ov-danger)]">bloqueado</span> : null}
                </p>
                <p className="text-sm text-[color:var(--ov-muted)]">
                  {[rep.email, rep.creci && `CRECI ${rep.creci}`, `desde ${formatDate(rep.createdAt)}`].filter(Boolean).join(' · ')}
                </p>
                <p className="mt-1 text-xs text-[color:var(--ov-gold-2)]">
                  {contracts.length} proposta(s) · {formatBRL(closedVolume(contracts))} assinados
                </p>
              </div>
              <div className="flex items-center gap-3">
                {rep.phone ? (
                  <a className="text-xs font-semibold text-[color:var(--ov-gold-2)]" href={whatsappHref(rep.phone)} target="_blank" rel="noreferrer">
                    WhatsApp
                  </a>
                ) : null}
                {rep.status === 'recusado' ? (
                  <button type="button" className="ov-btn ov-btn-ghost !py-2 text-xs" onClick={() => setRepStatus(rep.id, 'aprovado')}>
                    Reativar
                  </button>
                ) : (
                  <button type="button" className="ov-btn ov-btn-ghost !py-2 text-xs" onClick={() => setRepStatus(rep.id, 'recusado', 'Bloqueado pela gestão')}>
                    Bloquear
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
