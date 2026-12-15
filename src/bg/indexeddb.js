/* ── IndexedDB persistence (survives service-worker restarts, no 10 MB quota) ── */
const DB_NAME = 'tdm_inspector';
const DB_VERSION = 1;
/** @type {Promise<IDBDatabase> | null} */
let _dbPromise = null;

export function openDb() {
  if (_dbPromise) return _dbPromise;
  _dbPromise = new Promise((resolve, reject) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('requests')) {
          const store = db.createObjectStore('requests', { keyPath: 'key' });
          store.createIndex('tabId', 'tabId', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    } catch (err) {
      reject(err);
    }
  });
  _dbPromise.catch(() => {
    _dbPromise = null;
  });
  return _dbPromise;
}

/**
 * @param {number} tabId
 * @param {Array<{id: string}>} records
 */
export async function idbPutMany(tabId, records) {
  if (!records.length) return;
  const db = await openDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction('requests', 'readwrite');
    const store = tx.objectStore('requests');
    for (const r of records) store.put({ key: `${tabId}:${r.id}`, tabId, rec: r });
    tx.oncomplete = () => resolve(undefined);
    tx.onerror = () => reject(tx.error);
  });
}

/**
 * @param {number} tabId
 * @param {string[]} ids
 */
export async function idbDeleteKeys(tabId, ids) {
  if (!ids.length) return;
  const db = await openDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction('requests', 'readwrite');
    const store = tx.objectStore('requests');
    for (const id of ids) store.delete(`${tabId}:${id}`);
    tx.oncomplete = () => resolve(undefined);
    tx.onerror = () => reject(tx.error);
  });
}

/** @param {number} tabId */
export async function idbClearTab(tabId) {
  const db = await openDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction('requests', 'readwrite');
    const idx = tx.objectStore('requests').index('tabId');
    const cur = idx.openKeyCursor(IDBKeyRange.only(tabId));
    cur.onsuccess = () => {
      const c = cur.result;
      if (c) {
        tx.objectStore('requests').delete(c.primaryKey);
        c.continue();
      }
    };
    tx.oncomplete = () => resolve(undefined);
    tx.onerror = () => reject(tx.error);
  });
}

/** @param {number} tabId */
export async function idbLoadTab(tabId) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('requests', 'readonly');
    const idx = tx.objectStore('requests').index('tabId');
    const req = idx.getAll(IDBKeyRange.only(tabId));
    req.onsuccess = () => {
      const list = (req.result || []).map((row) => row.rec).filter(Boolean);
      list.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      resolve(list);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function idbStats() {
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction('requests', 'readonly');
      const req = tx.objectStore('requests').count();
      req.onsuccess = () => resolve({ records: req.result });
      req.onerror = () => resolve({ records: 0 });
    });
  } catch (_) {
    return { records: 0 };
  }
}
