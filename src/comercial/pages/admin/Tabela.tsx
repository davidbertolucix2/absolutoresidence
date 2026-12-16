import { useCallback, useEffect, useMemo, useState } from 'react';
import { fieldClass, labelClass, primaryBtn, secondaryBtn } from '../../chrome';
import { crmApi, getAdminKey, setAdminKey } from '../../crmApi';
import { applyLiveTable, FLOORS, formatBRL, KIND_SHORT, UNITS, type UnitStatus } from '../../../data/units';
import { MoneyField, parseMoney } from '../../MoneyField';

type Row = { status: UnitStatus; price: number | null };
type Log = { at: string; by: string; text: string };
const TONE: Record<UnitStatus, string> = { disponivel: '#79d2ad', reservado: '#e9c776', vendido: '#5b5f68' };
const LABEL: Record<UnitStatus, string> = { disponivel: 'Disponível', reservado: 'Reservado', vendido: 'Vendido' };

/** Converte a planilha da construtora (CSV/TSV: unidade; situação; preço) em linhas — leitura mecânica, sem IA. */
export function parseTableCsv(text: string): { id: string; status?: UnitStatus; price?: number }[] {
  const rows: { id: string; status?: UnitStatus; price?: number }[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const cells = line.split(/[;\t]|,(?=\s*[A-Za-zÀ-ú"])/).map((c) => c.replace(/^"|"$/g, '').trim());
    const id = (cells[0] || '').replace(/\D/g, '');
    if (!id || id.length < 3) continue; // cabeçalho ou linha sem unidade
    const st = (cells[1] || '').toLowerCase();
    const status: UnitStatus | undefined = /vend/.test(st) ? 'vendido' : /reserv/.test(st) ? 'reservado' : /disp|livre|venda/.test(st) ? 'disponivel' : undefined;
    const price = cells[2] ? parseMoney(cells[2]) : undefined;
    rows.push({ id, status, price: price && price > 0 ? price : undefined });
  }
  return rows;
}

export function AdminTabela() {
  const [units, setUnits] = useState<Record<string, Row>>({});
  const [meta, setMeta] = useState<{ updatedAt: string | null; cub: number | null; autoEnabled: boolean; autoPct: number; source: string | null }>({ updatedAt: null, cub: null, autoEnabled: false, autoPct: 0, source: null });
  const [log, setLog] = useState<Log[]>([]);
  const [state, setState] = useState<'loading' | 'online' | 'offline' | 'auth'>('loading');
  const [msg, setMsg] = useState('');
  const [sel, setSel] = useState<string | null>(null);
  const [editStatus, setEditStatus] = useState<UnitStatus>('disponivel');
  const [editPrice, setEditPrice] = useState(0);
  const [pct, setPct] = useState('');
  const [kind, setKind] = useState('');
  const [cub, setCub] = useState('');
  const [autoPct, setAutoPct] = useState('');
  const [csv, setCsv] = useState('');
  const [keyInput, setKeyInput] = useState(getAdminKey());

  useEffect(() => {
    document.title = 'Tabela de vendas — YES Construtora';
  }, []);

  const load = useCallback(async () => {
    const res = await crmApi.table('absoluto');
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

  const csvRows = csv ? parseTableCsv(csv) : [];

  return (
    <div>
      <p className="ov-kicker">Tabela de vendas</p>
      <h1 className="ov-serif mt-2 text-4xl">Absoluto Residence</h1>
      <p className="mt-2 max-w-3xl text-[color:var(--ov-muted)]">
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

      <div className="mt-6 grid gap-3 sm:grid-cols-3">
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

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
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
              <input className={fieldClass} inputMode="decimal" value={cub} onChange={(e) => setCub(e.target.value)} placeholder="Ex.: 3.012,45" />
            </label>
            <button type="button" className={secondaryBtn} disabled={!cub} onClick={() => post({ action: 'cub', cub: parseMoney(cub) }, 'CUB atualizado.').then((ok) => ok && setCub(''))}>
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
            <p className="ov-serif text-xl">Importar planilha da construtora</p>
            <p className="text-xs text-[color:var(--ov-muted)]">Cole ou envie um CSV com as colunas: unidade; situação (disponível/reservado/vendido); preço. Linhas sem unidade são ignoradas.</p>
            <input
              type="file"
              accept=".csv,.txt,.tsv"
              className="text-xs"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) setCsv(await f.text());
              }}
            />
            <textarea className={`${fieldClass} min-h-24 font-mono text-xs`} value={csv} onChange={(e) => setCsv(e.target.value)} placeholder={'601;disponivel;674000\n602;vendido;\n603;reservado;480000'} />
            <button type="button" className={secondaryBtn} disabled={!csvRows.length} onClick={() => post({ action: 'import', rows: csvRows }, 'Planilha importada.').then((ok) => ok && setCsv(''))}>
              Importar {csvRows.length ? `${csvRows.length} linha(s)` : ''}
            </button>
          </section>
        </div>
      </div>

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
