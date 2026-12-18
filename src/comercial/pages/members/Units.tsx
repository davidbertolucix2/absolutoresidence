import { useEffect, useState } from 'react';
import { FloorPicker } from '../../../landing/FloorPicker';
import { BuildingMirror } from '../../BuildingMirror';
import { useStore } from '../../store';
import { crmApi } from '../../crmApi';
import { AVAILABLE_UNITS, UNITS } from '../../../data/units';
import type { ContractRecord } from '../../types';

export function MembersUnits() {
  const { reservedUnits } = useStore();
  const [remote, setRemote] = useState<Record<string, string>>({});
  const [online, setOnline] = useState(false);

  useEffect(() => {
    document.title = 'Unidades — Área do corretor';
    // reservas de todos os corretores, direto do CRM da construtora
    crmApi.reserved().then((res) => {
      if (res.ok) {
        setRemote(res.data.units);
        setOnline(true);
      }
    });
  }, []);

  const reserved: Record<string, ContractRecord> = { ...reservedUnits() };
  Object.keys(remote).forEach((key) => {
    const [dev, unit] = key.split(':');
    if (dev === 'absoluto' && !reserved[unit]) reserved[unit] = { number: remote[key] } as ContractRecord;
  });
  const reservedCount = AVAILABLE_UNITS.filter((u) => reserved[u.id]).length;
  const free = AVAILABLE_UNITS.length - reservedCount;
  const sold = UNITS.length - AVAILABLE_UNITS.length;

  return (
    <div>
      <p className="ov-kicker">Espelho de vendas</p>
      <h1 className="ov-serif mt-2 text-3xl sm:text-4xl">Disponibilidade</h1>
      <p className="mt-3 max-w-2xl text-[color:var(--ov-muted)]">
        Tabela de vendas vigente{online ? ', com as reservas de todos os corretores em tempo real' : ''}. Toque na unidade no prédio para ver planta, valor e abrir a proposta.
      </p>
      <div className="mt-6 grid max-w-xl grid-cols-3 gap-3">
        {[
          ['Disponíveis', free, 'text-emerald-300'],
          ['Reservadas', reservedCount, 'text-[color:var(--ov-gold-2)]'],
          ['Vendidas', sold, 'text-[color:var(--ov-muted)]'],
        ].map(([label, value, tone]) => (
          <div key={String(label)} className="ov-card p-4">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-[color:var(--ov-muted)]">{label}</p>
            <p className={`ov-serif mt-1 text-3xl ${tone}`}>{value}</p>
          </div>
        ))}
      </div>
      <div className="mt-8">
        <BuildingMirror
          reserved={Object.fromEntries(Object.entries(reserved).map(([id, c]) => [id, c?.number || true]))}
          proposeHref={(unit) => `/membros/propostas?unidade=${unit.id}`}
        />
      </div>
      <p className="ov-kicker mt-12">Por andar, com a planta do pavimento</p>
      <div className="mt-4">
        <FloorPicker compact reserved={reserved} proposeHref={(unit) => `/membros/propostas?unidade=${unit.id}`} />
      </div>
    </div>
  );
}
