'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Readable } = require('node:stream');
const { createRequestHandler } = require('../server/index');

function invokeHandler(handler, method, urlPath, bodyObj, headers = {}) {
  return new Promise((resolve) => {
    const payload = bodyObj ? JSON.stringify(bodyObj) : '';
    const req = Readable.from(payload ? [Buffer.from(payload)] : []);
    req.method = method;
    req.url = urlPath;
    req.headers = { host: 'localhost:3000', ...headers };

    const chunks = [];
    const res = {
      statusCode: 200,
      headers: {},
      writeHead(code, respHeaders) {
        this.statusCode = code;
        this.headers = respHeaders || {};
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

function makeTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'kaagaz-test-'));
}

test('API health, static index, session creation, chat turn, and error handling work end-to-end', async () => {
  const dataDir = makeTempDir();
  const handler = createRequestHandler({ dataDir });

  try {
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
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('Auth registration, login, authorization, and saved checklists persistence work', async () => {
  const dataDir = makeTempDir();
  const handler = createRequestHandler({ dataDir });

  try {
    const unauthRes = await invokeHandler(handler, 'GET', '/api/checklists');
    assert.equal(unauthRes.status, 401);

    const regRes = await invokeHandler(handler, 'POST', '/api/auth/register', {
      name: 'Revanth',
      email: 'revanth@example.com',
      password: 'password123'
    });
    assert.equal(regRes.status, 201);
    const setCookie = regRes.headers['Set-Cookie'];
    assert.ok(setCookie && setCookie.includes('HttpOnly'));
    const cookieHeader = setCookie.split(';')[0];

    const duplicateRes = await invokeHandler(handler, 'POST', '/api/auth/register', {
      name: 'Revanth',
      email: 'revanth@example.com',
      password: 'password123'
    });
    assert.equal(duplicateRes.status, 409);

    const saveRes = await invokeHandler(
      handler,
      'POST',
      '/api/checklists',
      {
        checklist: {
          schemeName: 'PMMY MUDRA Loan',
          loanType: 'business',
          stage: 'planning',
          amountFormatted: '₹2,00,000',
          bank: 'SBI',
          collateralFree: true,
          documents: [{ id: 'aadhaar_pan', label: 'Aadhaar & PAN', checked: false }],
          tip: 'Apply via JanSamarth'
        }
      },
      { cookie: cookieHeader }
    );
    assert.equal(saveRes.status, 201);
    const savedId = JSON.parse(saveRes.body).checklist.id;

    const listRes = await invokeHandler(handler, 'GET', '/api/checklists', null, { cookie: cookieHeader });
    assert.equal(listRes.status, 200);
    assert.equal(JSON.parse(listRes.body).checklists.length, 1);

    const delRes = await invokeHandler(handler, 'DELETE', `/api/checklists/${savedId}`, null, { cookie: cookieHeader });
    assert.equal(delRes.status, 200);
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('Rate limiter blocks excessive requests with 429 and Retry-After header', async () => {
  const dataDir = makeTempDir();
  const handler = createRequestHandler({
    dataDir,
    authRateLimit: { windowMs: 60000, max: 2 }
  });

  try {
    const first = await invokeHandler(handler, 'POST', '/api/auth/login', { email: 'a@b.com', password: 'wrong' });
    assert.equal(first.status, 401);
    const second = await invokeHandler(handler, 'POST', '/api/auth/login', { email: 'a@b.com', password: 'wrong' });
    assert.equal(second.status, 401);
    const third = await invokeHandler(handler, 'POST', '/api/auth/login', { email: 'a@b.com', password: 'wrong' });
    assert.equal(third.status, 429);
    assert.ok(third.headers['Retry-After']);
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
