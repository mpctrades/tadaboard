/** Says if an id is new. Keeps only the last ids, so memory stays stable for days. */
export function createSeen(limit = 1000): (id: string) => boolean {
  const ids = new Set<string>();
  return (id) => {
    if (ids.has(id)) return false;
    ids.add(id);
    if (ids.size > limit) ids.delete(ids.values().next().value!);
    return true;
  };
}

/** Page 5: a sale older than 60 seconds only updates the numbers, with no sound. */
export const isOld = (occurredAt: string, now: number) => now - Date.parse(occurredAt) > 60_000;
