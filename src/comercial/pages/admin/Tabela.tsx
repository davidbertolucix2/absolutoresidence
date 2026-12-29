import { useCallback, useEffect, useMemo, useState } from 'react';
import { fieldClass, labelClass, primaryBtn, secondaryBtn } from '../../chrome';
import { crmApi, getAdminKey, setAdminKey, type DriveSync } from '../../crmApi';
import { useSearchParams } from 'react-router-dom';
import { AdminTabelaPrime } from './TabelaPrime';
import { applyLiveTable, FLOORS, formatBRL, KIND_SHORT, promoActive, promoDaysLeft, salePrice, UNITS, type Unit, type UnitStatus } from '../../../data/units';
import { BuildingMirror } from '../../BuildingMirror';
import { MoneyField, MoneyInput } from '../../MoneyField';
import { parseTableText, readTableFile, type ImportRow } from '../../tableImport';

type Row = { status: UnitStatus; price: number | null };
type Log = { at: string; by: string; text: string };
const TONE: Record<UnitStatus, string> = { disponivel: '#79d2ad', reservado: '#e9c776', vendido: '#5b5f68' };
const LABEL: Record<UnitStatus, string> = { disponivel: 'Disponível', reservado: 'Reservado', vendido: 'Vendido' };

/** Converte a planilha da construtora (CSV/TSV: unidade; situação; preço) em linhas — leitura mecânica, sem IA. */
export function parseTableCsv(text: string): ImportRow[] {
  return parseTableText(text);
}

/** Tabela de vendas: Absoluto (completa) e Prime (10 unidades). */
export function AdminTabela() {
  const [params, setParams] = useSearchParams();
  const dev = params.get('empreendimento') === 'prime' ? 'prime' : 'absoluto';
  return (
    <div>
      <div className="mb-5 flex flex-wrap gap-2">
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
            aria-pressed={dev === id}
            className={`rounded-full border px-4 py-2 text-xs font-semibold transition sm:text-sm ${dev === id ? 'border-[color:var(--ov-gold)] bg-[color:var(--ov-gold)]/15 text-[color:var(--ov-cream)]' : 'border-[color:var(--ov-line)] text-[color:var(--ov-muted)] hover:text-[color:var(--ov-cream)]'}`}
          >
            {label}
          </button>
        ))}
      </div>
      {dev === 'prime' ? (
        <>
          <p className="ov-kicker">Tabela de vendas</p>
          <h1 className="ov-serif mt-2 text-3xl sm:text-4xl">Prime Residence</h1>
          <AdminTabelaPrime />
        </>
      ) : (
        <AdminTabelaAbsoluto />
      )}
    </div>
  );
}

function AdminTabelaAbsoluto() {
  const [units, setUnits] = useState<Record<string, Row>>({});
  const [meta, setMeta] = useState<{ updatedAt: string | null; cub: number | null; autoEnabled: boolean; autoPct: number; source: string | null }>({ updatedAt: null, cub: null, autoEnabled: false, autoPct: 0, source: null });
  const [log, setLog] = useState<Log[]>([]);
  const [drive, setDrive] = useState<DriveSync | null>(null);
  const [state, setState] = useState<'loading' | 'online' | 'offline' | 'auth'>('loading');
  const [msg, setMsg] = useState('');
  const [sel, setSel] = useState<string | null>(null);
  const [editStatus, setEditStatus] = useState<UnitStatus>('disponivel');
  const [editPrice, setEditPrice] = useState(0);
  const [pct, setPct] = useState('');
  const [kind, setKind] = useState('');
  const [cub, setCub] = useState(0);
  const [autoPct, setAutoPct] = useState('');
  const [csv, setCsv] = useState('');
  const [fileName, setFileName] = useState('');
  const [fileRows, setFileRows] = useState<ImportRow[] | null>(null);
  const [reading, setReading] = useState(false);
  const [missingSold, setMissingSold] = useState(false);
  const [source, setSource] = useState('');
  const [keyInput, setKeyInput] = useState(getAdminKey());

  useEffect(() => {
    document.title = 'Tabela de vendas — YES Construtora';
  }, []);

  const load = useCallback(async () => {
    const res = await crmApi.table('absoluto', true);
    if (!res.ok) {
      setState('offline');
      setMsg(res.error);
      setUnits(Object.fromEntries(UNITS.map((u) => [u.id, { status: u.status, price: u.price }])));
      return;
    }
    setUnits(res.data.units as Record<string, Row>);
    setMeta({ updatedAt: res.data.updatedAt, cub: res.data.cub, autoEnabled: res.data.autoEnabled, autoPct: res.data.autoPct, source: res.data.source });
    setAutoPct(res.data.autoPct ? String(res.data.autoPct).replace('.', ',') : '');
    applyLiveTable({ units: res.data.units as Record<string, Row>, updatedAt: res.data.updatedAt, cub: res.data.cub });
    const lg = await crmApi.tableLog('absoluto');
    if (lg.ok) {
      setLog(lg.data.log);
      setDrive(lg.data.drive ?? null);
      setState('online');
    } else setState(lg.code === 401 ? 'auth' : 'online');
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const post = async (body: Record<string, unknown>, done: string) => {
    setMsg('Salvando…');
    const res = await crmApi.tablePost({ dev: 'absoluto', ...body });
    if (!res.ok) {
      setMsg(res.error);
      if (res.code === 401) setState('auth');
      return false;
    }
    setMsg(res.data.log?.text || done);
    await load();
    return true;
  };

  const stats = useMemo(() => {
    const acc = { disponivel: [0, 0], reservado: [0, 0], vendido: [0, 0] } as Record<UnitStatus, [number, number]>;
    Object.values(units).forEach((r) => {
      acc[r.status][0]++;
      acc[r.status][1] += r.price ?? 0;
    });
    return acc;
  }, [units]);

  const openUnit = (id: string) => {
    setSel(id);
    setEditStatus(units[id]?.status ?? 'vendido');
    setEditPrice(units[id]?.price ?? 0);
  };

  const exportCsv = () => {
    const lines = ['unidade;tipologia;situacao;preco', ...UNITS.map((u) => `${u.id};${KIND_SHORT[u.kind]};${units[u.id]?.status ?? u.status};${units[u.id]?.price ?? ''}`)];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }));
    a.download = `tabela-absoluto-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };

  const knownIds = useMemo(() => new Set(UNITS.map((u) => u.id)), []);
  const csvRows = csv ? parseTableText(csv, knownIds) : [];
  const pending: ImportRow[] = fileRows ?? csvRows;
  // Unidades que não aparecem no arquivo: a construtora costuma tirar da tabela as vendidas.
  const missing = UNITS.filter((u) => !pending.some((r) => r.id === u.id) && units[u.id]?.status !== 'vendido').map((u) => u.id);
  const finalRows: ImportRow[] = missingSold ? [...pending, ...missing.map((id) => ({ id, status: 'vendido' as UnitStatus }))] : pending;
  const diff = finalRows
    .map((r) => {
      const cur = units[r.id];
      const status = r.status ?? cur?.status;
      const price = r.price ?? cur?.price ?? null;
      return { ...r, before: cur, status, priceAfter: price, changed: !cur || cur.status !== status || (r.price != null && cur.price !== r.price) };
    })
    .filter((r) => r.changed);
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setReading(true);
    setMsg('');
    setFileName(f.name);
    setSource(`Tabela ${f.name.replace(/\.[a-z0-9]+$/i, '')}`);
    try {
      const out = await readTableFile(f, knownIds);
      setFileRows(out.rows);
      if (!out.rows.length) setMsg('Não achei unidades no arquivo. Confira se é a tabela do Absoluto ou envie em Excel/CSV.');
    } catch (e) {
      setFileRows(null);
      setMsg(`Não consegui ler o arquivo: ${(e as Error).message}`);
    } finally {
      setReading(false);
    }
  };
  // Pega a tabela mais recente na pasta do Drive da construtora ("MM.AAAA TABELA DE VENDAS ….pdf").
  const fromDrive = async () => {
    setReading(true);
    setMsg('Procurando a tabela no Drive…');
    try {
      const res = await fetch('/api/drive-folders');
      const body = (await res.json()) as { items?: { id: string; name: string; folder: boolean }[] };
      const order = (n: string) => {
        const m = n.match(/(\d{1,2})[._-](\d{4})/);
        return m ? Number(m[2]) * 100 + Number(m[1]) : 0;
      };
      const pick = (body.items || []).filter((i) => !i.folder && /tabela/i.test(i.name) && /\.(pdf|xlsx?|csv)$/i.test(i.name)).sort((a, b) => order(b.name) - order(a.name))[0];
      if (!pick) throw new Error('nenhum arquivo com “tabela” no nome na pasta do Drive');
      const file = await fetch(`/api/drive-file?id=${pick.id}`);
      if (!file.ok) throw new Error('o Drive não liberou o arquivo');
      await onFile(new File([await file.blob()], pick.name));
      setMsg(`Lida do Drive: ${pick.name}`);
    } catch (e) {
      setMsg(`Não consegui buscar no Drive: ${(e as Error).message}`);
      setReading(false);
    }
  };
  const clearImport = () => {
    setCsv('');
    setFileRows(null);
    setFileName('');
    setMissingSold(false);
  };

  return (
    <div>
      <p className="ov-kicker">Tabela de vendas</p>
      <h1 className="ov-serif mt-2 text-3xl sm:text-4xl">Absoluto Residence</h1>
      <p className="mt-2 hidden sm:block max-w-3xl text-[color:var(--ov-muted)]">
        Preço e situação de cada unidade, ao vivo no site e na área do corretor. A situação muda sozinha pelo CRM: reserva assinada vira <b>reservado</b>, venda fechada vira <b>vendido</b>,
        proposta perdida volta a <b>disponível</b>. A valorização pode ser manual (%), pelo CUB/SC ou automática todo mês.
      </p>

      <div className={`mt-5 flex flex-wrap items-center gap-3 rounded-2xl border px-4 py-3 text-sm ${state === 'online' ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-[color:var(--ov-line)]'}`}>
        <b>{state === 'online' ? '● Tabela ao vivo' : state === 'loading' ? '○ Carregando…' : state === 'auth' ? '🔒 Senha do CRM' : '○ Sem banco'}</b>
        <span className="text-[color:var(--ov-muted)]">
          {meta.updatedAt ? `atualizada em ${new Date(meta.updatedAt).toLocaleString('pt-BR')}` : meta.source || ''}
          {meta.cub ? ` · CUB/SC R$ ${meta.cub.toLocaleString('pt-BR')}/m²` : ''}
        </span>
        {state === 'auth' ? (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              setAdminKey(keyInput);
              void load();
            }}
          >
            <input className={`${fieldClass} !py-2`} type="password" placeholder="Senha do CRM" value={keyInput} onChange={(e) => setKeyInput(e.target.value)} />
            <button className={primaryBtn} type="submit">
              Entrar
            </button>
          </form>
        ) : null}
        <button type="button" className="ml-auto text-xs font-semibold text-[color:var(--ov-gold-2)]" onClick={exportCsv}>
          Exportar CSV
        </button>
      </div>
      {msg ? <p className="mt-2 text-sm text-[color:var(--ov-muted)]">{msg}</p> : null}

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] [&>*]:min-w-0 gap-3 sm:grid-cols-3">
        {(['disponivel', 'reservado', 'vendido'] as UnitStatus[]).map((s) => (
          <div key={s} className="ov-card p-5">
            <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-[color:var(--ov-muted)]">
              <i className="h-2 w-2 rounded-full" style={{ background: TONE[s] }} />
              {LABEL[s]}
            </p>
            <p className="ov-serif mt-2 text-3xl">{stats[s][0]}</p>
            <p className="text-xs text-[color:var(--ov-muted)]">{s === 'vendido' ? 'unidades' : formatBRL(stats[s][1])}</p>
          </div>
        ))}
      </div>

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] [&>*]:min-w-0 gap-6 xl:grid-cols-[1.2fr_0.8fr]">
        <section className="ov-card overflow-x-auto p-4">
          <table className="w-full min-w-[620px] text-xs">
            <tbody>
              {[...FLOORS].reverse().map((floor) => (
                <tr key={floor}>
                  <th className="w-12 pr-2 text-right font-semibold text-[color:var(--ov-muted)]">{floor}º</th>
                  {[1, 2, 3, 4, 5, 6].map((pos) => {
                    const id = `${floor}${String(pos).padStart(2, '0')}`;
                    const r = units[id];
                    const st = r?.status ?? 'vendido';
                    return (
                      <td key={id} className="p-1">
                        <button
                          type="button"
                          onClick={() => openUnit(id)}
                          className={`w-full rounded-lg border p-2 text-left ${sel === id ? 'border-[color:var(--ov-gold)]' : 'border-transparent'}`}
                          style={{ background: `${TONE[st]}22` }}
                        >
                          <b className="block">{id}</b>
                          <span style={{ color: TONE[st] }}>{st === 'vendido' ? 'Vendido' : r?.price ? formatBRL(r.price) : '—'}</span>
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <div className="space-y-4">
          {sel ? (
            <section className="ov-card space-y-3 p-5">
              <p className="ov-serif text-xl">Unidade {sel}</p>
              <div className="flex gap-2">
                {(['disponivel', 'reservado', 'vendido'] as UnitStatus[]).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setEditStatus(s)}
                    className="flex-1 rounded-full border px-3 py-2 text-xs font-semibold"
                    style={editStatus === s ? { background: TONE[s], color: '#14110c', borderColor: TONE[s] } : undefined}
                  >
                    {LABEL[s]}
                  </button>
                ))}
              </div>
              <MoneyField label="Preço de tabela" value={editPrice} onChange={setEditPrice} />
              <button type="button" className={primaryBtn} onClick={() => post({ action: 'set', changes: { [sel]: { status: editStatus, price: editPrice || null } } }, 'Unidade atualizada.')}>
                Salvar unidade
              </button>
            </section>
          ) : null}

          <section className="ov-card space-y-3 p-5">
            <p className="ov-serif text-xl">Reajuste em %</p>
            <div className="grid grid-cols-[1fr_1fr] gap-2">
              <input className={fieldClass} placeholder="Ex.: 1,5 ou -2" value={pct} onChange={(e) => setPct(e.target.value)} />
              <select className={fieldClass} value={kind} onChange={(e) => setKind(e.target.value)}>
                <option value="">Todas as tipologias</option>
                <option value="studio">Studios</option>
                <option value="apto">Aptos 2 dorm.</option>
                <option value="loft">Lofts</option>
              </select>
            </div>
            <button type="button" className={secondaryBtn} disabled={!pct} onClick={() => post({ action: 'reajuste', pct: Number(pct.replace(',', '.')), kind: kind || undefined }, 'Reajuste aplicado.').then((ok) => ok && setPct(''))}>
              Aplicar às unidades não vendidas
            </button>
          </section>

          <section className="ov-card space-y-3 p-5">
            <p className="ov-serif text-xl">Correção pelo CUB/SC</p>
            <p className="text-xs text-[color:var(--ov-muted)]">
              Informe o CUB/SC do mês (Sinduscon/SC). O sistema calcula a variação sobre o CUB anterior e corrige todas as unidades não vendidas. O valor também entra no contrato (conversão R$ → CUB).
            </p>
            <label className="block">
              <span className={labelClass}>CUB/SC atual (R$/m²){meta.cub ? ` · anterior ${meta.cub.toLocaleString('pt-BR')}` : ''}</span>
              <MoneyInput value={cub} onChange={setCub} placeholder="R$ 3.012,45" label="CUB/SC atual" />
            </label>
            <button type="button" className={secondaryBtn} disabled={!cub} onClick={() => post({ action: 'cub', cub }, 'CUB atualizado.').then((ok) => ok && setCub(0))}>
              {meta.cub ? 'Aplicar correção pelo CUB' : 'Definir CUB de referência'}
            </button>
          </section>

          <section className="ov-card space-y-3 p-5">
            <p className="ov-serif text-xl">Valorização automática</p>
            <p className="text-xs text-[color:var(--ov-muted)]">Todo dia 1º, às 6h, aplica o % abaixo nas unidades não vendidas e registra no histórico.</p>
            <div className="flex items-center gap-3">
              <input className={`${fieldClass} !w-32`} placeholder="% ao mês" value={autoPct} onChange={(e) => setAutoPct(e.target.value)} />
              <button type="button" className={secondaryBtn} onClick={() => crmApi.tablePost({ action: 'config', autoEnabled: true, autoPct: Number(autoPct.replace(',', '.')) || 0 }).then(load)}>
                Ligar
              </button>
              <button type="button" className="text-xs text-[color:var(--ov-muted)]" onClick={() => crmApi.tablePost({ action: 'config', autoEnabled: false, autoPct: 0 }).then(load)}>
                Desligar
              </button>
            </div>
            <p className="text-xs">{meta.autoEnabled ? `Ligada: +${String(meta.autoPct).replace('.', ',')}% ao mês.` : 'Desligada.'}</p>
          </section>

          <section className="ov-card space-y-3 p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="ov-serif text-xl">Tabela do Drive</p>
              <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${drive?.paused ? 'bg-white/10' : drive?.error ? 'bg-[color:var(--ov-danger)]/30' : 'bg-[color:var(--ov-ok)]/30'}`}>
                {drive?.paused ? 'Pausada' : drive?.error ? 'Atenção' : 'Automática'}
              </span>
            </div>
            <p className="text-xs text-[color:var(--ov-muted)]">
              A administração salva a tabela na pasta do Drive (ex.: “01.2027 TABELA DE VENDAS - ABSOLUTO.pdf”) e o sistema atualiza sozinho o CRM, a área do corretor
              e o site: confere a cada 15 minutos e todo dia às 6h. Unidade que sai da tabela vira vendida. Reserva ou venda feita aqui no CRM não é desfeita pelo
              arquivo.
            </p>
            <dl className="space-y-1 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-[color:var(--ov-muted)]">Arquivo em uso</dt>
                <dd className="text-right">{drive?.file || meta.source || '—'}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[color:var(--ov-muted)]">Última conferência</dt>
                <dd>{drive?.checkedAt ? new Date(drive.checkedAt).toLocaleString('pt-BR') : '—'}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[color:var(--ov-muted)]">Última atualização pelo Drive</dt>
                <dd>{drive?.syncedAt ? new Date(drive.syncedAt).toLocaleString('pt-BR') : '—'}</dd>
              </div>
            </dl>
            {drive?.error ? <p className="text-xs text-[color:var(--ov-gold-2)]">{drive.error}</p> : null}
            {drive?.warnings?.length ? (
              <ul className="list-disc space-y-1 pl-4 text-xs text-[color:var(--ov-gold-2)]">
                {drive.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <button type="button" className={primaryBtn} onClick={() => void post({ action: 'drive-sync' }, 'Tabela do Drive conferida.')}>
                Ler o Drive agora
              </button>
              <button type="button" className={secondaryBtn} onClick={() => void post({ action: 'drive-pause', paused: !drive?.paused }, drive?.paused ? 'Leitura automática retomada.' : 'Leitura automática pausada.')}>
                {drive?.paused ? 'Retomar automático' : 'Pausar automático'}
              </button>
            </div>
          </section>

          <section className="ov-card space-y-3 p-5">
            <p className="ov-serif text-xl">Subir tabela nova (manual)</p>
            <p className="text-xs text-[color:var(--ov-muted)]">
              Envie a tabela da construtora em <b>PDF, Excel ou CSV</b>. O sistema lê unidade, situação e preço de cada linha, mostra o que vai mudar e só grava quando você
              confirmar. A tabela nova substitui a anterior no site, na área do corretor e no CRM.
            </p>
            <label className={`${primaryBtn} inline-flex cursor-pointer items-center gap-2`}>
              {reading ? 'Lendo…' : 'Escolher arquivo'}
              <input type="file" accept=".pdf,.xlsx,.xls,.ods,.csv,.txt,.tsv" className="hidden" onChange={(e) => void onFile(e.target.files?.[0])} />
            </label>
            <button type="button" className={`${secondaryBtn} ml-2`} disabled={reading} onClick={() => void fromDrive()}>
              Buscar a mais recente no Drive
            </button>
            {fileName ? <p className="text-xs">Arquivo: {fileName}</p> : null}
            {!fileRows ? (
              <details className="text-xs">
                <summary className="cursor-pointer text-[color:var(--ov-muted)]">ou colar as linhas</summary>
                <textarea className={`${fieldClass} mt-2 min-h-24 font-mono text-xs`} value={csv} onChange={(e) => setCsv(e.target.value)} placeholder={'601;disponivel;674000\n602;vendido;\n603;reservado;480000'} />
              </details>
            ) : null}
            {pending.length ? (
              <div className="space-y-3 rounded-xl border border-[color:var(--ov-line)] p-3">
                <p className="text-sm">
                  <b>{pending.length}</b> unidade(s) lidas · <b>{diff.length}</b> mudança(s)
                </p>
                {missing.length ? (
                  <label className="flex items-start gap-2 text-xs">
                    <input type="checkbox" checked={missingSold} onChange={(e) => setMissingSold(e.target.checked)} />
                    <span>
                      {missing.length} unidade(s) não aparecem no arquivo ({missing.slice(0, 10).join(', ')}
                      {missing.length > 10 ? '…' : ''}). Marcar como <b>vendidas</b>.
                    </span>
                  </label>
                ) : null}
                <ul className="max-h-56 space-y-1 overflow-y-auto text-xs">
                  {diff.length === 0 ? <li className="text-[color:var(--ov-muted)]">Nada muda em relação à tabela atual.</li> : null}
                  {diff.map((r) => (
                    <li key={r.id} className="flex justify-between gap-2 border-b border-[color:var(--ov-line)] pb-1">
                      <b>{r.id}</b>
                      <span className="text-right text-[color:var(--ov-muted)]">
                        {r.before ? `${LABEL[r.before.status]} ${r.before.price ? formatBRL(r.before.price) : '—'}` : 'nova'} →{' '}
                        <span className="text-[color:var(--ov-cream)]">
                          {r.status ? LABEL[r.status] : '?'} {r.priceAfter ? formatBRL(r.priceAfter) : '—'}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
                <input className={`${fieldClass} !py-2 text-xs`} value={source} onChange={(e) => setSource(e.target.value)} placeholder="Nome da tabela (ex.: Tabela dezembro/2026)" />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={primaryBtn}
                    disabled={!diff.length}
                    onClick={() => post({ action: 'import', rows: finalRows, source: source.trim() || undefined }, 'Tabela nova importada.').then((ok) => ok && clearImport())}
                  >
                    Confirmar e substituir
                  </button>
                  <button type="button" className={secondaryBtn} onClick={clearImport}>
                    Cancelar
                  </button>
                </div>
              </div>
            ) : null}
          </section>
        </div>
      </div>

      <PromoPanel post={post} />

      <section className="ov-card mt-6 p-5">
        <p className="ov-serif text-xl">Histórico</p>
        <ol className="mt-3 max-h-80 space-y-2 overflow-y-auto text-sm">
          {log.length === 0 ? <li className="text-[color:var(--ov-muted)]">Nenhuma alteração registrada.</li> : null}
          {log.map((l) => (
            <li key={`${l.at}${l.text}`} className="border-b border-[color:var(--ov-line)] pb-2">
              <span className="text-xs text-[color:var(--ov-muted)]">
                {new Date(l.at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })} · {l.by}
              </span>
              <p>{l.text}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

/** Promoções: marque as unidades no espelho, informe quanto sai do preço e até quando. Expira sozinha. */
function PromoPanel({ post }: { post: (body: Record<string, unknown>, done: string) => Promise<boolean> }) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [amount, setAmount] = useState(0);
  const [until, setUntil] = useState(() => new Date(Date.now() + 15 * 86_400_000).toISOString().slice(0, 10));
  const today = new Date().toISOString().slice(0, 10);
  const active = UNITS.filter((u) => u.status !== 'vendido' && promoActive(u.promo));
  const toggle = (u: Unit) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (u.status === 'vendido') return next;
      if (next.has(u.id)) next.delete(u.id);
      else next.add(u.id);
      return next;
    });
  const ids = [...picked];
  return (
    <section className="ov-card mt-6 space-y-4 p-5">
      <div>
        <p className="ov-serif text-xl">Promoções</p>
        <p className="text-sm text-[color:var(--ov-muted)]">Toque nas unidades para marcar. Só corretores e gestão veem o preço promocional; ao fim da data, volta sozinho ao preço de tabela.</p>
      </div>
      <BuildingMirror picked={picked} onPick={toggle} />
      <div className="grid grid-cols-[minmax(0,1fr)] [&>*]:min-w-0 gap-3 sm:grid-cols-[1fr_180px_auto] sm:items-end">
        <MoneyField label="Desconto em reais (sai do preço)" value={amount} onChange={setAmount} />
        <label className="block">
          <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[color:var(--ov-muted)]">Válida até</span>
          <input type="date" className={fieldClass} min={today} value={until} onChange={(e) => setUntil(e.target.value)} />
        </label>
        <button
          type="button"
          className={primaryBtn}
          disabled={!ids.length || !(amount > 0) || !until}
          onClick={async () => {
            if (await post({ action: 'promo', ids, amount, until }, 'Promoção aplicada')) setPicked(new Set());
          }}
        >
          Aplicar em {ids.length || 0} unidade(s)
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="text-[color:var(--ov-muted)]">{ids.length ? `Marcadas: ${ids.join(', ')}` : 'Nenhuma unidade marcada.'}</span>
        {ids.length ? (
          <>
            <button type="button" className="font-semibold text-[color:var(--ov-gold-2)]" onClick={() => setPicked(new Set())}>
              Desmarcar
            </button>
            <button
              type="button"
              className="font-semibold text-[color:var(--ov-danger)]"
              onClick={async () => {
                if (await post({ action: 'promo-clear', ids }, 'Promoção encerrada')) setPicked(new Set());
              }}
            >
              Encerrar promoção das marcadas
            </button>
          </>
        ) : null}
      </div>
      {active.length ? (
        <ul className="divide-y divide-[color:var(--ov-line)] rounded-2xl border border-[color:var(--ov-line)] text-sm">
          {active.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
              <span>
                <b>{u.id}</b> · {KIND_SHORT[u.kind]} · <s className="text-[color:var(--ov-muted)]">{formatBRL(u.price ?? 0)}</s> → <b className="text-[color:var(--ov-gold-2)]">{formatBRL(salePrice(u) ?? 0)}</b>
              </span>
              <span className="text-xs text-[color:var(--ov-muted)]">
                −{formatBRL(u.promo!.amount)} · até {u.promo!.until.split('-').reverse().join('/')} ({promoDaysLeft(u.promo!)} dia(s))
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
