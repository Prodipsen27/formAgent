# Project Progress: Key Features

Here is a simplified summary of the main features implemented in this extension:

### 1. Document Wallet (Multi-Profile)
- You can upload and save multiple different documents (like your Aadhaar Card, PAN Card, or transcripts) in the extension.
- Each document has its own isolated profile page where you can see and manage the information extracted from it.

### 2. Auto-Fill by Document
- Fill out forms on the webpage by clicking **"Fill Form"** under a specific document in your wallet.
- The extension will only use the details from that document to fill the form (not a mixture of everything).

### 3. Dynamic AI Mapping
- The AI automatically matches the webpage fields with the fields extracted from your documents.
- If a form calls a field "PAN" and your document calls it "PAN Card Number", the AI recognizes they are the same and maps them.

### 4. Conflict Resolver
- If you process a new document that contains different information than what is already saved (for example, a different name spelling or birthdate), the extension will display the differences side-by-side.
- You can manually select which value to keep before saving.

### 5. Automatic Cleanup on Delete
- If you delete a document from your wallet, any form fields on the active webpage that were filled using that document will automatically clear and go blank.

### 6. Global Extension Toggle
- You can enable or disable the extension directly from the popup wallet with a toggle switch. When turned off, the extension completely sleeps and won't make any AI or page-reading calls.

### 7. Local OCR Extractor (Tesseract.js)
- Locally processes uploaded image documents (like PNG/JPG) using a bundled Tesseract.js worker to extract text data directly in the browser without sending the raw image to external APIs.

### 8. Form Readiness Check
- Evaluates the current page to determine if there are visible, interactive input fields that can be populated before running the AI autofill pipelines.

