import { openDB, type DBSchema } from 'idb';

interface AutofillDB extends DBSchema {
  documents: {
    key: string;
    value: {
      name: string;
      blob: Blob;
      document_type?: string;
      timestamp: number;
    };
  };
}

export async function initDB() {
  return openDB<AutofillDB>('autofill-db', 2, {
    upgrade(db, oldVersion, newVersion, transaction) {
      if (!db.objectStoreNames.contains('documents')) {
        db.createObjectStore('documents');
      }
    },
  });
}

export async function saveDocument(name: string, blob: Blob, document_type?: string) {
  const db = await initDB();
  await db.put('documents', { name, blob, document_type, timestamp: Date.now() }, name);
}

export async function updateDocumentType(name: string, document_type: string) {
  const db = await initDB();
  const doc = await db.get('documents', name);
  if (doc) {
    doc.document_type = document_type;
    await db.put('documents', doc, name);
  }
}

export async function getDocuments() {
  const db = await initDB();
  return db.getAll('documents');
}

export async function deleteDocument(name: string) {
  const db = await initDB();
  await db.delete('documents', name);
}
