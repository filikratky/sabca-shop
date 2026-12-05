export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeEmail(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const e = input.trim().toLowerCase();
  return e.length <= 254 && EMAIL_RE.test(e) ? e : null;
}

export function isSlug(s: unknown): s is string {
  return typeof s === 'string' && s.length <= 100 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s);
}

export function slugify(s: string): string {
  return s
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 100);
}

export const FILE_LIMITS = {
  image: { max: 5 * 1024 * 1024, types: ['image/jpeg', 'image/png', 'image/webp'] },
  file: {
    max: 100 * 1024 * 1024,
    types: [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/zip',
      'application/epub+zip',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ],
  },
} as const;

export function checkUpload(kind: 'image' | 'file', f: { size: number; type: string }): string | null {
  const l = FILE_LIMITS[kind];
  if (!(l.types as readonly string[]).includes(f.type)) return 'Nepovolený typ souboru.';
  if (f.size > l.max) return `Soubor je příliš velký (max ${Math.round(l.max / 1048576)} MB).`;
  if (f.size === 0) return 'Soubor je prázdný.';
  return null;
}

/** Bezpečný název souboru pro úložiště. */
export function safeFileName(rawName: string): string {
  const name = rawName.split(/[\\/]/).pop() ?? ''; // zahodí případnou cestu (../, C:\\…)
  const dot = name.lastIndexOf('.');
  const base = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8) : '';
  const b = slugify(base) || 'soubor';
  return ext ? `${b}.${ext}` : b;
}

/** Parsuje CSV "email,slug" (oddělovač čárka nebo středník) pro import přístupů. */
export function parseAccessCsv(text: string): { rows: { email: string; slug: string }[]; errors: string[] } {
  const rows: { email: string; slug: string }[] = [];
  const errors: string[] = [];
  text.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return;
    const [a, b] = line.split(/[;,\t]/).map((x) => x.trim());
    if (i === 0 && /e-?mail/i.test(a ?? '')) return;
    const email = normalizeEmail(a);
    if (!email || !isSlug(b)) errors.push(`Řádek ${i + 1}: neplatný e-mail nebo kód produktu`);
    else rows.push({ email, slug: b });
  });
  return { rows, errors };
}
