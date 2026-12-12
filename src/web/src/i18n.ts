// Textos de la interfaz en los tres idiomas.
import type { Language } from './types';

const texts = {
  explore: ['Explorar', 'Esploratu', 'Explore'],
  assistant: ['Asistente', 'Laguntzailea', 'Assistant'],
  agenda: ['Mi agenda', 'Nire agenda', 'My agenda'],
  login: ['Entrar', 'Sartu', 'Log in'],
  logout: ['Salir', 'Irten', 'Log out'],
  register: ['Crear cuenta', 'Sortu kontua', 'Sign up'],
  language: ['Idioma', 'Hizkuntza', 'Language'],
  heroTitle: ['¿Qué hacemos?', 'Zer egingo dugu?', 'What shall we do?'],
  searchPlaceholder: ['Jazz, marionetas, una sala…', 'Jazza, txotxongiloak, areto bat…', 'Jazz, puppets, a venue…'],
  search: ['Buscar', 'Bilatu', 'Search'],
  askAi: ['Buscar con IA', 'Bilatu AA bidez', 'Search with AI'],
  askHint: ['Escribe una frase: «teatro gratis en Bilbao este finde»', 'Idatzi esaldi bat: «doako antzerkia Bilbon asteburuan»', 'Type a sentence: “free theatre in Bilbao this weekend”'],
  byMeaning: ['Por significado', 'Esanahiaren arabera', 'By meaning'],
  byMeaningHelp: ['Encuentra eventos parecidos aunque no contengan las mismas palabras', 'Antzeko ekitaldiak aurkitzen ditu, hitz berberak izan ez arren', 'Finds related events even if the words differ'],
  anyDate: ['Cualquier día', 'Edozein egun', 'Any day'],
  today: ['Hoy', 'Gaur', 'Today'],
  tomorrow: ['Mañana', 'Bihar', 'Tomorrow'],
  weekend: ['Este finde', 'Asteburu hau', 'This weekend'],
  week: ['7 días', '7 egun', '7 days'],
  from: ['Desde', 'Noiztik', 'From'],
  to: ['Hasta', 'Noiz arte', 'To'],
  category: ['Categoría', 'Kategoria', 'Category'],
  town: ['Municipio', 'Udalerria', 'Town'],
  all: ['Todas', 'Guztiak', 'All'],
  allTowns: ['Todos', 'Guztiak', 'All'],
  free: ['Gratis', 'Doan', 'Free'],
  nearMe: ['Cerca de mí', 'Nigandik gertu', 'Near me'],
  forMe: ['Para mí', 'Niretzat', 'For me'],
  clear: ['Quitar filtros', 'Kendu iragazkiak', 'Clear filters'],
  filters: ['Filtros', 'Iragazkiak', 'Filters'],
  results: ['eventos', 'ekitaldi', 'events'],
  noResults: ['No hay eventos con esos filtros. Prueba con otras fechas o quita alguno.', 'Ez dago ekitaldirik iragazki horiekin. Probatu beste data batzuk edo kendu iragazkiren bat.', 'No events match those filters. Try other dates or remove one.'],
  more: ['Ver más', 'Ikusi gehiago', 'Show more'],
  list: ['Lista', 'Zerrenda', 'List'],
  map: ['Mapa', 'Mapa', 'Map'],
  seeEvents: ['Ver todos', 'Ikusi guztiak', 'See all'],
  approximate: ['Ubicación aproximada: centro del municipio', 'Gutxi gorabeherako kokapena: udalerriaren erdigunea', 'Approximate location: town centre'],
  until: ['Hasta el', 'Noiz arte:', 'Until'],
  priceUnknown: ['Precio sin indicar', 'Prezioa zehaztu gabe', 'Price not given'],
  back: ['Volver', 'Itzuli', 'Back'],
  save: ['Guardar', 'Gorde', 'Save'],
  saved: ['Guardado', 'Gordeta', 'Saved'],
  go: ['Voy a ir', 'Joango naiz', "I'll go"],
  going: ['¡Voy!', 'Banoa!', 'Going!'],
  removed: ['Quitado de tu agenda', 'Zure agendatik kenduta', 'Removed from your agenda'],
  buy: ['Entradas', 'Sarrerak', 'Tickets'],
  source: ['Web del evento', 'Ekitaldiaren webgunea', 'Event website'],
  addCalendar: ['Añadir al calendario', 'Gehitu egutegira', 'Add to calendar'],
  about: ['Sobre el evento', 'Ekitaldiari buruz', 'About the event'],
  aboutVenue: ['Sobre el local', 'Tokiari buruz', 'About the venue'],
  since: ['Desde', 'Noiztik:', 'Since'],
  website: ['Web oficial', 'Webgune ofiziala', 'Official website'],
  wikidataCredit: ['Datos y foto: Wikidata y Wikimedia Commons', 'Datuak eta argazkia: Wikidata eta Wikimedia Commons', 'Data and photo: Wikidata and Wikimedia Commons'],
  weather: ['Tiempo previsto', 'Eguraldi-iragarpena', 'Forecast'],
  rain: ['prob. de lluvia', 'euria egiteko aukera', 'chance of rain'],
  similar: ['También te puede gustar', 'Hau ere gustatuko zaizu', 'You may also like'],
  reviews: ['Reseñas', 'Iritziak', 'Reviews'],
  noReviews: ['Todavía no hay reseñas. ¿Has ido? Cuéntalo.', 'Oraindik ez dago iritzirik. Joan zara? Kontatu.', 'No reviews yet. Have you been? Tell us.'],
  yourRating: ['Tu nota', 'Zure nota', 'Your rating'],
  comment: ['Comentario (opcional)', 'Iruzkina (aukerakoa)', 'Comment (optional)'],
  publish: ['Publicar reseña', 'Argitaratu iritzia', 'Post review'],
  published: ['Reseña publicada', 'Iritzia argitaratuta', 'Review posted'],
  loginToReview: ['Entra para dejar tu reseña', 'Sartu zure iritzia emateko', 'Log in to write a review'],
  loginNeeded: ['Entra en tu cuenta para usar esto', 'Sartu zure kontuan hau erabiltzeko', 'Log in to use this'],
  email: ['Email', 'Emaila', 'Email'],
  password: ['Contraseña', 'Pasahitza', 'Password'],
  passwordHelp: ['8 caracteres como mínimo', 'Gutxienez 8 karaktere', 'At least 8 characters'],
  name: ['Nombre', 'Izena', 'Name'],
  or: ['o', 'edo', 'or'],
  toRegister: ['¿No tienes cuenta? Créala', 'Ez duzu konturik? Sortu', 'No account? Sign up'],
  toLogin: ['¿Ya tienes cuenta? Entra', 'Kontua baduzu? Sartu', 'Have an account? Log in'],
  welcome: ['¡Hola, {name}!', 'Kaixo, {name}!', 'Hi, {name}!'],
  close: ['Cerrar', 'Itxi', 'Close'],
  plans: ['Voy a ir', 'Joango naiz', 'Going'],
  favorites: ['Favoritos', 'Gogokoak', 'Favourites'],
  emptyAgenda: ['Aún no has guardado nada. Explora y pulsa «Guardar» o «Voy a ir».', 'Oraindik ez duzu ezer gorde. Esploratu eta sakatu «Gorde» edo «Joango naiz».', 'Nothing saved yet. Explore and press “Save” or “I\'ll go”.'],
  exportCalendar: ['Exportar a mi calendario', 'Esportatu nire egutegira', 'Export to my calendar'],
  gone: ['Este evento ya no aparece en la agenda oficial: puede que se haya cancelado.', 'Ekitaldi hau ez dago jada agenda ofizialean: agian bertan behera geratu da.', 'This event is no longer in the official agenda: it may have been cancelled.'],
  remove: ['Quitar', 'Kendu', 'Remove'],
  preferences: ['Mis preferencias', 'Nire hobespenak', 'My preferences'],
  preferencesHelp: ['Se usan en el botón «Para mí» y en el asistente.', '«Niretzat» botoian eta laguntzailean erabiltzen dira.', 'Used by the “For me” button and the assistant.'],
  savePreferences: ['Guardar preferencias', 'Gorde hobespenak', 'Save preferences'],
  preferencesSaved: ['Preferencias guardadas', 'Hobespenak gordeta', 'Preferences saved'],
  addTown: ['Añadir municipio…', 'Gehitu udalerria…', 'Add town…'],
  deleteAccount: ['Borrar mi cuenta y mis datos', 'Ezabatu nire kontua eta datuak', 'Delete my account and data'],
  deleteConfirm: ['Pulsa otra vez para borrar todo. No se puede deshacer.', 'Sakatu berriro dena ezabatzeko. Ezin da desegin.', 'Press again to delete everything. This cannot be undone.'],
  accountDeleted: ['Cuenta borrada', 'Kontua ezabatuta', 'Account deleted'],
  chatIntro: ['Cuéntame qué te apetece y busco en la agenda real de Euskadi.', 'Esan zer nahi duzun eta Euskadiko benetako agendan bilatuko dut.', 'Tell me what you fancy and I will search the real Basque agenda.'],
  chatPlaceholder: ['Escribe tu pregunta…', 'Idatzi zure galdera…', 'Type your question…'],
  send: ['Enviar', 'Bidali', 'Send'],
  thinking: ['Buscando en la agenda…', 'Agendan bilatzen…', 'Searching the agenda…'],
  newChat: ['Nueva conversación', 'Elkarrizketa berria', 'New conversation'],
  example1: ['Algo con niños el domingo en Donostia', 'Zerbait umeekin igandean Donostian', 'Something with kids on Sunday in Donostia'],
  example2: ['Conciertos gratis en Bilbao este finde', 'Doako kontzertuak Bilbon asteburu honetan', 'Free concerts in Bilbao this weekend'],
  example3: ['Exposiciones en Vitoria para un día de lluvia', 'Erakusketak Gasteizen egun euritsu baterako', 'Exhibitions in Vitoria for a rainy day'],
  chatWarning: ['Es una IA y puede equivocarse al redactar. Las fichas salen del catálogo oficial.', 'AA bat da eta idaztean oker dezake. Fitxak katalogo ofizialetik datoz.', 'This is an AI and its wording may be wrong. The cards come from the official catalogue.'],
  errorNetwork: ['No hay conexión con el servidor. Inténtalo de nuevo.', 'Ez dago konexiorik zerbitzariarekin. Saiatu berriro.', 'Cannot reach the server. Please try again.'],
  errorNotFound: ['Este evento ya no está disponible.', 'Ekitaldi hau ez dago jada eskuragarri.', 'This event is no longer available.'],
  errorLimit: ['Demasiadas peticiones seguidas. Espera un poco.', 'Eskaera gehiegi jarraian. Itxaron pixka bat.', 'Too many requests. Please wait a moment.'],
  errorCredentials: ['Email o contraseña incorrectos', 'Email edo pasahitz okerra', 'Wrong email or password'],
  errorEmailTaken: ['Ese email ya tiene cuenta', 'Email horrek badu kontua', 'That email already has an account'],
  errorInvalid: ['Revisa los datos', 'Berrikusi datuak', 'Please check the data'],
  errorGeneric: ['Algo ha fallado. Inténtalo de nuevo.', 'Zerbaitek huts egin du. Saiatu berriro.', 'Something went wrong. Please try again.'],
  errorAi: ['El asistente no está disponible ahora mismo. Prueba en un minuto.', 'Laguntzailea ez dago erabilgarri une honetan. Saiatu minutu bat barru.', 'The assistant is unavailable right now. Try again in a minute.'],
  errorLocation: ['No se ha podido obtener tu ubicación', 'Ezin izan da zure kokapena lortu', 'Could not get your location'],
  retry: ['Reintentar', 'Saiatu berriro', 'Retry'],
  sources: ['Datos: Kulturklik (Open Data Euskadi), Wikidata y Open-Meteo. Proyecto académico de la Universidad de Deusto.', 'Datuak: Kulturklik (Open Data Euskadi), Wikidata eta Open-Meteo. Deustuko Unibertsitateko proiektu akademikoa.', 'Data: Kulturklik (Open Data Euskadi), Wikidata and Open-Meteo. Academic project, University of Deusto.'],
} satisfies Record<string, [string, string, string]>;

export type Key = keyof typeof texts;
export const languages: Language[] = ['es', 'eu', 'en'];
const KEY = 'kulturgida.language';

let current: Language = (languages as string[]).includes(localStorage.getItem(KEY) ?? '')
  ? (localStorage.getItem(KEY) as Language)
  : 'es';

export const getLanguage = () => current;

export function setLanguage(language: Language) {
  current = language;
  localStorage.setItem(KEY, language);
  document.documentElement.lang = language;
}

export function t(key: Key, values: Record<string, string> = {}): string {
  const message: string = texts[key][languages.indexOf(current)]!;
  return message.replace(/\{(\w+)\}/g, (_, name: string) => values[name] ?? '');
}
