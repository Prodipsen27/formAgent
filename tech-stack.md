# Tech Stack — Form Auto-Fill Extension

## 1. Extension Shell
- **Manifest V3** (Chrome/Edge current standard; required for Chrome Web Store submissions)
- **Background service worker** (TypeScript) — handles OAuth token refresh, API calls to DigiLocker/Drive, orchestrates agent calls
- **Content script** (TypeScript) — DOM parsing, MutationObserver, field injection, clone-overlay rendering
- **Popup UI** — React + Tailwind, for connecting accounts, viewing profile, settings
- **Injected side-panel UI** (for clone-form fallback) — React, mounted via Shadow DOM to avoid CSS collisions with host page

## 2. Language & Tooling
- **TypeScript** throughout — critical for the "LLM payload can only accept metadata types" enforcement
- **Vite** or **esbuild** for bundling (fast rebuilds during dev, good WASM support)
- **pnpm/npm workspaces** if splitting into packages (e.g., `core-agents`, `ui`, `background`)

## 3. Document Storage & Auth
- **DigiLocker API** — OAuth 2.0, fetch issued documents (Aadhaar, marksheets, certificates) in pre-verified formats
- **Google Drive API** — OAuth 2.0 (`drive.readonly` scope), fetch user-selected files on demand
- **chrome.storage.local** — stores only OAuth refresh tokens, never documents or PII
- **IndexedDB** — optional local cache for one-time-uploaded documents (encrypted via Web Crypto API, `AES-GCM`), cleared per user-configured retention policy

## 4. Document Parsing (all client-side/WASM — no server round-trip)
- **pdf.js** — text extraction from digital PDFs
- **tesseract.js** (WASM OCR) — for scanned/image-based documents
- **Web Crypto API** — encryption at rest for any locally cached files

## 5. LLM / Classification Layer
- **Anthropic Claude API** (or comparable) — called only with field metadata (`{label, input_type, context}`), never with user values
- Requests built exclusively through a typed `buildLLMPayload()` function that structurally cannot accept `UserProfile` data
- Response caching layer (local, keyed by form URL + field structure hash) to avoid repeat LLM calls on forms seen before

## 6. Form Interaction
- **MutationObserver API** — detect dynamically revealed fields (conditional category/disability/employment sections)
- **DataTransfer API** — simulate file attachment for upload-type fields where native `input[type=file]` allows programmatic assignment
- **Shadow DOM** — isolate injected review-highlight UI and clone-overlay panel from host page styles

## 7. Validation Logic
- Plain TypeScript rule engine (no ML needed here) for:
  - Aadhaar/PAN/DL regex format checks
  - Certificate expiry date comparisons
  - Age-relaxation calculations per category/disability/ex-servicemen rules

## 8. Backend (if any — kept minimal by design)
- **Optional thin service** (e.g., Cloudflare Workers or a small Node/Express service) serving only:
  - Static/anonymized form-template field-mapping cache (no PII ever passes through)
  - Extension update/version metadata
- Explicitly **no database of user documents, profiles, or field values**
- If a shared field-mapping cache is desired, a simple key-value store (e.g., Cloudflare KV or a public JSON blob store) keyed by form URL hash is sufficient — no need for a full database

## 9. Testing
- **Playwright** — automated testing of content-script injection against real form structures (SSC/UPSC-style mock forms)
- **Jest/Vitest** — unit tests for classifier payload builder, dependency graph resolver, validation rule engine

## 10. Distribution
- **Chrome Web Store** (Manifest V3) for MVP
- Firefox/Edge ports later via `webextension-polyfill` if cross-browser support is prioritized

## 11. Why these choices
- **Manifest V3 + TypeScript**: required by current Chrome policy, and TypeScript is what makes the "LLM never sees values" guarantee enforceable at compile time, not just by convention
- **WASM-based OCR/PDF parsing**: keeps all document processing on-device, satisfying the zero-server-storage requirement without sacrificing extraction quality
- **Optional thin backend**: avoids the compliance/liability burden of holding sensitive government ID data, while still allowing shared, PII-free improvements to form-field recognition over time
