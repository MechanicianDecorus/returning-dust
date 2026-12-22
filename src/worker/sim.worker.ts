import { Host } from './host.ts';
import type { Answer, Ask } from './protocol.ts';

const scope = self as unknown as { postMessage(m: Answer): void; onmessage: ((e: MessageEvent<Ask>) => void) | null };
const host = new Host();
scope.onmessage = ({ data }) => {
  try { scope.postMessage({ id: data.id, ok: true, value: host.handle(data, (done) => scope.postMessage({ id: data.id, progress: done })) }); }
  catch (x) { scope.postMessage({ id: data.id, ok: false, why: x instanceof Error ? x.message : String(x) }); }
};
