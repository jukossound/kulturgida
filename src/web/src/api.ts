// Única puerta de la web hacia el servidor: todo pasa por el gateway.
import { session } from './session';
import type {
  ChatReply, Counted, EventPage, EventSummary, FullEvent, MapPlace, Preferences, Review, SavedEvent, SavedStatus,
  SearchFilters, User, Weather,
} from './types';

const BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:8080/api/v1';

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function request<T>(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (session.token) headers.authorization = `Bearer ${session.token}`;

  let response: Response;
  try {
    response = await fetch(BASE + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError(0, 'network');
  }
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    // Con sesión abierta, un 401 significa que el token ha caducado.
    if (response.status === 401 && session.token) session.close();
    throw new ApiError(response.status, data?.error ?? data?.detail ?? `Error ${response.status}`);
  }
  return data as T;
}

interface Session { token: string; user: User }
const id = encodeURIComponent;

export const api = {
  events: (query: URLSearchParams, signal?: AbortSignal) => request<EventPage>('GET', `/events?${query}`, undefined, signal),
  map: (query: URLSearchParams, signal?: AbortSignal) => request<MapPlace[]>('GET', `/events/map?${query}`, undefined, signal),
  event: (eventId: string) => request<FullEvent>('GET', `/events/${id(eventId)}/full`),
  categories: () => request<Counted[]>('GET', '/categories'),
  towns: () => request<Counted[]>('GET', '/towns'),

  authConfig: () => request<{ googleClientId: string | null }>('GET', '/auth/config'),
  register: (email: string, password: string, displayName: string) =>
    request<Session>('POST', '/auth/register', { email, password, displayName }),
  login: (email: string, password: string) => request<Session>('POST', '/auth/login', { email, password }),
  google: (credential: string) => request<Session>('POST', '/auth/google', { credential }),

  me: () => request<User>('GET', '/me'),
  updateMe: (data: { language?: string; preferences?: Preferences }) => request<User>('PATCH', '/me', data),
  deleteMe: () => request<void>('DELETE', '/me'),
  agenda: () => request<SavedEvent[]>('GET', '/me/agenda'),
  save: (eventId: string, status: SavedStatus) => request<SavedEvent>('PUT', `/me/agenda/${id(eventId)}`, { status }),
  unsave: (eventId: string) => request<void>('DELETE', `/me/agenda/${id(eventId)}`),
  review: (eventId: string, rating: number, comment: string) =>
    request<Review>('PUT', `/events/${id(eventId)}/reviews/mine`, { rating, comment }),

  similar: (eventId: string) => request<EventSummary[]>('GET', `/events/${id(eventId)}/similar`),
  meaning: (query: URLSearchParams, signal?: AbortSignal) => request<EventPage>('GET', `/search?${query}`, undefined, signal),
  weather: (lat: number, lon: number, date: string) =>
    request<Weather | null>('GET', `/weather?lat=${lat}&lon=${lon}&date=${date}`),
  ask: (text: string) => request<SearchFilters>('POST', '/assistant/query', { text }),
  chat: (message: string, conversationId: string | null) =>
    request<ChatReply>('POST', '/assistant/chat', { message, conversationId }),
};
