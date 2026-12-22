/** Saves. One record per page of the story that somebody chose to keep, with a pointer to the page before it. */
import type { Save } from '../core/play/engine.ts';

export interface Entry { id: string; run: string; parent: string | null; kind: 'auto' | 'kept' | 'sealed'; name: string; line: string; when: string; place: string; at: number; commands: number; seed: string; lives: number }
export interface Kept extends Entry { save: Save }
export interface Shelf { list(): Promise<Entry[]>; get(id: string): Promise<Kept | null>; put(k: Kept): Promise<void>; remove(id: string): Promise<void>; durable: boolean }

const NAME = 'returning-dust', VERSION = 1;
const ask = <T>(r: IDBRequest<T>): Promise<T> => new Promise((done, fail) => { r.onsuccess = () => done(r.result); r.onerror = () => fail(r.error ?? new Error('Storage failed.')); });
const finished = (t: IDBTransaction): Promise<void> => new Promise((done, fail) => { t.oncomplete = () => done(); t.onerror = () => fail(t.error ?? new Error('Storage failed.')); t.onabort = () => fail(t.error ?? new Error('Storage is full.')); });

/** Heads and bodies live apart, so that opening the list does not read every world on the shelf. */
export async function openShelf(): Promise<Shelf> {
  try {
    if (typeof indexedDB === 'undefined') return memoryShelf();
    const open = indexedDB.open(NAME, VERSION);
    open.onupgradeneeded = () => { open.result.createObjectStore('heads', { keyPath: 'id' }); open.result.createObjectStore('bodies'); };
    const db = await ask(open);
    return {
      durable: true,
      list: async () => ((await ask(db.transaction('heads').objectStore('heads').getAll())) as Entry[]).sort((a, b) => b.at - a.at),
      get: async (id) => { const t = db.transaction(['heads', 'bodies']), head = (await ask(t.objectStore('heads').get(id))) as Entry | undefined, save = (await ask(t.objectStore('bodies').get(id))) as Save | undefined; return head && save ? { ...head, save } : null; },
      put: async ({ save, ...head }) => { const t = db.transaction(['heads', 'bodies'], 'readwrite'); t.objectStore('heads').put(head); t.objectStore('bodies').put(save, head.id); await finished(t); },
      remove: async (id) => { const t = db.transaction(['heads', 'bodies'], 'readwrite'); t.objectStore('heads').delete(id); t.objectStore('bodies').delete(id); await finished(t); },
    };
  } catch { return memoryShelf(); }
}
/** Private windows and locked-down frames refuse IndexedDB. The game still runs; it says that it will forget. */
export function memoryShelf(): Shelf {
  const all = new Map<string, Kept>();
  return { durable: false, list: async () => [...all.values()].map(({ save: _s, ...h }) => h).sort((a, b) => b.at - a.at), get: async (id) => all.get(id) ?? null, put: async (k) => { all.set(k.id, k); }, remove: async (id) => { all.delete(id); } };
}
/** Oldest first, each page under the page it was written from. A page whose parent was thrown away becomes a root. */
export function branches(list: readonly Entry[]): { entry: Entry; depth: number }[] {
  const ids = new Set(list.map((e) => e.id)), out: { entry: Entry; depth: number }[] = [], by = [...list].sort((a, b) => a.at - b.at);
  const walk = (parent: string | null, depth: number): void => { for (const e of by) if ((e.parent && ids.has(e.parent) ? e.parent : null) === parent && !out.some((o) => o.entry === e)) { out.push({ entry: e, depth }); walk(e.id, depth + 1); } };
  walk(null, 0); return out;
}

export interface Prefs { theme: 'parchment' | 'sumi'; size: 'small' | 'medium' | 'large'; motion: 'full' | 'less'; gemini: { on: boolean; key: string; model: string; perMinute: number } }
export const DEFAULTS: Prefs = { theme: 'parchment', size: 'medium', motion: 'full', gemini: { on: false, key: '', model: 'gemini-flash-latest', perMinute: 8 } };
const KEY = 'returning-dust:prefs';
export function readPrefs(): Prefs { try { const p = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Prefs>; return { ...DEFAULTS, ...p, gemini: { ...DEFAULTS.gemini, ...p.gemini } }; } catch { return DEFAULTS; } }
export function writePrefs(p: Prefs): void { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* A window that keeps nothing. The choice lasts until it closes. */ } }
