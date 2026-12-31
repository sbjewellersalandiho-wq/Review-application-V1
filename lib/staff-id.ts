/**
 * Generates a deterministic, URL-safe, Firestore-valid document ID
 * matching ^[a-zA-Z0-9_-]+$ (max 128 chars) for any staff member name.
 */
export function makeStaffId(name: string): string {
  const cleaned = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);

  // Small deterministic hash so Unicode/Marathi/Hindi names also get unique valid IDs
  let hash = 2166136261;
  const input = name.trim().toLowerCase();
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const suffix = (hash >>> 0).toString(36).slice(0, 6);

  return cleaned ? `${cleaned}-${suffix}` : `staff-${suffix}`;
}
