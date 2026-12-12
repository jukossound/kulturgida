// Registro, login con contraseña y login con Google. Los tres terminan igual: emitiendo un JWT.
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { OAuth2Client } from 'google-auth-library';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { config } from './config.js';
import { HttpError, prisma, publicUser } from './shared.js';

const email = z.email().max(254).toLowerCase();

const registerSchema = z.object({
  email,
  // bcrypt ignora lo que pase de 72 bytes, así que no se aceptan contraseñas más largas.
  password: z.string().min(8).refine((p) => Buffer.byteLength(p) <= 72, 'Máximo 72 bytes'),
  displayName: z.string().trim().min(1).max(60),
});
const loginSchema = z.object({ email, password: z.string().max(200) });
const googleSchema = z.object({ credential: z.string().max(5000) });

// Se usa cuando el email no existe, para tardar lo mismo y no revelar qué emails hay registrados.
const DUMMY_HASH = bcrypt.hashSync('no-existe', 10);
const google = new OAuth2Client();

function session(user) {
  // El token va firmado, no cifrado: solo lleva el id y el nombre, nada sensible.
  const token = jwt.sign({ name: user.displayName }, config.jwtSecret, {
    subject: user.id,
    expiresIn: config.jwtExpiresIn,
    algorithm: 'HS256',
  });
  return { token, user: publicUser(user) };
}

export const auth = Router();

auth.get('/config', (_req, res) => {
  // La web lo necesita para pintar (o no) el botón de Google. El client id es público.
  res.json({ googleClientId: config.googleClientId });
});

auth.post('/register', async (req, res) => {
  const data = registerSchema.parse(req.body);
  const passwordHash = await bcrypt.hash(data.password, 10);
  // Si el email ya existe, la base de datos lo rechaza (P2002) e index.js responde 409.
  const user = await prisma.user.create({
    data: { email: data.email, displayName: data.displayName, passwordHash },
  });
  res.status(201).json(session(user));
});

auth.post('/login', async (req, res) => {
  const data = loginSchema.parse(req.body);
  const user = await prisma.user.findUnique({ where: { email: data.email } });
  const ok = await bcrypt.compare(data.password, user?.passwordHash ?? DUMMY_HASH);
  if (!user?.passwordHash || !ok) throw new HttpError(401, 'Email o contraseña incorrectos');
  res.json(session(user));
});

auth.post('/google', async (req, res) => {
  if (!config.googleClientId) throw new HttpError(503, 'El login con Google no está configurado');
  const { credential } = googleSchema.parse(req.body);

  // Google firma el "credential". La librería comprueba la firma, la caducidad y que sea para nuestra app.
  let profile;
  try {
    const ticket = await google.verifyIdToken({ idToken: credential, audience: config.googleClientId });
    profile = ticket.getPayload();
  } catch {
    throw new HttpError(401, 'Credencial de Google no válida');
  }
  if (!profile.email_verified) throw new HttpError(401, 'Google no ha verificado ese email');

  const address = profile.email.toLowerCase();
  const user =
    (await prisma.user.findUnique({ where: { googleId: profile.sub } })) ??
    (await prisma.user.upsert({
      where: { email: address },
      // Ya había cuenta con ese email: se vincula y se borra la contraseña antigua. Como no verificamos
      // emails al registrar, podría haberla creado otra persona para colarse después.
      update: { googleId: profile.sub, passwordHash: null },
      create: {
        email: address,
        googleId: profile.sub,
        displayName: (profile.name ?? address.split('@')[0]).slice(0, 60),
      },
    }));
  res.json(session(user));
});
