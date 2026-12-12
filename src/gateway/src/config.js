if (!process.env.JWT_SECRET) throw new Error('Falta la variable de entorno JWT_SECRET');

export const config = {
  port: Number(process.env.PORT ?? 8080),
  jwtSecret: process.env.JWT_SECRET,
  webOrigin: process.env.WEB_ORIGIN ?? 'http://localhost:5173',
  trustProxy: Number(process.env.TRUST_PROXY ?? 0),
  services: {
    catalogue: process.env.CATALOGUE_URL ?? 'http://localhost:8000',
    users: process.env.USERS_URL ?? 'http://localhost:3000',
    discovery: process.env.DISCOVERY_URL ?? 'http://localhost:8002',
  },
};
