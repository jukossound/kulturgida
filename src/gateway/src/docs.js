// Une la documentación OpenAPI de cada servicio en una sola página (/docs).
import { config } from './config.js';

const fullEventPath = {
  get: {
    tags: ['gateway'],
    summary: 'Evento + local + reseñas + mi estado, en una sola llamada',
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
    responses: { 200: { description: 'Datos combinados de los servicios' }, 404: { description: 'No existe' } },
  },
};

export async function mergedOpenApi(_req, res) {
  const specs = await Promise.all(
    Object.values(config.services).map((url) =>
      fetch(`${url}/openapi.json`, { signal: AbortSignal.timeout(5000) })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null), // si un servicio está caído, se documenta el resto
    ),
  );
  const merged = {
    openapi: '3.1.0',
    info: { title: 'KulturGida API', version: '1.0.0', description: 'Punto de entrada único a los servicios.' },
    servers: [{ url: '/api/v1' }],
    paths: {},
    components: { schemas: {}, securitySchemes: {} },
  };
  for (const spec of specs.filter(Boolean)) {
    Object.assign(merged.paths, spec.paths);
    Object.assign(merged.components.schemas, spec.components?.schemas);
    Object.assign(merged.components.securitySchemes, spec.components?.securitySchemes);
  }
  merged.paths['/events/{id}/full'] = fullEventPath;
  res.json(merged);
}
