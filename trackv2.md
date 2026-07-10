# Build Tracks v2 — Post-MVP Hardening & New Agents
### Continuation of tracks.md (Tracks 1–11 complete)
### Rule: one step at a time. Don't start step N+1 until step N's acceptance test passes.

This file covers everything discussed after the original MVP was finished:
- Fixing gaps found in the first build (state persistence, structured output, testing, legal, language, rate limits)
- Document tagging + auto-attach-to-upload-field workflow
- DevTools Protocol–based Fill Agent (more reliable filling, bypasses more anti-bot resets)
- Clone Agent v2 (single self-contained HTML file output)
- Additional feature ideas

---

## TRACK 12 — Fix Known Gaps From v1

### 12.1 — Persist state across service worker sleep
- [x] Identify every place state currently lives only in a JS variable in the background worker (pipeline progress, current profile, fallback provider index, section-fill progress)
- [x] Move each of these into `chrome.storage.session` (cleared on browser close, survives worker sleep) or `chrome.storage.local` (persists across restarts) depending on sensitivity/need
- [x] On worker startup, add a rehydration step: check storage for "was a fill session in progress?" and resume instead of starting blank
- **Acceptance:** start filling a multi-section form, force the service worker to go idle (wait 60s+ without interacting, or manually inspect via `chrome://extensions` → service worker → check if it says "inactive"), then resume — progress is not lost

### 12.2 — Switch to structured output for LLM calls
- [x] For each provider that supports it, use LangChain's `.withStructuredOutput()` (tool-calling mode) instead of asking for raw JSON text
- [x] Define a Zod schema matching `ClassificationResult[]` and pass it to `withStructuredOutput()`
- [x] Remove any manual markdown-fence-stripping / `JSON.parse` error-handling hacks that are no longer needed
- **Acceptance:** run the same golden test set from 12.3 below — zero parse failures across 5 consecutive runs per provider

### 12.3 — Build a golden test set for classification
- [x] Create `tests/golden-fields.json` — 40–50 real field labels (mix of clear and ambiguous, include a few Hindi/English mixed ones) with their correct canonical mapping
- [x] Write a simple test script that runs `classifyFields` against this set and reports accuracy %
- [x] Run this test after any change to the prompt, taxonomy, or provider order
- **Acceptance:** test script runs and reports a baseline accuracy number you can track over time

### 12.4 — Multi-language label handling
- [x] Add 8–10 Hindi or Hindi/English-mixed field labels to the golden test set from 12.3
- [x] If accuracy is poor, add explicit instruction in the classification prompt to handle bilingual labels, or add a translation pre-step
- **Acceptance:** golden test set accuracy on non-English labels is reasonably close to English label accuracy

### 12.5 — Rate limit / quota exhaustion handling
- [x] Add explicit detection for rate-limit error responses (HTTP 429, or provider-specific quota error messages) in `invokeWithFallback`
- [x] When *all* providers in the fallback chain are exhausted, don't fail silently — surface a clear message: "All AI providers are temporarily unavailable, please try again in a few minutes" in the section-fill UI
- [x] Add a simple retry-after-delay option (button: "Retry now")
- **Acceptance:** manually simulate exhaustion (temporarily break/rate-limit all provider keys) and confirm the user sees a clear message, not a silent hang or crash

### 12.6 — Legal/consent disclaimer
- [x] Add a one-time "How this works" consent screen on first extension use: explains AI assistance, asks user to acknowledge they'll review before submitting
- [x] Add a persistent (dismissible but re-showable) reminder on the final review screen: "AI-assisted fill — please verify all fields before submitting"
- **Acceptance:** first-time user flow shows the consent screen and cannot proceed without acknowledging it

---

## TRACK 13 — Document Tagging & Auto-Attach

### 13.1 — Add document_type tagging at upload
- [x] Extend the upload UI: when a user uploads an image file (jpg/png), prompt a quick manual choice — "Photo" or "Signature" (don't try to guess visually, too unreliable, just ask)
- [x] For PDF/document uploads, after existing text extraction (Track 9), add a classification step to determine `document_type` (aadhaar_card, pan_card, marksheet_10th, marksheet_12th, resume, caste_certificate, income_certificate, etc.) — reuse your existing classifier pattern, just pointed at document type instead of form field type
- **Acceptance:** uploading a sample of each document type correctly tags it; ambiguous ones (e.g., could be 10th or 12th marksheet) prompt the user to confirm/pick manually

### 13.2 — Restructure the vault by document type
- [x] Update vault storage shape to key by `document_type`:
  ```ts
  interface VaultEntry {
    file_id: string;
    document_type: string;
    blob_ref: string; // IndexedDB reference
    extracted_data?: Partial<UserProfile>;
    uploaded_at: string;
  }
  ```
- [x] Migrate/update any existing Track 9 code that assumed a flat document list
- **Acceptance:** vault can be queried by type, e.g., `getDocumentByType('photo')` returns the right file

### 13.3 — Extend Parser Agent to detect file upload fields
- [x] Update `scanForm()` (from Track 7) to also capture `input[type="file"]` elements, extracting their label same as text fields
- [x] Add these to the field metadata sent through the classification pipeline, tagged with `field_kind: "file_upload"` vs `field_kind: "text"`
- **Acceptance:** scanning a form with an "Upload Photo" file input returns it correctly in the parsed field list

### 13.4 — Build the Attachment Agent
- [x] Write `matchUploadFieldToDocument(fieldLabel: string, vault: VaultEntry[]): VaultEntry | AmbiguousMatch | null`
- [x] Classify the upload field's label the same way as other fields (e.g., "Upload Passport Size Photo" → `photo`)
- [x] Look up matching `document_type` in vault
- [x] If exactly one match → return it. If multiple candidates (e.g., form wants "marksheet" but vault has 10th and 12th, no way to disambiguate from label alone) → flag as ambiguous, prompt user to pick. If none found → flag "please upload this document" and let the user upload right there
- **Acceptance:** test against a mock form with 3 upload fields (photo, signature, marksheet) and a vault containing matching + one ambiguous + one missing document — correct behavior for all 3 cases

### 13.5 — File injection via DataTransfer API
- [x] Write `attachFile(inputElement: HTMLInputElement, blob: Blob, filename: string): void` using the `DataTransfer` API pattern:
  ```ts
  const dt = new DataTransfer();
  dt.items.add(new File([blob], filename));
  inputElement.files = dt.files;
  inputElement.dispatchEvent(new Event('change', { bubbles: true }));
  ```
- [x] Test on a real file upload field on a test form
- **Acceptance:** file appears attached in the form's own UI (e.g., shows filename/thumbnail preview) after the agent runs

### 13.6 — Review step for attached files
- [x] In the section-review UI (Track 8.4), show attached files as a thumbnail/filename chip: "Photo attached: IMG_2024.jpg"
- [x] Add a "swap document" option letting the user pick a different vault document if the auto-match was wrong
- **Acceptance:** user can see and override every auto-attached file before confirming the section

---

## TRACK 14 — DevTools Protocol Fill Agent

### 14.1 — Manifest permissions
- [ ] Add `"debugger"` permission to manifest
- [ ] Confirm Chrome Web Store policy implications — `debugger` permission requires extra justification in store listing; document this now so it's not a surprise at publish time

### 14.2 — Attach/detach lifecycle
- [ ] Write `attachDebugger(tabId: number): Promise<void>` using `chrome.debugger.attach({tabId}, "1.3")`
- [ ] Write `detachDebugger(tabId: number): Promise<void>`
- [ ] Add clear in-extension UI messaging before attaching: explain the yellow "being debugged" banner Chrome will show, so it doesn't alarm the user
- [ ] Ensure `detachDebugger` is always called when a fill session ends (including on tab close/navigation — listen for `chrome.tabs.onRemoved`/`onUpdated`)
- **Acceptance:** attach/detach cycle works cleanly; no orphaned debugger sessions left running after closing a tab

### 14.3 — Locate field coordinates
- [ ] Use `DOM.getDocument` + `DOM.querySelector` to find the target node by a selector/id from your existing Parser Agent output
- [ ] Use `DOM.getBoxModel` to get the element's real on-screen coordinates (accounting for scroll position)
- **Acceptance:** for a known test field, logged coordinates match where the field visually sits on screen

### 14.4 — Simulate real click + typing
- [ ] `Input.dispatchMouseEvent` (mousePressed then mouseReleased) at the field's coordinates to focus it
- [ ] `Input.dispatchKeyEvent` for each character (keyDown + keyUp), building the target string one character at a time
- [ ] Add small randomized delay between keystrokes (e.g., 30–90ms) for more natural-looking input timing
- **Acceptance:** run against a plain test field — value appears correctly, matches what was intended

### 14.5 — Verify persistence
- [ ] After typing completes, read the field's value back via `DOM.getAttributes` or `Runtime.evaluate` (reading `element.value`)
- [ ] Compare to intended value
- **Acceptance:** on a normal field, verification passes; on a deliberately "hostile" test field (one with JS that resets input on a timer), verification correctly detects the mismatch

### 14.6 — Integrate as the primary fill method
- [ ] Update Fill Agent flow: attempt DevTools-based fill first → if verification fails, fall back to direct DOM `.value` method (Track 8.2) → if that also fails, hand off to Clone Agent (Track 15)
- [ ] Add per-field logging of which method succeeded, useful for debugging and for deciding when to cache "this form needs DevTools mode" or "this form needs Clone mode" going forward
- **Acceptance:** on a form previously stuck needing Clone mode (from v1 testing), confirm whether DevTools mode now succeeds where direct DOM injection failed

---

## TRACK 15 — Clone Agent v2 (Single-File HTML Export)

### 15.1 — Capture form HTML + computed styles
- [ ] Write `captureFormSnapshot(formElement: HTMLElement): string`
- [ ] Walk every element inside the form recursively; for each, call `getComputedStyle()` and write the relevant properties as an inline `style=""` attribute on a cloned copy of that element
- [ ] Convert any background images/icons referenced via CSS to base64 data URIs so the clone has zero external dependencies
- **Acceptance:** cloned HTML, opened standalone (no internet), visually resembles the original form's layout reasonably closely

### 15.2 — Strip anything unsafe
- [ ] Remove all `<script>` tags from the captured snapshot
- [ ] Remove the `<form>` tag itself (replace with a plain `<div>`) so there is no possible submit target
- [ ] Strip `action`, `method`, `onsubmit`, and any inline event handler attributes (`onclick`, etc.)
- **Acceptance:** the clone HTML file contains zero references to the original form's submission endpoint or JS logic

### 15.3 — Inject filled values into the clone
- [ ] For each field in the clone, set the visible value directly in the HTML (`value="..."` attribute for inputs, selected `<option>` for selects, inner text for textareas) — no JS needed for this part, so it displays correctly even with scripts fully disabled
- [ ] For file-upload fields, show the filename and a small thumbnail preview (base64-embedded) instead of an actual file input
- **Acceptance:** opening the clone file shows all fields pre-filled with correct values, matching what would have been auto-filled on the real form

### 15.4 — Add copy-to-clipboard buttons (the one allowed script)
- [ ] Add a small `<button>` next to each field with a minimal inline `<script>` block handling only `navigator.clipboard.writeText()` — no other JS in the file
- [ ] Add a checkmark/checkbox next to each field the user can tick off as "copied" for progress tracking
- **Acceptance:** clicking copy correctly copies that field's value; checking off fields persists visually while the file stays open (in-memory only, fine since it's a single-session tool)

### 15.5 — Header banner + packaging
- [ ] Add a clear banner at the top of the clone: what this file is, that it's not the real form, and instructions to manually transfer values
- [ ] Combine everything into a single HTML string, trigger download via `Blob` + `URL.createObjectURL`
- [ ] Filename pattern: `{domain}-prefilled-{yyyy-mm-dd}.html`
- **Acceptance:** end-to-end test — detect a protected form, generate clone, download it, open it standalone, manually copy 3–4 fields into the real form successfully

### 15.6 — Auto-remember which forms need Clone mode
- [ ] When Clone mode triggers for a given form domain/URL pattern, save that to the local form-template cache (from Track 5.3) with a `requires_clone: true` flag
- [ ] On future visits to that same form, skip straight to Clone mode instead of re-attempting direct/DevTools fill first
- **Acceptance:** revisiting a known Clone-mode form immediately offers the clone download without a delay attempting other methods first

---

## TRACK 16 — Additional Features

### 16.1 — "Explain this field" tooltips
- [ ] Since fields are already classified into canonical types, build a small lookup of plain-English explanations for confusing terms (EWS, domicile, creamy layer, etc.)
- [ ] Show as a hover tooltip or small info icon next to relevant fields during fill/review
- **Acceptance:** hovering over a "Category" field with value "EWS" shows a one-line plain-English explanation

### 16.2 — Certificate expiry & deadline reminders
- [ ] Using data already extracted (certificate issue dates, validity periods), compute expiry dates
- [ ] Build a simple local notification/reminder list shown in the popup: "Your OBC certificate expires in 20 days"
- **Acceptance:** a test profile with a near-expiry certificate shows the correct reminder

### 16.3 — Multi-profile support
- [ ] Extend vault/profile storage to support multiple named profiles (e.g., "Myself," "Brother")
- [ ] Add a profile switcher in the popup UI
- **Acceptance:** can create a second profile, upload separate documents for it, and fill a form using the second profile without mixing data from the first

### 16.4 — Fill history log
- [ ] After each completed (or clone-generated) form session, log locally: form name/domain, date, which profile was used
- [ ] Show as a simple list in the popup: "SSC CGL 2026 — filled July 3"
- **Acceptance:** history list correctly reflects past sessions, persists across browser restarts

### 16.5 — Screenshot verification record
- [ ] After the final review screen, before the user submits, capture a screenshot via `chrome.tabs.captureVisibleTab`
- [ ] Save locally alongside the fill history entry from 16.4 as a personal record
- **Acceptance:** screenshot is saved and viewable from the history log for a completed session

### 16.6 — Vault export/import
- [ ] Add "Export my data" — bundles the encrypted vault + profiles into a single downloadable file
- [ ] Add "Import my data" — restores from that file on a new device/browser profile
- **Acceptance:** export on one browser profile, import on a fresh one, confirm all documents/profiles restore correctly

---

## Suggested Order of Attack
Do **Track 12 first** — these are stability fixes for what you already built, and skipping them means every new feature after this gets built on shaky ground (especially 12.1, the service-worker state loss issue). Then **Track 13** (document tagging/attach) since it completes the core "upload once, fill everything including file uploads" promise from the original idea. **Track 14** (DevTools fill) and **Track 15** (Clone v2) can be done in either order, but 14 should come first since it reduces how often you even need Clone mode. **Track 16** is pure feature polish — do these whenever, they don't block anything else.

## Notes While Building
- Track 14's `chrome.debugger` permission is powerful but also the most likely to raise store-review eyebrows — keep the user-facing explanation clear and consider making it opt-in (default to direct DOM fill, let users enable "enhanced fill mode" if they hit problems)
- Track 15's clone files should be tested with scripts fully disabled in the browser at least once, to be certain nothing relies on JS that could silently fail
- Re-run the golden test set (12.3) after every change to Tracks 13/14 that touches the classifier, since new field types (upload fields, ambiguous matches) can shift accuracy on old ones too
