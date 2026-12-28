import { bunzip2, untar } from './bz2';
self.onmessage = async ({ data }: MessageEvent<{ file: Blob; names: string[] }>) => {
  const post = (m: unknown, t: Transferable[] = []) => (self as unknown as { postMessage: (m: unknown, t: Transferable[]) => void }).postMessage(m, t);
  try {
    const all = untar(bunzip2(new Uint8Array(await data.file.arrayBuffer()), (part) => post({ part }))), files: Record<string, ArrayBuffer> = {};
    for (const n of data.names) if (all.has(n)) files[n] = all.get(n)!.slice().buffer as ArrayBuffer;
    post({ files }, Object.values(files));
  } catch (e) { post({ why: (e as Error).message }); }
};
