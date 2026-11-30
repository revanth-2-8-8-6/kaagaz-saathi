'use strict';

const path = require('path');

const DEFAULT_PORT = 3000;
const MAX_BODY_BYTES = 16 * 1024;
const MAX_MESSAGE_LENGTH = 500;
const SESSION_TTL_MS = 60 * 60 * 1000;
const PUBLIC_DIR = path.resolve(__dirname, '..', 'public');

function parsePort(rawPort) {
  const parsed = Number.parseInt(rawPort, 10);
  if (Number.isInteger(parsed) && parsed > 0 && parsed <= 65535) {
    return parsed;
  }
  return DEFAULT_PORT;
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
  PUBLIC_DIR,
  hasOptionalLlmKey
};
