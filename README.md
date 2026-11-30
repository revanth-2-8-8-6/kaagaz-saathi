# Kaagaz Saathi (कागज़ साथी · కాగజ్ సాథీ)

**A mobile-first multilingual (Telugu, Hindi, English) voice & chat companion that helps first-time borrowers and citizens prepare bank-ready loan document checklists in under 2 minutes — with zero secret keys required.**

## Key Capabilities
- **Multilingual NLU & Speech:** Understands English, Hindi, Telugu, Hinglish, and Tenglish (including Telugu/Devanagari numerals and Indian units like `lakh` / `లక్షలు` / `लाख`).
- **Voice Input & Read-Aloud:** Browser-native Web Speech API (`en-IN`, `hi-IN`, `te-IN`) with 1-tap quick-reply chips and a 6-stage visual stepper.
- **4 Civic & Livelihood Loan Flows:** Education (Vidya Lakshmi), Small Business (PMMY MUDRA), Agriculture (KCC), and Housing (PMAY) with automatic RBI collateral-free threshold checks and rejection recovery steps.
- **Authentication & Saved Vault:** Optional citizen account registration & sign-in using `scrypt` password hashing (per-user random salt + timing-safe verification) and `HttpOnly` HMAC-SHA256 signed cookies, allowing users to save, track, and manage multiple checklists.
- **Security & Rate Limiting:** IP-based sliding/fixed-window rate limiting (`120 req/min` general API, `15 req/min` auth endpoints) with `X-RateLimit-*` and `Retry-After` headers, strict input validation, path-traversal protection, and CSP/security headers.
- **Zero-Key Offline-Ready Architecture:** Starts immediately without `.env` or any external AI API key.

## Quick Start

### Option 1: Docker (Recommended)
```bash
docker compose up --build
```
Open **http://localhost:3000** in your browser.

### Option 2: Node.js (>= 18)
```bash
npm start
```
Open **http://localhost:3000** in your browser.

### Environment Variables
See [.env.example](.env.example). **No `.env` file or secret keys are required.**
- `PORT` (default: `3000`)
- `DATA_DIR` (default: `./data`)
- `SESSION_SECRET` (optional; generates an ephemeral cryptographic secret per process if unset)
- `OPTIONAL_LLM_API_KEY` (optional; if unset, displays `"Optional AI key not set — Local Engine"`)

## Testing & Verification
```bash
npm run lint
npm test
```

## Architecture
- `server/config.js` — Environment configuration and constants
- `server/parsers.js` — Multilingual parser (Telugu, Hindi, English, Indian amounts, banks)
- `server/schemes.js` — Localized scheme catalog, checklists, and collateral rules
- `server/engine.js` — Pure guided conversation state machine
- `server/auth.js` — `scrypt` password hashing, HMAC tokens, and cookie utilities
- `server/rateLimit.js` — IP rate limiter middleware
- `server/store.js` — Atomic JSON persistence store for users & saved checklists
- `server/index.js` — Zero-dependency HTTP server and REST API
- `public/` — Responsive web & mobile app shell with bottom navigation and print-ready layout
- `test/` — Unit, integration, auth, rate-limiting, and API tests
