import SimWorker from '../worker/sim.worker.ts?worker&inline';
import type { Answer, CallName, Calls } from '../worker/protocol.ts';

/** The page's end of the wall. Calls are answered in the order they were made. */
export class World {
  private worker = new SimWorker();
  private next = 1;
  private broken: string | null = null;
  private waiting = new Map<number, { done(v: unknown): void; fail(e: Error): void; progress?: ((n: number) => void) | undefined }>();
  constructor() {
    this.worker.onmessage = ({ data }: MessageEvent<Answer>) => {
      const w = this.waiting.get(data.id); if (!w) return;
      if ('progress' in data) { w.progress?.(data.progress); return; }
      this.waiting.delete(data.id); if (data.ok) w.done(data.value); else w.fail(new Error(data.why));
    };
    this.worker.onerror = (e) => { this.broken = e.message ? `The world stopped: ${e.message}. Reload the page; your latest page is kept.` : 'This browser would not start the world. Its settings, or an extension, are blocking background workers for this page.'; for (const w of this.waiting.values()) w.fail(new Error(this.broken)); this.waiting.clear(); };
  }
  call<K extends CallName>(call: K, ask: Calls[K]['ask'], progress?: (n: number) => void): Promise<Calls[K]['get']> {
    if (this.broken) return Promise.reject(new Error(this.broken));
    const id = this.next++;
    return new Promise((done, fail) => { this.waiting.set(id, { done: done as (v: unknown) => void, fail, progress }); this.worker.postMessage({ id, call, ...ask }); });
  }
}
