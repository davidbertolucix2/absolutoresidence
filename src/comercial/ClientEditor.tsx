// Dados do comprador na proposta: o corretor pré-cadastra e a equipe YES completa ou corrige aqui
// antes de gerar o contrato. O contrato e o envio para assinatura usam estes dados.
import { useState } from 'react';
import { fieldClass, labelClass, primaryBtn, secondaryBtn } from './chrome';
import { crmApi, type CrmEntry } from './crmApi';
import type { Client, MaritalStatus } from './types';

const FIELDS: { key: keyof Client; label: string; wide?: boolean }[] = [
  { key: 'name', label: 'Nome completo', wide: true },
  { key: 'cpf', label: 'CPF' },
  { key: 'rg', label: 'RG' },
  { key: 'birthDate', label: 'Nascimento' },
  { key: 'nationality', label: 'Nacionalidade' },
  { key: 'profession', label: 'Profissão' },
  { key: 'spouseName', label: 'Cônjuge (se casado)' },
  { key: 'address', label: 'Endereço completo', wide: true },
  { key: 'city', label: 'Cidade' },
  { key: 'state', label: 'UF' },
  { key: 'whatsapp', label: 'WhatsApp' },
  { key: 'email', label: 'E-mail' },
];
const MARITAL: [MaritalStatus, string][] = [
  ['solteiro', 'Solteiro(a)'],
  ['casado', 'Casado(a)'],
  ['uniao_estavel', 'União estável'],
  ['divorciado', 'Divorciado(a)'],
  ['viuvo', 'Viúvo(a)'],
];
const REQUIRED: (keyof Client)[] = ['name', 'cpf', 'rg', 'nationality', 'profession', 'address', 'email'];

export function missingClientFields(client: Client | undefined) {
  if (!client) return ['dados do cliente'];
  const out = REQUIRED.filter((k) => !String(client[k] ?? '').trim()).map((k) => FIELDS.find((f) => f.key === k)?.label ?? k);
  if ((client.maritalStatus === 'casado' || client.maritalStatus === 'uniao_estavel') && !client.spouseName.trim()) out.push('Cônjuge');
  return out;
}

export function ClientEditor({ recordId, client, by, onEntry }: { recordId: string; client: Client; by: string; onEntry: (entry: CrmEntry) => void }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Client>(client);
  const [msg, setMsg] = useState('');
  const missing = missingClientFields(client);

  const save = async () => {
    setMsg('Salvando…');
    const res = await crmApi.patchClient(recordId, form, { at: new Date().toISOString(), by, text: 'Dados do cliente atualizados pela gestão' });
    if (!res.ok) {
      setMsg(res.code === 501 ? 'Sem banco online: não foi possível salvar.' : res.error);
      return;
    }
    onEntry(res.data.entry);
    setMsg('Salvo. O contrato abaixo já usa os dados novos.');
    setOpen(false);
  };

  return (
    <section className="ov-card p-5 print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="ov-serif text-xl">Dados do comprador</p>
          <p className={`text-xs ${missing.length ? 'text-[color:var(--ov-gold-2)]' : 'text-[color:var(--ov-muted)]'}`}>
            {missing.length ? `Faltam para o contrato: ${missing.join(', ')}.` : 'Completo para gerar o contrato.'}
          </p>
        </div>
        <button
          type="button"
          className={secondaryBtn}
          onClick={() => {
            setForm(client);
            setOpen((o) => !o);
          }}
        >
          {open ? 'Fechar' : 'Editar dados'}
        </button>
      </div>
      {open ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {FIELDS.map((f) => (
            <label key={f.key} className={f.wide ? 'sm:col-span-2' : ''}>
              <span className={labelClass}>{f.label}</span>
              <input className={fieldClass} value={String(form[f.key] ?? '')} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
            </label>
          ))}
          <label>
            <span className={labelClass}>Estado civil</span>
            <select className={fieldClass} value={form.maritalStatus} onChange={(e) => setForm({ ...form, maritalStatus: e.target.value as MaritalStatus })}>
              {MARITAL.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-end">
            <button type="button" className={`${primaryBtn} w-full`} onClick={() => void save()}>
              Salvar dados
            </button>
          </div>
        </div>
      ) : null}
      {msg ? <p className="mt-2 text-xs text-[color:var(--ov-muted)]">{msg}</p> : null}
    </section>
  );
}
