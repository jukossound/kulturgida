// Forma de los datos que devuelve la API (los mismos nombres que en OpenAPI).
export interface Text { es: string | null; eu: string | null }
export interface Named extends Text { slug: string }
export interface Counted extends Named { count: number }

export interface EventSummary {
  id: string;
  title: Text;
  category: Named;
  startDate: string;
  endDate: string;
  schedule: string | null;
  price: { text: string | null; min: number | null; isFree: boolean | null };
  municipality: Named | null;
  venueId: string | null;
  venueName: string | null;
  location: { coordinates: [number, number] } | null;
  locationPrecision: 'venue' | 'municipality' | null;
  images: string[];
  online: boolean;
}
export interface EventDetail extends EventSummary {
  description: Text;
  sourceUrl: string | null;
  purchaseUrl: string | null;
}
export interface EventPage { total: number; page: number; pages: number; items: EventSummary[] }

export interface MapPlace {
  coordinates: [number, number];
  precision: 'venue' | 'municipality';
  venueName: string | null;
  venueId: string | null;
  municipality: Named | null;
  count: number;
  events: { id: string; title: Text; startDate: string }[];
}
export interface Venue {
  id: string;
  name: string;
  wikidataId: string | null;
  wikidata: { description: Text; image: string | null; website: string | null; inceptionYear: number | null } | null;
}
export interface Review { id: number; rating: number; comment: string; author: string; createdAt: string }
export interface Reviews { average: number | null; count: number; items: Review[] }
export type SavedStatus = 'favorite' | 'going';
export interface FullEvent { event: EventDetail; venue: Venue | null; reviews: Reviews | null; savedStatus: SavedStatus | null }
export interface SavedEvent { eventId: string; status: SavedStatus; createdAt: string }

export type Language = 'es' | 'eu' | 'en';
export interface Preferences { categories: string[]; towns: string[] }
export interface User { id: string; email: string; displayName: string; language: Language; preferences: Preferences }

export interface Weather { max: number; min: number; rainProbability: number | null; code: number }
export interface ChatReply { conversationId: string; reply: string; events: EventSummary[] }
export interface SearchFilters { q?: string; category?: string; town?: string; from?: string; to?: string; free?: boolean }
