// deno-lint-ignore-file no-explicit-any
import { cors, json, serviceClient } from '../_shared/common.ts';

// Zákazník (přihlášený e-mailem) → seznam souborů a krátce platné podepsané odkazy.
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const jwt = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  const db = serviceClient();
  const { data: u, error: uErr } = await db.auth.getUser(jwt);
  const email = u?.user?.email?.toLowerCase();
  if (uErr || !email) return json({ error: 'unauthorized' }, 401);

  let body: any;
  try { body = await req.json(); } catch { return json({ error: 'invalid_json' }, 400); }
  const productId = body?.productId;
  if (typeof productId !== 'string' || !/^[0-9a-f-]{36}$/i.test(productId)) return json({ error: 'invalid_product' }, 400);

  const { data: ent } = await db.from('entitlements').select('id')
    .eq('email', email).eq('product_id', productId).is('revoked_at', null).maybeSingle();
  if (!ent) return json({ error: 'forbidden', message: 'K tomuto produktu nemáš přístup.' }, 403);

  const { data: files } = await db.from('product_files').select('id,file_name,size_bytes,storage_path').eq('product_id', productId);
  const out: any[] = [];
  for (const f of files ?? []) {
    const { data: s } = await db.storage.from('product-files').createSignedUrl(f.storage_path, 60, { download: f.file_name });
    if (s?.signedUrl) out.push({ id: f.id, name: f.file_name, size: f.size_bytes, url: s.signedUrl });
  }
  return json({ files: out });
});
