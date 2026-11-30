# Kaagaz Saathi (कागज़ साथी · కాగజ్ సాథీ)

**A multilingual (Telugu, Hindi, English) voice & chat assistant that helps first-time borrowers and citizens prepare bank-ready loan document checklists in under 2 minutes — with zero API keys required.**

## Features
- **Multilingual NLU & Speech:** Understands English, Hindi, Telugu, Hinglish, and Tenglish (including Telugu/Devanagari numerals and Indian number units like `lakh` / `లక్షలు` / `लाख`).
- **Voice Input & Read-Aloud:** Uses browser-native Web Speech API (`en-IN`, `hi-IN`, `te-IN`) with 1-tap quick-reply chips for accessibility.
- **4 Major Civic & Livelihood Loan Flows:** Education (Vidya Lakshmi), Small Business (PMMY MUDRA), Agriculture (KCC), and Housing (PMAY).
- **Collateral & Rejection Guidance:** Automatically checks collateral-free thresholds (e.g., ₹4L Education, ₹10L MUDRA, ₹1.6L KCC) and provides RBI-backed recovery steps if a loan was rejected.
- **Zero-Key Offline-Ready Architecture:** Starts immediately without `.env` or external LLM API keys.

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
See `.env.example`. No `.env` file or secret keys are required to run the app.
- `PORT` (default: `3000`)
- `OPTIONAL_LLM_API_KEY` (optional; if unset, the app runs its deterministic local engine)

## Testing & Verification
```bash
npm run lint
npm test
```

## Project Structure
- `server/config.js` — Environment and runtime constants
- `server/parsers.js` — Multilingual parser (Telugu, Hindi, English, amounts, banks)
- `server/schemes.js` — Localized loan scheme definitions and document checklists
- `server/engine.js` — Pure conversation state machine
- `server/index.js` — Zero-dependency HTTP server and REST API
- `public/` — Responsive, print-ready web UI
- `test/` — Unit, integration, and API tests
- `docs/` — Pitch deck PDF and demo video script
