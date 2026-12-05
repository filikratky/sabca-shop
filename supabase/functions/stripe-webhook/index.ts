// deno-lint-ignore-file no-explicit-any
import { json, serviceClient, sendMail } from '../_shared/common.ts';
import { verifyStripeSignature } from '../_shared/stripe.ts';

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const raw = await req.text();
  const ok = await verifyStripeSignature(raw, req.headers.get('stripe-signature'), Deno.env.get('STRIPE_WEBHOOK_SECRET') ?? '');
  if (!ok) return json({ error: 'invalid_signature' }, 400);

  const event = JSON.parse(raw);
  const obj = event?.data?.object ?? {};
  const db = serviceClient();

  // Idempotence: stejnou událost zpracujeme nejvýše jednou.
  const orderIdFromMeta: string | null = obj?.metadata?.order_id ?? obj?.client_reference_id ?? null;
  const { error: dup } = await db.from('payment_events').insert({
    provider: 'stripe', event_id: event.id, type: event.type, order_id: orderIdFromMeta,
  });
  if (dup?.code === '23505') return json({ received: true, duplicate: true });
  if (dup) { console.error('event insert failed', dup.code); return json({ error: 'db' }, 500); }

  try {
    switch (event.type) {
      case 'checkout.session.completed':
      case 'checkout.session.async_payment_succeeded':
        if (obj.payment_status === 'paid') await fulfill(db, obj);
        break;
      case 'checkout.session.expired':
      case 'checkout.session.async_payment_failed':
        if (orderIdFromMeta)
          await db.from('orders').update({ status: event.type.endsWith('expired') ? 'canceled' : 'failed' })
            .eq('id', orderIdFromMeta).eq('status', 'pending');
        break;
      case 'charge.refunded':
        if (obj.refunded === true && obj.payment_intent) await refund(db, obj.payment_intent);
        break;
    }
  } catch (e) {
    console.error('webhook handler failed', event.type, (e as any)?.message);
    // Smažeme záznam události, aby ji Stripe mohl poslat znovu a zpracování se zopakovalo.
    await db.from('payment_events').delete().eq('provider', 'stripe').eq('event_id', event.id);
    return json({ error: 'handler' }, 500);
  }
  return json({ received: true });
});

async function fulfill(db: any, session: any) {
  const orderId = session.metadata?.order_id ?? session.client_reference_id;
  const { data: order } = await db.from('orders').select('*').eq('id', orderId).single();
  if (!order) throw new Error('order not found');
  // Částku a měnu ověřujeme proti objednávce uložené na serveru.
  if (session.amount_total !== order.total_amount || String(session.currency).toUpperCase() !== order.currency)
    throw new Error('amount mismatch');

  await db.from('orders').update({
    status: 'paid', paid_at: new Date().toISOString(), provider_payment_id: session.payment_intent ?? null,
  }).eq('id', order.id).in('status', ['pending', 'failed', 'canceled']);

  const { data: items } = await db.from('order_items').select('product_id,product_name').eq('order_id', order.id);
  const rows = (items ?? []).filter((i: any) => i.product_id).map((i: any) => ({
    email: order.email, product_id: i.product_id, order_id: order.id, source: 'purchase', revoked_at: null,
  }));
  if (rows.length) await db.from('entitlements').upsert(rows, { onConflict: 'email,product_id' });

  const site = (Deno.env.get('SITE_URL') ?? '').replace(/\/$/, '');
  await sendMail(order.email, `Potvrzení objednávky č. ${order.number}`,
    `Děkujeme za nákup.\n\nProdukty:\n${(items ?? []).map((i: any) => `- ${i.product_name}`).join('\n')}\n\nStáhneš je v zákaznickém účtu: ${site}/muj-ucet\n(přihlásíš se e-mailem, který jsi zadal/a při nákupu).`);
}

async function refund(db: any, paymentIntent: string) {
  const { data: order } = await db.from('orders').select('id').eq('provider_payment_id', paymentIntent).maybeSingle();
  if (!order) return;
  await db.from('orders').update({ status: 'refunded' }).eq('id', order.id);
  await db.from('entitlements').update({ revoked_at: new Date().toISOString() }).eq('order_id', order.id);
}
