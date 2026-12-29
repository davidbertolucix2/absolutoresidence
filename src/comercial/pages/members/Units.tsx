import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Building, LayoutGrid } from 'lucide-react';
import { FloorPicker } from '../../../landing/FloorPicker';
import { BuildingMirror } from '../../BuildingMirror';
import { PrimeMirror } from '../../PrimeMirror';
import { useStore } from '../../store';
import { crmApi } from '../../crmApi';
import type { ContractRecord } from '../../types';

export function MembersUnits() {
  const { reservedUnits, data } = useStore();
  const [params, setParams] = useSearchParams();
  const devId = params.get('empreendimento') === 'prime' ? 'prime' : 'absoluto';
  const [remote, setRemote] = useState<Record<string, string>>({});
  // computador abre por andar (com a planta); celular abre no espelho rápido. A escolha fica salva.
  const [view, setView] = useState<'andar' | 'espelho'>(() => {
    try {
      const saved = localStorage.getItem('yes:units-view');
      if (saved === 'andar' || saved === 'espelho') return saved;
    } catch {
      /* sem storage */
    }
    return typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches ? 'andar' : 'espelho';
  });
  const pick = (v: 'andar' | 'espelho') => {
    setView(v);
    try {
      localStorage.setItem('yes:units-view', v);
    } catch {
      /* sem storage */
    }
  };

  useEffect(() => {
    document.title = 'Unidades — Área do corretor';
    // reservas de todos os corretores, direto do CRM da construtora
    crmApi.reserved().then((res) => {
      if (res.ok) {
        setRemote(res.data.units);
      }
    });
  }, []);

  const reserved: Record<string, ContractRecord> = { ...reservedUnits() };
  Object.keys(remote).forEach((key) => {
    const [dev, unit] = key.split(':');
    if (dev === 'absoluto' && !reserved[unit]) reserved[unit] = { number: remote[key] } as ContractRecord;
  });

  const primeReserved: Record<string, unknown> = {};
  Object.keys(remote).forEach((key) => {
    const [dev, unit] = key.split(':');
    if (dev === 'prime') primeReserved[unit] = remote[key];
  });
  data.contracts.forEach((c) => {
    if (c.development === 'prime' && c.stage !== 'perdida' && (c.status === 'assinado' || c.status === 'pago')) primeReserved[c.unitId] = c.number;
  });

  return (
    <div>
      <p className="ov-kicker">Espelho de vendas</p>
      <h1 className="ov-serif mt-2 text-3xl sm:text-4xl">Disponibilidade</h1>
      <div className="mt-5 flex flex-wrap gap-2">
        {(
          [
            ['absoluto', 'Absoluto · Porto Belo'],
            ['prime', 'Prime · Campo Bom'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setParams(id === 'prime' ? { empreendimento: 'prime' } : {}, { replace: true })}
            aria-pressed={devId === id}
            className={`rounded-full border px-4 py-2 text-xs font-semibold transition sm:text-sm ${devId === id ? 'border-[color:var(--ov-gold)] bg-[color:var(--ov-gold)]/15 text-[color:var(--ov-cream)]' : 'border-[color:var(--ov-line)] text-[color:var(--ov-muted)] hover:text-[color:var(--ov-cream)]'}`}
          >
            {label}
          </button>
        ))}
      </div>
      {devId === 'prime' ? (
        <div className="mt-6">
          <PrimeMirror reserved={primeReserved} proposeHref={(u) => `/membros/propostas?empreendimento=prime&unidade=${u.id}`} />
        </div>
      ) : (
      <>
      <div className="mt-5 inline-flex rounded-full border border-[color:var(--ov-line)] bg-white/[.03] p-1 text-xs font-semibold sm:text-sm">
        {(
          [
            ['andar', 'Por andar, com planta', Building],
            ['espelho', 'Espelho rápido', LayoutGrid],
          ] as const
        ).map(([v, label, Icon]) => (
          <button
            key={v}
            type="button"
            onClick={() => pick(v)}
            aria-pressed={view === v}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-2 transition sm:px-4 ${view === v ? 'bg-[color:var(--ov-gold)] text-[#16120c]' : 'text-[color:var(--ov-muted)] hover:text-[color:var(--ov-cream)]'}`}
          >
            <Icon size={15} />
            {label}
          </button>
        ))}
      </div>
      <div className="mt-6">
        {view === 'andar' ? (
          <FloorPicker compact reserved={reserved} proposeHref={(unit) => `/membros/propostas?unidade=${unit.id}`} />
        ) : (
          <BuildingMirror
            reserved={Object.fromEntries(Object.entries(reserved).map(([id, c]) => [id, c?.number || true]))}
            proposeHref={(unit) => `/membros/propostas?unidade=${unit.id}`}
          />
        )}
      </div>
      </>
      )}
    </div>
  );
}
