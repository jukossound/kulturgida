// Mapa con Leaflet y OpenStreetMap. Cada círculo es un lugar; cuanto más grande, más eventos.
import L from 'leaflet';
import { h } from './dom';
import { day, text } from './format';
import { t } from './i18n';
import type { EventSummary, MapPlace } from './types';

// En GeoJSON va primero la longitud; en Leaflet, la latitud.
const latLng = ([lon, lat]: [number, number]): L.LatLngTuple => [lat, lon];

function baseMap(element: HTMLElement, options: L.MapOptions = {}) {
  const map = L.map(element, options);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);
  return map;
}

export class EventMap {
  readonly element = h('div', { class: 'map' });
  private map = baseMap(this.element, { preferCanvas: true }).setView([43.0, -2.4], 9);
  private layer = L.layerGroup().addTo(this.map);
  private pendingBounds: L.LatLngBounds | null = null;

  constructor(private onSelect: (place: MapPlace) => void) {
    const legend = new L.Control({ position: 'bottomleft' });
    legend.onAdd = () => h('div', { class: 'legend' },
      h('span', { class: 'dot exact' }), t('exactPlace'), h('span', { class: 'dot' }), t('townCentre'));
    legend.addTo(this.map);
  }

  show(places: MapPlace[]) {
    this.layer.clearLayers();
    for (const place of places) {
      L.circleMarker(latLng(place.coordinates), {
        radius: Math.min(5 + Math.sqrt(place.count) * 1.4, 22),
        color: '#13203f',
        weight: 1.5,
        fillColor: place.precision === 'venue' ? '#d9a441' : '#4a6a8f',
        fillOpacity: 0.75,
      }).bindPopup(() => this.popup(place)).addTo(this.layer);
    }
    if (places.length) {
      this.pendingBounds = L.latLngBounds(places.map((p) => latLng(p.coordinates)));
      this.resize();
    }
  }

  /** Leaflet necesita saber su tamaño real, que no existe mientras está oculto. */
  resize() {
    this.map.invalidateSize();
    if (this.pendingBounds && this.element.clientWidth) {
      this.map.fitBounds(this.pendingBounds, { padding: [30, 30], maxZoom: 14 });
      this.pendingBounds = null;
    }
  }

  private popup(place: MapPlace) {
    const exact = place.precision === 'venue';
    return h('div', { class: 'popup' },
      h('strong', {}, exact ? place.venueName : text(place.municipality)),
      !exact && h('small', {}, t('approximate')),
      h('ul', {}, place.events.map((e) =>
        h('li', {}, h('a', { href: `#/event/${encodeURIComponent(e.id)}` }, text(e.title)), ` ${day(e.startDate)}`))),
      place.count > place.events.length &&
        h('button', { class: 'small', onclick: () => { this.map.closePopup(); this.onSelect(place); } },
          `${t('seeEvents')} (${place.count})`));
  }
}

/** Agrupa una lista de eventos por punto, igual que hace el servidor en /events/map. */
export function groupByPlace(events: EventSummary[]): MapPlace[] {
  const places = new Map<string, MapPlace>();
  for (const e of events) {
    if (!e.location) continue;
    const key = e.location.coordinates.join();
    const place = places.get(key) ?? {
      coordinates: e.location.coordinates, precision: e.locationPrecision ?? 'municipality',
      venueName: e.venueName, venueId: e.venueId, municipality: e.municipality, count: 0, events: [],
    };
    place.count += 1;
    if (place.events.length < 4) place.events.push({ id: e.id, title: e.title, startDate: e.startDate });
    places.set(key, place);
  }
  return [...places.values()];
}

export function miniMap(event: EventSummary) {
  const element = h('div', { class: 'map mini' });
  const point = latLng(event.location!.coordinates);
  const exact = event.locationPrecision === 'venue';
  const map = baseMap(element, { scrollWheelZoom: false }).setView(point, exact ? 16 : 12);
  L.circleMarker(point, { radius: 11, color: '#13203f', weight: 2, fillColor: exact ? '#d9a441' : '#4a6a8f', fillOpacity: 0.8 }).addTo(map);
  return { element, resize: () => map.invalidateSize() };
}
