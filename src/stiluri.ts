// Cum arată fiecare hartă: aceleași date, desenate altfel.
import type * as ml from 'maplibre-gl';
import { url } from './date';
import type { P } from './graf';

export type Stil = 'macheta' | 'clasica' | 'geografie' | 'satelit' | 'noapte';
export interface Tema {
  fond: string; /** străzi: bulevarde, străzi mari, mijlocii, mici */ drum: [string, string, string, string]; contur?: [string, string]; alee: string; ingust?: number;
  verde: string; apa: string; piata: string; umbra: string; umbraO: number; casa: string[]; casaO?: number; casaMin?: number; margine: string; copac: string; sina: string;
  text: string; halou: string; cerc: string[]; ruta: string; numeMari?: boolean; fundal?: string; curbe?: string;
}
const ALB = ['#0A24D0', '#2B4BF2', '#7D95FF', '#C3CEFF'], unu = (c: string): Tema['drum'] => [c, c, c, c];
export const TEME: Record<Stil | 'machetaN', Tema> = {
  macheta: { fond: '#D6DAE0', drum: unu('#F2F3F5'), alee: '#E3E6EA', verde: '#BCCFAB', apa: '#93BAD3', piata: '#F1EFEA', umbra: '#2A3A66', umbraO: .17, casa: ['#F6F6F7', '#F1F2F4', '#EEEFF2', '#F4F3F2'], margine: '#C3C8D1', copac: '#93B37D', sina: '#C7CCD4', text: '#12141C', halou: '#F2F3F5', cerc: ALB, ruta: '#1433E6' },
  machetaN: { fond: '#161C30', drum: unu('#2E3857'), alee: '#242D49', verde: '#1D3330', apa: '#123351', piata: '#222A44', umbra: '#05070F', umbraO: .42, casa: ['#3A4568', '#37425F', '#343F60', '#3C4766'], margine: '#4B5880', copac: '#2C4F41', sina: '#434E70', text: '#E8ECF8', halou: '#161C30', cerc: ['#93A8FF', '#5F7BFA', '#3A53C9', '#28387F'], ruta: '#7E97FF' },
  get noapte() { return { ...this.machetaN, numeMari: true }; },
  clasica: { fond: '#F1EEE7', drum: ['#F9C15F', '#FCE08C', '#FFFFFF', '#FFFFFF'], contur: ['#DE9F3A', '#D3CCBE'], alee: '#E3DCCE', verde: '#BFE0AB', apa: '#9CCDEE', piata: '#EAE4D8', umbra: '#5A4B30', umbraO: .1, casa: ['#E6DDCE', '#E1D7C6', '#DDD2C0', '#E8E0D3'], margine: '#CDC1AD', copac: '#93C580', sina: '#B0AAA0', text: '#33363F', halou: '#FFFFFF', cerc: ALB, ruta: '#1433E6', numeMari: true },
  geografie: { fond: '#E6D5A4', drum: ['#D9552F', '#EE9640', '#FFFBF0', '#FFFBF0'], contur: ['#A93B1C', '#BFA878'], alee: '#EFE2BE', verde: 'rgba(94,160,84,.5)', apa: '#5AA7DA', piata: 'rgba(255,251,240,.55)', umbra: '#5C4520', umbraO: .1, casa: ['#F3E6C8', '#EFE0BE', '#EBDAB5', '#F4E9D0'], casaMin: 14.2, margine: '#C6AE7F', copac: '#6FA35C', sina: '#6B5B45', text: '#3C2A16', halou: '#FFF8E6', cerc: ALB, ruta: '#1433E6', numeMari: true, fundal: 'relief.webp', curbe: '#9A6A34' },
  satelit: { fond: '#6A6A5C', drum: ['rgba(255,214,120,.8)', 'rgba(255,240,200,.66)', 'rgba(255,255,255,.55)', 'rgba(255,255,255,.42)'], alee: 'rgba(255,255,255,.18)', ingust: .5, verde: 'rgba(0,0,0,0)', apa: 'rgba(30,70,96,.35)', piata: 'rgba(0,0,0,0)', umbra: '#0C0F0A', umbraO: .3, casa: ['#EDEAE4', '#E4E0D8', '#DDD8CF', '#EFECE7'], casaO: .86, casaMin: 15.3, margine: 'rgba(255,255,255,.5)', copac: '#4F7A3F', sina: 'rgba(255,255,255,.3)', text: '#FFFFFF', halou: '#1C2018', cerc: ['#2A4CFF', '#4F70FF', '#8CA2FF', '#C9D4FF'], ruta: '#2A4CFF', numeMari: true, fundal: 'satelit.webp' },
};
const MARGINE = .032; // cât trece fundalul dincolo de zonă (vezi tools/fundal.py)

export const MPP = 55893; // metri pe pixel la zoom 0, la latitudinea Bucureștiului
const lat = (f = 1, extra = 0): any => ['interpolate', ['exponential', 2], ['zoom'], ...[10, 20].flatMap(z => [z, ['*', ['+', ['get', 'w'], extra], f * 2 ** z / MPP]])];
const met = (m: number, min = 0): any => ['interpolate', ['exponential', 2], ['zoom'], 10, Math.max(min, m * 2 ** 10 / MPP), 13, Math.max(min, m * 2 ** 13 / MPP), 15, Math.max(min, m * 2 ** 15 / MPP), 20, m * 2 ** 20 / MPP];
export const FC = (features: GeoJSON.Feature[] = []): GeoJSON.FeatureCollection => ({ type: 'FeatureCollection', features });
export const line = (p: P[], properties = {}): GeoJSON.Feature => ({ type: 'Feature', properties, geometry: { type: 'LineString', coordinates: p } });
const casa = (T: Tema): any => ['match', ['get', 't'], 0, T.casa[0], 1, T.casa[1], 2, T.casa[2], T.casa[3]];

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
    { id: 'izo', type: 'line', source: 'izo', layout: rot, paint: { 'line-color': T.cerc[1], 'line-width': ['interpolate', ['exponential', 2], ['zoom'], 12, ['match', ['get', 'k'], 0, 1.6, .7], 14, ['match', ['get', 'k'], 0, 3.6, 1.2], 16, ['match', ['get', 'k'], 0, 8.5, 2.6], 18, ['match', ['get', 'k'], 0, 26, 8]] } },
    { id: 'umbre', type: 'fill', ...oras, 'source-layer': 'umbre', minzoom: T.casaMin ?? 0, paint: { 'fill-color': T.umbra, 'fill-opacity': T.umbraO, 'fill-antialias': false } },
    // aceleași clădiri, plate, pentru harta văzută de sus
    { id: 'plat', type: 'fill', ...oras, 'source-layer': 'cladiri', minzoom: T.casaMin ?? 13, layout: { visibility: 'none' }, paint: { 'fill-color': casa(T), 'fill-outline-color': T.margine, 'fill-opacity': T.fundal === 'satelit.webp' ? .28 : 1 } },
    { id: 'linii', type: 'line', source: 'linii', layout: rot, paint: { 'line-color': ['get', 'c'], 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 3.5, 15, 7], 'line-offset': ['get', 'o'] } },
    { id: 'ruta-parcurs', type: 'line', source: 'ruta', filter: ['==', ['get', 'k'], 'gata'], layout: rot, paint: { 'line-color': T.sina, 'line-width': met(5, 4) } },
    { id: 'ruta', type: 'line', source: 'ruta', filter: ['==', ['get', 'k'], 'drum'], layout: rot, paint: { 'line-color': T.ruta, 'line-width': met(6, 6) } },
    { id: 'cladiri', type: 'fill-extrusion', ...oras, 'source-layer': 'cladiri', minzoom: T.casaMin ?? 0, paint: { 'fill-extrusion-color': casa(T), 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-vertical-gradient': true, 'fill-extrusion-opacity': T.casaO ?? 1 } },
    { id: 'copaci', type: 'fill-extrusion', ...oras, 'source-layer': 'copaci', minzoom: 15.2, paint: { 'fill-extrusion-color': T.copac, 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-base': 1.6 } },
    // traseul se ghicește și prin clădiri, ca să nu-l pierzi după un bloc
    { id: 'ruta-peste', type: 'line', source: 'ruta', filter: ['==', ['get', 'k'], 'drum'], layout: rot, paint: { 'line-color': T.ruta, 'line-width': met(6, 6), 'line-opacity': .3 } },
    !!T.curbe && { id: 'curbe-nume', type: 'symbol', source: 'curbe', minzoom: 12.5, filter: ['==', ['%', ['get', 'm'], 10], 0], layout: { 'symbol-placement': 'line', 'text-field': ['concat', ['get', 'm'], ' m'], 'text-font': ['Mona Harta Semibold'], 'text-size': 11, 'symbol-spacing': 420 }, paint: { 'text-color': T.curbe, 'text-halo-color': T.halou, 'text-halo-width': 1.4 } },
    !!T.numeMari && { id: 'nume-mari', type: 'symbol', ...oras, 'source-layer': 'strazi', minzoom: 13, maxzoom: 15.4, filter: ['all', ['<', ['get', 'k'], 3], ['has', 'n']], layout: { ...nume, 'text-size': 11.5, 'symbol-spacing': 300 }, paint: numeP },
    { id: 'nume', type: 'symbol', ...oras, 'source-layer': 'strazi', minzoom: 15.4, filter: ['all', ['<', ['get', 'k'], 5], ['has', 'n']], layout: nume, paint: numeP },
    { id: 'ace', type: 'symbol', source: 'ace', layout: { 'icon-image': ['get', 'i'], 'icon-size': ['get', 's'], 'icon-anchor': 'bottom', 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'symbol-z-order': 'viewport-y', 'text-optional': true } },
    { id: 'etichete', type: 'symbol', source: 'ace', filter: ['has', 't'], layout: { 'text-field': ['get', 't'], 'text-font': ['Mona Harta Bold'], 'text-size': 13.5, // numele stă spre mijlocul ecranului, ca să nu iasă din el
      'text-variable-anchor-offset': ['match', ['get', 'd'], 1, ['literal', ['right', [-1.15, -2.1], 'top', [0, .5]]], 0, ['literal', ['left', [1.15, -2.1], 'top', [0, .5]]], ['literal', ['left', [1.15, -2.1], 'top', [0, .5], 'right', [-1.15, -2.1]]]] as any, 'text-justify': 'auto', 'text-max-width': 10, 'icon-image': 'cutie', 'icon-text-fit': 'both', 'icon-text-fit-padding': [3, 6, 3, 6], 'symbol-sort-key': ['get', 'r'], 'text-padding': 5, 'icon-padding': 3 }, paint: { 'text-color': '#12141C' } },
    { id: 'eu', type: 'symbol', source: 'eu', layout: { 'icon-image': 'gol', 'icon-anchor': 'bottom', 'icon-allow-overlap': true, 'icon-padding': 2 }, paint: { 'icon-opacity': 0 } },
  ];
  return {
    version: 8, light: { anchor: 'map', color: '#FFFFFF', intensity: .3, position: [1.3, 235, 42] }, transition: { duration: 0, delay: 0 },
    sources: {
      oras: { type: 'vector', tiles: ['oras://{z}/{x}/{y}'], minzoom: 11, maxzoom: 14, bounds: zona as any }, izo: geo(), linii: geo(), ruta: geo(), ace: geo(), eu: geo(),
      ...(T.fundal ? { fundal: { type: 'image' as const, url: url('fundal/' + T.fundal), coordinates: [[w, n], [e, n], [e, s], [w, s]] as any } } : {}),
      ...(T.curbe ? { curbe: { type: 'geojson' as const, data: url('fundal/curbe.json') } } : {}),
    },
    layers: L.filter(x => x) as ml.LayerSpecification[],
  };
}
