// De unde știm unde ești: GPS, un punct ales pe hartă sau o simulare.
import { punct } from './ghid';
import type { P, Path } from './graf';
import { toLL } from './graf';

export interface Citire { lon: number; lat: number; acc: number; t: number }
export type EroareGps = 'refuzat' | 'indisponibil' | 'lipsa';

export class Gps {
  private id: number | null = null; private t = 0; private spus = false;
  start(cb: (c: Citire) => void, err: (e: EroareGps) => void) {
    if (!('geolocation' in navigator) || !isSecureContext) { err('lipsa'); return; }
    this.stop();
    const bine = (g: GeolocationPosition) => { this.t = Date.now(); this.spus = false; cb({ lon: g.coords.longitude, lat: g.coords.latitude, acc: g.coords.accuracy, t: g.timestamp }); };
    this.id = navigator.geolocation.watchPosition(bine,
      // când stai pe loc, telefonul poate să tacă fără să fi pierdut semnalul: mai întreb o dată, apoi spun, o singură dată
      e => {
        if (e.code === 1) return err('refuzat'); if (this.spus || Date.now() - this.t < 15000) return;
        const id = this.id; navigator.geolocation.getCurrentPosition(g => { if (id === this.id) bine(g); }, () => { if (id !== this.id || this.spus || Date.now() - this.t < 15000) return; this.spus = true; err('indisponibil'); }, { enableHighAccuracy: true, maximumAge: 10000, timeout: 10000 });
      },
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 20000 });
  }
  stop() { if (this.id !== null) navigator.geolocation.clearWatch(this.id); this.id = null; }
}
/** Merge singur pe traseu, mai repede decât în realitate, ca să vezi navigarea de acasă. */
export class Simulare {
  static ORI = 6; private h = 0;
  /** la = câți metri ai făcut după un număr de minute (implicit pe jos) */
  start(path: Path, cb: (c: Citire) => void, la = (min: number) => min * 80) {
    const t0 = performance.now(); this.stop();
    const tick = () => { const s = la(((performance.now() - t0) / 60000) * Simulare.ORI), p: P = punct(path, Math.min(s, path.len)), [lon, lat] = toLL(p); cb({ lon, lat, acc: 5, t: Date.now() }); if (s > path.len + 40) this.stop(); };
    this.h = window.setInterval(tick, 500); tick();
  }
  stop() { clearInterval(this.h); }
}
/** Busola telefonului: încotro ții telefonul, în grade față de nord. */
export type EroareBusola = 'refuzat' | 'lipsa';
const DECL = 6.4; // la București nordul busolei e cu 6,4° la est de nordul hărții
export class Busola {
  private oprit: (() => void) | null = null; private sx = 0; private sy = 0; grade: number | null = null;
  /** se cheamă dintr-o apăsare: iPhone-ul întreabă dacă are voie */
  async start(cb: (g: number, slab: boolean) => void): Promise<EroareBusola | null> {
    this.stop(); const E = window.DeviceOrientationEvent as (typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> }) | undefined; if (!E) return 'lipsa';
    if (E.requestPermission) try { if ((await E.requestPermission()) !== 'granted') return 'refuzat'; } catch { return 'refuzat'; }
    return new Promise(gata => {
      let venit = false, scris = 0, ultim = 0; const ev = 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation';
      const f = (e: DeviceOrientationEvent) => {
        const w = (e as any).webkitCompassHeading as number | undefined, ac = (e as any).webkitCompassAccuracy as number | undefined;
        let g = typeof w === 'number' && w >= 0 ? w : e.absolute && e.alpha !== null ? directie(e.alpha, e.beta ?? 0, e.gamma ?? 0) : null; if (g === null) return;
        g = (g + (screen.orientation?.angle ?? 0) + DECL) * Math.PI / 180;
        // media ultimelor citiri, ca harta să nu tremure
        const n = performance.now(), k = venit ? 1 - Math.exp(-(n - ultim) / 110) : 1; ultim = n; this.sx += (Math.sin(g) - this.sx) * k; this.sy += (Math.cos(g) - this.sy) * k; this.grade = ((Math.atan2(this.sx, this.sy) * 180) / Math.PI + 360) % 360;
        if (!venit) { venit = true; clearTimeout(t); gata(null); } if (n - scris > 30) { scris = n; cb(this.grade, ac !== undefined && (ac < 0 || ac > 30)); }
      };
      const t = setTimeout(() => { if (!venit) { this.stop(); gata('lipsa'); } }, 2500);
      addEventListener(ev, f as EventListener); this.oprit = () => { removeEventListener(ev, f as EventListener); clearTimeout(t); };
    });
  }
  stop() { this.oprit?.(); this.oprit = null; this.grade = null; }
  get pornita() { return this.oprit !== null; }
}
/** direcția spatelui telefonului ținut în mână, din cele trei unghiuri (formula din standardul W3C) */
export function directie(alpha: number, beta: number, gamma: number): number {
  const r = Math.PI / 180, a = alpha * r, b = beta * r, g = gamma * r;
  if (Math.abs(beta) < 25 && Math.abs(gamma) < 25) return (360 - alpha) % 360; // ținut aproape orizontal: contează marginea de sus
  const x = -Math.cos(a) * Math.sin(g) - Math.sin(a) * Math.sin(b) * Math.cos(g), y = -Math.sin(a) * Math.sin(g) + Math.cos(a) * Math.sin(b) * Math.cos(g);
  return (Math.atan2(x, y) / r + 360) % 360;
}
/** Ține ecranul aprins cât navighezi. */
export class Treaz {
  private l: WakeLockSentinel | null = null; private on = false;
  constructor() { document.addEventListener('visibilitychange', () => { if (this.on && document.visibilityState === 'visible') this.cere(); }); }
  private async cere() { try { this.l = await navigator.wakeLock?.request('screen'); } catch { /* bateria e pe minimum sau browserul nu permite */ } }
  start() { this.on = true; this.cere(); }
  stop() { this.on = false; this.l?.release().catch(() => {}); this.l = null; }
}
