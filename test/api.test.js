'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { Readable } = require('node:stream');
const { createRequestHandler } = require('../server/index');

function invokeHandler(handler, method, urlPath, bodyObj) {
  return new Promise((resolve) => {
    const payload = bodyObj ? JSON.stringify(bodyObj) : '';
    const req = Readable.from(payload ? [Buffer.from(payload)] : []);
    req.method = method;
    req.url = urlPath;
    req.headers = { host: 'localhost:3000' };

    const chunks = [];
    const res = {
      statusCode: 200,
      headers: {},
      writeHead(code, headers) {
        this.statusCode = code;
        this.headers = headers || {};
      },
      end(chunk) {
        if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        resolve({
          status: this.statusCode,
          headers: this.headers,
          body: Buffer.concat(chunks).toString('utf8')
        });
      }
    };

    handler(req, res);
  });
}

test('API health, static index, session creation, chat turn, and error handling work end-to-end', async () => {
  const handler = createRequestHandler();

  const healthRes = await invokeHandler(handler, 'GET', '/api/health');
  assert.equal(healthRes.status, 200);
  const health = JSON.parse(healthRes.body);
  assert.equal(health.ok, true);
  assert.equal(health.mode, 'local');

  const htmlRes = await invokeHandler(handler, 'GET', '/');
  assert.equal(htmlRes.status, 200);
  assert.ok(htmlRes.body.includes('Kaagaz Saathi'));

  const sessionRes = await invokeHandler(handler, 'POST', '/api/session', { lang: 'hi' });
  assert.equal(sessionRes.status, 201);
  const sessionData = JSON.parse(sessionRes.body);
  assert.ok(sessionData.sessionId);

  const chatRes = await invokeHandler(handler, 'POST', '/api/chat', {
    sessionId: sessionData.sessionId,
    message: 'शिक्षा लोन'
  });
  assert.equal(chatRes.status, 200);
  const chatData = JSON.parse(chatRes.body);
  assert.equal(chatData.step, 'ASK_STAGE');

  const badChat = await invokeHandler(handler, 'POST', '/api/chat', {
    sessionId: 'missing',
    message: 'hi'
  });
  assert.equal(badChat.status, 404);
});
