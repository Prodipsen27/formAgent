import { defineManifest } from '@crxjs/vite-plugin';
import packageJson from './package.json' with { type: 'json' };

export default defineManifest({
  manifest_version: 3,
  name: 'Form Auto-Fill Ext',
  version: packageJson.version,
  action: {
    default_popup: 'index.html',
  },
  background: {
    service_worker: 'src/background/background.ts',
    type: 'module',
  },
  content_scripts: [
    {
      matches: ['<all_urls>'],
      js: ['src/content/content.ts'],
    },
  ],
  permissions: ['identity', 'storage'],
  oauth2: {
    client_id: '936554963528-vnco1roi32q1b6s7drklpnp9fiqvs8a4.apps.googleusercontent.com',
    scopes: ['https://www.googleapis.com/auth/drive.readonly']
  },
  web_accessible_resources: [
    {
      resources: ['worker.min.js', 'tesseract-core.wasm.js'],
      matches: ['<all_urls>']
    }
  ]
});
