import { useEffect, useState } from 'react';
import { FloorPicker } from '../../../landing/FloorPicker';
import { BuildingMirror } from '../../BuildingMirror';
import { useStore } from '../../store';
import { crmApi } from '../../crmApi';
import type { ContractRecord } from '../../types';

export function MembersUnits() {
  const { reservedUnits } = useStore();
  const [remote, setRemote] = useState<Record<string, string>>({});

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

  return (
    <div>
      <p className="ov-kicker">Espelho de vendas</p>
      <h1 className="ov-serif mt-2 text-3xl sm:text-4xl">Disponibilidade</h1>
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
