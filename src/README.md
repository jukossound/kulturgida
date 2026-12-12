# KulturGida

Cultural events explorer for the Basque Country. Individual project for *Desarrollo avanzado de
aplicaciones para la Web de Datos* (University of Deusto, 2026-27).

| Component | Technology | Responsibility | Data store |
|---|---|---|---|
| `gateway` | Node.js, Express | Single entry point: JWT check, rate limiting, routing, aggregation, API docs | none |
| `users-service` | Node.js, Express, Prisma | Accounts, login (password / Google), agenda, reviews | PostgreSQL |
| `catalogue-service` | Python, FastAPI | Imports events from Kulturklik, enriches venues with Wikidata, search | MongoDB |

Work in progress: web client and AI assistant.

## Required software

Docker Desktop (with Docker Compose). Node.js 24 only to generate secrets and run the end-to-end test.

## Run it

```bash
cd src
cp .env.example .env        # then fill in the three secrets
docker compose up --build
```

The first start imports about 3,600 events and takes 2-3 minutes; the API answers meanwhile.

- API: http://localhost:8080/api/v1
- Interactive API documentation (Swagger UI): http://localhost:8080/docs

## Environment variables (`src/.env`)

| Variable | Required | Purpose |
|---|---|---|
| `JWT_SECRET` | yes | Signs and verifies session tokens |
| `MONGO_PASSWORD`, `POSTGRES_PASSWORD` | yes | Database passwords |
| `GOOGLE_CLIENT_ID` | no | Enables login with Google |

### Login with Google

The OAuth consent screen is in testing mode, so Google only lets registered test users in. The author and the
lecturer are already registered.

Anyone else can register with email and password. To use your own Google project, create an OAuth client ID of type
*Web application* with `http://localhost` and `http://localhost:5173` as authorised JavaScript origins, and set it as
`GOOGLE_CLIENT_ID`. The client secret is not needed.

## Try the API

```bash
curl "http://localhost:8080/api/v1/events?town=bilbao&free=true"
curl "http://localhost:8080/api/v1/events?q=jazz&from=2026-12-19&to=2026-12-20"
```

## Tests

```bash
docker compose exec catalogue-service pytest   # unit tests
node scripts/smoke-test.mjs                    # end to end, through the gateway
```

## External data

- [Kulturklik / Open Data Euskadi](https://opendata.euskadi.eus): cultural agenda, imported every 6 hours.
- [Wikidata](https://www.wikidata.org): venue coordinates, pictures, websites, through SPARQL.
