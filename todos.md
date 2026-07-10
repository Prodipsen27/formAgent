# TODOs — Auto-Fill Extension

## Phase 0 — Foundations
- [ ] Decide OAuth scopes needed for DigiLocker API (docs read-only)
- [ ] Decide OAuth scopes needed for Google Drive API (drive.readonly, not full drive)
- [ ] Set up `chrome.identity.launchWebAuthFlow` for both providers
- [ ] Build local document upload path (drag/drop → IndexedDB, encrypted at rest via Web Crypto API)
- [ ] Define canonical field-type taxonomy as a shared TypeScript enum/type (from earlier discussion)
- [ ] Define User Profile Object schema (typed, versioned, so future migrations don't break cached profiles)

## Phase 1 — Document Extraction
- [ ] Client-side PDF text extraction (pdf.js or similar, WASM-based)
- [ ] Client-side OCR fallback for scanned docs (tesseract.js or WASM OCR)
- [ ] Build Extraction Agent: doc → structured fields with confidence + source reference
- [ ] Handle Aadhaar/PAN/DL number regex validation post-extraction
- [ ] Build "review extracted profile" UI so user can correct OCR errors once, upfront

## Phase 2 — Form Understanding
- [ ] Content script: DOM field scanner (input/select/textarea + label association logic)
- [ ] MutationObserver for dynamically-revealed fields (conditional category/disability/employment fields)
- [ ] Build `buildLLMPayload()` — strictly typed to accept only `DOMFieldMeta[]`, never profile data
- [ ] Classifier Agent: LLM call → canonical field type mapping
- [ ] Local cache for form URL → field-mapping (skip LLM call on repeat visits)
- [ ] Dependency graph resolver (trigger fields → unlocked field sets)

## Phase 3 — Fill Engine
- [ ] Local Resolver: canonical type + profile → actual DOM value injection
- [ ] Confidence-based fill behavior (auto-fill / highlight-for-review / leave-blank)
- [ ] Section-by-section pacing with "Confirm & Next" checkpoint UI
- [ ] Never auto-check declaration/consent checkboxes — hard rule, enforce in code not just docs
- [ ] Attachment Agent: match `*_upload` fields to vault documents, attach via DOM file input simulation (or DataTransfer API)
- [ ] User-correction feedback loop → updates local profile preferences

## Phase 4 — Validation Agent
- [ ] Certificate expiry checker (OBC creamy layer, income cert validity windows)
- [ ] Age-relaxation calculator per category/disability/ex-servicemen rules
- [ ] Eligibility warnings surfaced before submit (non-blocking, just flagged)

## Phase 5 — Protected Form Fallback
- [ ] Detect fill-persistence failure (write test value, check after delay, see if reset)
- [ ] Detect canvas-rendered / cross-origin iframe forms
- [ ] Clone Agent: render side-panel overlay replicating field layout + values
- [ ] Copy-to-clipboard per field in clone mode

## Phase 6 — Security Hardening
- [ ] Type-level enforcement that LLM payload builder can't accept `UserProfile` type
- [ ] Audit all logging/error-reporting (Sentry etc.) for accidental PII capture
- [ ] Session/profile memory auto-clear on idle timeout (configurable)
- [ ] Confirm zero server-side persistence — pen-test / code review checklist
- [ ] Write plain-language privacy explainer for users ("we never see your data")

## Phase 7 — Polish / Ship
- [ ] Extension popup UI (connect accounts, view profile, settings)
- [ ] Final review screen before submit (all sections, all filled fields)
- [ ] Manual submit only — never auto-submit
- [ ] Test against real forms: SSC, UPSC, state PSC, college admission portal
- [ ] Chrome Web Store listing + privacy policy page

## Open Questions (need decisions)
- [ ] Any backend at all, or 100% client-side + static hosted form-template cache?
- [ ] Which LLM provider for classification calls, and their data-retention policy?
- [ ] Support Firefox/Edge too, or Chrome-only for MVP?
- [ ] International forms in scope, or India-only for v1?
