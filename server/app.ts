import 'dotenv/config';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  addMissionMedia,
  assignMissionCourier,
  authenticateUser,
  bulkCreateDeliveries,
  claimAdminAccount,
  completeMission,
  createCourier,
  createDelivery,
  createDriver,
  createEmployee,
  createMerchant,
  createMission,
  deleteDelivery,
  deleteMission,
  exportDatabaseBackup,
  factoryReset,
  findMediaStoragePath,
  getDiagnosticsStats,
  getFreshAuthUser,
  getMissionById,
  getSettings,
  hydrateFromSupabaseOnBoot,
  importDatabaseBackup,
  IS_SERVERLESS,
  isAdminClaimed,
  listActivities,
  listAttendance,
  listCouriers,
  listDeliveries,
  listDrivers,
  listEmployees,
  listMerchants,
  listMissions,
  logActivity,
  lookupShipmentFullHistory,
  lookupTrackCode,
  recordAttendance,
  reloadStateFromSupabasePostgres,
  saveBase64MediaFile,
  updateCourier,
  updateDelivery,
  updateDriver,
  updateEmployee,
  updateMerchant,
  updateMissionStatus,
  updateOwnerCredentials,
  updateSettings,
  UPLOADS_DIR,
  type LoginPortal,
} from './store.ts';
import {
  checkSupabaseSchemaStatus,
  downloadMediaFromSupabase,
  getOrCreateSharedSessionSecret,
  isSupabaseConfigured,
  uploadMediaToSupabase,
} from './supabaseSync.ts';
import type {
  DeliveryShipmentRecord,
  DeliveryStatus,
  EmployeePermission,
  MissionMediaItem,
  MissionRecord,
  MissionStatus,
  MissionType,
  UserRole,
} from './types.ts';

interface AuthUser {
  id: string;
  username: string;
  fullName: string;
  role: UserRole;
  phone?: string;
  zone?: string;
  address?: string;
  driverName?: string;
  driverPhone?: string;
  vehiclePlate?: string;
  vehicleType?: string;
  jobTitle?: string;
  permissions?: EmployeePermission[];
  trackAccountCode?: string;
  lat?: number;
  lng?: number;
  heading?: number;
  speedKmh?: number;
  gpsAccuracy?: number;
  gpsActive?: boolean;
}

interface AuthedRequest extends Request {
  user?: AuthUser;
}

const SESSION_COOKIE_NAME = 'fp_session';
const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');
let resolvedSharedSecret: string | null = null;
const TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
const MEDIA_SIG_TTL_MS = 1000 * 60 * 60 * 24; // 24 hours
const SSE_TICKET_TTL_MS = 30_000;

function getSessionSecret(): string {
  return process.env.SESSION_SECRET?.trim() || resolvedSharedSecret || EPHEMERAL_FALLBACK_SECRET;
}

interface SseClient {
  id: string;
  user: AuthUser;
  res: Response;
}
const sseClients = new Map<string, SseClient>();

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps = req.secure || String(req.headers['x-forwarded-proto'] || '').toLowerCase() === 'https';
  const maxAge = Math.floor(TOKEN_TTL_MS / 1000);
  const attrs = isHttps
    ? `Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${maxAge}`
    : `Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`;
  res.setHeader('Set-Cookie', `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; ${attrs}`);
}

function clearSessionCookie(req: Request, res: Response): void {
  const isHttps = req.secure || String(req.headers['x-forwarded-proto'] || '').toLowerCase() === 'https';
  const attrs = isHttps
    ? 'Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0'
    : 'Path=/; HttpOnly; SameSite=Lax; Max-Age=0';
  res.setHeader('Set-Cookie', `${SESSION_COOKIE_NAME}=; ${attrs}`);
}

function signToken(user: AuthUser): string {
  const payload = {
    ...user,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): AuthUser | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as AuthUser & { exp: number };
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return {
      id: parsed.id,
      username: parsed.username,
      fullName: parsed.fullName,
      role: parsed.role,
      phone: parsed.phone,
      zone: parsed.zone,
      address: parsed.address,
      driverName: parsed.driverName,
      driverPhone: parsed.driverPhone,
      vehiclePlate: parsed.vehiclePlate,
      vehicleType: parsed.vehicleType,
      jobTitle: parsed.jobTitle,
      permissions: parsed.permissions,
      trackAccountCode: parsed.trackAccountCode,
      lat: parsed.lat,
      lng: parsed.lng,
    };
  } catch {
    return null;
  }
}

function signSseTicket(user: AuthUser): string {
  const payload = { user, exp: Date.now() + SSE_TICKET_TTL_MS };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(`sse:${encoded}`).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySseTicket(ticket: string): AuthUser | null {
  const parts = ticket.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expected = crypto.createHmac('sha256', getSessionSecret()).update(`sse:${encoded}`).digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as { user?: AuthUser; exp?: number };
    if (!parsed.exp || Date.now() > parsed.exp || !parsed.user) return null;
    return parsed.user;
  } catch {
    return null;
  }
}

function signMediaUrl(filename: string): string {
  const exp = Date.now() + MEDIA_SIG_TTL_MS;
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(`${filename}:${exp}`)
    .digest('base64url');
  return `/api/uploads/${encodeURIComponent(filename)}?exp=${exp}&sig=${encodeURIComponent(sig)}`;
}

function verifyMediaSig(filename: string, expStr: string, sig: string): boolean {
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Date.now() > exp) return false;
  const expected = crypto
    .createHmac('sha256', getSessionSecret())
    .update(`${filename}:${exp}`)
    .digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function serializeMedia(media: MissionMediaItem[]) {
  return media.map((m) => ({
    ...m,
    url: signMediaUrl(m.filename),
  }));
}

function serializeMissionForClient(mission: MissionRecord) {
  return {
    ...mission,
    media: serializeMedia(mission.media),
  };
}

function serializeDeliveryForClient(delivery: DeliveryShipmentRecord) {
  return {
    ...delivery,
    media: serializeMedia(delivery.media),
  };
}

export function broadcastEvent(
  eventName: string,
  payload: unknown,
  targets?: { courierId?: string | null; merchantId?: string | null; allClients?: boolean },
) {
  const data = JSON.stringify(payload);
  for (const client of sseClients.values()) {
    const isStaff = client.user.role === 'admin' || client.user.role === 'employee';
    const isTargetCourier = Boolean(targets?.courierId && client.user.id === targets.courierId);
    const isTargetMerchant = Boolean(targets?.merchantId && client.user.id === targets.merchantId);
    if (targets?.allClients || isStaff || isTargetCourier || isTargetMerchant) {
      client.res.write(`event: ${eventName}\ndata: ${data}\n\n`);
    }
  }
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const auth = req.headers.authorization;
  let token = '';
  let fromCookie = false;

  if (auth && auth.startsWith('Bearer ')) {
    token = auth.slice(7).trim();
  } else {
    const cookies = parseCookies(req.headers.cookie);
    if (cookies[SESSION_COOKIE_NAME]) {
      token = cookies[SESSION_COOKIE_NAME];
      fromCookie = true;
    }
  }

  if (!token) {
    res.status(401).json({ error: 'يرجى تسجيل الدخول أولاً.' });
    return;
  }

  if (fromCookie && req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') {
    if (req.headers['x-requested-with'] !== 'FastPickup') {
      res.status(403).json({ error: 'مطلوب تحقق أمان الطلب.' });
      return;
    }
  }

  const user = verifyToken(token);
  if (!user) {
    res.status(401).json({ error: 'انتهت صلاحية الجلسة، يرجى تسجيل الدخول مجدداً.' });
    return;
  }
  req.user = user;
  next();
}

function requireStaff(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.user || (req.user.role !== 'admin' && req.user.role !== 'employee')) {
    res.status(403).json({ error: 'هذه الصلاحية متاحة للمالك والموظفين المصرح لهم فقط.' });
    return;
  }
  next();
}

function requirePermission(perm: EmployeePermission) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول أولاً.' });
      return;
    }
    if (req.user.role === 'admin') {
      next();
      return;
    }
    if (req.user.role === 'employee' && req.user.permissions?.includes(perm)) {
      next();
      return;
    }
    res.status(403).json({ error: 'ليس لديك صلاحية تنفيذ هذا الإجراء.' });
  };
}

function requireOwner(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.user || req.user.role !== 'admin') {
    res.status(403).json({ error: 'هذا الإجراء متاح لحساب المالك الرئيسي فقط.' });
    return;
  }
  next();
}

async function persistMediaItems(
  folderId: string,
  items: Array<{ dataUrl: string; type: MissionMediaItem['type']; label?: string }>,
): Promise<{ ok: true; media: MissionMediaItem[] } | { ok: false; error: string }> {
  const savedItems: MissionMediaItem[] = [];
  const now = new Date().toISOString();

  for (const item of items) {
    if (typeof item.dataUrl !== 'string' || !item.dataUrl.startsWith('data:image/')) continue;
    const saved = saveBase64MediaFile(item.dataUrl);
    if (!saved) {
      return { ok: false, error: 'إحدى الصور غير صالحة أو تتجاوز الحد المسموح (8 ميجابايت).' };
    }
    const uploaded = await uploadMediaToSupabase(folderId, saved.filename, saved.buffer, saved.mimeType);
    savedItems.push({
      id: crypto.randomUUID(),
      type: item.type,
      filename: saved.filename,
      mimeType: saved.mimeType,
      storagePath: uploaded?.storagePath ?? `missions/${folderId}/${saved.filename}`,
      supabaseUrl: uploaded?.signedUrl,
      label: item.label,
      createdAt: now,
    });
  }

  return { ok: true, media: savedItems };
}

interface ServerGeocodeResult {
  lat?: number;
  lng?: number;
  formattedAddress?: string;
  quotaExceeded?: boolean;
}

async function geocodeAddressServer(address: string): Promise<ServerGeocodeResult> {
  const apiKey = process.env.VITE_GOOGLE_MAPS_API_KEY?.trim() || process.env.GOOGLE_MAPS_API_KEY?.trim();
  const trimmed = address.trim();
  if (!apiKey || trimmed.length < 3) return {};

  try {
    const endpoint = `https://geocode.googleapis.com/v4/geocode/address/${encodeURIComponent(trimmed)}?regionCode=eg&languageCode=ar`;
    const res = await fetch(endpoint, {
      method: 'GET',
      headers: {
        'X-Goog-Api-Key': apiKey,
        'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
        'X-Goog-FieldMask': 'results.location,results.formattedAddress',
      },
    });
    if (res.status === 429) {
      return { quotaExceeded: true };
    }
    const data = (await res.json()) as {
      error?: { status?: string };
      results?: Array<{
        formattedAddress?: string;
        location?: { latitude?: number; longitude?: number };
      }>;
    };
    if (data.error?.status === 'RESOURCE_EXHAUSTED') {
      return { quotaExceeded: true };
    }
    const first = data.results?.[0];
    if (
      first?.location &&
      typeof first.location.latitude === 'number' &&
      typeof first.location.longitude === 'number'
    ) {
      return {
        lat: first.location.latitude,
        lng: first.location.longitude,
        formattedAddress: first.formattedAddress,
      };
    }
  } catch {
    // Graceful fallback when geocoding fails or is offline
  }
  return {};
}

function sanitizeLocationUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1200) return undefined;

  // Support plain "lat, lng" pasted directly as a location link
  const rawCoordMatch = trimmed.match(/^(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)$/);
  if (rawCoordMatch) {
    return `https://www.google.com/maps?q=${rawCoordMatch[1]},${rawCoordMatch[2]}`;
  }

  const candidate =
    !/^https?:\/\//i.test(trimmed) &&
    /^(?:www\.|maps\.)?(?:google\.com|maps\.app\.goo\.gl|goo\.gl)\//i.test(trimmed)
      ? `https://${trimmed}`
      : trimmed;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function extractCoordsFromMapsUrl(urlStr: string): { lat: number; lng: number } | null {
  const patterns = [
    /@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/,
    /[?&](?:q|ll|destination|center|saddr|daddr)=(-?\d{1,2}\.\d+)(?:,|%2C)\s*(-?\d{1,3}\.\d+)/i,
    /!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/,
    /\/search\/(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/,
  ];
  for (const rx of patterns) {
    const m = urlStr.match(rx);
    if (m) {
      const lat = Number(m[1]);
      const lng = Number(m[2]);
      if (Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
        return { lat, lng };
      }
    }
  }
  return null;
}

async function resolveCoordsFromLocationUrl(urlStr?: string): Promise<{ lat?: number; lng?: number }> {
  if (!urlStr) return {};
  const direct = extractCoordsFromMapsUrl(urlStr);
  if (direct) return direct;

  // Strict allowlist for Google Maps short links only (SSRF-safe manual redirect inspect)
  try {
    const parsed = new URL(urlStr);
    const host = parsed.hostname.toLowerCase();
    if (host === 'maps.app.goo.gl' || host === 'goo.gl') {
      const resp = await fetch(parsed.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(2500),
      });
      const locHeader = resp.headers.get('location');
      if (locHeader) {
        const redirUrl = new URL(locHeader);
        const redirHost = redirUrl.hostname.toLowerCase();
        if (
          redirUrl.protocol === 'https:' &&
          (redirHost === 'google.com' || redirHost.endsWith('.google.com'))
        ) {
          const fromRedir = extractCoordsFromMapsUrl(redirUrl.toString());
          if (fromRedir) return fromRedir;
        }
      }
    }
  } catch {
    // ignore network timeout on shortlink expansion and fall back to address geocoding
  }
  return {};
}

let bootInitPromise: Promise<void> | null = null;
let lastRemoteSyncAt = 0;
let inFlightReload: Promise<boolean> | null = null;

export async function ensureBackendInitialized(): Promise<void> {
  if (!bootInitPromise) {
    bootInitPromise = (async () => {
      if (!process.env.SESSION_SECRET?.trim() && isSupabaseConfigured()) {
        const shared = await getOrCreateSharedSessionSecret();
        if (shared) resolvedSharedSecret = shared;
      }
      await hydrateFromSupabaseOnBoot();
      lastRemoteSyncAt = Date.now();
    })().catch((err) => {
      bootInitPromise = null;
      throw err;
    });
  }
  await bootInitPromise;
}

async function refreshServerlessStateIfStale(): Promise<void> {
  if (!IS_SERVERLESS || !isSupabaseConfigured()) return;
  const now = Date.now();
  if (now - lastRemoteSyncAt < 1200) return;
  if (!inFlightReload) {
    inFlightReload = reloadStateFromSupabasePostgres()
      .then((ok) => {
        if (ok) lastRemoteSyncAt = Date.now();
        return ok;
      })
      .finally(() => {
        inFlightReload = null;
      });
  }
  await inFlightReload;
}

export function createApiApp(): express.Express {
  const app = express();
  app.set('trust proxy', 1);

  // Guard for Vercel Serverless runtime if body stream was already consumed & parsed into req.body
  app.use((req, _res, next) => {
    const r = req as Request & { _body?: boolean };
    if (req.readableEnded && req.body !== undefined && !r._body) {
      r._body = true;
    }
    next();
  });

  app.use(express.json({ limit: '25mb' }));

  app.use('/api', async (req, _res, next) => {
    try {
      await ensureBackendInitialized();
      if (!req.path.startsWith('/uploads/') && req.path !== '/events') {
        await refreshServerlessStateIfStale();
      }
      next();
    } catch (err) {
      next(err);
    }
  });

  app.get('/api', (_req, res) => {
    res.json({
      ok: true,
      service: 'FastPickup API',
      serverless: IS_SERVERLESS,
      supabaseConfigured: isSupabaseConfigured(),
    });
  });

  // --- Auth Endpoints ---
  app.get('/api/auth/status', (_req, res) => {
    const settings = getSettings();
    res.json({
      adminClaimed: isAdminClaimed(),
      settings,
    });
  });

  app.post('/api/auth/claim-admin', async (req, res) => {
    const { username, password, fullName } = req.body ?? {};
    if (typeof username !== 'string' || typeof password !== 'string' || password.length < 6) {
      res.status(400).json({ error: 'أدخل اسم مستخدم وكلمة مرور لا تقل عن 6 أحرف.' });
      return;
    }
    const cleanUser = username.trim().toLowerCase();
    if (!/^[a-z0-9_.-]{3,32}$/.test(cleanUser)) {
      res.status(400).json({ error: 'اسم المستخدم يجب أن يكون بالإنجليزية (3-32 حرفاً).' });
      return;
    }
    const result = await claimAdminAccount(
      cleanUser,
      password,
      typeof fullName === 'string' ? fullName : 'المالك ومدير العمليات',
    );
    if (!result.ok) {
      res.status(409).json({ error: result.error });
      return;
    }
    const authRes = await authenticateUser(cleanUser, password, 'staff');
    if (!authRes.ok) {
      res.status(500).json({ error: 'تعذر إتمام تسجيل الدخول.' });
      return;
    }
    await logActivity({
      actorId: authRes.user.id,
      actorName: authRes.user.fullName,
      actorRole: 'admin',
      actionType: 'admin_claimed',
      summary: `تم تفعيل حساب المالك (@${authRes.user.username})`,
    });
    const token = signToken(authRes.user);
    setSessionCookie(req, res, token);
    res.status(201).json({ token, user: authRes.user });
  });

  app.post('/api/auth/login', async (req, res) => {
    const { username, password, portal } = req.body ?? {};
    if (typeof username !== 'string' || typeof password !== 'string' || !username.trim() || !password) {
      res.status(400).json({ error: 'يرجى إدخال اسم المستخدم وكلمة المرور.' });
      return;
    }
    const validPortal: LoginPortal | undefined =
      portal === 'staff' || portal === 'courier' || portal === 'merchant' ? portal : undefined;

    const authRes = await authenticateUser(username, password, validPortal);
    if (!authRes.ok) {
      res.status(401).json({ error: authRes.error });
      return;
    }
    await logActivity({
      actorId: authRes.user.id,
      actorName: authRes.user.fullName,
      actorRole: authRes.user.role,
      actionType: 'login',
      summary: `تسجيل دخول (${authRes.user.fullName}) عبر بوابة ${validPortal ?? authRes.user.role}`,
    });
    const token = signToken(authRes.user);
    setSessionCookie(req, res, token);
    res.json({ token, user: authRes.user });
  });

  app.post('/api/auth/logout', (req, res) => {
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    const freshUser = getFreshAuthUser(req.user!.id, req.user!.role);
    if (!freshUser) {
      clearSessionCookie(req, res);
      res.status(401).json({ error: 'خطأ في المصادقة.' });
      return;
    }
    const refreshedToken = signToken(freshUser);
    setSessionCookie(req, res, refreshedToken);
    res.json({ token: refreshedToken, user: freshUser });
  });

  // Public / Account Track Code Lookup ("أكونت تراك معين")
  app.get('/api/track/:code', (req, res) => {
    const code = String(req.params.code || '').trim();
    if (code.length < 3 || code.length > 64) {
      res.status(400).json({ error: 'أدخل كود تراك أو رقم بوليصة صحيح.' });
      return;
    }
    const result = lookupTrackCode(code);
    if (!result) {
      res.status(404).json({ error: 'لم يتم العثور على شحنات أو مهام مرتبطة بهذا الكود.' });
      return;
    }
    res.json(result);
  });

  app.post('/api/auth/sse-ticket', requireAuth, (req: AuthedRequest, res) => {
    const ticket = signSseTicket(req.user!);
    res.json({ ticket });
  });

  // Real-time Server-Sent Events (SSE) stream (Laptop <-> Mobile <-> Merchant <-> Staff)
  app.get('/api/events', (req, res) => {
    const ticket = typeof req.query.ticket === 'string' ? req.query.ticket : '';
    const user = verifySseTicket(ticket);

    if (!user) {
      res.status(401).end();
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const clientId = crypto.randomUUID();
    sseClients.set(clientId, { id: clientId, user, res });
    res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, serverless: IS_SERVERLESS })}\n\n`);

    const keepAlive = setInterval(() => {
      res.write(': ping\n\n');
    }, 20_000);

    // On serverless platforms like Vercel, gracefully close before function timeout so client reconnects cleanly
    const serverlessCloseTimer = IS_SERVERLESS
      ? setTimeout(() => {
          clearInterval(keepAlive);
          sseClients.delete(clientId);
          res.end();
        }, 20_000)
      : null;

    req.on('close', () => {
      clearInterval(keepAlive);
      if (serverlessCloseTimer) clearTimeout(serverlessCloseTimer);
      sseClients.delete(clientId);
    });
  });

  // --- Staff / Admin Overview ---
  app.get('/api/admin/overview', requireAuth, requireStaff, (_req, res) => {
    res.json({
      couriers: listCouriers(),
      drivers: listDrivers(),
      employees: listEmployees(),
      merchants: listMerchants(),
      missions: listMissions().map(serializeMissionForClient),
      deliveries: listDeliveries().map(serializeDeliveryForClient),
      attendance: listAttendance(),
      activities: listActivities(),
      settings: getSettings(),
    });
  });

  // Universal Tracking Number Full Lifecycle Search
  app.get('/api/admin/track-history/:code', requireAuth, requireStaff, (req, res) => {
    const code = String(req.params.code || '').trim();
    if (code.length < 2 || code.length > 64) {
      res.status(400).json({ error: 'يرجى إدخال رقم تراك أو بوليصة صحيح (حرفين على الأقل).' });
      return;
    }
    const result = lookupShipmentFullHistory(code);
    if (!result) {
      res.status(404).json({ error: `لم يتم العثور على سجل زمني للشحنة "${code}".` });
      return;
    }
    res.json({
      query: result.query,
      missions: result.missions.map(serializeMissionForClient),
      deliveries: result.deliveries.map(serializeDeliveryForClient),
      timeline: result.timeline,
    });
  });

  // Owner Credentials Management (Change Admin Username & Password)
  app.patch('/api/admin/account', requireAuth, requireOwner, async (req: AuthedRequest, res) => {
    const { currentPassword, newUsername, newPassword, fullName } = req.body ?? {};
    if (typeof currentPassword !== 'string' || !currentPassword) {
      res.status(400).json({ error: 'يرجى إدخال كلمة المرور الحالية للمالك للتأكيد.' });
      return;
    }
    const result = await updateOwnerCredentials({
      currentPassword,
      newUsername: typeof newUsername === 'string' ? newUsername : undefined,
      newPassword: typeof newPassword === 'string' ? newPassword : undefined,
      fullName: typeof fullName === 'string' ? fullName : undefined,
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    const freshUser = getFreshAuthUser('admin-root', 'admin');
    if (!freshUser) {
      res.status(500).json({ error: 'تعذر تحديث جلسة المالك.' });
      return;
    }
    const newToken = signToken(freshUser);
    setSessionCookie(req, res, newToken);
    await logActivity({
      actorId: freshUser.id,
      actorName: freshUser.fullName,
      actorRole: 'admin',
      actionType: 'owner_credentials_updated',
      summary: `تحديث بيانات دخول المالك (@${freshUser.username})`,
    });
    res.json({
      token: newToken,
      user: freshUser,
      envPasscodeActive: Boolean(process.env.ADMIN_PASSCODE?.trim()),
    });
  });

  // --- Users Management (Couriers, Drivers, Employees with Permissions, Merchants with Track Code) ---
  app.post('/api/admin/couriers', requireAuth, requirePermission('users_mgmt'), async (req: AuthedRequest, res) => {
    const { username, password, fullName, phone, zone, driverName, driverPhone, vehiclePlate, vehicleType } =
      req.body ?? {};
    if (typeof username !== 'string' || typeof password !== 'string' || typeof fullName !== 'string' || !fullName.trim()) {
      res.status(400).json({ error: 'الاسم الكامل واسم المستخدم وكلمة المرور حقول إلزامية.' });
      return;
    }
    const result = await createCourier({
      username,
      password,
      fullName,
      phone: typeof phone === 'string' ? phone : '',
      zone: typeof zone === 'string' ? zone : '',
      driverName: typeof driverName === 'string' ? driverName : '',
      driverPhone: typeof driverPhone === 'string' ? driverPhone : '',
      vehiclePlate: typeof vehiclePlate === 'string' ? vehiclePlate : '',
      vehicleType: typeof vehicleType === 'string' ? vehicleType : '',
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    await logActivity({
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      actionType: 'courier_created',
      summary: `إنشاء حساب مندوب شحن: ${result.courier.fullName}${result.courier.zone ? ` (خط السير: ${result.courier.zone})` : ''}`,
      targetId: result.courier.id,
    });
    broadcastEvent('courier_updated', { courier: result.courier });
    res.status(201).json({ courier: result.courier });
  });

  app.patch('/api/admin/couriers/:id', requireAuth, requirePermission('users_mgmt'), async (req: AuthedRequest, res) => {
    const { isActive, password, zone, phone, driverName, driverPhone, vehiclePlate, vehicleType } = req.body ?? {};
    const result = await updateCourier(String(req.params.id), {
      isActive,
      password,
      zone,
      phone,
      driverName,
      driverPhone,
      vehiclePlate,
      vehicleType,
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    await logActivity({
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      actionType: 'courier_updated',
      summary: `تحديث بيانات المندوب ${result.courier.fullName}${result.courier.zone ? ` (${result.courier.zone})` : ''}`,
      targetId: result.courier.id,
    });
    broadcastEvent('courier_updated', { courier: result.courier });
    res.json({ courier: result.courier });
  });

  app.post('/api/admin/drivers', requireAuth, requirePermission('users_mgmt'), async (req: AuthedRequest, res) => {
    const { username, password, fullName, phone, vehicleType, vehiclePlate } = req.body ?? {};
    if (typeof username !== 'string' || typeof password !== 'string' || typeof fullName !== 'string' || !fullName.trim()) {
      res.status(400).json({ error: 'الاسم الكامل واسم المستخدم وكلمة المرور حقول إلزامية.' });
      return;
    }
    const result = await createDriver({
      username,
      password,
      fullName,
      phone: typeof phone === 'string' ? phone : '',
      vehicleType: typeof vehicleType === 'string' ? vehicleType : 'سيارة نقل / فان',
      vehiclePlate: typeof vehiclePlate === 'string' ? vehiclePlate : '',
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    await logActivity({
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      actionType: 'driver_created',
      summary: `إنشاء حساب سائق: ${result.driver.fullName} (${result.driver.vehicleType}${result.driver.vehiclePlate ? ` · لوحة: ${result.driver.vehiclePlate}` : ''})`,
      targetId: result.driver.id,
    });
    broadcastEvent('user_updated', { driver: result.driver });
    res.status(201).json({ driver: result.driver });
  });

  app.patch('/api/admin/drivers/:id', requireAuth, requirePermission('users_mgmt'), async (req: AuthedRequest, res) => {
    const { isActive, password, phone, vehicleType, vehiclePlate } = req.body ?? {};
    const result = await updateDriver(String(req.params.id), {
      isActive,
      password,
      phone,
      vehicleType,
      vehiclePlate,
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    await logActivity({
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      actionType: 'driver_updated',
      summary: `تحديث بيانات السائق ${result.driver.fullName}${result.driver.vehiclePlate ? ` (${result.driver.vehiclePlate})` : ''}`,
      targetId: result.driver.id,
    });
    broadcastEvent('user_updated', { driver: result.driver });
    res.json({ driver: result.driver });
  });

  app.post('/api/admin/employees', requireAuth, requirePermission('users_mgmt'), async (req: AuthedRequest, res) => {
    const { username, password, fullName, phone, jobTitle, permissions, trackAccountCode } = req.body ?? {};
    if (typeof username !== 'string' || typeof password !== 'string' || typeof fullName !== 'string' || !fullName.trim()) {
      res.status(400).json({ error: 'الاسم الكامل واسم المستخدم وكلمة المرور حقول إلزامية.' });
      return;
    }
    const result = await createEmployee({
      username,
      password,
      fullName,
      phone: typeof phone === 'string' ? phone : '',
      jobTitle: typeof jobTitle === 'string' ? jobTitle : 'مشرف تشغيل',
      permissions: Array.isArray(permissions) ? permissions : [],
      trackAccountCode: typeof trackAccountCode === 'string' ? trackAccountCode : undefined,
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    await logActivity({
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      actionType: 'employee_created',
      summary: `إضافة موظف جديد: ${result.employee.fullName} (@${result.employee.username})`,
      targetId: result.employee.id,
    });
    broadcastEvent('user_updated', { employee: result.employee });
    res.status(201).json({ employee: result.employee });
  });

  app.patch('/api/admin/employees/:id', requireAuth, requirePermission('users_mgmt'), async (req: AuthedRequest, res) => {
    const { isActive, password, jobTitle, phone, permissions, trackAccountCode } = req.body ?? {};
    const result = await updateEmployee(String(req.params.id), {
      isActive,
      password,
      jobTitle,
      phone,
      permissions,
      trackAccountCode,
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    await logActivity({
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      actionType: 'employee_updated',
      summary: `تحديث حساب الموظف ${result.employee.fullName}`,
      targetId: result.employee.id,
    });
    broadcastEvent('user_updated', { employee: result.employee });
    res.json({ employee: result.employee });
  });

  app.post('/api/admin/merchants', requireAuth, requirePermission('users_mgmt'), async (req: AuthedRequest, res) => {
    const { username, password, fullName, phone, address, zone, trackAccountCode } = req.body ?? {};
    if (typeof username !== 'string' || typeof password !== 'string' || typeof fullName !== 'string' || !fullName.trim()) {
      res.status(400).json({ error: 'اسم المتجر واسم المستخدم وكلمة المرور حقول إلزامية.' });
      return;
    }
    const result = await createMerchant({
      username,
      password,
      fullName,
      phone: typeof phone === 'string' ? phone : '',
      address: typeof address === 'string' ? address : '',
      zone: typeof zone === 'string' ? zone : '',
      trackAccountCode: typeof trackAccountCode === 'string' ? trackAccountCode : undefined,
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    await logActivity({
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      actionType: 'merchant_created',
      summary: `إنشاء حساب تاجر: ${result.merchant.fullName} (تراك: ${result.merchant.trackAccountCode})`,
      targetId: result.merchant.id,
    });
    broadcastEvent('user_updated', { merchant: result.merchant });
    res.status(201).json({ merchant: result.merchant });
  });

  app.patch('/api/admin/merchants/:id', requireAuth, requirePermission('users_mgmt'), async (req: AuthedRequest, res) => {
    const { isActive, password, phone, address, zone, trackAccountCode } = req.body ?? {};
    const result = await updateMerchant(String(req.params.id), {
      isActive,
      password,
      phone,
      address,
      zone,
      trackAccountCode,
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    await logActivity({
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      actionType: 'merchant_updated',
      summary: `تحديث بيانات التاجر ${result.merchant.fullName} (تراك: ${result.merchant.trackAccountCode})`,
      targetId: result.merchant.id,
    });
    broadcastEvent('user_updated', { merchant: result.merchant });
    res.json({ merchant: result.merchant });
  });

  // --- Pickup, Pull & Return Missions ---
  app.post('/api/admin/missions', requireAuth, requireStaff, async (req: AuthedRequest, res) => {
    const {
      courierId,
      driverId,
      merchantId,
      missionType,
      merchantName,
      merchantPhone,
      address,
      locationUrl,
      expectedCount,
      notes,
      trackCode,
      lat,
      lng,
      shipments,
      waybillPhotosBase64,
    } = req.body ?? {};
    if (typeof merchantName !== 'string' || typeof address !== 'string' || !merchantName.trim() || !address.trim()) {
      res.status(400).json({ error: 'يرجى تحديد اسم التاجر والعنوان بالتفصيل.' });
      return;
    }

    const type: MissionType =
      missionType === 'return' ? 'return' : missionType === 'pull' ? 'pull' : 'pickup';
    const cleanLocationUrl = sanitizeLocationUrl(locationUrl);
    if (typeof locationUrl === 'string' && locationUrl.trim() && !cleanLocationUrl) {
      res.status(400).json({ error: 'رابط اللوكيشن غير صالح — يرجى إدخال رابط خرائط يبدأ بـ https:// أو إحداثيات صحيحة.' });
      return;
    }

    const missionId = crypto.randomUUID();
    let media: MissionMediaItem[] = [];
    if (Array.isArray(waybillPhotosBase64) && waybillPhotosBase64.length > 0) {
      const persisted = await persistMediaItems(
        missionId,
        waybillPhotosBase64.map((d: string) => ({ dataUrl: d, type: 'waybill_photo', label: 'بوليصة مسح المالك/الموظف' })),
      );
      if (persisted.ok) media = persisted.media;
    }

    let resolvedLat = typeof lat === 'number' && Number.isFinite(lat) ? lat : undefined;
    let resolvedLng = typeof lng === 'number' && Number.isFinite(lng) ? lng : undefined;
    if ((resolvedLat === undefined || resolvedLng === undefined) && cleanLocationUrl) {
      const fromLink = await resolveCoordsFromLocationUrl(cleanLocationUrl);
      if (typeof fromLink.lat === 'number' && typeof fromLink.lng === 'number') {
        resolvedLat = fromLink.lat;
        resolvedLng = fromLink.lng;
      }
    }
    if (resolvedLat === undefined || resolvedLng === undefined) {
      const geo = await geocodeAddressServer(address);
      if (typeof geo.lat === 'number' && typeof geo.lng === 'number') {
        resolvedLat = geo.lat;
        resolvedLng = geo.lng;
      }
    }

    const result = await createMission({
      id: missionId,
      courierId: typeof courierId === 'string' && courierId.trim() ? courierId.trim() : null,
      driverId: typeof driverId === 'string' && driverId.trim() ? driverId.trim() : null,
      merchantId: typeof merchantId === 'string' && merchantId.trim() ? merchantId.trim() : null,
      missionType: type,
      merchantName,
      merchantPhone: typeof merchantPhone === 'string' ? merchantPhone : '',
      address,
      locationUrl: cleanLocationUrl,
      expectedCount: Number(expectedCount) || 1,
      notes: typeof notes === 'string' ? notes : '',
      trackCode: typeof trackCode === 'string' ? trackCode : undefined,
      lat: resolvedLat,
      lng: resolvedLng,
      shipments: Array.isArray(shipments) ? shipments : undefined,
      media,
    });

    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }

    const serialized = serializeMissionForClient(result.mission);
    const typeAr = type === 'return' ? 'مرتجع' : type === 'pull' ? 'سحب شحنة' : 'بيك أب';
    await logActivity({
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      actionType: 'mission_created',
      summary: `إنشاء أمر ${typeAr} ${result.mission.missionCode} (${result.mission.merchantName})`,
      targetId: result.mission.id,
    });
    broadcastEvent('mission_created', { mission: serialized }, {
      courierId: result.mission.courierId,
      merchantId: result.mission.merchantId,
    });
    res.status(201).json({ mission: serialized });
  });

  // Merchant Portal: view own missions & deliveries + create pickup/pull/return request
  app.get('/api/merchant/overview', requireAuth, (req: AuthedRequest, res) => {
    if (req.user!.role !== 'merchant') {
      res.status(403).json({ error: 'هذه البيانات متاحة لحساب التاجر فقط.' });
      return;
    }
    const missions = listMissions({ merchantId: req.user!.id }).map(serializeMissionForClient);
    const deliveries = listDeliveries({ merchantId: req.user!.id }).map(serializeDeliveryForClient);
    res.json({
      missions,
      deliveries,
      settings: getSettings(),
    });
  });

  app.post('/api/merchant/missions', requireAuth, async (req: AuthedRequest, res) => {
    if (req.user!.role !== 'merchant') {
      res.status(403).json({ error: 'متاح لحساب التاجر فقط.' });
      return;
    }
    const settings = getSettings();
    const { missionType, address, expectedCount, notes, phone, locationUrl } = req.body ?? {};
    const finalAddress = typeof address === 'string' && address.trim() ? address.trim() : req.user!.address || '';
    if (!finalAddress) {
      res.status(400).json({ error: 'يرجى إدخال عنوان السحب بالتفصيل.' });
      return;
    }
    const type: MissionType =
      missionType === 'return' ? 'return' : missionType === 'pull' ? 'pull' : 'pickup';

    const cleanLocationUrl = settings.allowMerchantLocationLink ? sanitizeLocationUrl(locationUrl) : undefined;
    if (settings.allowMerchantLocationLink && typeof locationUrl === 'string' && locationUrl.trim() && !cleanLocationUrl) {
      res.status(400).json({ error: 'رابط اللوكيشن غير صالح — يرجى إدخال رابط خرائط صحيح يبدأ بـ https://' });
      return;
    }

    let resolvedLat: number | undefined;
    let resolvedLng: number | undefined;
    if (cleanLocationUrl) {
      const fromLink = await resolveCoordsFromLocationUrl(cleanLocationUrl);
      resolvedLat = fromLink.lat;
      resolvedLng = fromLink.lng;
    }
    if (resolvedLat === undefined || resolvedLng === undefined) {
      const geo = await geocodeAddressServer(finalAddress);
      resolvedLat = geo.lat;
      resolvedLng = geo.lng;
    }

    const result = await createMission({
      courierId: null,
      merchantId: req.user!.id,
      missionType: type,
      merchantName: req.user!.fullName,
      merchantPhone: typeof phone === 'string' && phone.trim() ? phone.trim() : req.user!.phone || '',
      address: finalAddress,
      locationUrl: cleanLocationUrl,
      expectedCount: Number(expectedCount) || 1,
      notes: typeof notes === 'string' ? notes : '',
      trackCode: req.user!.trackAccountCode,
      lat: resolvedLat,
      lng: resolvedLng,
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    const serialized = serializeMissionForClient(result.mission);
    const typeAr = type === 'return' ? 'مرتجع' : type === 'pull' ? 'سحب شحنة' : 'بيك أب';
    await logActivity({
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: 'merchant',
      actionType: 'merchant_mission_requested',
      summary: `طلب التاجر ${req.user!.fullName} أمر ${typeAr} جديد (${result.mission.missionCode})`,
      targetId: result.mission.id,
    });
    broadcastEvent('mission_created', { mission: serialized }, { merchantId: req.user!.id });
    res.status(201).json({ mission: serialized });
  });

  app.patch('/api/admin/missions/:id/assign', requireAuth, requireStaff, async (req: AuthedRequest, res) => {
    const { courierId, driverId } = req.body ?? {};
    if (typeof courierId !== 'string' || !courierId.trim()) {
      res.status(400).json({ error: 'يرجى اختيار المندوب أولاً.' });
      return;
    }
    const existing = getMissionById(String(req.params.id));
    const driverPatch = driverId === undefined ? undefined : typeof driverId === 'string' ? driverId.trim() || null : null;
    const result = await assignMissionCourier(String(req.params.id), courierId.trim(), driverPatch);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    const serialized = serializeMissionForClient(result.mission);
    const eventName = existing?.courierId === null ? 'mission_created' : 'mission_updated';
    await logActivity({
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      actionType: 'mission_assigned',
      summary: `إسناد ${result.mission.missionCode} للمندوب ${result.mission.courierName}${result.mission.driverName ? ` والسائق ${result.mission.driverName}` : ''}`,
      targetId: result.mission.id,
    });
    broadcastEvent(eventName, { mission: serialized }, {
      courierId: result.mission.courierId,
      merchantId: result.mission.merchantId,
    });
    res.json({ mission: serialized });
  });

  // Warehouse receiving & shelving ("تنزيل المخزن وتسكين الشحنات" + optional owner camera photo)
  app.patch('/api/admin/missions/:id/hub', requireAuth, requireStaff, async (req: AuthedRequest, res) => {
    const missionId = String(req.params.id);
    const { warehouseRack, status, warehousePhotoBase64 } = req.body ?? {};
    const targetStatus: MissionStatus = status === 'warehouse_stocked' ? 'warehouse_stocked' : 'delivered_to_hub';

    let mediaItem: MissionMediaItem | undefined;
    if (typeof warehousePhotoBase64 === 'string' && warehousePhotoBase64.startsWith('data:image/')) {
      const persisted = await persistMediaItems(missionId, [
        { dataUrl: warehousePhotoBase64, type: 'warehouse_photo', label: warehouseRack ? `رف ${warehouseRack}` : 'استلام المخزن' },
      ]);
      if (!persisted.ok) {
        res.status(400).json({ error: persisted.error });
        return;
      }
      mediaItem = persisted.media[0];
    }

    const result = await updateMissionStatus(missionId, null, targetStatus, {
      warehouseRack: typeof warehouseRack === 'string' ? warehouseRack : undefined,
      mediaItem,
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    const serialized = serializeMissionForClient(result.mission);
    await logActivity({
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      actionType: 'warehouse_shelved',
      summary: `توريد وتسكين ${result.mission.missionCode} في المخزن ${result.mission.warehouseRack ? `(رف ${result.mission.warehouseRack})` : ''}`,
      targetId: result.mission.id,
    });
    broadcastEvent('mission_updated', { mission: serialized }, {
      courierId: result.mission.courierId,
      merchantId: result.mission.merchantId,
    });
    res.json({ mission: serialized });
  });

  // Owner/Staff capture camera photo directly onto a mission (waybill or warehouse photo)
  app.post('/api/admin/missions/:id/media', requireAuth, requireStaff, async (req: AuthedRequest, res) => {
    const missionId = String(req.params.id);
    const { photoBase64, mediaType, label } = req.body ?? {};
    if (typeof photoBase64 !== 'string' || !photoBase64.startsWith('data:image/')) {
      res.status(400).json({ error: 'يرجى التقاط صورة صالحة.' });
      return;
    }
    const validType: MissionMediaItem['type'] =
      mediaType === 'warehouse_photo' || mediaType === 'waybill_photo' || mediaType === 'product_photo'
        ? mediaType
        : 'warehouse_photo';
    const persisted = await persistMediaItems(missionId, [
      { dataUrl: photoBase64, type: validType, label: typeof label === 'string' ? label : undefined },
    ]);
    if (!persisted.ok || persisted.media.length === 0) {
      res.status(400).json({ error: persisted.ok ? 'تعذر حفظ الصورة.' : persisted.error });
      return;
    }
    const result = await addMissionMedia(missionId, persisted.media[0]);
    if (!result.ok) {
      res.status(404).json({ error: result.error });
      return;
    }
    const serialized = serializeMissionForClient(result.mission);
    await logActivity({
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      actionType: 'media_uploaded',
      summary: `إضافة صورة (${validType}) للمهمة ${result.mission.missionCode} وحفظها في السحابة`,
      targetId: result.mission.id,
    });
    broadcastEvent('mission_updated', { mission: serialized }, {
      courierId: result.mission.courierId,
      merchantId: result.mission.merchantId,
    });
    res.json({ mission: serialized });
  });

  app.patch('/api/admin/missions/:id/archive', requireAuth, requireStaff, async (req: AuthedRequest, res) => {
    const missionId = String(req.params.id);
    const existing = getMissionById(missionId);
    if (!existing) {
      res.status(404).json({ error: 'المهمة غير موجودة.' });
      return;
    }
    const archived = Boolean(req.body?.archived);
    const result = await updateMissionStatus(missionId, null, existing.status, { archived });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    const serialized = serializeMissionForClient(result.mission);
    broadcastEvent('mission_updated', { mission: serialized }, {
      courierId: result.mission.courierId,
      merchantId: result.mission.merchantId,
    });
    res.json({ mission: serialized });
  });

  app.delete('/api/admin/missions/:id', requireAuth, requireStaff, async (req: AuthedRequest, res) => {
    const id = String(req.params.id);
    const existing = getMissionById(id);
    const result = await deleteMission(id);
    if (!result.ok) {
      res.status(404).json({ error: result.error });
      return;
    }
    if (existing) {
      await logActivity({
        actorId: req.user!.id,
        actorName: req.user!.fullName,
        actorRole: req.user!.role,
        actionType: 'mission_deleted',
        summary: `حذف المهمة ${existing.missionCode} (${existing.merchantName})`,
        targetId: id,
      });
      broadcastEvent('mission_deleted', { missionId: id }, {
        courierId: existing.courierId,
        merchantId: existing.merchantId,
      });
    }
    res.json({ ok: true });
  });

  // --- Courier & Driver Endpoints ---
  app.get('/api/courier/missions', requireAuth, (req: AuthedRequest, res) => {
    const targetParticipantId = req.user!.role === 'admin' || req.user!.role === 'employee' ? undefined : req.user!.id;
    const missions = listMissions(targetParticipantId ? { participantId: targetParticipantId } : undefined).map(
      serializeMissionForClient,
    );
    const deliveries = listDeliveries(targetParticipantId ? { participantId: targetParticipantId } : undefined).map(
      serializeDeliveryForClient,
    );
    res.json({
      missions,
      deliveries,
      drivers: listDrivers().filter((d) => d.isActive),
      attendance: listAttendance().filter((a) => a.userId === req.user!.id).slice(0, 20),
      settings: getSettings(),
    });
  });

  // Server-side Geocoding Proxy (v4 Geocoding API)
  app.post('/api/maps/geocode', requireAuth, async (req: AuthedRequest, res) => {
    const { address } = req.body ?? {};
    if (typeof address !== 'string' || address.trim().length < 3) {
      res.status(400).json({ error: 'يرجى إدخال عنوان صالح للبحث الجغرافي.' });
      return;
    }
    const geo = await geocodeAddressServer(address);
    if (geo.quotaExceeded) {
      res.status(429).json({
        error: 'تم بلوغ الحد اليومي لخدمة الخرائط.',
        status: 'RESOURCE_EXHAUSTED',
      });
      return;
    }
    if (typeof geo.lat !== 'number' || typeof geo.lng !== 'number') {
      res.status(404).json({ error: 'لم يتم العثور على إحداثيات دقيقة لهذا العنوان.' });
      return;
    }
    res.json({
      lat: geo.lat,
      lng: geo.lng,
      formattedAddress: geo.formattedAddress || address.trim(),
    });
  });

  // Courier live GPS update for Field Radar & Navigation
  app.post('/api/courier/location', requireAuth, async (req: AuthedRequest, res) => {
    const { lat, lng, heading, speedKmh, gpsAccuracy, gpsActive, courierId: targetCourierId } = req.body ?? {};
    const resolvedId =
      req.user!.role === 'courier'
        ? req.user!.id
        : (req.user!.role === 'admin' || req.user!.role === 'employee') && typeof targetCourierId === 'string'
        ? targetCourierId
        : null;

    if (!resolvedId) {
      res.json({ ok: true });
      return;
    }
    if (typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      res.status(400).json({ error: 'إحداثيات غير صالحة.' });
      return;
    }
    const result = await updateCourier(resolvedId, {
      lat,
      lng,
      heading: typeof heading === 'number' && Number.isFinite(heading) ? heading : undefined,
      speedKmh: typeof speedKmh === 'number' && Number.isFinite(speedKmh) ? speedKmh : undefined,
      gpsAccuracy: typeof gpsAccuracy === 'number' && Number.isFinite(gpsAccuracy) ? gpsAccuracy : undefined,
      gpsActive: typeof gpsActive === 'boolean' ? gpsActive : true,
    });
    if (result.ok) {
      broadcastEvent('courier_updated', { courier: result.courier });
    }
    res.json({ ok: true, courier: result.ok ? result.courier : undefined });
  });

  app.patch('/api/courier/missions/:id/status', requireAuth, async (req: AuthedRequest, res) => {
    const { status, statusReason, postponedTo } = req.body ?? {};
    const allowed: MissionStatus[] = [
      'pending',
      'assigned',
      'en_route',
      'arrived',
      'cancelled',
      'merchant_not_ready',
      'postponed',
    ];
    if (!allowed.includes(status)) {
      res.status(400).json({ error: 'حالة غير صالحة.' });
      return;
    }
    const courierFilter = req.user!.role === 'admin' || req.user!.role === 'employee' ? null : req.user!.id;
    const result = await updateMissionStatus(String(req.params.id), courierFilter, status, {
      statusReason: typeof statusReason === 'string' ? statusReason : undefined,
      postponedTo: typeof postponedTo === 'string' ? postponedTo : undefined,
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    const serialized = serializeMissionForClient(result.mission);
    const statusLabels: Record<string, string> = {
      en_route: 'في الطريق للتاجر',
      arrived: 'وصل لمقر التاجر',
      cancelled: 'كنسل / إلغاء السحب',
      merchant_not_ready: 'التاجر غير جاهز',
      postponed: 'تأجيل السحب',
    };
    await logActivity({
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      actionType: 'mission_status_changed',
      summary: `تحديث حالة ${result.mission.missionCode} إلى (${statusLabels[status] || status})${
        statusReason ? ` — السبب: ${statusReason}` : ''
      }`,
      targetId: result.mission.id,
    });
    broadcastEvent('mission_updated', { mission: serialized }, {
      courierId: result.mission.courierId,
      merchantId: result.mission.merchantId,
    });
    res.json({ mission: serialized });
  });

  // Smart Waybill Camera Scanner via Google Gemini API (Server-Side Only)
  app.post('/api/scan-waybill', requireAuth, async (req: AuthedRequest, res) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      res.status(500).json({
        error: 'مفتاح GEMINI_API_KEY غير مضبوط على الخادم. يرجى إضافته في Settings > Secrets.',
      });
      return;
    }

    const { imageBase64, mimeType } = req.body ?? {};
    if (typeof imageBase64 !== 'string' || imageBase64.length < 32) {
      res.status(400).json({ error: 'لم يتم إرفاق صورة صالحة للبوليصة.' });
      return;
    }

    const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '').replace(/\s/g, '');
    const safeMime =
      mimeType === 'image/png' || mimeType === 'image/webp' || mimeType === 'image/jpeg'
        ? mimeType
        : 'image/jpeg';

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: safeMime,
                data: cleanBase64,
              },
            },
            {
              text:
                'اقرأ بوليصة الشحن أو الباركود/QR في الصورة واستخرج بدقة هذه الحقول الأربعة فقط: ' +
                '1) trackingNumber: رقم البوليصة أو كود التتبع أو الباركود/QR (الأولوية القصوى لاستخراج الكود بدقة بدون مسافات زائدة). ' +
                '2) customerName: اسم العميل المستلم (أو اسم المتجر/المستلم إذا وُجد، وإلا نص فارغ). ' +
                '3) address: عنوان التوصيل الكامل (أو نص فارغ إذا كان باركود فقط). ' +
                '4) codAmount: المبلغ المطلوب تحصيله (رقم فقط، وإذا كان مدفوعاً أو غير موجود أعد 0). ' +
                'إذا لم يكن الحقل واضحاً أعد نصاً فارغاً.',
            },
          ],
        },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              trackingNumber: { type: Type.STRING, description: 'رقم البوليصة / التتبع' },
              customerName: { type: Type.STRING, description: 'اسم العميل' },
              address: { type: Type.STRING, description: 'العنوان' },
              codAmount: { type: Type.NUMBER, description: 'المبلغ المطلوب تحصيله COD' },
            },
            required: ['trackingNumber', 'customerName', 'address', 'codAmount'],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText) as {
        trackingNumber?: unknown;
        customerName?: unknown;
        address?: unknown;
        codAmount?: unknown;
      };

      const trackingNumber = String(parsed.trackingNumber ?? '').trim();
      logActivity({
        actorId: req.user!.id,
        actorName: req.user!.fullName,
        actorRole: req.user!.role,
        actionType: 'ai_waybill_scan',
        summary: `قراءة بوليصة بالكاميرا والذكاء الاصطناعي (${trackingNumber || 'غير مقروء'})`,
      });

      res.json({
        trackingNumber,
        customerName: String(parsed.customerName ?? '').trim(),
        address: String(parsed.address ?? '').trim(),
        codAmount: Number.isFinite(Number(parsed.codAmount)) ? Math.max(0, Number(parsed.codAmount)) : 0,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('Waybill scan error:', msg);
      if (msg.includes('403') || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
        res.status(403).json({
          error: 'تعذر التحقق من مفتاح Gemini API. يرجى مراجعة المفتاح في Settings > Secrets.',
        });
        return;
      }
      if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
        res.status(429).json({
          error: 'تم تجاوز حد الاستخدام المؤقت لخدمة الذكاء الاصطناعي، يرجى المحاولة بعد قليل.',
        });
        return;
      }
      res.status(502).json({ error: 'تعذر قراءة البوليصة بالذكاء الاصطناعي. تأكد من وضوح الصورة وحاول مجدداً.' });
    }
  });

  // Complete Pickup / Return Mission with Waybill Photos + Product Photos + Touch Signature -> Cloud Storage
  app.post('/api/courier/missions/:id/complete', requireAuth, async (req: AuthedRequest, res) => {
    const missionId = String(req.params.id);
    const { shipments, productPhotosBase64, waybillPhotosBase64, signatureBase64, notes, driverId } = req.body ?? {};
    const settings = getSettings();

    if (!Array.isArray(shipments) || shipments.length === 0) {
      res.status(400).json({ error: 'يجب إضافة شحنة واحدة على الأقل قبل تأكيد الاستلام.' });
      return;
    }

    if (settings.requireProductPhoto && (!Array.isArray(productPhotosBase64) || productPhotosBase64.length === 0)) {
      res.status(400).json({ error: 'تصوير المنتجات أو المرتجعات إلزامي (صورة واحدة على الأقل).' });
      return;
    }

    if (settings.requireSignature && (typeof signatureBase64 !== 'string' || !signatureBase64.startsWith('data:image/'))) {
      res.status(400).json({ error: 'توقيع التاجر / المرسل إلزامي لإصدار الإيصال.' });
      return;
    }

    const mediaToSave: Array<{ dataUrl: string; type: MissionMediaItem['type']; label?: string }> = [];
    if (Array.isArray(waybillPhotosBase64)) {
      for (const w of waybillPhotosBase64) {
        if (typeof w === 'string') {
          mediaToSave.push({ dataUrl: w, type: 'waybill_photo', label: 'صورة البوليصة (مسح تلقائي)' });
        } else if (w && typeof w === 'object' && typeof (w as { dataUrl?: unknown }).dataUrl === 'string') {
          const obj = w as { dataUrl: string; label?: unknown };
          mediaToSave.push({
            dataUrl: obj.dataUrl,
            type: 'waybill_photo',
            label: typeof obj.label === 'string' && obj.label.trim() ? obj.label.trim() : 'صورة البوليصة (مسح تلقائي)',
          });
        }
      }
    }
    if (Array.isArray(productPhotosBase64)) {
      for (const p of productPhotosBase64) {
        if (typeof p === 'string') {
          mediaToSave.push({ dataUrl: p, type: 'product_photo', label: 'حالة الشحنة / المنتج (يدوي)' });
        } else if (p && typeof p === 'object' && typeof (p as { dataUrl?: unknown }).dataUrl === 'string') {
          const obj = p as { dataUrl: string; label?: unknown };
          mediaToSave.push({
            dataUrl: obj.dataUrl,
            type: 'product_photo',
            label: typeof obj.label === 'string' && obj.label.trim() ? obj.label.trim() : 'حالة الشحنة / المنتج (يدوي)',
          });
        }
      }
    }
    if (typeof signatureBase64 === 'string' && signatureBase64.startsWith('data:image/')) {
      mediaToSave.push({ dataUrl: signatureBase64, type: 'signature', label: 'توقيع التاجر' });
    }

    const persisted = await persistMediaItems(missionId, mediaToSave);
    if (!persisted.ok) {
      res.status(400).json({ error: persisted.error });
      return;
    }

    const courierFilter = req.user!.role === 'admin' || req.user!.role === 'employee' ? null : req.user!.id;
    const driverPatch = driverId === undefined ? undefined : typeof driverId === 'string' ? driverId.trim() || null : null;
    const result = await completeMission(missionId, courierFilter, {
      shipments,
      media: persisted.media,
      notes: typeof notes === 'string' ? notes : undefined,
      driverId: driverPatch,
    });

    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }

    const serialized = serializeMissionForClient(result.mission);
    await logActivity({
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      actionType: 'mission_completed',
      summary: `اكتمال استلام ${result.mission.missionCode} (${result.mission.shipments.length} طرد · ${persisted.media.length} ملف سحابي)`,
      targetId: result.mission.id,
    });
    broadcastEvent('mission_updated', { mission: serialized }, {
      courierId: result.mission.courierId,
      merchantId: result.mission.merchantId,
    });
    res.json({ mission: serialized });
  });

  // --- Delivery Shipments ("شحنات التسليم") ---
  app.post('/api/admin/deliveries', requireAuth, requireStaff, async (req: AuthedRequest, res) => {
    const {
      trackingNumber,
      customerName,
      customerPhone,
      address,
      codAmount,
      courierId,
      driverId,
      merchantId,
      merchantName,
      notes,
      waybillPhotoBase64,
    } = req.body ?? {};
    if (typeof customerName !== 'string' || typeof address !== 'string' || !customerName.trim() || !address.trim()) {
      res.status(400).json({ error: 'اسم العميل والعنوان حقول إلزامية لشحنة التسليم.' });
      return;
    }

    const deliveryId = crypto.randomUUID();
    let media: MissionMediaItem[] = [];
    if (typeof waybillPhotoBase64 === 'string' && waybillPhotoBase64.startsWith('data:image/')) {
      const persisted = await persistMediaItems(deliveryId, [
        { dataUrl: waybillPhotoBase64, type: 'waybill_photo', label: 'بوليصة تسليم' },
      ]);
      if (persisted.ok) media = persisted.media;
    }

    const geo = await geocodeAddressServer(address);

    const result = await createDelivery({
      id: deliveryId,
      trackingNumber: typeof trackingNumber === 'string' ? trackingNumber : undefined,
      customerName,
      customerPhone: typeof customerPhone === 'string' ? customerPhone : '',
      address,
      codAmount: Number(codAmount) || 0,
      courierId: typeof courierId === 'string' && courierId.trim() ? courierId.trim() : null,
      driverId: typeof driverId === 'string' && driverId.trim() ? driverId.trim() : null,
      merchantId: typeof merchantId === 'string' && merchantId.trim() ? merchantId.trim() : null,
      merchantName: typeof merchantName === 'string' ? merchantName : 'تاجر عام',
      notes: typeof notes === 'string' ? notes : '',
      lat: geo.lat,
      lng: geo.lng,
      media,
    });

    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    const serialized = serializeDeliveryForClient(result.delivery);
    await logActivity({
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      actionType: 'delivery_created',
      summary: `إنشاء شحنة تسليم ${result.delivery.trackingNumber} للعميل ${result.delivery.customerName}`,
      targetId: result.delivery.id,
    });
    broadcastEvent('delivery_updated', { delivery: serialized }, {
      courierId: result.delivery.courierId,
      merchantId: result.delivery.merchantId,
    });
    res.status(201).json({ delivery: serialized });
  });

  // Bulk Excel Import for Delivery Shipments
  app.post('/api/admin/deliveries/bulk', requireAuth, requireStaff, async (req: AuthedRequest, res) => {
    const { rows } = req.body ?? {};
    if (!Array.isArray(rows) || rows.length === 0) {
      res.status(400).json({ error: 'يرجى إرسال قائمة شحنات صالحة للاستيراد.' });
      return;
    }
    if (rows.length > 500) {
      res.status(400).json({ error: 'الحد الأقصى للاستيراد في الدفعة الواحدة هو 500 شحنة.' });
      return;
    }
    const result = await bulkCreateDeliveries(rows);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    if (result.createdCount === 0) {
      res.status(400).json({ error: 'لم يتم استيراد أي شحنة — تأكد من وجود عمود (اسم العميل) و(العنوان) في الملف.' });
      return;
    }
    const serialized = result.deliveries.map(serializeDeliveryForClient);
    await logActivity({
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      actionType: 'bulk_deliveries_imported',
      summary: `استيراد ${result.createdCount} شحنة تسليم دفعة واحدة من ملف إكسيل`,
    });
    broadcastEvent('delivery_updated', { bulkCount: result.createdCount });
    res.status(201).json({
      createdCount: result.createdCount,
      skippedCount: result.skippedCount,
      deliveries: serialized,
    });
  });

  app.patch('/api/deliveries/:id', requireAuth, async (req: AuthedRequest, res) => {
    const { status, courierId, driverId, statusReason, warehouseRack, archived, photoBase64 } = req.body ?? {};
    const courierFilter = req.user!.role === 'admin' || req.user!.role === 'employee' ? null : req.user!.id;

    let mediaItem: MissionMediaItem | undefined;
    if (typeof photoBase64 === 'string' && photoBase64.startsWith('data:image/')) {
      const persisted = await persistMediaItems(String(req.params.id), [
        { dataUrl: photoBase64, type: 'product_photo', label: 'إثبات تسليم / مرتجع' },
      ]);
      if (persisted.ok) mediaItem = persisted.media[0];
    }

    const validStatuses: DeliveryStatus[] = [
      'pending',
      'assigned',
      'out_for_delivery',
      'delivered',
      'returned',
      'postponed',
      'cancelled',
    ];
    const nextStatus = validStatuses.includes(status) ? (status as DeliveryStatus) : undefined;
    const driverPatch = driverId === undefined ? undefined : typeof driverId === 'string' ? driverId.trim() || null : null;

    const result = await updateDelivery(String(req.params.id), courierFilter, {
      status: nextStatus,
      courierId: typeof courierId === 'string' && courierId.trim() ? courierId.trim() : undefined,
      driverId: driverPatch,
      statusReason: typeof statusReason === 'string' ? statusReason : undefined,
      warehouseRack: typeof warehouseRack === 'string' ? warehouseRack : undefined,
      archived: typeof archived === 'boolean' ? archived : undefined,
      mediaItem,
    });

    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }

    const serialized = serializeDeliveryForClient(result.delivery);
    await logActivity({
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      actionType: 'delivery_updated',
      summary: `تحديث شحنة التسليم ${result.delivery.trackingNumber} (${result.delivery.status})`,
      targetId: result.delivery.id,
    });
    broadcastEvent('delivery_updated', { delivery: serialized }, {
      courierId: result.delivery.courierId,
      merchantId: result.delivery.merchantId,
    });
    res.json({ delivery: serialized });
  });

  app.delete('/api/admin/deliveries/:id', requireAuth, requireStaff, async (req: AuthedRequest, res) => {
    const id = String(req.params.id);
    const result = await deleteDelivery(id);
    if (!result.ok) {
      res.status(404).json({ error: result.error });
      return;
    }
    broadcastEvent('delivery_updated', { deletedId: id });
    res.json({ ok: true });
  });

  // --- Attendance Check-in / Check-out (with automatic GPS) ---
  app.post('/api/attendance', requireAuth, async (req: AuthedRequest, res) => {
    const { action, notes, lat, lng, locationUrl } = req.body ?? {};
    if (action !== 'check_in' && action !== 'check_out') {
      res.status(400).json({ error: 'يرجى تحديد تسجيل حضور أو انصراف.' });
      return;
    }
    const validLat =
      typeof lat === 'number' && Number.isFinite(lat) && lat >= -90 && lat <= 90 ? lat : undefined;
    const validLng =
      typeof lng === 'number' && Number.isFinite(lng) && lng >= -180 && lng <= 180 ? lng : undefined;
    const cleanLocationUrl =
      sanitizeLocationUrl(locationUrl) ||
      (validLat !== undefined && validLng !== undefined
        ? `https://www.google.com/maps?q=${validLat.toFixed(6)},${validLng.toFixed(6)}`
        : undefined);

    const result = await recordAttendance({
      userId: req.user!.id,
      userName: req.user!.fullName,
      userRole: req.user!.role,
      action,
      notes: typeof notes === 'string' ? notes : '',
      vehiclePlate: req.user!.vehiclePlate,
      lat: validLat,
      lng: validLng,
      locationUrl: cleanLocationUrl,
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    await logActivity({
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      actionType: action,
      summary: `${action === 'check_in' ? 'تسجيل حضور' : 'تسجيل انصراف'}: ${req.user!.fullName}${cleanLocationUrl ? ' (GPS 📍)' : ''}`,
      targetId: result.entry.id,
    });
    broadcastEvent('attendance_updated', { entry: result.entry });
    res.status(201).json({ entry: result.entry });
  });

  // --- Settings & Factory Reset ---
  app.patch('/api/admin/settings', requireAuth, requirePermission('settings'), async (req: AuthedRequest, res) => {
    const result = await updateSettings(req.body ?? {});
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    await logActivity({
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: req.user!.role,
      actionType: 'settings_updated',
      summary: `تعديل إعدادات ونصوص النظام (${result.settings.companyName})`,
    });
    broadcastEvent('settings_updated', { settings: result.settings }, { allClients: true });
    res.json({ settings: result.settings });
  });

  app.post('/api/admin/factory-reset', requireAuth, requireOwner, async (req: AuthedRequest, res) => {
    const scope = req.body?.scope === 'full' ? 'full' : 'operations';
    const result = await factoryReset(scope);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    await logActivity({
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: 'admin',
      actionType: 'factory_reset',
      summary: `تنفيذ إعادة ضبط المصنع (${scope === 'full' ? 'شامل مع تصفير المستخدمين' : 'العمليات اليومية فقط'})`,
    });
    broadcastEvent('factory_reset', { scope, settings: result.settings }, { allClients: true });
    res.json({ ok: true, settings: result.settings });
  });

  app.get('/api/admin/backup', requireAuth, requireOwner, (_req, res) => {
    const backup = exportDatabaseBackup();
    const dateStamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="fastpickup-backup-${dateStamp}.json"`);
    res.json({
      exportedAt: new Date().toISOString(),
      backup,
    });
  });

  // Safe authenticated JSON project export (never exposes password hashes/salts)
  app.get('/api/export-project', requireAuth, (req: AuthedRequest, res) => {
    const dateStamp = new Date().toISOString().slice(0, 10);
    const isStaff = req.user!.role === 'admin' || req.user!.role === 'employee';
    const settings = getSettings();

    const payload = isStaff
      ? {
          exportedAt: new Date().toISOString(),
          exportedBy: { id: req.user!.id, fullName: req.user!.fullName, role: req.user!.role },
          settings,
          couriers: listCouriers(),
          drivers: listDrivers(),
          employees: listEmployees(),
          merchants: listMerchants(),
          missions: listMissions().map(serializeMissionForClient),
          deliveries: listDeliveries().map(serializeDeliveryForClient),
          attendance: listAttendance(),
          activities: listActivities(),
        }
      : req.user!.role === 'merchant'
      ? {
          exportedAt: new Date().toISOString(),
          exportedBy: { id: req.user!.id, fullName: req.user!.fullName, role: req.user!.role },
          settings,
          missions: listMissions({ merchantId: req.user!.id }).map(serializeMissionForClient),
          deliveries: listDeliveries({ merchantId: req.user!.id }).map(serializeDeliveryForClient),
        }
      : {
          exportedAt: new Date().toISOString(),
          exportedBy: { id: req.user!.id, fullName: req.user!.fullName, role: req.user!.role },
          settings,
          drivers: listDrivers().filter((d) => d.isActive),
          missions: listMissions({ participantId: req.user!.id }).map(serializeMissionForClient),
          deliveries: listDeliveries({ participantId: req.user!.id }).map(serializeDeliveryForClient),
        };

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="fastpickup-project-${dateStamp}.json"`);
    res.json(payload);
  });

  app.post('/api/admin/restore', requireAuth, requireOwner, async (req: AuthedRequest, res) => {
    const payload = req.body?.backup ?? req.body;
    const result = await importDatabaseBackup(payload);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    await logActivity({
      actorId: req.user!.id,
      actorName: req.user!.fullName,
      actorRole: 'admin',
      actionType: 'backup_restored',
      summary: 'استعادة نسخة احتياطية كاملة لقاعدة البيانات والعمليات والإعدادات',
    });
    broadcastEvent('factory_reset', { scope: 'restore', settings: result.state.settings }, { allClients: true });
    res.json({ ok: true, settings: result.state.settings });
  });

  // --- Comprehensive System Diagnostics ---
  app.get('/api/admin/diagnostics', requireAuth, requirePermission('diagnostics'), async (_req, res) => {
    const stats = getDiagnosticsStats();
    const schemaStatus = await checkSupabaseSchemaStatus();
    res.json({
      timestamp: new Date().toISOString(),
      serverHealthy: true,
      aiScannerConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      cloudStorageActive: isSupabaseConfigured() && schemaStatus.bucketReady,
      supabaseTablesReady: schemaStatus.tablesReady,
      storageBucketReady: schemaStatus.bucketReady,
      supabaseRealtimeActive: schemaStatus.realtimeActive,
      supabasePermissionDenied: schemaStatus.permissionDenied,
      supabaseKeyRole: schemaStatus.keyRole,
      missingTables: schemaStatus.missingTables,
      activeSseClients: sseClients.size,
      counts: stats.counts,
      uploadsBytes: stats.uploadsBytes,
    });
  });

  // Signed media download route with strict filename & path confinement + Supabase Storage fallback
  app.get('/api/uploads/:filename', async (req, res) => {
    const filename = String(req.params.filename);
    if (!/^[a-f0-9-]+\.(png|jpg|jpeg|webp)$/i.test(filename)) {
      res.status(400).end();
      return;
    }
    const exp = typeof req.query.exp === 'string' ? req.query.exp : '';
    const sig = typeof req.query.sig === 'string' ? req.query.sig : '';
    if (!verifyMediaSig(filename, exp, sig)) {
      res.status(403).end();
      return;
    }
    const resolved = path.resolve(UPLOADS_DIR, filename);
    if (resolved.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(resolved)) {
      res.sendFile(resolved);
      return;
    }

    // Fallback directly to Supabase Storage bucket when local uploads/ has been cleared or restarted
    const storagePath = findMediaStoragePath(filename);
    if (storagePath) {
      const downloaded = await downloadMediaFromSupabase(storagePath);
      if (downloaded) {
        res.setHeader('Content-Type', downloaded.contentType);
        res.setHeader('Cache-Control', 'private, max-age=3600');
        res.send(downloaded.buffer);
        return;
      }
    }
    res.status(404).end();
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'مسار API غير موجود.' });
  });

  return app;
}

let cachedApiApp: express.Express | null = null;
export function getApiApp(): express.Express {
  if (!cachedApiApp) {
    cachedApiApp = createApiApp();
  }
  return cachedApiApp;
}

