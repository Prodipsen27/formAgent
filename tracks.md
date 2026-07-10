# Build Tracks — Form Auto-Fill Extension
### Stack: TypeScript + React + Vite + Manifest V3 + LangChain.js + LangGraph.js
### Rule: one step at a time. Don't start step N+1 until step N's acceptance test passes.

Mark progress by checking boxes as you complete each step.

---

## TRACK 1 — Project Skeleton

### 1.1 — Init project
- [x] `npm create vite@latest form-autofill-ext -- --template react-ts`
- [x] `cd form-autofill-ext && npm install`
- [x] Run `npm run dev`, confirm default Vite React page loads in browser
- **Acceptance:** blank React app runs at localhost with no errors

### 1.2 — Add extension tooling
- [x] `npm install -D @crxjs/vite-plugin` (handles Manifest V3 + Vite HMR together)
- [x] Create `manifest.config.ts` with minimal manifest: `name`, `version`, `action` (popup), `background` (service worker), empty `content_scripts`
- [x] Update `vite.config.ts` to use the crxjs plugin
- **Acceptance:** `npm run build` produces a `dist/` folder loadable as an unpacked extension in `chrome://extensions`

### 1.3 — Load extension in Chrome
- [x] `chrome://extensions` → Developer mode ON → Load unpacked → select `dist/`
- [x] Confirm extension icon appears in toolbar, popup opens showing the React app
- **Acceptance:** clicking the extension icon opens your React popup with no console errors

### 1.4 — Background service worker sanity check
- [x] Create `src/background/index.ts` with a single `console.log("background alive")`
- [x] Register it in manifest as `background.service_worker`
- [x] Open `chrome://extensions` → click "service worker" link for your extension → confirm log appears in that console
- **Acceptance:** background worker logs on extension load

### 1.5 — Content script sanity check
- [x] Create `src/content/index.ts` with `console.log("content script alive")`
- [x] Register in manifest under `content_scripts`, `matches: ["<all_urls>"]` (narrow this later)
- [x] Visit any webpage, open page console, confirm log appears
- **Acceptance:** content script log appears on a real page, not just the extension's own pages

---

## TRACK 2 — First Raw LLM Call (No Framework Yet)

### 2.1 — Get free API key
- [x] Sign up for Groq Cloud (console.groq.com), generate an API key
- [x] Store it temporarily in a local `.env` file (never commit this — add to `.gitignore` immediately)

### 2.2 — Raw fetch call from background worker
- [x] In `src/background/index.ts`, write a function `testGroqCall()` that does a raw `fetch` to `https://api.groq.com/openai/v1/chat/completions` with a hardcoded prompt like `"Say hello in 5 words"`
- [x] Call it once on worker startup, log the response
- **Acceptance:** you see a real model response logged in the service worker console

### 2.3 — Handle the API key safely
- [x] Move key out of hardcoded string into a `.env` loaded via Vite's `import.meta.env`
- [x] Confirm `.env` is gitignored
- [x] Note: for a real shipped extension, API keys can't safely live client-side long-term — flag this as a Track 11 problem (see bottom), not now
- **Acceptance:** key is not hardcoded in source, app still works

---

## TRACK 3 — Introduce LangChain.js

### 3.1 — Install packages
- [x] `npm install @langchain/core @langchain/groq`

### 3.2 — Replace raw fetch with LangChain
- [x] Write `src/agents/providers/groq.ts` exporting a function `callGroq(prompt: string): Promise<string>` using `ChatGroq` from `@langchain/groq`
- [x] Call it from background worker instead of the raw fetch version from Track 2
- **Acceptance:** same hardcoded prompt, same kind of response, now going through LangChain

### 3.3 — Define the real payload boundary
- [x] Create `src/types/field.ts`:
  ```ts
  export interface DOMFieldMeta {
    field_id: string;
    label_text: string;
    input_type: string;
    nearby_context?: string;
    section_index?: number;
  }
  export interface ClassificationResult {
    field_id: string;
    maps_to: string;
    confidence: "high" | "medium" | "low";
  }
  ```
- [x] Write `buildLLMPayload(fields: DOMFieldMeta[]): string` — turns field metadata into a prompt string. Function signature must make it structurally impossible to pass anything else in.
- **Acceptance:** TypeScript would error if you tried to pass a `UserProfile`-shaped object into this function

### 3.4 — First real classify function
- [x] Write `classifyFields(fields: DOMFieldMeta[]): Promise<ClassificationResult[]>` combining `buildLLMPayload` + `callGroq`, parsing the JSON response
- [x] Test with 3 hardcoded fake fields: `{label: "Date of Birth"}`, `{label: "Full Name"}`, `{label: "Email Address"}`
- **Acceptance:** function returns correct `maps_to` values for all 3 (`dob`, `full_name`, `email`)

---

## TRACK 4 — Multi-Provider Support

### 4.1 — Define provider interface
- [x] `src/agents/providers/types.ts`:
  ```ts
  export interface LLMProvider {
    name: string;
    invoke: (prompt: string) => Promise<string>;
  }
  ```
- [x] Refactor `groq.ts` to export an `LLMProvider` object instead of a bare function

### 4.2 — Add Gemini
- [x] Get free Gemini API key (Google AI Studio)
- [x] `npm install @langchain/google-genai`
- [x] Write `src/agents/providers/gemini.ts` implementing `LLMProvider`
- **Acceptance:** calling `gemini.invoke(prompt)` directly returns a valid response, tested standalone

### 4.3 — Add DeepSeek
- [x] Get free DeepSeek API key (platform.deepseek.com)
- [x] DeepSeek is OpenAI-compatible — use `@langchain/openai`'s `ChatOpenAI` with `configuration.baseURL` pointed at DeepSeek's endpoint
- [x] Write `src/agents/providers/deepseek.ts` implementing `LLMProvider`
- **Acceptance:** standalone call works

### 4.4 — Add Nvidia NIM
- [x] Get free Nvidia NIM API key (build.nvidia.com)
- [x] Also OpenAI-compatible — same `ChatOpenAI` + custom `baseURL` pattern
- [x] Write `src/agents/providers/nvidia.ts`
- **Acceptance:** standalone call works

### 4.5 — Add GPT-4o access
- [x] Since OpenAI itself isn't free, get a free-tier key via GitHub Models (models.github.ai) or OpenRouter's free GPT-4o-mini tier
- [x] Write `src/agents/providers/gpt4o.ts` implementing `LLMProvider`
- **Acceptance:** standalone call works

### 4.6 — Role-Based Provider Registry
- [x] Create `src/agents/providers/registry.ts` mapping specific agent roles to providers (e.g. `reasoning: nvidia`, `vision: gpt4o`)
- [x] Update `classifyFields` to use the appropriate role from `AgentRoster`
- **Acceptance:** classification test still runs using the designated role provider

---

## TRACK 5 — Classifier Agent (Still Mocked DOM)

### 5.1 — Expand test field set
- [x] Build a mock array of ~15 fields covering the canonical taxonomy categories (identity, IDs, contact, education, employment, category-specific)
- [x] Run `classifyFields` against all of them
- **Acceptance:** manually check each mapping is correct; note any systematic misclassifications

### 5.2 — Add confidence-driven prompt improvements
- [x] If certain field types are consistently misclassified, refine the prompt template in `buildLLMPayload` (e.g., add taxonomy list as context, add few-shot examples)
- **Acceptance:** re-run 5.1's test set, confidence/accuracy improves

### 5.3 — Local response caching
- [x] Write `src/agents/cache.ts`: simple in-memory (later `chrome.storage.local`) cache keyed by a hash of the field list
- [x] Wrap `classifyFields` to check cache first
- **Acceptance:** second call with identical field list returns instantly with no network call (verify via network tab)

---

## TRACK 6 — Introduce LangGraph

### 6.1 — Install
- [x] `npm install @langchain/langgraph`

### 6.2 — Two-node graph
- [x] Define state shape: `{ fields: DOMFieldMeta[], classifications: ClassificationResult[] }`
- [x] Node A: `parseFieldsNode` (pass-through for now, mock data in)
- [x] Node B: `classifyFieldsNode` (calls `classifyFields` from Track 5)
- [x] Wire graph: `parseFieldsNode → classifyFieldsNode → END`
- **Acceptance:** invoking the graph with mock fields returns final state with populated `classifications`

### 6.3 — Add dependency resolution node
- [x] Define dependency graph data structure (from earlier taxonomy discussion):
  ```ts
  interface DependencyRule {
    trigger_field: string;
    value: string;
    unlocks: string[];
  }
  ```
- [x] Node C: `resolveDependenciesNode` — pure TS, no LLM call, checks classified fields against dependency rules
- [x] Wire: `parseFieldsNode → classifyFieldsNode → resolveDependenciesNode → END`
- **Acceptance:** mock a field classified as `category=OBC`, confirm the node's output flags `obc_certificate_number` etc. as "expected but not yet present"

---

## TRACK 7 — Real DOM Parsing

### 7.1 — Build the real Parser Agent
- [x] In `src/content/parser.ts`, write `scanForm(): DOMFieldMeta[]` — queries all `input, select, textarea` in the page, extracts:
  - associated `<label for="">` text
  - `aria-label` / `placeholder` fallback
  - `input_type`
  - a stable `field_id` (generate if none exists, e.g., via index + tag)
- [x] Test on a real simple form (e.g., any public contact form) — log the extracted array
- **Acceptance:** extracted array has accurate labels for at least 90% of visible fields on a test form

### 7.2 — Wire real DOM into the graph
- [x] Replace mock data in Track 6's `parseFieldsNode` with a message from content script → background worker carrying the real `scanForm()` output (use `chrome.runtime.sendMessage`)
- [x] Run full graph end-to-end on a real form
- **Acceptance:** graph produces classifications for real fields on a real page

### 7.3 — MutationObserver for dynamic fields
- [x] Add a `MutationObserver` in content script watching the form container
- [x] On mutation, re-run `scanForm()` and re-send to background if new fields appeared
- [x] Test on a form with a dropdown that reveals new fields (e.g., a mock "category" select you build yourself in a local HTML test file if no real example handy)
- **Acceptance:** newly revealed fields get parsed and classified without a page reload

---

## TRACK 8 — Fill Agent

### 8.1 — Hardcoded test profile
- [x] Create `src/agents/testProfile.ts` with a fake but realistic `UserProfile` object (matches canonical taxonomy keys)

### 8.2 — Local Resolver
- [x] Write `src/content/resolver.ts`: `fillField(fieldId: string, canonicalType: string, profile: UserProfile): void`
- [x] Uses `document.querySelector` + sets `.value`, dispatches `input`/`change` events (many forms need these fired manually to register the change in their own JS state)
- **Acceptance:** running this against a real form actually fills visible values into the fields

### 8.3 — Confidence-based behavior
- [x] High confidence → fill + no highlight
- [x] Medium confidence → fill + add a CSS outline/background highlight (inject via Shadow DOM–safe style, not touching host page's global CSS)
- [x] Low/no match → skip, add a small flag icon or highlight next to field
- **Acceptance:** visually confirm on test form — 3 distinct visual states appear correctly

### 8.4 — Section-by-section pacing UI
- [x] Build a small floating React panel (rendered into the page via Shadow DOM) showing: current section name, "Confirm & Next" button
- [x] Wire button click to trigger next section's fill, and to send confirmed corrections back to background worker
- **Acceptance:** on a multi-section test form, filling pauses after each section and only proceeds on button click

---

## TRACK 9 — Real Documents (Local Upload First)

### 9.1 — Local file upload UI
- [x] Add an "Upload Documents" screen in the popup React app
- [x] On upload, store file blob in IndexedDB (use `idb` npm package for a cleaner API over raw IndexedDB)
- **Acceptance:** uploaded file persists across popup close/reopen (check via `idb` inspection)

### 9.2 — PDF text extraction
- [x] `npm install pdfjs-dist`
- [x] Write `extractPdfText(file: Blob): Promise<string>` using pdf.js
- [x] Test against a real sample document (e.g., a dummy marksheet PDF)
- **Acceptance:** extracted text is readable and roughly matches the source document

### 9.3 — OCR fallback for scanned docs
- [x] `npm install tesseract.js`
- [x] Write `extractImageText(file: Blob): Promise<string>` for image-based/scanned PDFs
- [x] Test against a scanned (image-only) sample document
- **Acceptance:** reasonable text extraction accuracy on a scanned test doc

### 9.4 — Build real Extraction Agent
- [x] Write `buildProfileFromDocument(text: string, docType: string): Partial<UserProfile>` — this can itself be an LLM call (metadata-safe: send extracted text as context is fine here since it's the user's own data being processed on-device before use, not sent anywhere unless you choose an LLM call — if using an LLM for this step, be explicit that this crosses the trust boundary differently than field classification and document to the user accordingly, or do it via regex/pattern rules first for known doc types like Aadhaar/PAN before reaching for an LLM)
- [x] Combine outputs from multiple documents into one `UserProfile` object, tracking `source_document` per field
- **Acceptance:** uploading a real Aadhaar-like sample + a marksheet sample produces a merged profile object with correct values

### 9.5 — Replace test profile
- [x] Swap `testProfile.ts` usage in Track 8 with the real profile built in 9.4
- **Acceptance:** real document data now fills a real test form correctly

---

## TRACK 10 — Vault Connections (OAuth)

### 10.1 — Google Drive OAuth
- [x] Register app in Google Cloud Console, enable Drive API, get OAuth client ID
- [x] Add `identity` permission + OAuth config to manifest
- [x] Use `chrome.identity.launchWebAuthFlow` (or `chrome.identity.getAuthToken` if using Chrome's built-in identity) to get an access token
- [x] Write `listDriveFiles()` and `fetchDriveFile(fileId)` calling Drive API v3
- **Acceptance:** can list and fetch a real file from your own Google Drive account

### 10.2 — Store tokens correctly
- [x] Store only the token in `chrome.storage.local`, never in IndexedDB or anywhere synced
- [x] Implement refresh logic if using refresh tokens
- **Acceptance:** closing and reopening browser doesn't require re-auth (until natural expiry)

### 10.3 — DigiLocker OAuth
- [x] Register as a DigiLocker partner (requires application/approval — check current DigiLocker Partner API docs, this has more friction than Drive)
- [x] Implement same OAuth flow pattern as 10.1
- [x] Write `fetchDigiLockerDoc(docType)` 
- **Acceptance:** can fetch a real issued document from a test DigiLocker account

### 10.4 — Unify vault sources
- [x] Extend document upload screen to also show "Import from Drive" / "Import from DigiLocker" options alongside local upload
- [x] All three sources feed into the same `buildProfileFromDocument` pipeline from Track 9
- **Acceptance:** a document imported from any of the 3 sources produces identical downstream profile behavior

---

## TRACK 11 — Hardening & Real-World Readiness

### 11.1 — API key exposure problem (important, don't skip)
- [x] Client-side extensions can't hide API keys from a determined user (they're in the bundled code)
- [x] Decide: (a) accept this risk for personal/hobby use, (b) proxy all LLM calls through a minimal serverless function (Cloudflare Worker) that holds the real keys server-side and only forwards field-metadata payloads (still zero PII, since payload is metadata-only)
- **Acceptance:** documented decision + implemented if (b) chosen

### 11.2 — Validation Agent
- [x] Certificate expiry date checks (compare stored issue date + validity period vs today)
- [x] Age-relaxation calculator per category/disability/ex-servicemen rules
- [x] Surface warnings in the section-review UI from Track 8.4
- **Acceptance:** test profile with an expired OBC certificate correctly triggers a warning

### 11.3 — Clone Agent (protected form fallback)
- [x] Write a persistence check: after `fillField`, wait ~300ms, re-read the field's value, compare to what was set
- [x] If mismatch/reset detected on multiple fields → trigger clone mode
- [x] Build clone overlay: React panel (Shadow DOM) listing field label + value + copy button, mirroring form's field order
- **Acceptance:** test against a form you deliberately make "hostile" (e.g., a test page with a script that resets input values) — clone mode activates correctly

### 11.4 — Security audit pass
- [x] Search entire codebase for any place `UserProfile` data could reach a `fetch` call meant for an LLM provider — should be zero occurrences outside `resolver.ts`/document-extraction flow
- [x] Check all `console.log` calls — strip any that log profile/document data (only log structure/metadata)
- [x] Confirm `chrome.storage.local` contains only tokens + cache, never documents/profile values
- **Acceptance:** manual code review checklist fully passed, documented in a `SECURITY_AUDIT.md`

### 11.5 — Final review + submit UI
- [x] Build full-form summary screen (all sections, all filled values) shown before the user submits manually
- [x] Confirm no code path ever calls `.submit()` or auto-clicks a submit button
- **Acceptance:** manual walkthrough of a full real form start to finish, ending in user clicking submit themselves

---

## Suggested Order of Attack
Do Tracks 1 → 4 fully before touching real forms — this gets your multi-LLM foundation solid and testable in isolation. Tracks 5–6 can be done with mock data entirely in a Node/browser console, no real forms needed yet. Track 7 onward is where things get "real." Track 9 (documents) and Track 10 (OAuth) can be done in either order or in parallel if you want a break from form-DOM debugging. Track 11 is genuinely last — don't security-harden a pipeline that's still changing shape.

## Notes / Reminders While Building
- Every LLM-facing function should take a typed input that structurally excludes `UserProfile` — check this at every new LLM call site, not just once
- Test each track's acceptance criteria before moving on — resist the urge to build Track 8 while Track 6 is half-working, debugging compounds fast across agent boundaries
- Keep a running `PROGRESS.md` or just check boxes in this file directly as you go
