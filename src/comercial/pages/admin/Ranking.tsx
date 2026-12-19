import { useEffect, useMemo, useRef } from 'react';
import { crmApi } from '../../crmApi';
import { formatBRL } from '../../../data/units';
import { closedVolume } from '../../commission';
import { useStore } from '../../store';
import { ADMIN_REP_ID } from '../../auth';

// Ranking de corretores: só a gestão vê (os corretores não sabem quem vendeu mais).
export function AdminRanking() {
  const { data, mergeRemote } = useStore();
  const mergeRef = useRef(mergeRemote);
  mergeRef.current = mergeRemote;
  useEffect(() => {
    void crmApi.list().then((r) => r.ok && mergeRef.current(r.data.entries));
  }, []);
  const rows = useMemo(
    () =>
      data.reps
        .filter((rep) => rep.id !== ADMIN_REP_ID && (rep.status === 'aprovado' || data.contracts.some((c) => c.repId === rep.id)))
        .map((rep) => {
          const contracts = data.contracts.filter((item) => item.repId === rep.id);
          const signed = contracts.filter((c) => c.status === 'assinado' || c.status === 'pago');
          return { id: rep.id, name: rep.fullName, creci: rep.creci, proposals: contracts.length, signed: signed.length, volume: closedVolume(contracts) };
        })
        .sort((a, b) => b.volume - a.volume || b.proposals - a.proposals),
    [data.contracts, data.reps],
  );

  useEffect(() => {
    document.title = 'Ranking de corretores — gestão YES';
  }, []);

  return (
    <div>
      <p className="ov-kicker">Ranking</p>
      <h1 className="ov-serif mt-2 text-3xl sm:text-4xl">Corretores</h1>
      <p className="mt-3 hidden sm:block max-w-2xl text-[color:var(--ov-muted)]">Só a gestão vê esta tela. Ordenado por VGV assinado, com as propostas do CRM online.</p>
      <ul className="mt-8 space-y-2">
        {rows.length === 0 ? <li className="text-sm text-[color:var(--ov-muted)]">Nenhum corretor cadastrado ainda.</li> : null}
        {rows.map((row, i) => (
          <li key={row.id} className="ov-card flex flex-wrap items-center justify-between gap-3 p-5">
            <div className="flex items-center gap-4">
              <span className="ov-serif w-8 text-3xl text-[color:var(--ov-gold-2)]">{i + 1}</span>
              <div>
                <p className="font-semibold">{row.name}</p>
                <p className="text-sm text-[color:var(--ov-muted)]">{row.creci ? `CRECI ${row.creci}` : 'Corretor parceiro'}</p>
              </div>
            </div>
            <p className="text-sm">
              {row.proposals} proposta(s) · {row.signed} assinada(s) · <strong>{formatBRL(row.volume)}</strong>
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
