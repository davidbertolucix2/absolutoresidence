// Integração com D4Sign e DocuSign (assinatura eletrônica). Sem dependências: só fetch e crypto.
//
// D4Sign  (https://docapi.d4sign.com.br):  D4SIGN_TOKEN_API, D4SIGN_CRYPT_KEY, D4SIGN_SAFE_UUID
//                                          D4SIGN_ENV=sandbox para testar (padrão: produção)
// DocuSign (eSignature REST v2.1, JWT):    DOCUSIGN_INTEGRATION_KEY, DOCUSIGN_USER_ID, DOCUSIGN_ACCOUNT_ID,
//                                          DOCUSIGN_PRIVATE_KEY (RSA, PEM; \n escapado é aceito)
//                                          DOCUSIGN_ENV=demo para testar (padrão: produção)
import { createSign } from 'node:crypto';

const env = (name) => (process.env[name] || '').trim();

export const providers = () => ({
  d4sign: Boolean(env('D4SIGN_TOKEN_API') && env('D4SIGN_CRYPT_KEY') && env('D4SIGN_SAFE_UUID')),
  docusign: Boolean(env('DOCUSIGN_INTEGRATION_KEY') && env('DOCUSIGN_USER_ID') && env('DOCUSIGN_ACCOUNT_ID') && env('DOCUSIGN_PRIVATE_KEY')),
});

async function json(response, label) {
  const text = await response.text();
  let body;
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    body = { raw: text };
  }
  if (!response.ok) throw new Error(`${label}: ${response.status} ${(body && (body.message || body.mensagem_pt || body.error_description || body.error || body.raw)) || ''}`.trim());
  return body;
}

// ------------------------------------------------------------------ D4Sign
const d4Base = () => (env('D4SIGN_ENV') === 'sandbox' ? 'https://sandbox.d4sign.com.br/api/v1' : 'https://secure.d4sign.com.br/api/v1');
const d4Url = (path) => `${d4Base()}${path}${path.includes('?') ? '&' : '?'}tokenAPI=${encodeURIComponent(env('D4SIGN_TOKEN_API'))}&cryptKey=${encodeURIComponent(env('D4SIGN_CRYPT_KEY'))}`;
const d4 = (path, body, method = 'POST') =>
  fetch(d4Url(path), { method, headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: body ? JSON.stringify(body) : undefined }).then((r) => json(r, `D4Sign ${path.split('?')[0]}`));

export const d4sign = {
  async send({ pdf, name, signers, message, webhookUrl }) {
    const up = await d4(`/documents/${env('D4SIGN_SAFE_UUID')}/uploadbinary`, { base64_binary_file: pdf.toString('base64'), mime_type: 'application/pdf', name });
    const uuid = up.uuid;
    if (!uuid) throw new Error('D4Sign não devolveu o UUID do documento.');
    if (webhookUrl) await d4(`/documents/${uuid}/webhooks`, { url: webhookUrl });
    await d4(`/documents/${uuid}/createlist`, {
      signers: signers.map((s) => ({
        email: s.email,
        act: s.role === 'testemunha' ? '5' : s.role === 'parte' ? '4' : '1',
        foreign: '0',
        certificadoicpbr: '0',
        assinatura_presencial: '0',
        ...(s.whatsapp ? { whatsapp_number: s.whatsapp } : {}),
      })),
    });
    await d4(`/documents/${uuid}/sendtosigner`, { message: message || 'Contrato para assinatura eletrônica — YES Construtora.', skip_email: '0', workflow: '0' });
    return { docId: uuid };
  },
  async status(uuid) {
    const body = await d4(`/documents/${uuid}`, null, 'GET');
    const doc = Array.isArray(body) ? body[0] : body;
    const id = String(doc?.statusId || '');
    // 1 processando, 2 aguardando signatários, 3 aguardando assinaturas, 4 finalizado, 5 arquivado, 6 cancelado
    const map = { '4': 'assinado', '5': 'assinado', '6': 'cancelado' };
    return { status: map[id] || 'enviado', raw: doc?.statusName || id };
  },
  async download(uuid) {
    const body = await d4(`/documents/${uuid}/download`, { type: 'pdf', language: 'pt' });
    return { url: body.url, name: body.name };
  },
};

// ------------------------------------------------------------------ DocuSign
const dsAuthHost = () => (env('DOCUSIGN_ENV') === 'demo' ? 'account-d.docusign.com' : 'account.docusign.com');
const b64url = (input) => Buffer.from(input).toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
let dsCache = { token: null, exp: 0, baseUri: null };

async function dsToken() {
  if (dsCache.token && Date.now() < dsCache.exp - 60_000) return dsCache;
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = b64url(JSON.stringify({ iss: env('DOCUSIGN_INTEGRATION_KEY'), sub: env('DOCUSIGN_USER_ID'), aud: dsAuthHost(), iat: now, exp: now + 3600, scope: 'signature impersonation' }));
  const signer = createSign('RSA-SHA256');
  signer.update(`${header}.${payload}`);
  const key = env('DOCUSIGN_PRIVATE_KEY').replace(/\\n/g, '\n');
  const assertion = `${header}.${payload}.${signer.sign(key).toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')}`;
  const tok = await fetch(`https://${dsAuthHost()}/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
  }).then((r) => json(r, 'DocuSign token (consentimento do app feito?)'));
  const info = await fetch(`https://${dsAuthHost()}/oauth/userinfo`, { headers: { Authorization: `Bearer ${tok.access_token}` } }).then((r) => json(r, 'DocuSign userinfo'));
  const account = (info.accounts || []).find((a) => a.account_id === env('DOCUSIGN_ACCOUNT_ID')) || (info.accounts || []).find((a) => a.is_default);
  if (!account) throw new Error('DocuSign: conta não encontrada para este usuário.');
  dsCache = { token: tok.access_token, exp: Date.now() + (tok.expires_in || 3600) * 1000, baseUri: `${account.base_uri}/restapi/v2.1/accounts/${account.account_id}` };
  return dsCache;
}

async function ds(path, { method = 'GET', body, raw = false } = {}) {
  const { token, baseUri } = await dsToken();
  const response = await fetch(`${baseUri}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Accept: raw ? 'application/pdf' : 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (raw) {
    if (!response.ok) throw new Error(`DocuSign ${path}: ${response.status}`);
    return Buffer.from(await response.arrayBuffer());
  }
  return json(response, `DocuSign ${path}`);
}

export const docusign = {
  async send({ pdf, name, signers, message, webhookUrl }) {
    const envelope = await ds('/envelopes', {
      method: 'POST',
      body: {
        emailSubject: name.slice(0, 100),
        emailBlurb: message || 'Contrato para assinatura eletrônica — YES Construtora.',
        documents: [{ documentBase64: pdf.toString('base64'), name, fileExtension: 'pdf', documentId: '1' }],
        recipients: {
          signers: signers.map((s, i) => ({
            email: s.email,
            name: s.name,
            recipientId: String(i + 1),
            routingOrder: '1',
            tabs: { signHereTabs: [{ anchorString: `[[ass${i + 1}]]`, anchorUnits: 'pixels', anchorXOffset: '0', anchorYOffset: '-4', anchorIgnoreIfNotPresent: 'false' }] },
          })),
        },
        status: 'sent',
        ...(webhookUrl
          ? {
              eventNotification: {
                url: webhookUrl,
                requireAcknowledgment: 'true',
                loggingEnabled: 'true',
                eventData: { version: 'restv2.1', format: 'json' },
                envelopeEvents: [{ envelopeEventStatusCode: 'completed' }, { envelopeEventStatusCode: 'declined' }, { envelopeEventStatusCode: 'voided' }],
              },
            }
          : {}),
      },
    });
    return { docId: envelope.envelopeId };
  },
  async status(id) {
    const env_ = await ds(`/envelopes/${id}`);
    const map = { completed: 'assinado', declined: 'recusado', voided: 'cancelado' };
    return { status: map[env_.status] || 'enviado', raw: env_.status };
  },
  async download(id) {
    return { pdf: await ds(`/envelopes/${id}/documents/combined`, { raw: true }), name: `contrato-${id}.pdf` };
  },
};

export const PROVIDERS = { d4sign, docusign };
