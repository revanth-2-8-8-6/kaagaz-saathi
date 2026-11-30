'use strict';

const path = require('path');
const crypto = require('crypto');

const DEFAULT_PORT = 3000;
const MAX_BODY_BYTES = 32 * 1024;
const MAX_MESSAGE_LENGTH = 500;
const SESSION_TTL_MS = 60 * 60 * 1000;
const AUTH_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const AUTH_COOKIE_NAME = 'ks_session';
const PUBLIC_DIR = path.resolve(__dirname, '..', 'public');
const DEFAULT_DATA_DIR = path.resolve(__dirname, '..', 'data');

const RATE_LIMIT_GENERAL = { windowMs: 60 * 1000, max: 120 };
const RATE_LIMIT_AUTH = { windowMs: 60 * 1000, max: 15 };

// Ephemeral fallback secret per process avoids hardcoded secrets when .env is absent.
const ephemeralSecret = crypto.randomBytes(32).toString('hex');

function parsePort(rawPort) {
  const parsed = Number.parseInt(rawPort, 10);
  if (Number.isInteger(parsed) && parsed > 0 && parsed <= 65535) {
    return parsed;
  }
  return DEFAULT_PORT;
}

function getDataDir() {
  const envDir = process.env.DATA_DIR;
  return envDir && envDir.trim() ? path.resolve(envDir.trim()) : DEFAULT_DATA_DIR;
}

function getSessionSecret() {
  const raw = process.env.SESSION_SECRET;
  if (raw && raw.trim() && raw.trim() !== 'change_me_to_a_random_string') {
    return raw.trim();
  }
  return ephemeralSecret;
}

function hasOptionalLlmKey() {
  const key = process.env.OPTIONAL_LLM_API_KEY;
  return Boolean(key && key.trim() && key.trim() !== 'your_optional_api_key_here');
}

module.exports = {
  PORT: parsePort(process.env.PORT),
  MAX_BODY_BYTES,
  MAX_MESSAGE_LENGTH,
  SESSION_TTL_MS,
  AUTH_TTL_MS,
  AUTH_COOKIE_NAME,
  PUBLIC_DIR,
  RATE_LIMIT_GENERAL,
  RATE_LIMIT_AUTH,
  getDataDir,
  getSessionSecret,
  hasOptionalLlmKey
};
