# KulturGida

Cultural events explorer for the Basque Country. Individual project for *Desarrollo avanzado de
aplicaciones para la Web de Datos* (University of Deusto, 2026-27).

**Live demo:** <https://kulturgida.ddns.net> ([API documentation](https://kulturgida.ddns.net/docs))

| Component | Technology | Responsibility | Data store |
|---|---|---|---|
| `web` | TypeScript, Vite, Leaflet, nginx | Single-page app: explore, map, event page, agenda, assistant (es / eu / en) | none |
| `gateway` | Node.js, Express | Single entry point: JWT check, rate limiting, routing, aggregation, API docs | none |
| `users-service` | Node.js, Express, Prisma | Accounts, login (password / Google), agenda, reviews | PostgreSQL |
| `catalogue-service` | Python, FastAPI | Imports events from Kulturklik, enriches venues with Wikidata, search | MongoDB |
| `discovery-service` | Python, FastAPI | LLM assistant with tool calling, semantic search, weather | MongoDB, Qdrant |

```text
browser -> web (5173)
        -> gateway (8080) -> users-service      -> PostgreSQL
                          -> catalogue-service  -> MongoDB    <- Kulturklik, Wikidata
                          -> discovery-service  -> MongoDB, Qdrant, Gemini, Open-Meteo
```

## Required software

Docker Desktop (with Docker Compose 2.24 or later), with about 4 GB of free memory and 6 GB of free disk space.
Node.js 24 only to generate secrets and run the end-to-end test. Every other dependency is installed inside the
containers.

## Run it

```bash
cd src
cp .env.example .env        # then fill in the three secrets
docker compose up --build
```

The first build downloads the embedding model (118 MB). The first start then imports about 3,600 events (2-3 minutes)
and indexes them for semantic search (about 5 minutes more, depending on the CPU); everything else works meanwhile.

- **Web client: http://localhost:5173** (use `localhost`, not `127.0.0.1`: the API only accepts that origin)
- API: http://localhost:8080/api/v1
- Interactive API documentation (Swagger UI): http://localhost:8080/docs

## Environment variables (`src/.env`)

| Variable | Required | Purpose |
|---|---|---|
| `JWT_SECRET` | yes | Signs and verifies session tokens |
| `MONGO_PASSWORD`, `POSTGRES_PASSWORD` | yes | Database passwords |
| `GOOGLE_CLIENT_ID` | no | Enables login with Google |
| `GEMINI_API_KEY` | no | Enables the assistant. Free key: [Google AI Studio](https://aistudio.google.com/apikey) |
| `LLM_BASE_URL`, `LLM_MODELS` | no | Use another provider with an OpenAI-compatible API; models are tried in order |
| `DOMAIN` | only in production | Public domain, see [Deployment](#deployment) |
| `DOMAIN_ALT` | no | Second domain that opens the same site |

Without the optional variables the rest of the application works normally.

### Login with Google

Any Google account can log in: the OAuth app is published and only asks for basic data (name and e-mail). Google requires
a privacy policy for that, served at `/privacy.html`.

Anyone else can register with email and password. To use your own Google project, create an OAuth client ID of type
*Web application* with `http://localhost` and `http://localhost:5173` as authorised JavaScript origins, and set it as
`GOOGLE_CLIENT_ID`. The client secret is not needed.

## Try the API

```bash
curl "http://localhost:8080/api/v1/events?town=bilbao&free=true"
curl "http://localhost:8080/api/v1/events?q=jazz&from=2026-12-19&to=2026-12-20"
```

To try protected endpoints from Swagger UI, call `POST /auth/register`, copy the `token` and paste it in *Authorize*.

| Area | Endpoints (under `/api/v1`) |
|---|---|
| Catalogue | `GET /events`, `/events/map`, `/events/{id}`, `/venues/{id}`, `/categories`, `/towns` |
| Accounts | `POST /auth/register`, `/auth/login`, `/auth/google`; `GET`, `PATCH`, `DELETE /me` |
| Agenda and reviews | `GET /me/agenda`, `PUT` and `DELETE /me/agenda/{eventId}`; `GET /events/{id}/reviews`, `PUT` and `DELETE /events/{id}/reviews/mine` |
| Discovery | `POST /assistant/chat`, `/assistant/query`; `GET /search`, `/events/{id}/similar`, `/weather` |
| Aggregation | `GET /events/{id}/full` |

## Tests

```bash
docker compose exec catalogue-service python -m pytest   # unit tests
docker compose exec discovery-service python -m pytest   # unit tests
node scripts/smoke-test.mjs                              # 36 end-to-end checks, through the gateway
```

The end-to-end test signs up and logs in, and the gateway allows 20 such attempts every 15 minutes, so it can be run
three times in a row.

## Deployment

The same containers run on any Linux server with Docker. `docker-compose.prod.yml` adds Caddy, which obtains the HTTPS
certificate and publishes web and API under one domain; no other port stays open.

```bash
# DOMAIN=your.domain in .env, DNS pointing to the server, ports 80 and 443 open
docker compose -f docker-compose.yml -f docker-compose.prod.yml up --build -d
```

The live demo runs this way on an Azure virtual machine (Ubuntu 24.04, 2 vCPU, 4 GB of memory). Its short name is a
free No-IP hostname pointing to the server; the name given by Azure, set as `DOMAIN_ALT`, works as a backup:
<https://kulturgida.spaincentral.cloudapp.azure.com>.

To check a deployment:

```bash
API_URL=https://your.domain/api/v1 node scripts/smoke-test.mjs
```

For login with Google, add `https://your.domain` (and the second domain, if any) to the authorised origins.

## Run one part without Docker

```bash
cd web && npm install && npm run dev     # web client with live reload, against the gateway on port 8080
```

Stop the `web` container first, as both use port 5173.

## External data

- [Kulturklik / Open Data Euskadi](https://opendata.euskadi.eus): cultural agenda, imported every 6 hours.
- [Wikidata](https://www.wikidata.org): venue coordinates, pictures, websites, through SPARQL.
- [Open-Meteo](https://open-meteo.com): weather forecast for the venue, cached for one hour.
- [OpenStreetMap](https://www.openstreetmap.org/copyright): map tiles.
- [Gemini API](https://ai.google.dev): language model. It receives the conversation, the preferred categories and towns
  and the events found; never the name or e-mail.
- [multilingual-e5-small](https://huggingface.co/intfloat/multilingual-e5-small): embedding model, runs locally.
