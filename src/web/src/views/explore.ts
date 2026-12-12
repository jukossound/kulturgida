// Explorar: filtros, lista y mapa. Los filtros viven en la dirección, así que se pueden compartir
// y el botón "atrás" del navegador funciona.
import { api, ApiError } from '../api';
import { eventCard } from '../card';
import { h, toast } from '../dom';
import { errorMessage } from '../errors';
import { addDays, isoDate, text, weekend } from '../format';
import { t } from '../i18n';
import type { View } from '../main';
import { EventMap, groupByPlace } from '../map';
import { session } from '../session';
import type { Counted, EventPage, MapPlace } from '../types';
import { withLogin } from './login';

const FILTERS = ['q', 'mode', 'from', 'to', 'category', 'town', 'free', 'venue', 'near', 'radius'];

export function exploreView(initial: URLSearchParams): View {
  let query = clean(initial);
  let page = 1;
  let request = new AbortController();

  // --- Buscador
  const search = h('input', { type: 'search', placeholder: t('searchPlaceholder'), 'aria-label': t('search'), maxlength: 200 });
  const meaning = h('input', { type: 'checkbox', onchange: () => { if (query.get('q')) set({ mode: meaning.checked ? 'meaning' : null }); } });
  const askButton = h('button', { type: 'button', class: 'gold', title: t('askHint'), onclick: () => withLogin(ask) }, t('askAi'));
  const searchForm = h('form', {
    class: 'search', role: 'search',
    onsubmit: (event: SubmitEvent) => {
      event.preventDefault();
      set({ q: search.value.trim() || null, mode: meaning.checked ? 'meaning' : null });
    },
  }, search, h('button', { class: 'primary' }, t('search')), askButton);

  // --- Filtros
  const from = h('input', { type: 'date', onchange: () => set({ from: from.value || null }) });
  const to = h('input', { type: 'date', onchange: () => set({ to: to.value || null }) });
  const category = h('select', { onchange: () => set({ category: category.value || null }) });
  const town = h('select', { onchange: () => set({ town: town.value || null, venue: null }) });
  const quick = h('div', { class: 'chips' });
  const toggles = h('div', { class: 'chips' });

  // --- Resultados
  const count = h('p', { class: 'count', role: 'status' });
  const list = h('div', { class: 'cards' });
  const more = h('button', { class: 'wide', onclick: () => void load(page + 1) }, t('more'));
  // Se filtra por el punto y no por el local: a veces la fuente escribe el mismo sitio de varias formas.
  const map = new EventMap(({ coordinates: [lon, lat] }: MapPlace) =>
    set({ near: `${lat},${lon}`, radius: '0.05', town: null, venue: null }));

  const body = h('div', { class: 'explore-body', 'data-show': 'list' });
  const tabs = (['list', 'map'] as const).map((name) =>
    h('button', { class: 'chip', 'aria-pressed': String(name === 'list'), onclick: () => showTab(name) }, t(name)));
  function showTab(name: 'list' | 'map') {
    body.dataset.show = name;
    tabs.forEach((b, i) => b.setAttribute('aria-pressed', String((i === 0) === (name === 'list'))));
    map.resize();
  }

  body.append(h('section', { class: 'results' }, list, more), h('section', { class: 'map-panel' }, map.element));
  const element = h('div', { class: 'explore' },
    h('section', { class: 'hero' },
      h('h1', {}, t('heroTitle')),
      searchForm,
      h('label', { class: 'meaning', title: t('byMeaningHelp') }, meaning, ` ${t('byMeaning')}`, h('small', {}, t('byMeaningHelp')))),
    h('section', { class: 'filters', 'aria-label': t('filters') },
      quick,
      h('label', {}, t('from'), from), h('label', {}, t('to'), to),
      h('label', {}, t('category'), category), h('label', {}, t('town'), town),
      toggles),
    h('div', { class: 'bar' }, count, h('div', { class: 'chips tabs' }, tabs)),
    body);

  /** Cambia algún filtro: solo toca la dirección, y el router nos llama a update(). */
  function set(changes: Record<string, string | string[] | null>) {
    const next = new URLSearchParams(query);
    for (const [name, value] of Object.entries(changes)) {
      next.delete(name);
      for (const v of [value ?? []].flat()) next.append(name, v);
    }
    if (!next.get('q')) next.delete('mode');
    location.hash = `#/explore?${next}`;
  }

  function drawFilters() {
    search.value = query.get('q') ?? '';
    meaning.checked = query.get('mode') === 'meaning';
    from.value = query.get('from') ?? '';
    to.value = query.get('to') ?? '';
    category.value = query.getAll('category').length === 1 ? query.get('category')! : '';
    town.value = query.getAll('town').length === 1 ? query.get('town')! : '';

    const chip = (label: string, active: boolean, onclick: () => void) =>
      h('button', { class: 'chip', 'aria-pressed': String(active), onclick }, label);
    const range = (label: string, start: string | null, end: string | null) =>
      chip(label, query.get('from') === start && query.get('to') === end, () => set({ from: start, to: end }));
    const [saturday, sunday] = weekend();
    quick.replaceChildren(
      range(t('anyDate'), null, null), range(t('today'), isoDate(), isoDate()),
      range(t('weekend'), saturday, sunday), range(t('week'), isoDate(), addDays(7)));

    const nearMe = query.has('near') && !query.has('radius'); // con radio es un punto elegido en el mapa
    const preferences = session.user?.preferences;
    const hasPreferences = !!preferences && preferences.categories.length + preferences.towns.length > 0;
    toggles.replaceChildren(
      chip(t('free'), query.get('free') === 'true', () => set({ free: query.get('free') ? null : 'true' })),
      chip(t('nearMe'), nearMe, () => (nearMe ? set({ near: null }) : locate())),
      ...(hasPreferences
        ? [chip(t('forMe'), false, () => set({ category: preferences.categories, town: preferences.towns, venue: null, near: null, radius: null }))]
        : []),
      ...([...query.keys()].length ? [h('button', { class: 'link', onclick: () => (location.hash = '#/explore') }, t('clear'))] : []));
  }

  function locate() {
    navigator.geolocation.getCurrentPosition(
      // Tres decimales (unos 100 m) bastan para buscar cerca y no revelan el portal exacto.
      ({ coords }) => set({ near: `${coords.latitude.toFixed(3)},${coords.longitude.toFixed(3)}`, radius: null, town: null, venue: null }),
      () => toast(t('errorLocation')), { timeout: 8000 });
  }

  /** La IA convierte la frase en filtros; la búsqueda la sigue haciendo el catálogo. */
  async function ask() {
    const phrase = search.value.trim();
    if (!phrase) return toast(t('askHint'));
    askButton.disabled = true;
    askButton.textContent = '…';
    try {
      const filters = await api.ask(phrase);
      const next = new URLSearchParams();
      for (const [name, value] of Object.entries(filters)) if (value) next.set(name, String(value));
      location.hash = `#/explore?${next}`;
    } catch (error) {
      toast(error instanceof ApiError && [502, 503].includes(error.status) ? t('errorAi') : errorMessage(error));
    } finally {
      askButton.disabled = false;
      askButton.textContent = t('askAi');
    }
  }

  async function load(nextPage: number) {
    request.abort(); // si se cambia de filtro antes de que responda, la petición vieja se descarta
    request = new AbortController();
    const { signal } = request;
    const params = new URLSearchParams(query);
    const byMeaning = params.get('mode') === 'meaning';
    params.delete('mode');
    if (nextPage === 1) element.classList.add('loading');

    try {
      let result: EventPage;
      if (byMeaning) {
        result = await api.meaning(params, signal);
        map.show(groupByPlace(result.items));
      } else {
        params.set('page', String(nextPage));
        params.set('limit', '24');
        if (params.get('q')) params.set('sort', 'relevance');
        const [events, places] = await Promise.all([
          api.events(params, signal),
          nextPage === 1 ? api.map(query, signal) : null,
        ]);
        result = events;
        if (places) map.show(places);
      }
      page = nextPage;
      if (page === 1) list.replaceChildren();
      list.append(...result.items.map((event) => eventCard(event)));
      count.replaceChildren(h('strong', {}, result.total.toLocaleString()), ` ${t('results')}`);
      if (!result.total) list.append(h('p', { class: 'empty' }, t('noResults')));
      more.hidden = page >= result.pages;
    } catch (error) {
      if (signal.aborted) return;
      count.textContent = '';
      more.hidden = true;
      list.replaceChildren(h('div', { class: 'empty' },
        h('p', {}, errorMessage(error)), h('button', { onclick: () => void load(1) }, t('retry'))));
    }
    if (!signal.aborted) element.classList.remove('loading');
  }

  async function loadOptions() {
    const fill = (select: HTMLSelectElement, all: string, options: Counted[]) => {
      select.replaceChildren(h('option', { value: '' }, all),
        ...options.map((o) => h('option', { value: o.slug }, `${text(o)} (${o.count})`)));
    };
    const [categories, towns] = await Promise.all([api.categories(), api.towns()]);
    fill(category, t('all'), categories);
    fill(town, t('allTowns'), towns.sort((a, b) => text(a).localeCompare(text(b))));
    drawFilters();
  }

  drawFilters();
  void load(1);
  loadOptions().catch(() => undefined); // sin opciones se puede buscar igual

  return {
    element,
    update(next) {
      const cleaned = clean(next);
      if (cleaned.toString() === query.toString()) return;
      query = cleaned;
      drawFilters();
      void load(1);
    },
    shown: () => map.resize(),
  };
}

/** Se queda solo con los filtros conocidos, por si la dirección trae otra cosa. */
function clean(params: URLSearchParams) {
  return new URLSearchParams([...params].filter(([name, value]) => FILTERS.includes(name) && value));
}
