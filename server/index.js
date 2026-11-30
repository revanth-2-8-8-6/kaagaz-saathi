'use strict';

/*
 * HTTP server and REST API for Kaagaz Saathi.
 * Includes IP rate limiting, scrypt/HMAC cookie authentication,
 * protected checklist persistence, and static asset serving.
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const config = require('./config');
const engine = require('./engine');
const auth = require('./auth');
const { createStore } = require('./store');
const { createRateLimiter, getClientIp } = require('./rateLimit');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'"
};

function isHttpsRequest(req) {
  return Boolean(req.socket?.encrypted || req.headers['x-forwarded-proto'] === 'https');
}

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    ...SECURITY_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    ...extraHeaders
  });
  res.end(body);
}

function sendError(res, statusCode, message, extraHeaders = {}) {
  sendJson(res, statusCode, { ok: false, error: message }, extraHeaders);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let totalBytes = 0;
    const chunks = [];

    req.on('data', (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > config.MAX_BODY_BYTES) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        resolve(parsed && typeof parsed === 'object' ? parsed : {});
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });

    req.on('error', () => reject(new Error('READ_ERROR')));
  });
}

function serveStaticFile(reqPath, res) {
  const cleanPath = reqPath === '/' ? '/index.html' : reqPath;
  const resolved = path.resolve(config.PUBLIC_DIR, `.${cleanPath}`);

  if (!resolved.startsWith(config.PUBLIC_DIR)) {
    sendError(res, 403, 'Forbidden');
    return;
  }

  fs.readFile(resolved, (err, data) => {
    if (err) {
      sendError(res, 404, 'Not found');
      return;
    }
    const ext = path.extname(resolved).toLowerCase();
    res.writeHead(200, {
      ...SECURITY_HEADERS,
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Content-Length': data.length
    });
    res.end(data);
  });
}

function createRequestHandler(options = {}) {
  const sessions = new Map();
  const startedAt = Date.now();
  const sessionSecret = options.sessionSecret || config.getSessionSecret();
  const store = createStore(options.dataDir || config.getDataDir());
  const generalLimiter = createRateLimiter(options.generalRateLimit || config.RATE_LIMIT_GENERAL);
  const authLimiter = createRateLimiter(options.authRateLimit || config.RATE_LIMIT_AUTH);

  function pruneExpiredSessions() {
    const now = Date.now();
    for (const [id, session] of sessions.entries()) {
      if (now - session.updatedAt > config.SESSION_TTL_MS) {
        sessions.delete(id);
      }
    }
  }

  function getAuthenticatedUser(req) {
    const cookies = auth.parseCookies(req.headers.cookie);
    const token = cookies[config.AUTH_COOKIE_NAME];
    if (!token) return null;
    const payload = auth.verifyToken(token, sessionSecret);
    if (!payload || !payload.sub) return null;
    return store.findUserById(payload.sub);
  }

  function issueAuthCookieHeader(req, user) {
    const token = auth.signToken(
      { sub: user.id, exp: Date.now() + config.AUTH_TTL_MS },
      sessionSecret
    );
    const maxAgeSeconds = Math.floor(config.AUTH_TTL_MS / 1000);
    return auth.buildCookieHeader(config.AUTH_COOKIE_NAME, token, maxAgeSeconds, isHttpsRequest(req));
  }

  return async (req, res) => {
    try {
      const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
      const pathname = url.pathname;

      if (!pathname.startsWith('/api/')) {
        if (req.method === 'GET') {
          serveStaticFile(pathname, res);
          return;
        }
        sendError(res, 405, 'Method not allowed');
        return;
      }

      const clientIp = getClientIp(req);
      const isAuthMutation = pathname === '/api/auth/login' || pathname === '/api/auth/register';
      const limitResult = (isAuthMutation ? authLimiter : generalLimiter).check(clientIp);
      const rateHeaders = {
        'X-RateLimit-Limit': String(limitResult.limit),
        'X-RateLimit-Remaining': String(limitResult.remaining),
        'X-RateLimit-Reset': String(limitResult.resetSeconds)
      };

      if (!limitResult.allowed) {
        sendError(res, 429, 'Too many requests. Please wait a moment and try again.', {
          ...rateHeaders,
          'Retry-After': String(limitResult.resetSeconds)
        });
        return;
      }

      if (req.method === 'GET' && pathname === '/api/health') {
        sendJson(res, 200, {
          ok: true,
          mode: config.hasOptionalLlmKey() ? 'enhanced' : 'local',
          llmConfigured: config.hasOptionalLlmKey(),
          llmStatusMessage: config.hasOptionalLlmKey()
            ? 'Optional AI key active'
            : 'Optional AI key not set — Local Engine',
          uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000)
        }, rateHeaders);
        return;
      }

      if (req.method === 'GET' && pathname === '/api/auth/me') {
        const user = getAuthenticatedUser(req);
        sendJson(res, 200, { ok: true, user: user ? auth.sanitizeUser(user) : null }, rateHeaders);
        return;
      }

      if (req.method === 'POST' && pathname === '/api/auth/register') {
        let body;
        try {
          body = await readJsonBody(req);
        } catch (err) {
          sendError(res, err.message === 'PAYLOAD_TOO_LARGE' ? 413 : 400, 'Invalid JSON body', rateHeaders);
          return;
        }

        const validation = auth.validateRegistration(body);
        if (!validation.valid) {
          sendError(res, 400, validation.error, rateHeaders);
          return;
        }

        const passwordHash = auth.hashPassword(validation.password);
        const created = store.createUser({
          name: validation.name,
          email: validation.email,
          passwordHash,
          preferredLang: body.preferredLang
        });
        if (!created) {
          sendError(res, 409, 'An account with this email already exists.', rateHeaders);
          return;
        }

        sendJson(res, 201, { ok: true, user: auth.sanitizeUser(created) }, {
          ...rateHeaders,
          'Set-Cookie': issueAuthCookieHeader(req, created)
        });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/auth/login') {
        let body;
        try {
          body = await readJsonBody(req);
        } catch (err) {
          sendError(res, err.message === 'PAYLOAD_TOO_LARGE' ? 413 : 400, 'Invalid JSON body', rateHeaders);
          return;
        }

        const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
        const password = typeof body.password === 'string' ? body.password : '';
        const user = store.findUserByEmail(email);

        if (!user || !auth.verifyPassword(password, user.passwordHash)) {
          sendError(res, 401, 'Invalid email or password.', rateHeaders);
          return;
        }

        sendJson(res, 200, { ok: true, user: auth.sanitizeUser(user) }, {
          ...rateHeaders,
          'Set-Cookie': issueAuthCookieHeader(req, user)
        });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/auth/logout') {
        const clearCookie = auth.buildCookieHeader(config.AUTH_COOKIE_NAME, '', 0, isHttpsRequest(req));
        sendJson(res, 200, { ok: true }, { ...rateHeaders, 'Set-Cookie': clearCookie });
        return;
      }

      if (pathname === '/api/checklists') {
        const user = getAuthenticatedUser(req);
        if (!user) {
          sendError(res, 401, 'Please sign in to access saved checklists.', rateHeaders);
          return;
        }

        if (req.method === 'GET') {
          const items = store.listChecklistsByUser(user.id);
          sendJson(res, 200, { ok: true, checklists: items }, rateHeaders);
          return;
        }

        if (req.method === 'POST') {
          let body;
          try {
            body = await readJsonBody(req);
          } catch (err) {
            sendError(res, err.message === 'PAYLOAD_TOO_LARGE' ? 413 : 400, 'Invalid JSON body', rateHeaders);
            return;
          }

          if (!body.checklist || typeof body.checklist.schemeName !== 'string' || !Array.isArray(body.checklist.documents)) {
            sendError(res, 400, 'Valid checklist data is required.', rateHeaders);
            return;
          }

          const saved = store.saveChecklist(user.id, body.checklist);
          sendJson(res, 201, { ok: true, checklist: saved }, rateHeaders);
          return;
        }
      }

      if (pathname.startsWith('/api/checklists/')) {
        const user = getAuthenticatedUser(req);
        if (!user) {
          sendError(res, 401, 'Please sign in to manage saved checklists.', rateHeaders);
          return;
        }

        const checklistId = pathname.slice('/api/checklists/'.length);
        if (!checklistId || checklistId.includes('/')) {
          sendError(res, 400, 'Invalid checklist ID.', rateHeaders);
          return;
        }

        if (req.method === 'PATCH') {
          let body;
          try {
            body = await readJsonBody(req);
          } catch {
            sendError(res, 400, 'Invalid JSON body', rateHeaders);
            return;
          }
          const updated = store.updateChecklistDocs(user.id, checklistId, body.checkedIds);
          if (!updated) {
            sendError(res, 404, 'Saved checklist not found.', rateHeaders);
            return;
          }
          sendJson(res, 200, { ok: true, checklist: updated }, rateHeaders);
          return;
        }

        if (req.method === 'DELETE') {
          const deleted = store.deleteChecklist(user.id, checklistId);
          if (!deleted) {
            sendError(res, 404, 'Saved checklist not found.', rateHeaders);
            return;
          }
          sendJson(res, 200, { ok: true }, rateHeaders);
          return;
        }
      }

      if (req.method === 'POST' && pathname === '/api/session') {
        pruneExpiredSessions();
        let body = {};
        try {
          body = await readJsonBody(req);
        } catch (err) {
          sendError(res, err.message === 'PAYLOAD_TOO_LARGE' ? 413 : 400, 'Invalid request body', rateHeaders);
          return;
        }
        const session = engine.createSession(body.lang);
        sessions.set(session.id, session);
        sendJson(res, 201, { ok: true, ...engine.getWelcomePayload(session) }, rateHeaders);
        return;
      }

      if (req.method === 'POST' && pathname === '/api/chat') {
        let body;
        try {
          body = await readJsonBody(req);
        } catch (err) {
          sendError(res, err.message === 'PAYLOAD_TOO_LARGE' ? 413 : 400, 'Invalid JSON body', rateHeaders);
          return;
        }

        const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
        const message = typeof body.message === 'string' ? body.message.trim() : '';

        if (!sessionId || !sessions.has(sessionId)) {
          sendError(res, 404, 'Session not found. Please start a new session.', rateHeaders);
          return;
        }
        if (!message) {
          sendError(res, 400, 'Message cannot be empty.', rateHeaders);
          return;
        }
        if (message.length > config.MAX_MESSAGE_LENGTH) {
          sendError(res, 400, `Message exceeds ${config.MAX_MESSAGE_LENGTH} characters.`, rateHeaders);
          return;
        }

        const session = sessions.get(sessionId);
        const result = engine.processTurn(session, message, body.lang);
        sendJson(res, 200, { ok: true, ...result }, rateHeaders);
        return;
      }

      if (req.method === 'GET' && pathname.startsWith('/api/session/') && pathname.endsWith('/summary')) {
        const parts = pathname.split('/');
        const sessionId = parts[3];
        if (!sessionId || !sessions.has(sessionId)) {
          sendError(res, 404, 'Session not found.', rateHeaders);
          return;
        }
        const session = sessions.get(sessionId);
        sendJson(res, 200, {
          ok: true,
          sessionId: session.id,
          lang: session.lang,
          checklist: engine.buildChecklist(session)
        }, rateHeaders);
        return;
      }

      sendError(res, 404, 'Route not found', rateHeaders);
    } catch {
      sendError(res, 500, 'Internal server error');
    }
  };
}

function createAppServer(options = {}) {
  return http.createServer(createRequestHandler(options));
}

if (require.main === module) {
  const server = createAppServer();
  server.listen(config.PORT, '0.0.0.0', () => {
    console.log(`Kaagaz Saathi running at http://localhost:${config.PORT}`);
  });
}

module.exports = { createAppServer, createRequestHandler };
