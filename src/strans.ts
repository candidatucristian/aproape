// Citește graful străzilor scris strâns de tools/strange.py: diferențe față de vecin, din 7 în 7 biți.
export interface Desfacut { n: number; m: number; u: Uint32Array; v: Uint32Array; go: Uint32Array; xy: Int16Array; gp: Int16Array; len: Uint16Array; name: Uint16Array; /** perechi, doar la mașină: viraje interzise */ R: Uint32Array; /** coloanele de câte un octet pe stradă */ oct: Uint8Array[] }
export function desfa(buf: ArrayBuffer, /** unități de lungime pe metru */ scara: number, coloane: number): Desfacut {
  const h = new DataView(buf), b = new Uint8Array(buf); if (buf.byteLength < 20 || h.getUint32(0, true) !== 0x41505234) throw new Error('graf necunoscut');
  const n = h.getUint32(4, true), m = h.getUint32(8, true), k = h.getUint32(12, true), r = h.getUint32(16, true); let o = 20;
  const nr = () => { let x = b[o++]; if (x > 127) { x &= 127; for (let s = 7, y = 128; y > 127; s += 7) { y = b[o++]; x += (y & 127) * 2 ** s; } } return x & 1 ? -((x + 1) / 2) : x / 2; };
  const u = new Uint32Array(m), v = new Uint32Array(m), go = new Uint32Array(m + 1), R = new Uint32Array(2 * r), xy = new Int16Array(2 * n), gp = new Int16Array(2 * k), len = new Uint16Array(m), name = new Uint16Array(m);
  for (let i = 0, a = 0; i < m; i++) u[i] = a += nr();
  for (let i = 0; i < m; i++) v[i] = u[i] + nr();
  for (let i = 0; i < m; i++) go[i + 1] = go[i] + nr();
  for (let i = 0, a = 0; i < 2 * r; i++) R[i] = a += nr();
  for (let i = 0; i < k; i++) gp[2 * i] = nr(); for (let i = 0; i < k; i++) gp[2 * i + 1] = nr();
  const dl = new Int32Array(m); for (let i = 0; i < m; i++) dl[i] = nr();
  for (const c of [0, 1]) { for (let i = 0, a = 0; i < n; i++) { const z = b[o + i] | b[o + n + i] << 8; xy[2 * i + c] = a += z & 1 ? -((z + 1) / 2) : z / 2; } o += 2 * n; }
  for (let i = 0; i < m; i++) name[i] = b[o + i] | b[o + m + i] << 8; o += 2 * m;
  const oct: Uint8Array[] = []; for (let i = 0; i < coloane; i++) { oct.push(b.subarray(o, o + m)); o += m; }
  // punctele străzilor sunt scrise față de cel dinainte, iar lungimea față de cât iese din puncte
  for (let e = 0; e < m; e++) {
    let x = xy[2 * u[e]], y = xy[2 * u[e] + 1], s = 0;
    for (let i = go[e]; i < go[e + 1]; i++) { const a = gp[2 * i], c = gp[2 * i + 1]; s += Math.sqrt(a * a + c * c); gp[2 * i] = x += a; gp[2 * i + 1] = y += c; }
    const a = xy[2 * v[e]] - x, c = xy[2 * v[e] + 1] - y; s += Math.sqrt(a * a + c * c); len[e] = dl[e] + Math.floor(s * scara / 2 + .5);
  }
  return { n, m, u, v, go, xy, gp, len, name, R, oct };
}
