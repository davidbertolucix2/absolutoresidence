// Lista de clientes da gestão: todos os clientes cadastrados pelos corretores, com o dono de cada um.
// O mesmo cliente pode estar com mais de um corretor (imparcial: cada um tem o seu cadastro); a linha fica marcada.
import { useEffect, useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { fieldClass, secondaryBtn } from '../../chrome';
import { crmApi } from '../../crmApi';
import { formatDate } from '../../format';
import type { Client } from '../../types';

type Row = Client & { ownerEmail: string; ownerName: string };

const digits = (v: string) => (v || '').replace(/\D/g, '');

export function AdminClientes() {
  const [rows, setRows] = useState<Row[]>([]);
  const [state, setState] = useState<'loading' | 'ok' | 'error'>('loading');
  const [error, setError] = useState('');
  const [owner, setOwner] = useState('todos');
  const [query, setQuery] = useState('');
  const [onlyDup, setOnlyDup] = useState(false);

  useEffect(() => {
    document.title = 'Clientes — YES Construtora';
    void crmApi.allClients().then((res) => {
      if (res.ok) {
        setRows(res.data.clients);
        setState('ok');
      } else {
        setError(res.error);
        setState('error');
      }
    });
  }, []);

  // mesmo CPF ou mesmo telefone com corretores diferentes
  const dupOf = useMemo(() => {
    const byKey = new Map<string, Set<string>>();
    for (const r of rows) {
      for (const key of [digits(r.cpf).length === 11 ? `cpf:${digits(r.cpf)}` : '', digits(r.whatsapp).length >= 10 ? `tel:${digits(r.whatsapp).slice(-11)}` : ''].filter(Boolean)) {
        if (!byKey.has(key)) byKey.set(key, new Set());
        byKey.get(key)!.add(r.ownerName || r.ownerEmail);
      }
    }
    return (r: Row) => {
      const others = new Set<string>();
      for (const key of [digits(r.cpf).length === 11 ? `cpf:${digits(r.cpf)}` : '', digits(r.whatsapp).length >= 10 ? `tel:${digits(r.whatsapp).slice(-11)}` : ''].filter(Boolean)) {
        byKey.get(key)?.forEach((name) => name !== (r.ownerName || r.ownerEmail) && others.add(name));
      }
      return [...others];
    };
  }, [rows]);

  const owners = useMemo(() => [...new Map(rows.map((r) => [r.ownerEmail, r.ownerName || r.ownerEmail])).entries()].sort((a, b) => a[1].localeCompare(b[1])), [rows]);
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows
      .filter((r) => owner === 'todos' || r.ownerEmail === owner)
      .filter((r) => !onlyDup || dupOf(r).length > 0)
      .filter((r) => !q || [r.name, r.cpf, r.whatsapp, r.email, r.city, r.ownerName].join(' ').toLowerCase().includes(q))
      .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  }, [rows, owner, query, onlyDup, dupOf]);

  const exportCsv = () => {
    const head = ['Cliente', 'CPF', 'WhatsApp', 'E-mail', 'Cidade', 'UF', 'Situação', 'Corretor', 'E-mail do corretor', 'Cadastrado em', 'Também com'];
    const esc = (v: string) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = list.map((r) => [r.name, r.cpf, r.whatsapp, r.email, r.city, r.state, r.status, r.ownerName, r.ownerEmail, r.createdAt ? formatDate(r.createdAt) : '', dupOf(r).join(' / ')].map(esc).join(';'));
    const blob = new Blob(['\ufeff' + [head.map(esc).join(';'), ...lines].join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `clientes-yes-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  const dupCount = rows.filter((r) => dupOf(r).length > 0).length;

  return (
    <div>
      <h1 className="ov-serif text-3xl sm:text-4xl">Clientes</h1>
      <p className="mt-2 text-sm text-[color:var(--ov-muted)]">
        {state === 'loading' ? 'Carregando…' : state === 'error' ? error : `${rows.length} cadastro(s) · ${owners.length} corretor(es)${dupCount ? ` · ${dupCount} com mais de um corretor` : ''}`}
      </p>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <select className={`${fieldClass} !w-auto !py-2`} value={owner} onChange={(e) => setOwner(e.target.value)}>
          <option value="todos">Todos os corretores</option>
          {owners.map(([email, name]) => (
            <option key={email} value={email}>
              {name}
            </option>
          ))}
        </select>
        <input className={`${fieldClass} !w-64 max-w-full !py-2`} placeholder="Buscar nome, CPF, telefone" value={query} onChange={(e) => setQuery(e.target.value)} />
        <label className="flex items-center gap-2 text-xs text-[color:var(--ov-muted)]">
          <input type="checkbox" className="h-4 w-4 accent-[#c9a96e]" checked={onlyDup} onChange={(e) => setOnlyDup(e.target.checked)} />
          Só com mais de um corretor
        </label>
        <button type="button" className={`${secondaryBtn} ml-auto !py-2 text-xs`} onClick={exportCsv} disabled={!list.length}>
          <Download size={14} /> Exportar planilha (CSV)
        </button>
      </div>

      <div className="ov-card mt-5 overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-widest text-[color:var(--ov-muted)]">
              {['Cliente', 'Contato', 'Corretor', 'Situação', 'Cadastro'].map((h) => (
                <th key={h} className="px-4 py-3">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.map((r) => {
              const dup = dupOf(r);
              return (
                <tr key={`${r.ownerEmail}-${r.id}`} className="border-t border-[color:var(--ov-line)] align-top">
                  <td className="px-4 py-3">
                    <p className="font-semibold">{r.name || '—'}</p>
                    <p className="text-xs text-[color:var(--ov-muted)]">{r.cpf || 'sem CPF'}</p>
                    {dup.length ? <p className="mt-1 text-[11px] font-semibold text-amber-400">Também com: {dup.join(', ')}</p> : null}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <p>{r.whatsapp || '—'}</p>
                    <p className="text-[color:var(--ov-muted)]">{r.email}</p>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <p className="font-semibold">{r.ownerName}</p>
                    <p className="text-[color:var(--ov-muted)]">{r.ownerEmail}</p>
                  </td>
                  <td className="px-4 py-3 text-xs capitalize">{r.status}</td>
                  <td className="px-4 py-3 text-xs">{r.createdAt ? formatDate(r.createdAt) : '—'}</td>
                </tr>
              );
            })}
            {state === 'ok' && !list.length ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-[color:var(--ov-muted)]">
                  Nenhum cliente com esses filtros.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
