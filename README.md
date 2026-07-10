# FormAgent

FormAgent is an AI-powered Chrome extension designed to automatically classify, parse, and fill out complex web forms (such as government and job applications) using local user data. It extracts data from text and uploaded documents, utilizes an AI fallback pipeline for robust parsing, and manages secure local profiles.

---

## 🚀 How Much Work Has Been Done

We have successfully implemented the core application and several major advanced tracking features (Tracks 1 through 13). Here is a summary of the completed work:

### Core Form Filling & Extraction (Tracks 1-11)
- **Local User Vault:** A secure IndexedDB/Local storage profile system (Myself, Brother, etc.) that stores plain text and document data locally.
- **Document Extraction Pipeline:** Integrated Google Drive fetch logic, OCR (Tesseract.js), and PDF extraction (PDF.js) to parse data from user uploads.
- **Agentic Fill Pipeline:**
  - **Parser Agent:** Scans the DOM for form fields and their surrounding context.
  - **Classifier Agent:** Uses LLMs (with a fallback chain including Groq, DeepSeek, and Gemini) to map complex or multi-lingual field labels into standard canonical taxonomy.
  - **Conflict Resolver:** Flags mismatched fields (e.g., when the form asks for "Name" but it conflicts with local data format).
  - **Pacing & Review UI:** Prompts the user to review filled data in chunks, preventing automatic unchecked submission of sensitive data.

### Post-MVP Hardening (Tracks 12-13)
- **State Persistence:** Form filling state correctly survives Service Worker sleep phases via `chrome.storage.session`.
- **Structured LLM Output:** Migrated to reliable structured JSON schema parsing for the Classifier Agent.
- **Rate Limits & Failovers:** Improved rate-limit (429) detection and graceful failure messages when AI providers are exhausted.
- **Consent Flags:** A legal consent UI required before the AI-assisted filling commences.
- **Attachment Agent:**
  - Expanded `Parser Agent` to recognize `<input type="file">`.
  - Added user-prompt tagging for document types during file uploads.
  - Automatically matches and attaches `Vault` documents into file inputs using the `DataTransfer` API.
  - Added an integrated review step for verifying AI-attached documents.

---

## 📦 Installation & Initialization Process

### Prerequisites
- [Node.js](https://nodejs.org/en/) (v18 or higher recommended)
- [npm](https://www.npmjs.com/) 

### Setup Instructions

1. **Clone the Repository**
   ```bash
   git clone https://github.com/Prodipsen27/formAgent.git
   cd formAgent/form-autofill-ext
   ```

2. **Install Dependencies**
   ```bash
   npm install
   ```

3. **Environment Variables**
   You need valid API keys for the AI providers (Groq, Gemini, Deepseek). 
   - Create a `.env` file in the `form-autofill-ext` directory.
   - Example `.env` format:
     ```env
     VITE_GROQ_API_KEY=your_groq_api_key
     VITE_GEMINI_API_KEY=your_gemini_api_key
     VITE_DEEPSEEK_API_KEY=your_deepseek_api_key
     ```

4. **Build the Extension**
   ```bash
   # For active development with hot-reloading:
   npm run dev

   # For production build:
   npm run build
   ```

5. **Load into Chrome**
   - Open Google Chrome and navigate to `chrome://extensions/`.
   - Enable **"Developer mode"** in the top right corner.
   - Click **"Load unpacked"** and select the `dist` directory inside `form-autofill-ext/dist`.

---

## 🔮 Future Works

The following roadmap items (Tracks 14, 15, and 16) are planned next:

- **Stealth Sandbox (DevTools Fill Agent):** Using the Chrome Debugger API to simulate raw keystrokes and mouse clicks to bypass heavily-protected or hostile forms that reject direct DOM injection.
- **Clone Agent v2 (Single-File HTML Export):** Capturing and packaging "uncrackable" forms into safe, scriptless, local `.html` files that auto-inject data, bypassing extreme anti-bot scripts completely.
- **Additional UX Polish:**
  - AI-generated "Explain this field" tooltips for confusing taxonomy items (e.g. EWS, creamy layer).
  - Reminders for certificate expiries based on document analysis.
  - Fill-history logging and export/import functionality for the Vault.
