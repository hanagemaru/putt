/** Privacy-minimized, game-scoped analytics identity; not a ranking/player identity. */
export const VISITOR_ID_LIFETIME_MS = 90 * 86400000;
export const DAILY_ACTIVITY_RETENTION_DAYS = 90;
const EXCLUSION_KEY = 'hanage:gameplay-analytics-excluded:v1';
const VISITOR_PREFIX = 'hanage:gameplay-visitor:v1:';
const GAME_KEYS = ['putt', 'sweeper', 'horse'] as const;
export const isVisitorId = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value);
export const analyticsDay = (time: number): number => Math.floor((time + 9 * 3600000) / 86400000);
export const DAILY_ACTIVITY_UPSERT = 'INSERT INTO gameplay_daily_activity (visitor_hash,day_jst,played) VALUES (?,?,?) ON CONFLICT(visitor_hash,day_jst) DO UPDATE SET played=MAX(played,excluded.played)';
type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export function localAnalyticsStorage(): StorageLike | null {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}
/** An explicit off/on URL persists per origin, for all three games on that origin. */
export function analyticsIdentity(search: string, game: typeof GAME_KEYS[number], storage: StorageLike | null = localAnalyticsStorage(),
  cryptoSource: Pick<Crypto, 'randomUUID'> | undefined = globalThis.crypto, now = Date.now()): { excluded: boolean; visitor?: string } {
  const control = new URLSearchParams(search).get('analytics');
  if (control === 'off') {
    try {
      storage?.setItem(EXCLUSION_KEY, '1');
      for (const key of GAME_KEYS) storage?.removeItem(VISITOR_PREFIX + key);
    } catch { /* This page is excluded even without storage. */ }
    return { excluded: true };
  }
  try {
    if (control === 'on') storage?.removeItem(EXCLUSION_KEY);
    if (storage?.getItem(EXCLUSION_KEY) === '1') return { excluded: true };
    if (!storage || !cryptoSource) return { excluded: false };
    const key = VISITOR_PREFIX + game;
    let record: { id?: unknown; created?: unknown } | null = null;
    try { record = JSON.parse(storage.getItem(key) ?? 'null'); } catch { /* Invalid storage is replaceable. */ }
    if (record && isVisitorId(record.id) && typeof record.created === 'number' &&
      now >= record.created && now - record.created < VISITOR_ID_LIFETIME_MS) return { excluded: false, visitor: record.id };
    const id = cryptoSource.randomUUID();
    if (!isVisitorId(id)) return { excluded: false };
    const value = JSON.stringify({ id, created: now });
    storage.setItem(key, value);
    // Do not manufacture "unique users" when persistent storage is unavailable.
    return storage.getItem(key) === value ? { excluded: false, visitor: id } : { excluded: false };
  } catch { return { excluded: false }; }
}
export async function visitorHash(visitor: string, game: typeof GAME_KEYS[number], origin: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(game + ':' + origin + ':' + visitor));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
}
