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
/** Merge singur pe traseu, mai repede decât pe jos, ca să vezi navigarea de acasă. */
export class Simulare {
  static ORI = 6; private h = 0;
  start(path: Path, cb: (c: Citire) => void) {
    const t0 = performance.now(); this.stop();
    const tick = () => { const s = ((performance.now() - t0) / 60000) * 80 * Simulare.ORI, p: P = punct(path, Math.min(s, path.len)), [lon, lat] = toLL(p); cb({ lon, lat, acc: 5, t: Date.now() }); if (s > path.len + 40) this.stop(); };
    this.h = window.setInterval(tick, 500); tick();
  }
  stop() { clearInterval(this.h); }
}
/** Ține ecranul aprins cât navighezi. */
export class Treaz {
  private l: WakeLockSentinel | null = null; private on = false;
  constructor() { document.addEventListener('visibilitychange', () => { if (this.on && document.visibilityState === 'visible') this.cere(); }); }
  private async cere() { try { this.l = await navigator.wakeLock?.request('screen'); } catch { /* bateria e pe minimum sau browserul nu permite */ } }
  start() { this.on = true; this.cere(); }
  stop() { this.on = false; this.l?.release().catch(() => {}); this.l = null; }
}
