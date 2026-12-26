import { MoneyInput } from '../../MoneyField';
import { FormEvent, useEffect, useState } from 'react';
import { fieldClass, labelClass, primaryBtn, secondaryBtn } from '../../chrome';
import { useStore } from '../../store';
import type { CompanyInfo } from '../../types';

export function AdminEmpresa() {
  const { data, saveCompany, exportWorkspace, importWorkspace } = useStore();
  const [form, setForm] = useState<CompanyInfo>(data.company);
  const [saved, setSaved] = useState(false);
  const [importError, setImportError] = useState('');

  useEffect(() => {
    document.title = 'Empresa — gestão YES Construtora';
  }, []);

  useEffect(() => {
    setForm(data.company);
  }, [data.company]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    saveCompany(form);
    setSaved(true);
  };

  const download = () => {
    const blob = new Blob([exportWorkspace()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `absoluto-comercial-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <p className="ov-kicker">Contrato</p>
      <h1 className="ov-serif mt-2 text-3xl sm:text-4xl">Empresa</h1>
      <p className="mt-3 hidden text-[color:var(--ov-muted)] sm:block">Dados oficiais da YES Construtora (cartão CNPJ, modelo de contrato e conta Bradesco). Eles entram no contrato e no Pix de R$ 1.000 de cada reserva. Uma alteração aqui vale para este navegador; para mudar para todos, peça a atualização do cadastro padrão.</p>

      <form className="ov-card mt-6 max-w-xl space-y-4 p-4 sm:mt-8 sm:p-6" onSubmit={submit}>
        <label>
          <span className={labelClass}>Razão social da construtora</span>
          <input className={fieldClass} value={form.legalName} onChange={(e) => setForm((c) => ({ ...c, legalName: e.target.value }))} />
        </label>
        <label>
          <span className={labelClass}>CNPJ</span>
          <input className={fieldClass} value={form.cnpj} onChange={(e) => setForm((c) => ({ ...c, cnpj: e.target.value }))} />
        </label>
        <label>
          <span className={labelClass}>Endereço</span>
          <input className={fieldClass} value={form.address} onChange={(e) => setForm((c) => ({ ...c, address: e.target.value }))} />
        </label>
        <label>
          <span className={labelClass}>E-mail</span>
          <input className={fieldClass} value={form.email} onChange={(e) => setForm((c) => ({ ...c, email: e.target.value }))} />
        </label>
        <label>
          <span className={labelClass}>Representante legal (qualificação no contrato)</span>
          <textarea className={`${fieldClass} min-h-24`} value={form.representative} onChange={(e) => setForm((c) => ({ ...c, representative: e.target.value }))} />
        </label>
        <label>
          <span className={labelClass}>Dados bancários citados no contrato</span>
          <textarea className={`${fieldClass} min-h-20`} value={form.bank} onChange={(e) => setForm((c) => ({ ...c, bank: e.target.value }))} />
        </label>
        <label>
          <span className={labelClass}>WhatsApp comercial</span>
          <input className={fieldClass} value={form.commercialPhone} onChange={(e) => setForm((c) => ({ ...c, commercialPhone: e.target.value }))} />
        </label>
        <div className="border-t border-[color:var(--ov-line)] pt-4">
          <p className="ov-serif text-xl">Pix do sinal de reserva</p>
          <p className="mt-1 text-xs text-[color:var(--ov-muted)]">QR Code com valor fixo que o corretor compartilha após a assinatura da reserva.</p>
        </div>
        <label>
          <span className={labelClass}>Chave Pix (CPF, CNPJ, e-mail, celular ou aleatória)</span>
          <input className={fieldClass} value={form.pixKey} onChange={(e) => setForm((c) => ({ ...c, pixKey: e.target.value }))} placeholder="+5551997798693" />
        </label>
        <div className="grid grid-cols-[minmax(0,1fr)] [&>*]:min-w-0 gap-3 sm:grid-cols-[1fr_1fr_140px]">
          <label>
            <span className={labelClass}>Nome do recebedor</span>
            <input className={fieldClass} value={form.pixName} onChange={(e) => setForm((c) => ({ ...c, pixName: e.target.value }))} />
          </label>
          <label>
            <span className={labelClass}>Cidade</span>
            <input className={fieldClass} value={form.pixCity} onChange={(e) => setForm((c) => ({ ...c, pixCity: e.target.value }))} />
          </label>
          <label>
            <span className={labelClass}>Valor (R$)</span>
            <MoneyInput value={form.reservationAmount} onChange={(v) => setForm((c) => ({ ...c, reservationAmount: v || 1000 }))} label="Valor do sinal" />
          </label>
        </div>
        <button type="submit" className={primaryBtn}>
          Salvar empresa
        </button>
        {saved ? <p className="text-sm text-[color:var(--ov-muted)]">Contratos novos usam estes dados.</p> : null}
      </form>

      <div className="ov-card mt-8 max-w-xl space-y-4 p-6">
        <h2 className="ov-serif text-2xl">Backup local</h2>
        <p className="text-sm text-[color:var(--ov-muted)]">Exporta carteira, contratos, cadastros e empresa. Sem isso, limpar o navegador apaga a operação.</p>
        <div className="flex flex-wrap gap-3">
          <button type="button" className={primaryBtn} onClick={download}>
            Baixar JSON
          </button>
          <label className={secondaryBtn}>
            Importar JSON
            <input
              type="file"
              accept="application/json"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                try {
                  importWorkspace(await file.text());
                  setImportError('');
                } catch {
                  setImportError('JSON inválido.');
                }
              }}
            />
          </label>
        </div>
        {importError ? <p className="text-sm text-[color:var(--ov-danger)]">{importError}</p> : null}
      </div>
    </div>
  );
}
