// Ficha de un evento. El gateway junta en una sola respuesta evento, local, reseñas y mi estado.
import { api } from '../api';
import { eventCard, picture } from '../card';
import { h, safeUrl, toast } from '../dom';
import { errorMessage } from '../errors';
import { addDays, day, isoDate, locale, place, price, text, when } from '../format';
import { t } from '../i18n';
import { downloadIcs } from '../ics';
import type { View } from '../main';
import { miniMap } from '../map';
import { session } from '../session';
import type { FullEvent, Reviews, SavedStatus, Venue } from '../types';
import { openLogin, withLogin } from './login';

export async function eventView(id: string): Promise<View> {
  const { event, venue, reviews, savedStatus }: FullEvent = await api.event(id);
  const map = event.location ? miniMap(event) : null;
  const link = (url: string | null, label: string, style = '') => {
    const href = safeUrl(url);
    return href && h('a', { class: `button ${style}`, href, target: '_blank', rel: 'noopener' }, label);
  };

  const side = h('aside', {},
    map && h('section', { class: 'panel' },
      map.element,
      h('p', {}, place(event)),
      event.locationPrecision === 'municipality' && h('small', {}, t('approximate'))));
  const similar = h('section', { class: 'similar', hidden: true });

  const element = h('article', { class: 'page event' },
    h('button', { class: 'link', onclick: () => (history.length > 1 ? history.back() : (location.hash = '#/explore')) }, `← ${t('back')}`),
    h('div', { class: 'event-head' },
      picture(event.images[0], text(event.category), event.category.slug),
      h('div', {},
        h('p', { class: 'tags' }, h('span', {}, text(event.category)),
          h('span', { class: event.price.isFree ? 'free' : '' }, price(event))),
        h('h1', {}, text(event.title)),
        h('p', { class: 'when' }, when(event), event.schedule ? ` · ${event.schedule}` : ''),
        h('p', { class: 'where' }, place(event)),
        saveButtons(event.id, savedStatus),
        h('div', { class: 'actions' },
          link(event.purchaseUrl, t('buy'), 'gold'),
          link(event.sourceUrl, t('source')),
          h('button', { onclick: () => downloadIcs([event], `kulturgida-${event.id}`) }, t('addCalendar'))))),
    h('div', { class: 'event-body' },
      h('div', {},
        text(event.description) && h('section', {},
          h('h2', {}, t('about')),
          text(event.description).split('\n').map((line) => h('p', {}, line))),
        reviewsSection(event.id, reviews)),
      side),
    similar);

  const venueBox = venue && venuePanel(venue);
  if (venueBox) side.append(venueBox);

  // El tiempo y los similares son un extra: llegan después y, si fallan, la ficha no se entera.
  const date = event.startDate < isoDate() ? isoDate() : event.startDate;
  if (event.location && date <= addDays(14)) {
    const [lon, lat] = event.location.coordinates;
    api.weather(lat, lon, date).then((w) => w && side.prepend(h('section', { class: 'panel weather' },
      h('span', { class: 'icon', 'aria-hidden': 'true' }, weatherIcon(w.code)),
      h('div', {},
        h('strong', {}, `${Math.round(w.max)}° / ${Math.round(w.min)}°`),
        h('p', {}, `${t('weather')}, ${day(date)}`),
        w.rainProbability !== null && h('small', {}, `${w.rainProbability}% ${t('rain')} · Open-Meteo`))))).catch(() => undefined);
  }
  api.similar(id).then((events) => {
    if (!events.length) return;
    similar.hidden = false;
    similar.append(h('h2', {}, t('similar')), h('div', { class: 'cards' }, events.map((e) => eventCard(e))));
  }).catch(() => undefined);

  return { element, shown: () => map?.resize() };
}

function saveButtons(eventId: string, initial: SavedStatus | null) {
  let status = initial;
  const box = h('div', { class: 'actions' });
  async function choose(next: SavedStatus) {
    try {
      if (status === next) {
        await api.unsave(eventId);
        status = null;
        toast(t('removed'));
      } else {
        status = (await api.save(eventId, next)).status;
      }
      draw();
    } catch (error) {
      toast(errorMessage(error));
    }
  }
  const button = (value: SavedStatus, off: string, on: string) => {
    const active = status === value;
    return h('button', { class: active ? 'primary' : '', 'aria-pressed': String(active), onclick: () => withLogin(() => void choose(value)) },
      active ? on : off);
  };
  const draw = () => box.replaceChildren(
    button('going', t('go'), `✓ ${t('going')}`), button('favorite', `♡ ${t('save')}`, `♥ ${t('saved')}`));
  draw();
  return box;
}

function venuePanel(venue: Venue) {
  const facts = venue.wikidata;
  if (!facts) return null;
  const image = safeUrl(facts.image);
  const website = safeUrl(facts.website);
  return h('section', { class: 'panel venue' },
    h('h2', {}, t('aboutVenue')),
    // Commons sirve la foto reducida si se le pide un ancho: no hace falta bajar el original.
    image && h('img', { src: `${image}?width=500`, alt: venue.name, loading: 'lazy' }),
    h('strong', {}, venue.name),
    text(facts.description) && h('p', {}, text(facts.description)),
    facts.inceptionYear && h('p', {}, `${t('since')} ${facts.inceptionYear}`),
    website && h('p', {}, h('a', { href: website, target: '_blank', rel: 'noopener' }, t('website'))),
    h('small', {}, h('a', { href: `https://www.wikidata.org/wiki/${venue.wikidataId}`, target: '_blank', rel: 'noopener' }, t('wikidataCredit'))));
}

const stars = (rating: number) => '★'.repeat(rating) + '☆'.repeat(5 - rating);

function reviewsSection(eventId: string, initial: Reviews | null) {
  const section = h('section', { class: 'reviews' });
  if (!initial) return section; // el servicio de usuarios no responde: la ficha se ve sin reseñas

  const draw = ({ average, count, items }: Reviews) => {
    let rating = 0;
    const comment = h('textarea', { maxlength: 1000, rows: 3 });
    const choices = [1, 2, 3, 4, 5].map((n) =>
      h('input', { type: 'radio', name: 'rating', value: n, 'aria-label': `${n}/5`, required: true, onchange: () => { rating = n; } }));
    const form = h('form', {
      onsubmit: async (event: SubmitEvent) => {
        event.preventDefault();
        try {
          await api.review(eventId, rating, comment.value);
          toast(t('published'));
          const fresh = await api.event(eventId);
          if (fresh.reviews) draw(fresh.reviews);
        } catch (error) {
          toast(errorMessage(error));
        }
      },
    }, h('fieldset', { class: 'stars' }, h('legend', {}, t('yourRating')), choices),
      h('label', {}, t('comment'), comment), h('button', { class: 'primary' }, t('publish')));

    section.replaceChildren(
      h('h2', {}, t('reviews'), average !== null ? ` · ★ ${average.toLocaleString(locale(), { maximumFractionDigits: 1 })} (${count})` : ''),
      ...(items.length
        ? items.map((r) => h('div', { class: 'review' },
            h('p', {}, h('span', { class: 'gold-text', role: 'img', 'aria-label': `${r.rating}/5` }, stars(r.rating)), ' ', h('strong', {}, r.author), ' ',
              h('small', {}, new Date(r.createdAt).toLocaleDateString(locale()))),
            r.comment && h('p', {}, r.comment)))
        : [h('p', {}, t('noReviews'))]),
      session.token ? form : h('button', { onclick: () => openLogin() }, t('loginToReview')));
  };
  draw(initial);
  return section;
}

/** Códigos del tiempo de la Organización Meteorológica Mundial, que es lo que da Open-Meteo. */
function weatherIcon(code: number) {
  if (code === 0) return '☀️';
  if (code <= 2) return '🌤️';
  if (code <= 48) return '☁️';
  if (code <= 67 || (code >= 80 && code <= 82)) return '🌧️';
  if (code <= 86) return '🌨️';
  return '⛈️';
}
