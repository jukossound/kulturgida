// Mi agenda: calendario del mes, eventos a los que voy, favoritos y preferencias.
import { api } from '../api';
import { eventCard } from '../card';
import { h, toast } from '../dom';
import { errorMessage } from '../errors';
import { isoDate, locale, text } from '../format';
import { t } from '../i18n';
import { downloadIcs } from '../ics';
import type { View } from '../main';
import { session } from '../session';
import type { Counted, EventSummary, SavedEvent } from '../types';
import { openLogin } from './login';

export async function agendaView(): Promise<View> {
  if (!session.token) {
    openLogin(t('loginNeeded'));
    return {
      element: h('section', { class: 'page empty' }, h('h1', {}, t('agenda')), h('p', {}, t('loginNeeded')),
        h('button', { class: 'primary', onclick: () => openLogin() }, t('login'))),
    };
  }
  const element = h('div', { class: 'page agenda' });
  const [saved, categories, towns] = await Promise.all([api.agenda(), api.categories(), api.towns()]);
  // La agenda guarda solo identificadores; los datos de cada evento se piden al catálogo.
  const ids = saved.map((s) => s.eventId).join(',');
  const events = ids ? (await api.events(new URLSearchParams({ ids, limit: '500' }))).items : [];
  const byId = new Map(events.map((e) => [e.id, e]));
  let items = saved;

  async function remove(item: SavedEvent) {
    try {
      await api.unsave(item.eventId);
      items = items.filter((i) => i !== item);
      toast(t('removed'));
      draw();
    } catch (error) {
      toast(errorMessage(error));
    }
  }

  function section(title: string, status: SavedEvent['status']) {
    const mine = items.filter((i) => i.status === status);
    if (!mine.length) return null;
    const date = (i: SavedEvent) => byId.get(i.eventId)?.startDate ?? '9999';
    return h('section', {}, h('h2', {}, `${title} (${mine.length})`),
      h('div', { class: 'cards' }, mine.sort((a, b) => date(a).localeCompare(date(b))).map((item) => {
        const event = byId.get(item.eventId);
        const button = h('button', { class: 'small', onclick: () => void remove(item) }, t('remove'));
        return event ? eventCard(event, button) : h('article', { class: 'card gone' }, h('p', {}, t('gone')), button);
      })));
  }

  function draw() {
    const going = items.filter((i) => i.status === 'going').flatMap((i) => byId.get(i.eventId) ?? []);
    element.replaceChildren(
      h('div', { class: 'title-row' }, h('h1', {}, t('agenda')),
        going.length > 0 && h('button', { onclick: () => downloadIcs(going, 'kulturgida') }, t('exportCalendar'))),
      ...(items.length
        ? [calendar(going), section(t('plans'), 'going'), section(t('favorites'), 'favorite')].filter((x) => x !== null)
        : [h('p', { class: 'empty' }, t('emptyAgenda'))]),
      preferences(categories, towns));
  }
  draw();
  return { element };
}

function calendar(events: EventSummary[]) {
  const box = h('section', { class: 'calendar' });
  const month = new Date();
  month.setDate(1);
  const draw = () => {
    const year = month.getFullYear();
    const index = month.getMonth();
    const blanks = (month.getDay() + 6) % 7; // la semana empieza en lunes
    const days = new Date(year, index + 1, 0).getDate();
    const weekday = new Intl.DateTimeFormat(locale(), { weekday: 'narrow' });
    const move = (step: number) => () => { month.setMonth(index + step); draw(); };
    box.replaceChildren(
      h('div', { class: 'title-row' },
        h('button', { class: 'small', 'aria-label': '-1', onclick: move(-1) }, '‹'),
        h('strong', {}, new Intl.DateTimeFormat(locale(), { month: 'long', year: 'numeric' }).format(month)),
        h('button', { class: 'small', 'aria-label': '+1', onclick: move(1) }, '›')),
      h('div', { class: 'grid' },
        // El 1 de enero de 2024 fue lunes: sirve para sacar las iniciales de los días.
        Array.from({ length: 7 }, (_, i) => h('span', { class: 'head' }, weekday.format(new Date(2024, 0, 1 + i)))),
        Array.from({ length: blanks }, () => h('span')),
        Array.from({ length: days }, (_, i) => {
          const date = isoDate(new Date(year, index, i + 1));
          const todays = events.filter((e) => e.startDate <= date && e.endDate >= date);
          return h('div', { class: `day${date === isoDate() ? ' today' : ''}` }, i + 1,
            todays.slice(0, 3).map((e) => h('a', { href: `#/event/${encodeURIComponent(e.id)}`, title: text(e.title) }, text(e.title))));
        })));
  };
  draw();
  return box;
}

function preferences(categories: Counted[], towns: Counted[]) {
  const chosen = new Set(session.user!.preferences.categories);
  const myTowns = new Set(session.user!.preferences.towns);
  const townName = (slug: string) => text(towns.find((x) => x.slug === slug)) || slug;

  const categoryChips = h('div', { class: 'chips' }, categories.map((c) => {
    const chip = h('button', { class: 'chip', 'aria-pressed': String(chosen.has(c.slug)), onclick: () => {
      if (!chosen.delete(c.slug)) chosen.add(c.slug);
      chip.setAttribute('aria-pressed', String(chosen.has(c.slug)));
    } }, text(c));
    return chip;
  }));
  const townChips = h('div', { class: 'chips' });
  const add = h('select', { 'aria-label': t('addTown'), onchange: () => { if (add.value) myTowns.add(add.value); add.value = ''; drawTowns(); } },
    h('option', { value: '' }, t('addTown')),
    towns.sort((a, b) => text(a).localeCompare(text(b))).map((x) => h('option', { value: x.slug }, text(x))));
  function drawTowns() {
    townChips.replaceChildren(...[...myTowns].map((slug) =>
      h('button', { class: 'chip', 'aria-pressed': 'true', title: t('remove'), onclick: () => { myTowns.delete(slug); drawTowns(); } }, `${townName(slug)} ×`)), add);
  }
  drawTowns();

  const remove = h('button', { class: 'link danger', onclick: async () => {
    if (!remove.dataset.sure) {
      remove.dataset.sure = 'yes';
      remove.textContent = t('deleteConfirm');
      return;
    }
    try {
      await api.deleteMe();
      session.close();
      toast(t('accountDeleted'));
    } catch (error) {
      toast(errorMessage(error));
    }
  } }, t('deleteAccount'));

  return h('section', { class: 'panel preferences' },
    h('h2', {}, t('preferences')), h('p', {}, t('preferencesHelp')),
    h('h3', {}, t('category')), categoryChips, h('h3', {}, t('town')), townChips,
    h('div', { class: 'actions' },
      h('button', { class: 'primary', onclick: async () => {
        try {
          session.updateUser(await api.updateMe({ preferences: { categories: [...chosen], towns: [...myTowns] } }));
          toast(t('preferencesSaved'));
        } catch (error) {
          toast(errorMessage(error));
        }
      } }, t('savePreferences')), remove));
}
