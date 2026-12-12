// Configuración leída del entorno. Si falta algo imprescindible, el servicio no arranca.
function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Falta la variable de entorno ${name}`);
  return value;
}

export const config = {
  port: Number(process.env.PORT ?? 3000),
  jwtSecret: required('JWT_SECRET'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '2h',
  googleClientId: process.env.GOOGLE_CLIENT_ID || null,
  catalogueUrl: process.env.CATALOGUE_URL ?? 'http://localhost:8000',
  discoveryUrl: process.env.DISCOVERY_URL ?? 'http://localhost:8002',
};
