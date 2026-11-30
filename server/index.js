'use strict';

/*
 * HTTP server and REST API for Kaagaz Saathi.
 * Zero external dependencies so it starts reliably with `node server/index.js` or Docker.
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const config = require('./config');
const engine = require('./engine');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY'
  });
  res.end(body);
}

function sendError(res, statusCode, message) {
  sendJson(res, statusCode, { ok: false, error: message });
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

  // Prevent directory traversal outside PUBLIC_DIR.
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
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Content-Length': data.length,
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY'
    });
    res.end(data);
  });
}

function createRequestHandler() {
  const sessions = new Map();
  const startedAt = Date.now();

  function pruneExpiredSessions() {
    const now = Date.now();
    for (const [id, session] of sessions.entries()) {
      if (now - session.updatedAt > config.SESSION_TTL_MS) {
        sessions.delete(id);
      }
    }
  }

  return async (req, res) => {
    try {
      const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
      const pathname = url.pathname;

      if (req.method === 'GET' && pathname === '/api/health') {
        sendJson(res, 200, {
          ok: true,
          mode: config.hasOptionalLlmKey() ? 'enhanced' : 'local',
          llmConfigured: config.hasOptionalLlmKey(),
          llmStatusMessage: config.hasOptionalLlmKey()
            ? 'Optional AI enhancement key configured'
            : 'Optional AI key not set — running offline-ready local engine',
          uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000)
        });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/session') {
        pruneExpiredSessions();
        let body = {};
        try {
          body = await readJsonBody(req);
        } catch (err) {
          const code = err.message === 'PAYLOAD_TOO_LARGE' ? 413 : 400;
          sendError(res, code, 'Invalid request body');
          return;
        }
        const session = engine.createSession(body.lang);
        sessions.set(session.id, session);
        sendJson(res, 201, { ok: true, ...engine.getWelcomePayload(session) });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/chat') {
        let body;
        try {
          body = await readJsonBody(req);
        } catch (err) {
          const code = err.message === 'PAYLOAD_TOO_LARGE' ? 413 : 400;
          sendError(res, code, 'Invalid JSON body');
          return;
        }

        const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
        const message = typeof body.message === 'string' ? body.message.trim() : '';

        if (!sessionId || !sessions.has(sessionId)) {
          sendError(res, 404, 'Session not found. Please start a new session.');
          return;
        }
        if (!message) {
          sendError(res, 400, 'Message cannot be empty.');
          return;
        }
        if (message.length > config.MAX_MESSAGE_LENGTH) {
          sendError(res, 400, `Message exceeds ${config.MAX_MESSAGE_LENGTH} characters.`);
          return;
        }

        const session = sessions.get(sessionId);
        const result = engine.processTurn(session, message, body.lang);
        sendJson(res, 200, { ok: true, ...result });
        return;
      }

      if (req.method === 'GET' && pathname.startsWith('/api/session/') && pathname.endsWith('/summary')) {
        const parts = pathname.split('/');
        const sessionId = parts[3];
        if (!sessionId || !sessions.has(sessionId)) {
          sendError(res, 404, 'Session not found.');
          return;
        }
        const session = sessions.get(sessionId);
        sendJson(res, 200, {
          ok: true,
          sessionId: session.id,
          lang: session.lang,
          checklist: engine.buildChecklist(session)
        });
        return;
      }

      if (req.method === 'GET' && !pathname.startsWith('/api/')) {
        serveStaticFile(pathname, res);
        return;
      }

      sendError(res, 404, 'Route not found');
    } catch {
      sendError(res, 500, 'Internal server error');
    }
  };
}

function createAppServer() {
  return http.createServer(createRequestHandler());
}

if (require.main === module) {
  const server = createAppServer();
  server.listen(config.PORT, '0.0.0.0', () => {
    console.log(`Kaagaz Saathi running at http://localhost:${config.PORT}`);
  });
}

module.exports = { createAppServer, createRequestHandler };
