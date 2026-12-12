// Fechas, precios y textos en el idioma elegido.
import { getLanguage, t } from './i18n';
import type { EventSummary, Text } from './types';

/** Los eventos solo vienen en euskera y castellano; en inglés se muestra el castellano. */
export function text(value: Text | null | undefined): string {
  if (!value) return '';
  return (getLanguage() === 'eu' ? value.eu ?? value.es : value.es ?? value.eu) ?? '';
}

/** Fecha local en formato AAAA-MM-DD (toISOString daría la de Londres, que de noche es otro día). */
export function isoDate(date = new Date()): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}
export const addDays = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return isoDate(date);
};
/** Este fin de semana: si hoy es domingo, solo hoy; si no, del próximo (o actual) sábado al domingo. */
export function weekend(): [string, string] {
  const day = new Date().getDay();
  return day === 0 ? [isoDate(), isoDate()] : [addDays(6 - day), addDays(7 - day)];
}

const locales = { es: 'es-ES', eu: 'eu-ES', en: 'en-GB' };
export const locale = () => locales[getLanguage()];

// Muchos navegadores no traen las fechas en euskera, así que se escriben aquí.
const basqueMonths = ['urtarrila', 'otsaila', 'martxoa', 'apirila', 'maiatza', 'ekaina', 'uztaila', 'abuztua', 'iraila', 'urria', 'azaroa', 'abendua'];
const basqueDays = ['ig', 'al', 'ar', 'az', 'og', 'or', 'lr'];

export function day(iso: string): string {
  const date = new Date(`${iso}T12:00:00`);
  const otherYear = date.getFullYear() !== new Date().getFullYear();
  if (getLanguage() === 'eu') {
    const month = basqueMonths[date.getMonth()]!.slice(0, 3);
    return `${basqueDays[date.getDay()]}, ${otherYear ? `${date.getFullYear()} ` : ''}${month} ${date.getDate()}`;
  }
  return new Intl.DateTimeFormat(locale(), {
    weekday: 'short', day: 'numeric', month: 'short', ...(otherYear && { year: 'numeric' }),
  }).format(date);
}

export function monthName(date: Date): string {
  if (getLanguage() === 'eu') return `${date.getFullYear()}ko ${basqueMonths[date.getMonth()]}`;
  return new Intl.DateTimeFormat(locale(), { month: 'long', year: 'numeric' }).format(date);
}

/** Iniciales de los días, de lunes a domingo. */
export function weekdayInitials(): string[] {
  if (getLanguage() === 'eu') return [...basqueDays.slice(1), basqueDays[0]!];
  // El 1 de enero de 2024 fue lunes.
  return Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(locale(), { weekday: 'narrow' }).format(new Date(2024, 0, 1 + i)));
}

export function when(event: EventSummary): string {
  const today = isoDate();
  if (event.startDate === event.endDate) {
    return event.startDate === today ? t('today') : event.startDate === addDays(1) ? t('tomorrow') : day(event.startDate);
  }
  return event.startDate <= today ? `${t('until')} ${day(event.endDate)}` : `${day(event.startDate)} – ${day(event.endDate)}`;
}

export function price(event: EventSummary): string {
  if (event.price.isFree) return t('free');
  return event.price.text ?? t('priceUnknown');
}
export const place = (event: EventSummary) =>
  [event.venueName, text(event.municipality)].filter(Boolean).join(', ') || (event.online ? 'Online' : '');
