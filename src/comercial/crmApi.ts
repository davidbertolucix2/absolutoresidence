// Ponte entre o navegador e o CRM central (api/crm.js). Se a API não estiver configurada,
// tudo continua funcionando no navegador e a tela avisa que a proposta ficou só local.
import type { Activity, Client, ContractRecord, CrmStage, PixStatus, RepProfile } from './types';

export type CrmEntry = { record: ContractRecord; client: Client | null; rep: Pick<RepProfile, 'id' | 'fullName' | 'email' | 'phone' | 'creci'> | null };
export type RemoteStatus = { stage: CrmStage; status: ContractRecord['status']; pix: PixStatus; lostReason: string; commissionStatus: ContractRecord['commissionStatus'] };

const ENDPOINT = '/api/crm';
const KEY_STORAGE = 'yes-crm-admin-key';

export function getAdminKey(): string {
  try {
    return localStorage.getItem(KEY_STORAGE) || '';
  } catch {
    return '';
  }
}
export function setAdminKey(key: string) {
  try {
    localStorage.setItem(KEY_STORAGE, key);
  } catch {
    /* sem storage */
  }
}

async function call<T>(method: string, query = '', body?: unknown, admin = false): Promise<{ ok: true; data: T } | { ok: false; error: string; code: number }> {
  try {
    const response = await fetch(`${ENDPOINT}${query}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(admin ? { 'x-admin-key': getAdminKey() } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    let json: Record<string, unknown> = {};
    try {
      json = JSON.parse(text);
    } catch {
      // sem API (ex.: vite dev ou rewrite para index.html)
      return { ok: false, error: 'CRM online indisponível', code: response.status || 0 };
    }
    if (!response.ok) return { ok: false, error: String(json.error || response.statusText), code: response.status };
    return { ok: true, data: json as T };
  } catch (error) {
    return { ok: false, error: String(error), code: 0 };
  }
}

export function publicRep(rep: RepProfile): CrmEntry['rep'] {
  return { id: rep.id, fullName: rep.fullName, email: rep.email, phone: rep.phone, creci: rep.creci };
}

export const crmApi = {
  submit: (entry: CrmEntry) => call<{ entry: CrmEntry }>('POST', '', { entry }),
  statuses: (ids: string[]) => call<{ statuses: Record<string, RemoteStatus> }>('GET', `?ids=${encodeURIComponent(ids.join(','))}`),
  reserved: () => call<{ units: Record<string, string> }>('GET', '?reserved=1'),
  list: () => call<{ entries: CrmEntry[] }>('GET', '', undefined, true),
  patch: (id: string, patch: Partial<ContractRecord>, note?: Activity) => call<{ entry: CrmEntry }>('PATCH', '', { id, patch, note }, true),
  remove: (id: string) => call<{ ok: true }>('DELETE', `?id=${encodeURIComponent(id)}`, undefined, true),
};
