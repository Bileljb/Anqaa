const STORAGE_KEY = 'anqa.playerId';

/** RFC 4122 v4 id; works on plain-http LAN addresses where crypto.randomUUID is unavailable. */
function uuidV4(): string {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const hex = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

let memoryId: string | undefined;

/** Anonymous device id (localStorage; in-memory fallback when storage is blocked). */
export function getPlayerId(): string {
  try {
    const existing = localStorage.getItem(STORAGE_KEY);
    if (existing) return existing;
    const id = uuidV4();
    localStorage.setItem(STORAGE_KEY, id);
    return id;
  } catch {
    memoryId ??= uuidV4();
    return memoryId;
  }
}
