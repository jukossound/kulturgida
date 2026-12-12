// Arranque de la SPA: cabecera, pie y rutas.
import 'leaflet/dist/leaflet.css';
import './style.css';
import { h, toast } from './dom';
import { errorMessage } from './errors';
import { getLanguage, type Key, languages, setLanguage, t } from './i18n';
import { session } from './session';
import type { Language } from './types';
import { agendaView } from './views/agenda';
import { assistantView } from './views/assistant';
import { eventView } from './views/event';
import { exploreView } from './views/explore';
import { openLogin } from './views/login';
import { api } from './api';

/** Una vista es un trozo de página. update() permite cambiarla sin volver a crearla. */
export interface View {
  element: HTMLElement;
  update?(query: URLSearchParams): void;
  shown?(): void;
}

const app = document.getElementById('app')!;
let explore: View | null = null; // se conserva: al volver de una ficha, el mapa sigue donde estaba
let exploreScroll = 0;
let navigation = 0;

async function createView(name: string, id: string, query: URLSearchParams): Promise<View> {
  if (name === 'event' && id) return eventView(id);
  if (name === 'assistant') return assistantView();
  if (name === 'agenda') return agendaView();
  if (explore) explore.update!(query);
  else explore = exploreView(query);
  return explore;
}

/** Lee la dirección (#/event/123) y muestra la vista que toca, sin recargar la página. */
async function route() {
  const mine = ++navigation;
  const [path = '', search = ''] = location.hash.slice(2).split('?');
  const [name = '', id = ''] = path.split('/');
  const leavingExplore = explore && app.contains(explore.element);
  if (leavingExplore) exploreScroll = scrollY;
  drawHeader(name || 'explore');

  let view: View;
  try {
    view = await createView(name, decodeURIComponent(id), new URLSearchParams(search));
  } catch (error) {
    view = {
      element: h('section', { class: 'page empty' },
        h('p', {}, errorMessage(error)),
        h('a', { class: 'button', href: '#/explore' }, t('explore'))),
    };
  }
  if (mine !== navigation) return; // mientras cargaba se ha ido a otra página
  if (app.firstElementChild === view.element) return;
  app.replaceChildren(view.element);
  view.shown?.();
  scrollTo(0, view === explore ? exploreScroll : 0);
}

function drawHeader(active: string) {
  const link = (name: string, key: Key) =>
    h('a', { href: `#/${name}`, 'aria-current': active === name ? 'page' : null }, t(key));
  const select = h('select', {
    'aria-label': t('language'),
    onchange: () => changeLanguage(select.value as Language),
  }, languages.map((l) => h('option', { value: l, selected: l === getLanguage() }, l.toUpperCase())));

  document.getElementById('header')!.replaceChildren(
    h('a', { class: 'brand', href: '#/explore' }, 'KulturGida'),
    h('nav', {}, link('explore', 'explore'), link('assistant', 'assistant'), link('agenda', 'agenda')),
    h('div', { class: 'account' },
      select,
      session.user
        ? h('button', { class: 'ghost', title: session.user.email, onclick: () => session.close() }, t('logout'))
        : h('button', { class: 'gold', onclick: () => openLogin() }, t('login'))),
  );
  document.getElementById('footer')!.replaceChildren(h('p', {}, t('sources'), ' ', h('a', { href: '/privacy.html' }, t('privacy'))));
}

function changeLanguage(language: Language) {
  setLanguage(language);
  if (session.user && session.user.language !== language) {
    api.updateMe({ language }).then((user) => session.updateUser(user)).catch(() => undefined);
  }
  redraw();
}

function redraw() {
  explore = null;
  app.replaceChildren();
  void route();
}

let userId = session.user?.id;
session.onChange(() => {
  if (session.user?.id === userId) return; // solo han cambiado sus preferencias
  userId = session.user?.id;
  if (session.user) {
    setLanguage(session.user.language);
    toast(t('welcome', { name: session.user.displayName }));
  }
  redraw();
});

setLanguage(getLanguage());
addEventListener('hashchange', () => void route());
void route();
