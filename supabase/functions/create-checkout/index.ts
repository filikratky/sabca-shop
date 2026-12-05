// deno-lint-ignore-file no-explicit-any
import { cors, json, serviceClient } from '../_shared/common.ts';
import { effectivePrice } from '../_shared/pricing.ts';
import { isSlug, normalizeEmail } from '../_shared/validate.ts';

// Vytvoří objednávku a platební relaci. Cenu vždy bere z databáze, nikdy z klienta.
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  let body: any;
  try { body = await req.json(); } catch { return json({ error: 'invalid_json' }, 400); }

  const email = normalizeEmail(body?.email);
  const slugs: unknown = body?.slugs;
  if (!email) return json({ error: 'invalid_email', message: 'Zadej platný e-mail.' }, 400);
  if (!Array.isArray(slugs) || slugs.length < 1 || slugs.length > 10 || !slugs.every(isSlug))
    return json({ error: 'invalid_items' }, 400);
  if (body?.acceptTerms !== true || body?.acceptDigital !== true)
    return json({ error: 'consent_required', message: 'Je nutný souhlas s podmínkami a s okamžitým dodáním digitálního obsahu.' }, 400);

  const idem = typeof body?.idempotencyKey === 'string' && body.idempotencyKey.length <= 100 ? body.idempotencyKey : null;
  const db = serviceClient();

  // Opakované kliknutí: stejný klíč vrátí tutéž platební relaci.
  if (idem) {
    const { data: prev } = await db.from('orders').select('checkout_url,status').eq('idempotency_key', idem).maybeSingle();
    if (prev?.checkout_url && prev.status === 'pending') return json({ url: prev.checkout_url });
  }

  const unique = [...new Set(slugs as string[])];
  const { data: products, error } = await db.from('products')
    .select('id,slug,name,price,sale_price,sale_ends_at,status').in('slug', unique).eq('status', 'published');
  if (error || !products || products.length !== unique.length)
    return json({ error: 'product_unavailable', message: 'Produkt už není dostupný.' }, 409);

  const { data: owned } = await db.from('entitlements').select('product_id')
    .eq('email', email).is('revoked_at', null).in('product_id', products.map((p: any) => p.id));
  if (owned && owned.length > 0)
    return json({ error: 'already_owned', message: 'Tento produkt už máš zakoupený. Najdeš ho v zákaznickém účtu.' }, 409);

  const lines = products.map((p: any) => ({ p, amount: effectivePrice(p) }));
  const total = lines.reduce((s: number, l: any) => s + l.amount, 0);
  if (total < 1500) return json({ error: 'amount_too_low', message: 'Částka je pod minimem platební brány.' }, 400);

  const now = new Date().toISOString();
  const { data: order, error: oErr } = await db.from('orders').insert({
    email, total_amount: total, currency: 'CZK', provider: 'stripe', idempotency_key: idem,
    terms_accepted_at: now, digital_waiver_at: now,
  }).select('id').single();
  if (oErr || !order) {
    console.error('order insert failed', oErr?.code);
    return json({ error: 'order_failed' }, 500);
  }
  await db.from('order_items').insert(lines.map((l: any) => ({
    order_id: order.id, product_id: l.p.id, product_name: l.p.name, unit_amount: l.amount,
  })));

  const site = (Deno.env.get('SITE_URL') ?? '').replace(/\/$/, '');
  const form = new URLSearchParams();
  form.set('mode', 'payment');
  form.set('customer_email', email);
  form.set('client_reference_id', order.id);
  form.set('metadata[order_id]', order.id);
  form.set('payment_intent_data[metadata][order_id]', order.id);
  form.set('success_url', `${site}/dokonceno`);
  form.set('cancel_url', `${site}/platba-zrusena`);
  lines.forEach((l: any, i: number) => {
    form.set(`line_items[${i}][quantity]`, '1');
    form.set(`line_items[${i}][price_data][currency]`, 'czk');
    form.set(`line_items[${i}][price_data][unit_amount]`, String(l.amount));
    form.set(`line_items[${i}][price_data][product_data][name]`, l.p.name);
  });

  const r = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${Deno.env.get('STRIPE_SECRET_KEY')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      'Idempotency-Key': order.id,
    },
    body: form,
  });
  const session = await r.json();
  if (!r.ok || !session?.url) {
    console.error('stripe session failed', r.status, session?.error?.code);
    await db.from('orders').update({ status: 'failed' }).eq('id', order.id);
    return json({ error: 'payment_provider_error', message: 'Platbu se nepodařilo zahájit. Zkus to prosím znovu.' }, 502);
  }
  await db.from('orders').update({ provider_session_id: session.id, checkout_url: session.url }).eq('id', order.id);
  return json({ url: session.url });
});
