// Cum arată fiecare hartă: aceleași date, desenate altfel.
import type * as ml from 'maplibre-gl';
import { cale, url } from './date';
import type { P } from './graf';

export type Stil = 'macheta' | 'clasica' | 'geografie' | 'satelit' | 'noapte';
export interface Tema {
  fond: string; /** străzi: bulevarde, străzi mari, mijlocii, mici */ drum: [string, string, string, string]; contur?: [string, string]; alee: string; ingust?: number;
  verde: string; apa: string; piata: string; umbra: string; umbraO: number; casa: string[]; casaO?: number; casaMin?: number; margine: string; copac: string; sina: string;
  /** acoperișurile caselor; ce e dincolo de minutele alese */ tigla: string; afara: string; afaraO: number;
  text: string; halou: string; ruta: string; numeMari?: boolean; fundal?: string; curbe?: string;
}
const unu = (c: string): Tema['drum'] => [c, c, c, c];
export const TEME: Record<Stil | 'machetaN', Tema> = {
  macheta: { fond: '#EBE3D2', drum: unu('#FFFFFF'), alee: '#F7F1E3', verde: '#A8D287', apa: '#6CC0E4', piata: '#F9F2E0', umbra: '#4A3B78', umbraO: .17, casa: ['#FFF9EC', '#FBF1DF', '#F6EBD8', '#FDF5E6'], margine: '#D9CBB0', copac: '#6DB053', sina: '#CDBFA4', tigla: '#EDB898', afara: '#8A7D66', afaraO: .2, text: '#2B2438', halou: '#FFFBF2', ruta: '#1433E6', numeMari: true },
  machetaN: { fond: '#161C30', drum: unu('#2E3857'), alee: '#242D49', verde: '#1D3330', apa: '#123351', piata: '#222A44', umbra: '#05070F', umbraO: .42, casa: ['#3A4568', '#37425F', '#343F60', '#3C4766'], margine: '#4B5880', copac: '#2C4F41', sina: '#434E70', tigla: '#56496B', afara: '#05070F', afaraO: .38, text: '#E8ECF8', halou: '#161C30', ruta: '#7E97FF', numeMari: true },
  get noapte() { return this.machetaN; },
  clasica: { fond: '#F1EEE7', drum: ['#F9C15F', '#FCE08C', '#FFFFFF', '#FFFFFF'], contur: ['#DE9F3A', '#D3CCBE'], alee: '#E3DCCE', verde: '#BFE0AB', apa: '#9CCDEE', piata: '#EAE4D8', umbra: '#5A4B30', umbraO: .1, casa: ['#E6DDCE', '#E1D7C6', '#DDD2C0', '#E8E0D3'], margine: '#CDC1AD', copac: '#93C580', sina: '#B0AAA0', tigla: '#E6C3AE', afara: '#5D6472', afaraO: .16, text: '#33363F', halou: '#FFFFFF', ruta: '#1433E6', numeMari: true },
  geografie: { fond: '#E6D5A4', drum: ['#D9552F', '#EE9640', '#FFFBF0', '#FFFBF0'], contur: ['#A93B1C', '#BFA878'], alee: '#EFE2BE', verde: 'rgba(94,160,84,.5)', apa: '#5AA7DA', piata: 'rgba(255,251,240,.55)', umbra: '#5C4520', umbraO: .1, casa: ['#F3E6C8', '#EFE0BE', '#EBDAB5', '#F4E9D0'], casaMin: 14.2, margine: '#C6AE7F', copac: '#6FA35C', sina: '#6B5B45', tigla: '#E3AE88', afara: '#5C4520', afaraO: .2, text: '#3C2A16', halou: '#FFF8E6', ruta: '#1433E6', numeMari: true, fundal: 'relief.webp', curbe: '#9A6A34' },
  satelit: { fond: '#6A6A5C', drum: ['rgba(255,214,120,.8)', 'rgba(255,240,200,.66)', 'rgba(255,255,255,.55)', 'rgba(255,255,255,.42)'], alee: 'rgba(255,255,255,.18)', ingust: .5, verde: 'rgba(0,0,0,0)', apa: 'rgba(30,70,96,.35)', piata: 'rgba(0,0,0,0)', umbra: '#0C0F0A', umbraO: .3, casa: ['#EDEAE4', '#E4E0D8', '#DDD8CF', '#EFECE7'], casaO: .86, casaMin: 15.3, margine: 'rgba(255,255,255,.5)', copac: '#4F7A3F', sina: 'rgba(255,255,255,.3)', tigla: '#D08A68', afara: '#0A0E0A', afaraO: .42, text: '#FFFFFF', halou: '#1C2018', ruta: '#4468FF', numeMari: true, fundal: 'sat' },
};
const rgb = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), lum = (h: string) => { const [r, g, b] = rgb(h); return (r * .3 + g * .59 + b * .11) / 255; };
/** culoarea liniei pe hărțile închise: cele foarte închise (autobuzele de noapte) se deschid, ca să se vadă */
export const aprins = (c: string, T: Tema) => (lum(T.fond) < .45 && lum(c) < .42 ? '#' + rgb(c).map(v => Math.round(v + (255 - v) * .45).toString(16).padStart(2, '0')).join('') : c);
const MARGINE = .032; // cât trece fundalul dincolo de zonă (vezi tools/fundal.py)

export const MPP = 55893; // metri pe pixel la zoom 0, la latitudinea Bucureștiului
const lat = (f = 1, extra = 0): any => ['interpolate', ['exponential', 2], ['zoom'], ...[10, 20].flatMap(z => [z, ['*', ['+', ['get', 'w'], extra], f * 2 ** z / MPP]])];
const met = (m: number, min = 0): any => ['interpolate', ['exponential', 2], ['zoom'], 10, Math.max(min, m * 2 ** 10 / MPP), 13, Math.max(min, m * 2 ** 13 / MPP), 15, Math.max(min, m * 2 ** 15 / MPP), 20, m * 2 ** 20 / MPP];
export const FC = (features: GeoJSON.Feature[] = []): GeoJSON.FeatureCollection => ({ type: 'FeatureCollection', features });
export const line = (p: P[], properties = {}): GeoJSON.Feature => ({ type: 'Feature', properties, geometry: { type: 'LineString', coordinates: p } });
const perete = (T: Tema): any => ['match', ['get', 't'], 0, T.casa[0], 1, T.casa[1], 2, T.casa[2], T.casa[3]];
/** de departe casele se văd ca acoperișuri din țiglă; de aproape au pereți deschiși și acoperiș separat */
const casa = (T: Tema): any => ['step', ['zoom'], ['case', ['has', 'c'], T.tigla, perete(T)], 15, perete(T)];
const baza: any = ['coalesce', ['get', 'b'], 0];
/** poza mică stă până când clădirea adevărată se vede destul de mare pe hartă (m = cât e de mare, în metri) */
const PRAG: [number, number][] = [[14.2, 170], [14.9, 85], [15.5, 45], [16.8, 0]];
const pozaO: any = ['interpolate', ['linear'], ['zoom'], ...PRAG.flatMap(([z, m], i) => [z, i ? ['case', ['>', ['get', 'm'], PRAG[i - 1][1]], 0, 1] : 1, z + .12, ['case', ['>', ['get', 'm'], m], 0, 1]])];
const pozaS = (a: number): any => ['match', ['get', 'r'], 1, a, 2, a * .8, a * .68];
/** traseul: urmează strada, dar de foarte aproape nu se mai lățește, ca să nu acopere tot */
const latRuta = (k = 1): any => ['interpolate', ['linear'], ['zoom'], 15, 6 * k, 16.4, 9 * k, 17.4, 16 * k, 19, 19 * k];

export function stil(T: Tema, zona: number[]): ml.StyleSpecification {
  const geo = (data = FC()) => ({ type: 'geojson' as const, data, tolerance: .2 }), rot = { 'line-cap': 'round', 'line-join': 'round' } as const;
  const [w, s, e, n] = [zona[0] - MARGINE, zona[1] - MARGINE, zona[2] + MARGINE, zona[3] + MARGINE], d = T.drum, oras = { source: 'oras' } as const;
  const nume = { 'symbol-placement': 'line' as const, 'text-field': ['get', 'n'] as any, 'text-font': ['Mona Harta Semibold'], 'text-size': 12.5, 'symbol-spacing': 380, 'text-max-angle': 30, 'text-padding': 12 }, numeP = { 'text-color': T.text, 'text-halo-color': T.halou, 'text-halo-width': 1.6, 'text-opacity': T.fundal ? 1 : .82 };
  const L: (ml.LayerSpecification | false)[] = [
    { id: 'fond', type: 'background', paint: { 'background-color': T.fond } },
    !!T.fundal && { id: 'fundal', type: 'raster', source: 'fundal', paint: { 'raster-fade-duration': 0 } },
    { id: 'verde', type: 'fill', ...oras, 'source-layer': 'verde', paint: { 'fill-color': T.verde } },
    !!T.curbe && { id: 'curbe', type: 'line', source: 'curbe', layout: rot, paint: { 'line-color': T.curbe, 'line-opacity': .6, 'line-width': ['match', ['%', ['get', 'm'], 10], 0, 1.4, .7] } },
    { id: 'apa', type: 'fill', ...oras, 'source-layer': 'apa', paint: { 'fill-color': T.apa } },
    { id: 'piete', type: 'fill', ...oras, 'source-layer': 'piete', paint: { 'fill-color': T.piata } },
    { id: 'alei', type: 'line', ...oras, 'source-layer': 'strazi', minzoom: 14.5, filter: ['==', ['get', 'k'], 6], layout: { 'line-cap': 'round' }, paint: { 'line-color': T.alee, 'line-width': lat(T.ingust) } },
    !!T.contur && { id: 'contur', type: 'line', ...oras, 'source-layer': 'strazi', minzoom: 13, filter: ['<', ['get', 'k'], 6], layout: { ...rot, 'line-sort-key': ['-', 0, ['get', 'k']] }, paint: { 'line-color': ['step', ['get', 'k'], T.contur[0], 3, T.contur[1]], 'line-width': lat(1, 2) } },
    { id: 'drumuri', type: 'line', ...oras, 'source-layer': 'strazi', filter: ['<', ['get', 'k'], 6], layout: { ...rot, 'line-sort-key': ['-', 0, ['get', 'k']] }, paint: { 'line-color': ['step', ['get', 'k'], d[0], 2, d[1], 3, d[2], 4, d[3]], 'line-width': lat(T.ingust) } },
    { id: 'sine', type: 'line', ...oras, 'source-layer': 'sine', minzoom: 14, paint: { 'line-color': T.sina, 'line-width': ['interpolate', ['linear'], ['zoom'], 14, .6, 18, 2] } },
    { id: 'izo-afara', type: 'fill', source: 'izo', filter: ['==', ['get', 'k'], 'afara'], paint: { 'fill-color': T.afara, 'fill-opacity': T.afaraO, 'fill-antialias': false } },
    { id: 'izo-trepte', type: 'line', source: 'izo', filter: ['==', ['get', 'k'], 'treapta'], paint: { 'line-color': T.ruta, 'line-opacity': .55, 'line-width': 1.6, 'line-dasharray': [2.5, 2.5] } },
    { id: 'umbre', type: 'fill', ...oras, 'source-layer': 'umbre', minzoom: T.casaMin ?? 0, paint: { 'fill-color': T.umbra, 'fill-opacity': T.umbraO, 'fill-antialias': false } },
    // aceleași clădiri, plate, pentru harta văzută de sus
    { id: 'plat', type: 'fill', ...oras, 'source-layer': 'cladiri', minzoom: T.casaMin ?? 13, layout: { visibility: 'none' }, paint: { 'fill-color': ['case', ['has', 'c'], T.tigla, perete(T)] as any, 'fill-outline-color': T.margine, 'fill-opacity': T.fundal === 'sat' ? .28 : 1 } },
    { id: 'repere-plat', type: 'fill', ...oras, 'source-layer': 'repere', minzoom: 14, layout: { visibility: 'none', 'fill-sort-key': ['get', 'h'] }, paint: { 'fill-color': ['get', 'c'], 'fill-antialias': true } },
    { id: 'linii', type: 'line', source: 'linii', layout: rot, paint: { 'line-color': ['get', 'c'], 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 3.5, 15, 7], 'line-offset': ['get', 'o'] } },
    { id: 'ruta-parcurs', type: 'line', source: 'ruta', filter: ['==', ['get', 'k'], 'gata'], layout: rot, paint: { 'line-color': T.sina, 'line-width': latRuta(.8) } },
    { id: 'ruta', type: 'line', source: 'ruta', filter: ['==', ['get', 'k'], 'drum'], layout: rot, paint: { 'line-color': ['coalesce', ['get', 'c'], T.ruta] as any, 'line-width': latRuta() } },
    { id: 'cladiri', type: 'fill-extrusion', ...oras, 'source-layer': 'cladiri', minzoom: T.casaMin ?? 0, paint: { 'fill-extrusion-color': casa(T), 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-vertical-gradient': true, 'fill-extrusion-opacity': T.casaO ?? 1 } },
    { id: 'tigla', type: 'fill-extrusion', ...oras, 'source-layer': 'cladiri', minzoom: Math.max(15, T.casaMin ?? 0), filter: ['has', 'c'], paint: { 'fill-extrusion-color': T.tigla, 'fill-extrusion-base': ['get', 'h'], 'fill-extrusion-height': ['+', ['get', 'h'], .9], 'fill-extrusion-opacity': T.casaO ?? 1 } },
    { id: 'repere', type: 'fill-extrusion', ...oras, 'source-layer': 'repere', minzoom: 14, paint: { 'fill-extrusion-color': ['get', 'c'], 'fill-extrusion-base': baza, 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-vertical-gradient': false } },
    { id: 'copaci', type: 'fill-extrusion', ...oras, 'source-layer': 'copaci', minzoom: 15.2, paint: { 'fill-extrusion-color': T.copac, 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-base': 1.6 } },
    // marginea zonei și traseul se ghicesc și prin clădiri
    { id: 'izo-margine', type: 'line', source: 'izo', filter: ['==', ['get', 'k'], 'margine'], layout: rot, paint: { 'line-color': T.ruta, 'line-width': 3.2, 'line-opacity': .92 } },
    { id: 'izo-min', type: 'symbol', source: 'izo', filter: ['==', ['get', 'k'], 'treapta'], layout: { 'symbol-placement': 'line', 'symbol-spacing': 420, 'text-field': ['get', 't'], 'text-font': ['Mona Harta Bold'], 'text-size': 12 }, paint: { 'text-color': T.ruta, 'text-halo-color': T.halou, 'text-halo-width': 2 } },
    // traseul se ghicește și prin clădiri, ca să nu-l pierzi după un bloc
    { id: 'ruta-peste', type: 'line', source: 'ruta', filter: ['==', ['get', 'k'], 'drum'], layout: rot, paint: { 'line-color': ['coalesce', ['get', 'c'], T.ruta] as any, 'line-width': latRuta(), 'line-opacity': .3 } },
    // bucățile de mers pe jos, când restul drumului e cu altceva
    { id: 'ruta-pas', type: 'line', source: 'ruta', filter: ['==', ['get', 'k'], 'pas'], layout: rot, paint: { 'line-color': T.ruta, 'line-width': 5.5, 'line-dasharray': [.01, 1.75] } },
    !!T.curbe && { id: 'curbe-nume', type: 'symbol', source: 'curbe', minzoom: 12.5, filter: ['==', ['%', ['get', 'm'], 10], 0], layout: { 'symbol-placement': 'line', 'text-field': ['concat', ['get', 'm'], ' m'], 'text-font': ['Mona Harta Semibold'], 'text-size': 11, 'symbol-spacing': 420 }, paint: { 'text-color': T.curbe, 'text-halo-color': T.halou, 'text-halo-width': 1.4 } },
    !!T.numeMari && { id: 'nume-mari', type: 'symbol', ...oras, 'source-layer': 'strazi', minzoom: 13, maxzoom: 15.4, filter: ['all', ['<', ['get', 'k'], 3], ['has', 'n']], layout: { ...nume, 'text-size': 11.5, 'symbol-spacing': 300 }, paint: numeP },
    { id: 'nume', type: 'symbol', ...oras, 'source-layer': 'strazi', minzoom: 15.4, filter: ['all', ['<', ['get', 'k'], 5], ['has', 'n']], layout: nume, paint: numeP },
    { id: 'zone', type: 'symbol', source: 'zone', filter: ['==', ['get', 'k'], 1], minzoom: 10.6, maxzoom: 15.2, layout: { 'text-field': ['get', 'n'], 'text-font': ['Mona Harta Bold'], 'text-transform': 'uppercase', 'text-letter-spacing': .1, 'text-size': ['interpolate', ['linear'], ['zoom'], 12, 10, 15, 13], 'text-max-width': 7, 'text-padding': 6 }, paint: { 'text-color': T.text, 'text-opacity': .72, 'text-halo-color': T.halou, 'text-halo-width': 1.8 } },
    { id: 'piete-nume', type: 'symbol', source: 'zone', filter: ['==', ['get', 'k'], 2], minzoom: 13.6, layout: { 'text-field': ['get', 'n'], 'text-font': ['Mona Harta Bold'], 'text-size': 12.5, 'text-max-width': 7, 'text-padding': 4 }, paint: { 'text-color': T.text, 'text-halo-color': T.halou, 'text-halo-width': 1.8 } },
    { id: 'metrou', type: 'symbol', source: 'metrou', minzoom: 13, layout: { 'icon-image': 'emu', 'icon-size': ['interpolate', ['linear'], ['zoom'], 13, .72, 16, 1], 'icon-padding': 1, 'text-field': ['step', ['zoom'], '', 15.4, ['get', 'n']], 'text-font': ['Mona Harta Bold'], 'text-size': 12, 'text-anchor': 'top', 'text-offset': [0, .85], 'text-optional': true, 'text-max-width': 8 }, paint: { 'text-color': T.ruta, 'text-halo-color': T.halou, 'text-halo-width': 1.8 } },
    { id: 'repere-poze', type: 'symbol', source: 'repere', layout: { 'icon-image': ['concat', 'mini-', ['get', 'z']], 'icon-anchor': 'bottom', 'icon-size': ['interpolate', ['linear'], ['zoom'], 10.4, pozaS(.4), 11.6, pozaS(.56), 13, pozaS(.76), 14.4, pozaS(1.02), 16, pozaS(1.25)], 'icon-padding': -4,
      'text-field': ['get', 'n'], 'text-font': ['Mona Harta Bold'], 'text-size': ['interpolate', ['linear'], ['zoom'], 12, 11, 15, 13], 'text-anchor': 'top', 'text-offset': [0, .1], 'text-max-width': 8, 'text-line-height': 1.1, 'text-optional': true, 'text-padding': 2, 'symbol-sort-key': ['get', 'r'] }, paint: { 'icon-opacity': pozaO, 'text-color': T.text, 'text-halo-color': T.halou, 'text-halo-width': 1.8 } },
    { id: 'salvate', type: 'symbol', source: 'salvate', layout: { 'icon-image': ['concat', 'sv-', ['get', 'f']], 'icon-allow-overlap': true, 'icon-size': ['interpolate', ['linear'], ['zoom'], 11, .8, 15, 1], 'text-field': ['get', 'n'], 'text-font': ['Mona Harta Bold'], 'text-size': 13, 'text-anchor': 'top', 'text-offset': [0, 1.15], 'text-max-width': 8, 'text-optional': true, 'text-padding': 3 }, paint: { 'text-color': lum(T.fond) < .45 ? T.text : T.ruta, 'text-halo-color': T.halou, 'text-halo-width': 2 } },
    { id: 'puncte', type: 'circle', source: 'ace', filter: ['!', ['get', 'm']], paint: { 'circle-color': ['get', 'c'], 'circle-radius': ['interpolate', ['linear'], ['zoom'], 13, 3.6, 16, 6.5], 'circle-stroke-color': '#FFFFFF', 'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 13, 1.4, 16, 2.2] } },
    { id: 'ace', type: 'symbol', source: 'ace', filter: ['get', 'm'], layout: { 'icon-image': ['get', 'z'], 'icon-size': ['get', 's'], 'icon-anchor': 'bottom', 'icon-allow-overlap': true, 'icon-padding': 0, 'symbol-z-order': 'viewport-y' } },
    { id: 'etichete', type: 'symbol', source: 'ace', filter: ['has', 't'], layout: { 'text-field': ['get', 't'], 'text-font': ['Mona Harta Bold'], 'text-size': 13.5, // numele stă spre mijlocul ecranului, ca să nu iasă din el
      'text-variable-anchor-offset': ['match', ['get', 'd'], 3, ['literal', ['top', [0, .45], 'bottom', [0, -5.3]]], 1, ['literal', ['right', [-1.15, -2.1], 'top', [0, .5]]], 0, ['literal', ['left', [1.15, -2.1], 'top', [0, .5]]], ['literal', ['left', [1.15, -2.1], 'top', [0, .5], 'right', [-1.15, -2.1]]]] as any, 'text-justify': 'auto', 'text-max-width': 10, 'icon-image': 'cutie', 'icon-text-fit': 'both', 'icon-text-fit-padding': [3, 6, 3, 6], 'symbol-sort-key': ['get', 'r'], 'text-padding': 5, 'icon-padding': 3 }, paint: { 'text-color': '#12141C' } },
    { id: 'eu', type: 'symbol', source: 'eu', layout: { 'icon-image': 'gol', 'icon-anchor': 'bottom', 'icon-allow-overlap': true, 'icon-padding': 2 }, paint: { 'icon-opacity': 0 } },
  ];
  return {
    version: 8, light: { anchor: 'map', color: '#FFFFFF', intensity: .3, position: [1.3, 235, 42] }, transition: { duration: 0, delay: 0 },
    sources: {
      oras: { type: 'vector', tiles: ['oras://{z}/{x}/{y}'], minzoom: 10, maxzoom: 14, bounds: zona as any }, izo: geo(), linii: geo(), ruta: geo(), ace: geo(), eu: geo(), repere: geo(), zone: geo(), metrou: geo(), salvate: geo(),
      ...(T.fundal === 'sat' ? { fundal: { type: 'raster' as const, tiles: [new URL('.', location.href).href + cale('fundal/sat/').replace(/^\.?\//, '') + '{z}/{x}/{y}.webp'], tileSize: 512, minzoom: 10, maxzoom: 13, bounds: [w, s, e, n] as any } } : T.fundal ? { fundal: { type: 'image' as const, url: url('fundal/' + T.fundal), coordinates: [[w, n], [e, n], [e, s], [w, s]] as any } } : {}),
      ...(T.curbe ? { curbe: { type: 'geojson' as const, data: url('fundal/curbe.json') } } : {}),
    },
    layers: L.filter(x => x) as ml.LayerSpecification[],
  };
}
