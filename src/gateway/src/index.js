// API Gateway: la única puerta de entrada. Identifica, limita y reparte; no guarda datos.
import cors from 'cors';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { createProxyMiddleware } from 'http-proxy-middleware';
import swaggerUi from 'swagger-ui-express';
import { fullEvent } from './aggregate.js';
import { identify, requireLogin } from './auth.js';
import { config } from './config.js';
import { mergedOpenApi } from './docs.js';

const limit = (max, minutes, options = {}) =>
  rateLimit({
    limit: max,
    windowMs: minutes * 60_000,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Demasiadas peticiones, espera un poco' },
    ...options,
  });

const proxyTo = (target, seconds = 30) =>
  createProxyMiddleware({
    target,
    changeOrigin: true,
    proxyTimeout: seconds * 1000,
    on: {
      error: (error, _req, res) => {
        console.error(`Sin respuesta de ${target}: ${error.message}`);
        if (res.headersSent || !res.writeHead) return res.end?.();
        res.writeHead(502, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: 'El servicio no está disponible' }));
      },
    },
  });

const toCatalogue = proxyTo(config.services.catalogue);
const toUsers = proxyTo(config.services.users);
const toDiscovery = proxyTo(config.services.discovery, 90); // el modelo de lenguaje tarda más

// Cada mensaje gasta cuota del modelo: 10 por minuto y persona (no por IP, que se comparte).
const assistantLimit = limit(10, 1, { keyGenerator: (req) => req.headers['x-user-id'] });

const app = express();
app.disable('x-powered-by');
// Detrás de Caddy, la IP de la persona viene en una cabecera; sin proxy delante no hay que fiarse de ella.
app.set('trust proxy', config.trustProxy);
app.use(cors({ origin: config.webOrigin })); // solo nuestra web puede leer respuestas desde un navegador

app.get('/health', (_req, res) => res.json({ status: 'ok' }));
app.get('/openapi.json', mergedOpenApi);
app.use('/docs', swaggerUi.serve, swaggerUi.setup(null, { swaggerOptions: { url: '/openapi.json' } }));

const api = express.Router();
api.use(limit(300, 1)); // 300 peticiones por minuto y dirección IP
api.use(identify);
api.post(['/auth/login', '/auth/register', '/auth/google'], limit(20, 15)); // frena probar contraseñas en masa

// El orden importa: gana la primera regla que encaja.
api.get('/events/:id/full', fullEvent);
api.use((req, res, next) => {
  const path = req.path;
  if (path.startsWith('/auth/')) return toUsers(req, res, next);
  if (path === '/me' || path.startsWith('/me/')) return requireLogin(req, res, () => toUsers(req, res, next));
  if (path.startsWith('/assistant/')) {
    return requireLogin(req, res, () => assistantLimit(req, res, () => toDiscovery(req, res, next)));
  }
  if (/^\/events\/[^/]+\/reviews(\/|$)/.test(path)) return toUsers(req, res, next);
  if (/^\/events\/[^/]+\/similar$/.test(path) || path === '/search' || path === '/weather') {
    return toDiscovery(req, res, next);
  }
  if (/^\/(events|venues|categories|towns)(\/|$)/.test(path)) return toCatalogue(req, res, next);
  res.status(404).json({ error: 'Ruta no encontrada' });
});
app.use('/api/v1', api);

const server = app.listen(config.port, () => console.log(`gateway en el puerto ${config.port}`));
process.on('SIGTERM', () => server.close());
