/** Where this page is living. On its own it can hand out files and reach Google. Inside another site's frame it can do neither by itself, and has to ask, or say so. */
export const framed = ((): boolean => { try { return self !== top; } catch { return true; } })();

interface Downloads { save(x: { filename: string; data: string }): Promise<unknown> }
interface Housing { use(name: 'downloads'): Promise<Downloads | null> }
const soon = <T,>(p: Promise<T>, ms: number): Promise<T | null> => Promise.race([p, new Promise<null>((done) => setTimeout(() => done(null), ms))]);

/** Give the reader a file, by whatever means this housing allows. Answers with what happened, in words. */
export async function giveFile(name: string, text: string): Promise<string> {
  if (!framed) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    return `Written to ${name}.`;
  }
  const housing = (self as unknown as { claude?: Housing }).claude, downloads = housing ? await soon(housing.use('downloads'), 5000) : null;
  if (!downloads) return 'The site around this page does not let it hand you a file. Your pages are still kept in this browser.';
  try { await downloads.save({ filename: name, data: text }); return `Written to ${name}.`; }
  catch (x) { return (x as { code?: string }).code === 'declined' ? 'Not exported.' : 'The site around this page would not save the file. Your pages are still kept in this browser.'; }
}
