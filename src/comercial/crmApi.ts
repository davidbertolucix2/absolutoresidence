// Ponte entre o navegador e o CRM central (api/crm.js). Se a API não estiver configurada,
// tudo continua funcionando no navegador e a tela avisa que a proposta ficou só local.
import { getAuthToken } from './googleAuth';
import type { Activity, Client, ContractRecord, CrmStage, PixStatus, RepProfile } from './types';

export type CrmEntry = { record: ContractRecord; client: Client | null; rep: Pick<RepProfile, 'id' | 'fullName' | 'email' | 'phone' | 'creci'> | null };
export type RemoteStatus = { deleted?: boolean; stage: CrmStage; status: ContractRecord['status']; pix: PixStatus; lostReason: string; commissionStatus: ContractRecord['commissionStatus']; adminUpdatedAt?: string | null; adminAction?: string };


const ENDPOINT = '/api/crm';
const KEY_STORAGE = 'yes-crm-admin-key';

export function getAdminKey(): string {
  try {
    return localStorage.getItem(KEY_STORAGE) || '';
  } catch {
    return '';
  }
}
export function clearAdminKey() {
  try {
    localStorage.removeItem(KEY_STORAGE);
  } catch {
    /* sem storage */
  }
}
export function setAdminKey(key: string) {
  try {
    localStorage.setItem(KEY_STORAGE, key);
  } catch {
    /* sem storage */
  }
}

async function call<T>(method: string, query = '', body?: unknown, admin = false, url?: string): Promise<{ ok: true; data: T } | { ok: false; error: string; code: number }> {
  try {
    const response = await fetch(url ?? `${ENDPOINT}${query}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(getAuthToken() ? { Authorization: `Bearer ${getAuthToken()}` } : {}), ...(admin && getAdminKey() ? { 'x-admin-key': getAdminKey() } : {}) },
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

export type DriveSync = { file?: string; checkedAt?: string; syncedAt?: string; units?: number; changes?: number; warnings?: string[]; error?: string | null; paused?: boolean };

export const crmApi = {
  submit: (entry: CrmEntry) => call<{ entry: CrmEntry }>('POST', '', { entry }),
  statuses: (ids: string[]) => call<{ statuses: Record<string, RemoteStatus> }>('GET', `?ids=${encodeURIComponent(ids.join(','))}`),
  signProviders: () => call<{ providers: { d4sign: boolean; docusign: boolean }; crm: boolean }>('GET', '', undefined, true, '/api/sign?action=providers'),
  signSend: (body: unknown) => call<{ entry: CrmEntry }>('POST', '', body, true, '/api/sign'),
  signStatus: (id: string) => call<{ status: string; entry: CrmEntry }>('GET', '', undefined, true, `/api/sign?action=status&id=${encodeURIComponent(id)}`),
  signDownloadUrl: (id: string) => `/api/sign?action=download&id=${encodeURIComponent(id)}&key=${encodeURIComponent(getAdminKey())}`,
  table: (dev: string, fresh = false) => call<{ units: Record<string, { status: string; price: number | null; promo?: { amount: number; until: string } | null }>; updatedAt: string | null; cub: number | null; autoEnabled: boolean; autoPct: number; source: string | null }>('GET', '', undefined, false, `/api/tables?dev=${dev}${fresh ? `&fresh=${Date.now()}` : ''}`),
  tableLog: (dev: string) => call<{ log: { at: string; by: string; text: string }[]; config: { autoEnabled: boolean; autoPct: number; cub: number | null; cubDate: string | null; lastRun: string | null }; drive?: DriveSync }>('GET', '', undefined, true, `/api/tables?dev=${dev}&log=1`),
  tablePost: (body: unknown) => call<{ units: Record<string, { status: string; price: number | null }>; updatedAt: string; log?: { text: string } }>('POST', '', body, true, '/api/tables'),
  reserved: () => call<{ units: Record<string, string> }>('GET', '?reserved=1'),
  mine: () => call<{ entries: CrmEntry[] }>('GET', '?mine=1'),
  decide: (id: string, decision: 'aceita' | 'recusada') => call<{ entry: CrmEntry }>('POST', '', { action: 'decide', id, decision }),
  vapid: () => call<{ key: string }>('GET', '?vapid=1'),
  pushSubscribe: (subscription: unknown, area: 'membros' | 'admin') => call<{ ok: true }>('POST', '', { action: 'push', subscription, area }, area === 'admin'),
  allClients: () => call<{ clients: (Client & { ownerEmail: string; ownerName: string })[] }>('GET', '', undefined, true, '/api/clients?all=1'),
  promo: (dev: string, ids: string[], amount: number, until: string) => call<{ units: Record<string, unknown> }>('POST', '', { dev, action: 'promo', ids, amount, until }, true, '/api/tables'),
  promoClear: (dev: string, ids: string[]) => call<{ units: Record<string, unknown> }>('POST', '', { dev, action: 'promo-clear', ids }, true, '/api/tables'),
  list: () => call<{ entries: CrmEntry[] }>('GET', '', undefined, true),
  patch: (id: string, patch: Partial<ContractRecord>, note?: Activity) => call<{ entry: CrmEntry }>('PATCH', '', { id, patch, note }, true),
  patchClient: (id: string, client: Partial<Client>, note?: Activity) => call<{ entry: CrmEntry }>('PATCH', '', { id, patch: {}, note, client }, true),
  remove: (id: string) => call<{ ok: true }>('DELETE', `?id=${encodeURIComponent(id)}`, undefined, true),
  removeMany: (ids: string[]) => call<{ ok: true; removed: number }>('DELETE', '', { ids }, true),
  removeAll: () => call<{ ok: true; removed: number }>('DELETE', '', { all: true, confirm: 'APAGAR' }, true),
};
