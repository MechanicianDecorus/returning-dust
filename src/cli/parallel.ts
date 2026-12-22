import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';

/** Independent runs share nothing, so each gets its own process. The child is this script with `--only k`. */
export async function fanOut(script: string, runs: number): Promise<number> {
  const file = fileURLToPath(script), jobs = Math.max(1, Math.min(4, availableParallelism()));
  let next = 0, failures = 0;
  const lane = async (): Promise<void> => {
    while (next < runs) {
      const k = next++;
      await new Promise<void>((done) => {
        const child = fork(file, [...process.argv.slice(2), '--only', String(k)], { stdio: ['ignore', 'pipe', 'inherit', 'ipc'] });
        let out = '';
        child.stdout?.on('data', (d: Buffer) => { out += d.toString(); });
        child.on('exit', (code) => { process.stdout.write(out); if (code !== 0) failures++; done(); });
      });
    }
  };
  await Promise.all(Array.from({ length: jobs }, lane));
  return failures;
}
export const flag = (name: string, fallback: number): number => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? Number(process.argv[i + 1]) : fallback; };
