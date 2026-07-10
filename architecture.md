# Architecture — Form Auto-Fill Extension

## 1. Product Summary
A browser extension that connects to a user's document sources (DigiLocker, Google Drive, or one-time local upload), builds a private on-device profile, and uses a multi-agent pipeline to detect, understand, and fill out multi-section forms (government job applications, admissions, etc.) — pausing for user review at each section. When a form resists automated filling, the system falls back to a cloned side-panel for manual copy-paste. No user document or field value is ever stored on a server.

## 2. Core Design Principles
1. **Zero server-side data persistence** — documents and profile values live only on the user's device.
2. **LLM sees structure, never values** — the model reasons about field slots ("this looks like a date-of-birth field"), never about actual user data.
3. **Human confirms every branch and every section** — the agent never submits a form and never auto-checks legal/consent boxes.
4. **Graceful degradation** — if DOM injection fails (protected/canvas-rendered forms), fall back to a clone-and-copy UI rather than failing silently.
5. **Learn locally, share safely** — form structure/field-mapping caches can be shared across users since they never contain PII; user-specific corrections stay local.

## 3. Trust Boundary

```
┌─────────────────────────────────────────────────────────┐
│  DEVICE (trusted zone)                                    │
│                                                            │
│  OAuth tokens ──▶ Extraction Agent ──▶ User Profile Object│
│  (chrome.storage)   (OCR/parse,          (values live      │
│                      on-device)           here only)       │
│                                                            │
│  DOM Parser ──▶ Field Metadata {label, type, no values}    │
│                          │                                  │
└──────────────────────────┼──────────────────────────────────┘
                            │ crosses boundary (metadata only)
                            ▼
                 ┌─────────────────────┐
                 │ LLM API (external)   │
                 │ in: field labels      │
                 │ out: canonical type   │
                 │   e.g. f_23 → "dob"   │
                 └──────────┬──────────┘
                            │
                            ▼
                 ┌─────────────────────────────┐
                 │ Local Resolver (on-device)   │
                 │ mapping + profile → fill      │
                 └─────────────────────────────┘
```

**Hard rule**: `buildLLMPayload()` is the only function permitted to construct LLM requests, and it is typed to accept only field-metadata objects — a user-profile value could never type-check its way into that payload.

## 4. Multi-Agent Pipeline

| Agent | Responsibility | Runs where |
|---|---|---|
| **Extraction Agent** | Parses uploaded/synced documents into a canonical User Profile Object with confidence + source tags | On-device (WASM OCR/PDF parsing) |
| **Detection Agent** | Recognizes a form is present on the page, checks local cache for known structure | Content script |
| **Parser Agent** | Scans DOM for fields, labels, context; sets up MutationObserver for dynamic fields | Content script |
| **Classifier Agent** | Maps field metadata to canonical types (LLM call, metadata only) | LLM API (external), payload built on-device |
| **Dependency Agent** | Resolves trigger fields (category/disability/employment) and their unlocked field sets | On-device logic |
| **Fill Agent** | Matches canonical types to profile values, applies confidence-based fill behavior | On-device |
| **Attachment Agent** | Matches upload fields to vault/Drive/DigiLocker documents, attaches files | On-device |
| **Validation Agent** | Checks certificate expiry, computes age-relaxation/eligibility, flags issues | On-device |
| **Clone Agent** | Detects protected forms, renders a copy-paste overlay replicating form layout | Content script + injected UI |

## 5. Data Model (conceptual)

**User Profile Object** (client-side only)
```
{
  identity: { full_name, dob, gender, category, ... },
  ids: { aadhaar_number, pan_number, ... },
  contact: { mobile_number, email, address_line1, ... },
  education: [ { level, board, year_of_passing, marks, ... } ],
  employment: { employer_name, designation, ... },
  bank: { account_number, ifsc_code, ... },
  category_specific: { pwd_status, disability_type, ews_certificate_number, ... },
  documents: { marksheet: fileRef, aadhaar_card: fileRef, ... },
  meta: { source_map: { field: source_document }, confidence: {...} }
}
```

**Field Metadata (crosses to LLM)**
```
{ field_id, label_text, input_type, nearby_context, section_index }
```

**Classifier Response (from LLM)**
```
{ field_id, maps_to: "dob", confidence: "high" }
```

## 6. Conditional Field Handling
Trigger fields (category, disability status, employment type) are resolved *before* the rest of the form, since government forms often reveal dependent fields dynamically via JS after a dropdown selection. The Dependency Agent maintains a graph:
```
{ trigger: "category", value: "OBC", unlocks: [obc_certificate_number, obc_creamy_layer_status, obc_certificate_upload] }
```
The MutationObserver re-triggers the Parser Agent whenever new fields appear post-selection.

## 7. Fill Workflow (per section)
1. Fill Agent applies profile values to high-confidence fields (auto-fill)
2. Medium-confidence fields are filled but visually highlighted
3. Low-confidence/unmatched fields are left blank and flagged
4. Declaration/consent checkboxes are never auto-checked
5. User reviews highlighted fields, clicks "Confirm & Next"
6. Corrections are logged locally and folded back into the profile for future forms

## 8. Protected Form Fallback
1. Fill Agent writes a test value into a field
2. After a short delay, checks whether the value persisted
3. If reset/blocked (canvas rendering, anti-bot script, cross-origin iframe) → Clone Agent activates
4. Clone Agent renders a side-panel replicating the form's layout and field order, pre-filled with profile values
5. User manually copies each value into the real form, section by section, same review flow

## 9. Security & Privacy Enforcement
- OAuth tokens stored in `chrome.storage.local` (extension-scoped), never sent to any first-party server
- Documents fetched on-demand, held in memory only, cleared after use or on session/idle timeout
- LLM payload builder is type-constrained to metadata-only objects
- Value-format disambiguation (e.g., PAN vs Aadhaar shape) happens locally via regex, never sent to the LLM
- Logging/error-reporting tools audited to ensure no PII leaks into stack traces
- Field-mapping cache (form URL → canonical field types) contains no PII and can be safely shared/reused across users

## 10. Human-in-the-Loop Guarantees
- No auto-submit — the user always performs the final submit click
- No auto-checking of legal/consent boxes
- Full summary screen of all filled fields across all sections shown before submit
- Every section requires explicit "Confirm & Next"

## 11. Open Architectural Decisions
- Fully serverless vs. thin backend serving only anonymized form-templates/logic
- Which LLM provider for classification calls, and confirming their data-retention/training policy
- Browser support scope for MVP (Chrome-only vs. cross-browser)
- Whether field-mapping cache is local-only initially or shared/community-sourced from day one
