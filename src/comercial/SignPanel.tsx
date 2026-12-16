import { useEffect, useState } from 'react';
import { fieldClass, primaryBtn, secondaryBtn } from './chrome';
import { crmApi } from './crmApi';
import { formatDate } from './format';
import type { ContractDoc } from './contracts';
import type { CrmEntry } from './crmApi';

type Signer = { name: string; email: string; role: string; label: string };
const STATUS: Record<string, string> = { enviado: 'Aguardando assinaturas', assinado: 'Contrato assinado', recusado: 'Recusado por um signatário', cancelado: 'Cancelado' };

/** Envio do contrato para assinatura eletrônica (D4Sign ou DocuSign) e acompanhamento, dentro do CRM. */
export function SignPanel({ doc, onEntry }: { doc: ContractDoc; onEntry: (entry: CrmEntry) => void }) {
  const record = doc.record;
  const sig = record.signature;
  const [providers, setProviders] = useState<{ d4sign: boolean; docusign: boolean } | null>(null);
  const [provider, setProvider] = useState<'d4sign' | 'docusign'>('d4sign');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [signers, setSigners] = useState<Signer[]>(() => [
    { name: doc.client.name, email: doc.client.email, role: 'comprador', label: 'Promitente comprador(a)' },
    ...(doc.client.spouseName ? [{ name: doc.client.spouseName, email: '', role: 'comprador', label: 'Cônjuge do comprador(a)' }] : []),
    { name: doc.company.legalName, email: doc.company.email, role: 'parte', label: `Promitente vendedora · CNPJ ${doc.company.cnpj}` },
    { name: doc.rep.fullName, email: doc.rep.email, role: 'parte', label: `Corretor(a)${doc.rep.creci ? ` · CRECI ${doc.rep.creci}` : ''}` },
    { name: '', email: '', role: 'testemunha', label: 'Testemunha' },
    { name: '', email: '', role: 'testemunha', label: 'Testemunha' },
  ]);

  useEffect(() => {
    crmApi.signProviders().then((res) => {
      if (res.ok) {
        setProviders(res.data.providers);
        if (!res.data.providers.d4sign && res.data.providers.docusign) setProvider('docusign');
      } else setProviders({ d4sign: false, docusign: false });
    });
  }, []);

  const update = (i: number, patch: Partial<Signer>) => setSigners((list) => list.map((s, k) => (k === i ? { ...s, ...patch } : s)));

  const send = async () => {
    setBusy(true);
    setMsg('');
    const blocks = [
      { type: 'title', text: doc.title },
      { type: 'small', text: `Proposta ${record.number} · ${doc.unitLabel} · ${doc.development.name}` },
      ...doc.clauses.flatMap((c) => [
        { type: 'h', text: c.heading },
        { type: 'p', text: c.body },
      ]),
    ];
    const res = await crmApi.signSend({
      provider,
      recordId: record.id,
      title: `Contrato ${record.number} - ${doc.client.name}`,
      footer: `${doc.company.legalName} · Contrato ${record.number}`,
      blocks,
      signers: signers.filter((s) => s.name.trim() && s.email.trim()),
      message: `Olá! Segue o contrato da unidade ${record.unitId} do ${doc.development.name} para assinatura eletrônica.`,
    });
    setBusy(false);
    if (res.ok) {
      onEntry(res.data.entry);
      setMsg('Enviado. Cada signatário recebe o link por e-mail.');
    } else setMsg(res.error);
  };

  const refresh = async () => {
    setBusy(true);
    const res = await crmApi.signStatus(record.id);
    setBusy(false);
    if (res.ok) onEntry(res.data.entry);
    else setMsg(res.error);
  };

  const none = providers && !providers.d4sign && !providers.docusign;

  return (
    <section className="ov-card p-6 print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="ov-kicker">Assinatura eletrônica</p>
          <h3 className="ov-serif mt-1 text-2xl">{sig ? STATUS[sig.status] || sig.status : 'Enviar contrato para assinatura'}</h3>
          {sig ? (
            <p className="mt-1 text-sm text-[color:var(--ov-muted)]">
              {sig.provider === 'docusign' ? 'DocuSign' : 'D4Sign'} · enviado {sig.sentAt ? formatDate(sig.sentAt) : ''}
              {sig.signedAt ? ` · assinado ${formatDate(sig.signedAt)}` : ''} · {sig.signers.map((s) => s.email).join(', ')}
            </p>
          ) : null}
        </div>
        {sig ? (
          <div className="flex flex-wrap gap-2">
            <button type="button" className={secondaryBtn} disabled={busy} onClick={refresh}>
              Atualizar status
            </button>
            {sig.status === 'assinado' ? (
              <a className={primaryBtn} href={crmApi.signDownloadUrl(record.id)} target="_blank" rel="noreferrer">
                Baixar contrato assinado
              </a>
            ) : null}
          </div>
        ) : null}
      </div>

      {!sig || sig.status === 'cancelado' || sig.status === 'recusado' ? (
        <div className="mt-5 space-y-3">
          {none ? (
            <p className="rounded-xl bg-white/5 p-3 text-sm text-[color:var(--ov-muted)]">
              Nenhuma plataforma configurada ainda. Cadastre as chaves da D4Sign (token, cryptKey e cofre) e/ou do DocuSign na Vercel para liberar o envio.
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            {(['d4sign', 'docusign'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setProvider(p)}
                className={`rounded-full border px-4 py-2 text-xs font-semibold ${provider === p ? 'border-[color:var(--ov-gold)] bg-[color:var(--ov-gold)]/15' : 'border-[color:var(--ov-line)]'}`}
              >
                {p === 'd4sign' ? 'D4Sign' : 'DocuSign'} {providers ? (providers[p] ? '✓' : '· não configurado') : ''}
              </button>
            ))}
          </div>
          <div className="space-y-2">
            {signers.map((s, i) => (
              <div key={i} className="grid gap-2 sm:grid-cols-[1fr_1fr_180px_auto]">
                <input className={`${fieldClass} !py-2`} placeholder="Nome" value={s.name} onChange={(e) => update(i, { name: e.target.value })} />
                <input className={`${fieldClass} !py-2`} placeholder="E-mail" type="email" value={s.email} onChange={(e) => update(i, { email: e.target.value })} />
                <input className={`${fieldClass} !py-2`} value={s.label} onChange={(e) => update(i, { label: e.target.value })} />
                <button type="button" className="text-xs text-[color:var(--ov-muted)]" onClick={() => setSigners((list) => list.filter((_, k) => k !== i))}>
                  remover
                </button>
              </div>
            ))}
            <button type="button" className="text-xs font-semibold text-[color:var(--ov-gold-2)]" onClick={() => setSigners((l) => [...l, { name: '', email: '', role: 'parte', label: 'Signatário' }])}>
              + signatário
            </button>
          </div>
          <button type="button" className={primaryBtn} disabled={busy || !providers?.[provider]} onClick={send}>
            {busy ? 'Enviando…' : `Enviar via ${provider === 'd4sign' ? 'D4Sign' : 'DocuSign'}`}
          </button>
        </div>
      ) : null}
      {msg ? <p className="mt-3 text-sm text-[color:var(--ov-muted)]">{msg}</p> : null}
    </section>
  );
}
