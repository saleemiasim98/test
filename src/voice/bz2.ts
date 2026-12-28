// Apre un archivio .tar.bz2 scelto a mano. Restituisce i file col loro nome, senza cartelle.
/** Decompressione bzip2, un blocco alla volta. */
export function bunzip2(src: Uint8Array, tick: (part: number) => void = () => {}): Uint8Array<ArrayBuffer> {
  let pos = 0, hold = 0, have = 0;
  const bits = (n: number): number => {
    if (n > 24) return bits(n - 16) * 65536 + bits(16);
    while (have < n) (hold = ((hold << 8) | (src[pos++] ?? 0)) >>> 0), (have += 8);
    have -= n;
    const v = (hold >>> have) & ((1 << n) - 1);
    hold &= (1 << have) - 1;
    return v;
  };
  if (bits(24) !== 0x425a68) throw new Error('non è un archivio bz2');
  const size = (bits(8) - 48) * 100000, T = new Uint32Array(size);
  let out = new Uint8Array(Math.max(1 << 20, src.length * 2)), n = 0;
  const push = (b: number) => {
    if (n === out.length) { const o = new Uint8Array(out.length * 1.5 | 0); o.set(out); out = o; }
    out[n++] = b;
  };
  for (;;) {
    const a = bits(24), b = bits(24);
    if (a === 0x177245 && b === 0x385090) break;
    if (a !== 0x314159 || b !== 0x265359) throw new Error('archivio rovinato');
    bits(32);
    if (bits(1)) throw new Error('formato bz2 non previsto');
    const start = bits(24), used: number[] = [], map = bits(16);
    for (let i = 0; i < 16; i++) if (map & (1 << (15 - i))) { const m = bits(16); for (let j = 0; j < 16; j++) if (m & (1 << (15 - j))) used.push(i * 16 + j); }
    const groups = bits(3), nsel = bits(15), mtf = [0, 1, 2, 3, 4, 5], sel = new Uint8Array(nsel);
    for (let i = 0; i < nsel; i++) { let j = 0; while (bits(1)) j++; const v = mtf.splice(j, 1)[0]; mtf.unshift(v); sel[i] = v; }
    const alpha = used.length + 2;
    const tabs = Array.from({ length: groups }, () => {
      const len = new Uint8Array(alpha);
      let l = bits(5);
      for (let i = 0; i < alpha; i++) { while (bits(1)) l += bits(1) ? -1 : 1; len[i] = l; }
      const limit = new Int32Array(22).fill(-1), base = new Int32Array(22), perm: number[] = [];
      let code = 0, min = 0;
      for (let k = 1; k <= 20; k++) {
        base[k] = perm.length - code;
        for (let i = 0; i < alpha; i++) if (len[i] === k) perm.push(i), code++;
        if (perm.length && !min) min = k;
        limit[k] = code - 1;
        code <<= 1;
      }
      return { limit, base, perm, min };
    });
    const count = new Uint32Array(256), sym = Uint8Array.from(used);
    let c = 0, g = 0, left = 0, t = tabs[0], run = 0, w = 1;
    for (;;) {
      if (!left) (left = 50), (t = tabs[sel[g++]]);
      left--;
      let k = t.min, v = bits(k);
      while (v > t.limit[k]) { if (++k > 20) throw new Error('archivio rovinato'); v = v * 2 + bits(1); }
      const s = t.perm[t.base[k] + v];
      if (s < 2) { run += w << s; w <<= 1; continue; }
      if (run) { const x = sym[0]; count[x] += run; if (c + run > size) throw new Error('archivio rovinato'); T.fill(x, c, c + run); c += run; run = 0; w = 1; }
      if (s === alpha - 1) break;
      const x = sym[s - 1];
      sym.copyWithin(1, 0, s - 1);
      sym[0] = x;
      count[x]++;
      T[c++] = x;
    }
    for (let i = 0, sum = 0; i < 256; i++) { const x = count[i]; count[i] = sum; sum += x; }
    for (let i = 0; i < c; i++) T[count[T[i] & 255]++] |= i << 8;
    let p = T[start] >>> 8, prev = -1, same = 0;
    for (let i = 0; i < c; i++) {
      const e = T[p], x = e & 255;
      p = e >>> 8;
      if (same === 4) { for (let j = 0; j < x; j++) push(prev); same = 0; prev = -1; continue; }
      same = x === prev ? same + 1 : 1;
      prev = x;
      push(x);
    }
    tick(pos / src.length);
  }
  return out.subarray(0, n);
}
export function untar(t: Uint8Array): Map<string, Uint8Array> {
  const out = new Map<string, Uint8Array>(), txt = (a: number, n: number) => new TextDecoder().decode(t.subarray(a, a + n)).split('\0')[0].trim();
  for (let at = 0; at + 512 <= t.length && t[at]; ) {
    const size = parseInt(txt(at + 124, 12), 8) || 0;
    if (t[at + 156] === 48 || !t[at + 156]) out.set(txt(at, 100).split('/').pop()!, t.subarray(at + 512, at + 512 + size));
    at += 512 + Math.ceil(size / 512) * 512;
  }
  return out;
}
