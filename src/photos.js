// Customer photos for DCG's photo questions ("seen and liked", "keeping and love"), kept on this device in IndexedDB.
// Photos are shrunk before saving so a busy day fits; they are deleted with the customer.

const DB = 'lzb-photos';
const STORE = 'photos';
export const MAX_PHOTOS = 6;
export const MAX_SIDE = 1600;

/** Width and height that fit inside `max` on the long side, keeping the shape. */
export function fitSize(width, height, max = MAX_SIDE) {
  const scale = Math.min(1, max / Math.max(width || 1, height || 1));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

const key = (customerId, questionKey) => `${customerId}:${questionKey}`;

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('no indexedDB')); return; }
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function run(mode, action) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const request = action(tx.objectStore(STORE));
    tx.oncomplete = () => { db.close(); resolve(request?.result); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}
const memory = new Map();

export async function loadPhotos(customerId, questionKey) {
  if (!customerId) return [];
  try { return (await run('readonly', (store) => store.get(key(customerId, questionKey)))) || []; } catch { return memory.get(key(customerId, questionKey)) || []; }
}
export async function savePhotos(customerId, questionKey, photos) {
  if (!customerId) return;
  try { await run('readwrite', (store) => store.put(photos, key(customerId, questionKey))); } catch { memory.set(key(customerId, questionKey), photos); }
}
/** Every photo for these customers, whatever question it belongs to. */
export async function deletePhotos(customerIds = []) {
  const prefixes = customerIds.filter(Boolean).map((id) => `${id}:`);
  for (const stored of [...memory.keys()]) if (prefixes.some((prefix) => stored.startsWith(prefix))) memory.delete(stored);
  try {
    const keys = await run('readonly', (store) => store.getAllKeys());
    const doomed = (keys || []).filter((stored) => prefixes.some((prefix) => String(stored).startsWith(prefix)));
    if (doomed.length) await run('readwrite', (store) => { doomed.forEach((stored) => store.delete(stored)); return null; });
  } catch { /* nothing stored */ }
}

/** A picked or taken photo, shrunk to a JPEG data URL. */
export function shrinkPhoto(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const { width, height } = fitSize(image.naturalWidth, image.naturalHeight);
      const canvas = document.createElement('canvas');
      canvas.width = width; canvas.height = height;
      canvas.getContext('2d').drawImage(image, 0, 0, width, height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.82));
    };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Not an image')); };
    image.src = url;
  });
}

/** Shares photos through the iPad share sheet (Save Image, AirDrop, Mail) so they can be added to DCG. */
export async function sharePhotos(photos, title) {
  const files = await Promise.all(photos.map(async (src, index) => { const blob = await (await fetch(src)).blob(); return new File([blob], `${title.replace(/\W+/g, '-').toLowerCase()}-${index + 1}.jpg`, { type: 'image/jpeg' }); }));
  if (!navigator.canShare?.({ files })) return false;
  await navigator.share({ files, title });
  return true;
}
