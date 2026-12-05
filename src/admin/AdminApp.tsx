import { lazy, Suspense, useEffect, useState, type FormEvent } from 'react';
import { NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import type { Session } from '@supabase/supabase-js';
import { normalizeEmail, parseAccessCsv } from '../../supabase/functions/_shared/validate';
import { czk, dateTime, siteUrl } from '../lib/format';
import { useAsync, useSeo } from '../lib/hooks';
import { configured, supabase } from '../lib/supabase';
import type { Entitlement, Order, Product } from '../lib/types';

const ProductsAdmin = lazy(() => import('./ProductsAdmin'));
const ContentAdmin = lazy(() => import('./ContentAdmin'));

type Auth = { state: 'loading' } | { state: 'out' } | { state: 'denied'; email: string } | { state: 'in'; session: Session };

export default function AdminApp() {
  useSeo({ title: 'Administrace', noindex: true });
  const [auth, setAuth] = useState<Auth>({ state: 'loading' });
  useEffect(() => {
    async function check(s: Session | null) {
      if (!s) return setAuth({ state: 'out' });
      // Oprávnění rozhoduje databáze (tabulka admins + RLS); tohle jen přepíná UI.
      const { data } = await supabase.from('admins').select('user_id').eq('user_id', s.user.id).maybeSingle();
      setAuth(data ? { state: 'in', session: s } : { state: 'denied', email: s.user.email ?? '' });
    }
    supabase.auth.getSession().then(({ data }) => check(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => { void check(s); });
    return () => data.subscription.unsubscribe();
  }, []);

  if (!configured) return <div className="wrap state"><p className="msg error">Chybí konfigurace Supabase (.env).</p></div>;
  if (auth.state === 'loading') return <p className="state wrap muted" role="status">Načítám…</p>;
  if (auth.state === 'out') return <Login />;
  if (auth.state === 'denied') return (
    <div className="wrap state"><h1>Nedostatečná oprávnění</h1><p>Účet {auth.email} nemá přístup do administrace.</p>
      <button className="btn" onClick={() => supabase.auth.signOut()}>Odhlásit se</button></div>
  );
  return (
    <div className="admin">
      <nav aria-label="Administrace">
        <strong style={{ padding: '.55rem .75rem' }}>Administrace</strong>
        <NavLink to="/admin" end>Přehled</NavLink>
        <NavLink to="/admin/produkty">Produkty</NavLink>
        <NavLink to="/admin/obsah">Obsah webu</NavLink>
        <NavLink to="/admin/objednavky">Objednávky</NavLink>
        <NavLink to="/admin/pristupy">Přístupy zákazníků</NavLink>
        <NavLink to="/">Zobrazit web</NavLink>
        <button className="link-btn" style={{ textAlign: 'left', padding: '.55rem .75rem' }} onClick={() => supabase.auth.signOut()}>Odhlásit se</button>
      </nav>
      <main>
        <Suspense fallback={<p className="muted" role="status">Načítám…</p>}>
          <Routes>
            <Route index element={<Dashboard />} />
            <Route path="produkty/*" element={<ProductsAdmin />} />
            <Route path="obsah" element={<ContentAdmin />} />
            <Route path="objednavky" element={<Orders />} />
            <Route path="pristupy" element={<Access />} />
            <Route path="*" element={<Navigate to="/admin" replace />} />
          </Routes>
        </Suspense>
      </main>
    </div>
  );
}

function Login() {
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [msg, setMsg] = useState<{ t: 'error' | 'ok'; m: string } | null>(null);
  const nav = useNavigate();
  async function submit(e: FormEvent) {
    e.preventDefault();
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: pw });
    if (error) setMsg({ t: 'error', m: 'Přihlášení se nezdařilo. Zkontroluj e-mail a heslo.' }); else nav('/admin');
  }
  async function reset() {
    const addr = normalizeEmail(email);
    if (!addr) return setMsg({ t: 'error', m: 'Nejdřív vyplň e-mail.' });
    await supabase.auth.resetPasswordForEmail(addr, { redirectTo: `${siteUrl()}${import.meta.env.BASE_URL.replace(/\/$/, '')}/admin` });
    setMsg({ t: 'ok', m: 'Pokud účet existuje, poslali jsme odkaz pro obnovu hesla.' });
  }
  return (
    <div className="wrap section" style={{ maxWidth: '26rem' }}>
      <h1 style={{ fontSize: '2rem' }}>Přihlášení</h1>
      <form onSubmit={submit}>
        <div className="field"><label htmlFor="a-e">E-mail</label><input id="a-e" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
        <div className="field"><label htmlFor="a-p">Heslo</label><input id="a-p" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} required /></div>
        {msg && <p className={`msg ${msg.t}`} role="alert">{msg.m}</p>}
        <div className="row"><button className="btn solid">Přihlásit se</button><button type="button" className="link-btn" onClick={reset}>Obnovit heslo</button></div>
      </form>
    </div>
  );
}

function Dashboard() {
  const { data, error, loading } = useAsync(async () => {
    const count = async (q: PromiseLike<{ count: number | null; error: unknown }>) => (await q).count ?? 0;
    const [total, published, draft, paidRes, recent, failed, pending] = await Promise.all([
      count(supabase.from('products').select('*', { count: 'exact', head: true })),
      count(supabase.from('products').select('*', { count: 'exact', head: true }).eq('status', 'published')),
      count(supabase.from('products').select('*', { count: 'exact', head: true }).neq('status', 'published')),
      supabase.from('orders').select('total_amount').eq('status', 'paid'),
      supabase.from('orders').select('*').order('created_at', { ascending: false }).limit(5),
      count(supabase.from('orders').select('*', { count: 'exact', head: true }).eq('status', 'failed')),
      count(supabase.from('orders').select('*', { count: 'exact', head: true }).eq('status', 'pending')),
    ]);
    const paid = (paidRes.data ?? []) as { total_amount: number }[];
    return { total, published, draft, paidCount: paid.length, revenue: paid.reduce((s, o) => s + o.total_amount, 0), recent: (recent.data ?? []) as Order[], failed, pending };
  }, []);
  if (loading) return <p className="muted" role="status">Načítám…</p>;
  if (error || !data) return <p className="msg error" role="alert">{error ?? 'Chyba načítání.'}</p>;
  return (
    <>
      <h1 style={{ fontSize: '2rem' }}>Přehled</h1>
      <div className="stats">
        <div className="stat"><b>{data.total}</b>produktů celkem</div>
        <div className="stat"><b>{data.published}</b>aktivních</div>
        <div className="stat"><b>{data.draft}</b>skrytých / konceptů</div>
        <div className="stat"><b>{data.paidCount}</b>zaplacených objednávek</div>
        <div className="stat"><b>{czk(data.revenue)}</b>tržby (zaplacené)</div>
      </div>
      {(data.failed > 0 || data.pending > 0) && <p className="msg warn">Čeká na platbu: {data.pending}, neúspěšných: {data.failed}. Zkontroluj je v Objednávkách.</p>}
      <h2>Poslední objednávky</h2>
      {data.recent.length === 0 ? <p className="muted">Zatím žádné objednávky.</p> : <OrderTable orders={data.recent} />}
    </>
  );
}

const STATUS: Record<Order['status'], string> = { pending: 'Čeká na platbu', paid: 'Zaplaceno', failed: 'Neúspěšná', canceled: 'Zrušená', refunded: 'Vrácená' };

function OrderTable({ orders }: { orders: Order[] }) {
  return (
    <table><thead><tr><th>Č.</th><th>Datum</th><th>E-mail</th><th>Částka</th><th>Stav</th></tr></thead>
      <tbody>{orders.map((o) => <tr key={o.id}><td>{o.number}</td><td>{dateTime(o.created_at)}</td><td>{o.email}</td><td>{czk(o.total_amount)}</td><td>{STATUS[o.status]}</td></tr>)}</tbody></table>
  );
}

function Orders() {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const { data, error, loading } = useAsync(async () => {
    const { data, error } = await supabase.from('orders').select('*').order('created_at', { ascending: false }).limit(500);
    if (error) throw new Error('Objednávky se nepodařilo načíst.');
    return data as Order[];
  }, []);
  const list = (data ?? []).filter((o) => (!status || o.status === status) && (!q || o.email.includes(q.toLowerCase()) || String(o.number) === q.trim()));
  return (
    <>
      <h1 style={{ fontSize: '2rem' }}>Objednávky</h1>
      <div className="toolbar">
        <div><label className="sr" htmlFor="oq">Hledat</label><input id="oq" placeholder="E-mail nebo číslo" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div><label className="sr" htmlFor="os">Stav</label><select id="os" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Všechny stavy</option>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
      </div>
      {loading && <p className="muted" role="status">Načítám…</p>}
      {error && <p className="msg error" role="alert">{error}</p>}
      {data && list.length === 0 && <p className="muted">Žádné objednávky.</p>}
      {list.map((o) => (
        <div key={o.id} style={{ borderBottom: '1px solid var(--line)', padding: '.8rem 0' }}>
          <button className="link-btn" aria-expanded={open === o.id} onClick={() => setOpen(open === o.id ? null : o.id)}>
            #{o.number} · {o.email} · {czk(o.total_amount)} · {STATUS[o.status]} · {dateTime(o.created_at)}
          </button>
          {open === o.id && <OrderDetail o={o} />}
        </div>
      ))}
    </>
  );
}

function OrderDetail({ o }: { o: Order }) {
  const { data } = useAsync(async () => {
    const [i, e] = await Promise.all([
      supabase.from('order_items').select('*').eq('order_id', o.id),
      supabase.from('payment_events').select('*').eq('order_id', o.id).order('created_at'),
    ]);
    return { items: (i.data ?? []) as { id: string; product_name: string; unit_amount: number }[], events: (e.data ?? []) as { id: string; event_id: string; type: string; created_at: string }[] };
  }, [o.id]);
  return (
    <div style={{ padding: '.8rem 0 0 1rem' }}>
      <p className="muted">ID: {o.id}<br />Brána: {o.provider} · relace: {o.provider_session_id ?? '–'} · platba: {o.provider_payment_id ?? '–'}<br />Zaplaceno: {dateTime(o.paid_at)}</p>
      <ul>{data?.items.map((i) => <li key={i.id}>{i.product_name} – {czk(i.unit_amount)}</li>)}</ul>
      {data && data.events.length > 0 && <><h3>Události platební brány</h3><ul>{data.events.map((e) => <li key={e.id}>{dateTime(e.created_at)} · {e.type} · <code>{e.event_id}</code></li>)}</ul></>}
    </div>
  );
}

function Access() {
  const [email, setEmail] = useState('');
  const [productId, setProductId] = useState('');
  const [csv, setCsv] = useState('');
  const [msg, setMsg] = useState<{ t: 'error' | 'ok'; m: string } | null>(null);
  const { data, loading, reload } = useAsync(async () => {
    const [p, e] = await Promise.all([
      supabase.from('products').select('id,slug,name').order('name'),
      supabase.from('entitlements').select('*').order('granted_at', { ascending: false }).limit(300),
    ]);
    return { products: (p.data ?? []) as Pick<Product, 'id' | 'slug' | 'name'>[], ents: (e.data ?? []) as Entitlement[] };
  }, []);
  const name = (id: string) => data?.products.find((p) => p.id === id)?.name ?? id;

  async function add(e: FormEvent) {
    e.preventDefault();
    const addr = normalizeEmail(email);
    if (!addr || !productId) return setMsg({ t: 'error', m: 'Vyplň platný e-mail a vyber produkt.' });
    const { error } = await supabase.from('entitlements').upsert({ email: addr, product_id: productId, source: 'manual', revoked_at: null }, { onConflict: 'email,product_id' });
    if (error) return setMsg({ t: 'error', m: 'Přístup se nepodařilo přidat.' });
    setMsg({ t: 'ok', m: 'Přístup přidán.' }); setEmail(''); reload();
  }
  async function importCsv() {
    const { rows, errors } = parseAccessCsv(csv);
    const bySlug = new Map((data?.products ?? []).map((p) => [p.slug, p.id]));
    const unknown = rows.filter((r) => !bySlug.has(r.slug)).map((r) => `Neznámý kód produktu: ${r.slug}`);
    if (errors.length || unknown.length) return setMsg({ t: 'error', m: [...errors, ...unknown].slice(0, 6).join(' | ') });
    if (rows.length === 0) return setMsg({ t: 'error', m: 'Není co importovat.' });
    const { error } = await supabase.from('entitlements').upsert(
      rows.map((r) => ({ email: r.email, product_id: bySlug.get(r.slug)!, source: 'import', revoked_at: null })), { onConflict: 'email,product_id' });
    if (error) return setMsg({ t: 'error', m: 'Import se nezdařil, nic nebylo uloženo.' });
    setMsg({ t: 'ok', m: `Importováno přístupů: ${rows.length}.` }); setCsv(''); reload();
  }
  async function toggle(en: Entitlement) {
    await supabase.from('entitlements').update({ revoked_at: en.revoked_at ? null : new Date().toISOString() }).eq('id', en.id);
    reload();
  }
  return (
    <>
      <h1 style={{ fontSize: '2rem' }}>Přístupy zákazníků</h1>
      <p className="muted">Kdo smí stahovat které produkty. Sem patří i zákazníci z Payhipu: nahraj je níže a po přihlášení e-mailem si soubory stáhnou v zákaznickém účtu.</p>
      {msg && <p className={`msg ${msg.t}`} role="alert">{msg.m}</p>}
      <div className="two">
        <form onSubmit={add}><h2 style={{ fontSize: '1.2rem' }}>Přidat jednoho</h2>
          <div className="field"><label htmlFor="ae">E-mail zákazníka</label><input id="ae" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <div className="field"><label htmlFor="ap">Produkt</label><select id="ap" value={productId} onChange={(e) => setProductId(e.target.value)}><option value="">Vyber…</option>{data?.products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
          <button className="btn small">Přidat přístup</button></form>
        <div><h2 style={{ fontSize: '1.2rem' }}>Import z CSV</h2>
          <div className="field"><label htmlFor="ac">Řádky ve tvaru e-mail;kód-produktu</label><textarea id="ac" value={csv} onChange={(e) => setCsv(e.target.value)} placeholder="jan@example.cz;sebevedomi-ebook" />
            <p className="hint">Kódy produktů: {data?.products.map((p) => p.slug).join(', ')}</p></div>
          <button className="btn small" onClick={importCsv}>Importovat</button></div>
      </div>
      <h2 style={{ marginTop: '2rem' }}>Přidělené přístupy</h2>
      {loading && <p className="muted" role="status">Načítám…</p>}
      <table><thead><tr><th>E-mail</th><th>Produkt</th><th>Zdroj</th><th>Od</th><th>Stav</th></tr></thead>
        <tbody>{data?.ents.map((en) => <tr key={en.id}><td>{en.email}</td><td>{name(en.product_id)}</td><td>{en.source}</td><td>{dateTime(en.granted_at)}</td>
          <td><button className="link-btn" onClick={() => toggle(en)}>{en.revoked_at ? 'Zneplatněn, obnovit' : 'Aktivní, zneplatnit'}</button></td></tr>)}</tbody></table>
    </>
  );
}
