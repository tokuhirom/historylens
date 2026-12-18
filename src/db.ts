const DB_NAME = 'HistoryLensDB';
const DB_VERSION = 7;

// A single shared connection per context (service worker or extension page).
// Opening a new connection for every operation leaks connections because they
// were never closed.
let dbPromise: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req: IDBOpenDBRequest = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = () => {
      const db = req.result;

      // Create activity store for new installations
      if (!db.objectStoreNames.contains('activity')) {
        const store = db.createObjectStore('activity', { keyPath: 'url' });
        store.createIndex('updatedAt', 'updatedAt');
        store.createIndex('category', 'category');
      }
    };

    req.onsuccess = () => {
      const db = req.result;
      // Let a newer version of the extension upgrade the database
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      // The browser may close the connection (e.g. when storage is cleared)
      db.onclose = () => {
        dbPromise = null;
      };
      resolve(db);
    };

    req.onerror = () => reject(req.error);
  });
}

export function openDatabase(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = open().catch((error) => {
      dbPromise = null;
      throw error;
    });
  }
  return dbPromise;
}
