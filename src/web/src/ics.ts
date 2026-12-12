// Genera un archivo .ics, el formato estándar que entienden Google Calendar, Outlook y Apple.
import { h } from './dom';
import { place, text } from './format';
import type { EventSummary } from './types';

const escape = (value: string) => value.replace(/[\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');
const compact = (iso: string) => iso.replaceAll('-', '');

function nextDay(iso: string) {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return compact(date.toISOString().slice(0, 10));
}

/** El estándar pide líneas de 75 bytes como mucho; las largas continúan con un espacio delante. */
function fold(line: string) {
  const parts: string[] = [];
  let current = '';
  for (const char of line) {
    if (new TextEncoder().encode(current + char).length > 73) {
      parts.push(current);
      current = '';
    }
    current += char;
  }
  return [...parts, current].join('\r\n ');
}

export function toIcs(events: EventSummary[]): string {
  const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//KulturGida//ES'];
  for (const event of events) {
    const time = /^(\d{1,2}):(\d{2})$/.exec(event.schedule?.trim() ?? '');
    // Con una hora clara y un solo día se pone la hora; si no, ocupa el día entero.
    const timed = time && event.startDate === event.endDate;
    lines.push(
      'BEGIN:VEVENT', `UID:${event.id}@kulturgida`, `DTSTAMP:${stamp}`,
      ...(timed
        ? [`DTSTART:${compact(event.startDate)}T${time[1]!.padStart(2, '0')}${time[2]}00`, 'DURATION:PT2H']
        : [`DTSTART;VALUE=DATE:${compact(event.startDate)}`, `DTEND;VALUE=DATE:${nextDay(event.endDate)}`]),
      `SUMMARY:${escape(text(event.title))}`, `LOCATION:${escape(place(event))}`, 'END:VEVENT');
  }
  return [...lines, 'END:VCALENDAR', ''].map(fold).join('\r\n');
}

export function downloadIcs(events: EventSummary[], name: string) {
  const url = URL.createObjectURL(new Blob([toIcs(events)], { type: 'text/calendar' }));
  h('a', { href: url, download: `${name}.ics` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
