import { useEffect, useState, type FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import { normalizeEmail } from '../../supabase/functions/_shared/validate';
import { functionError } from '../lib/api';
import { dateTime, siteUrl } from '../lib/format';
import { useAsync, useSeo } from '../lib/hooks';
import { supabase } from '../lib/supabase';
import type { Product } from '../lib/types';

interface Owned { id: string; product_id: string; granted_at: string; product: Product | null }
interface DlFile { id: string; name: string; size: number; url: string }

export default function Portal() {
  useSeo({ title: 'Můj účet – Sabina Janečková', noindex: true });
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  if (session === undefined) return <p className="state wrap muted" role="status">Načítám…</p>;
  return <div className="wrap section"><h1 style={{ fontSize: 'clamp(1.8rem,4vw,2.8rem)' }}>Můj účet</h1>{session ? <Library email={session.user.email ?? ''} /> : <Login />}</div>;
}

function Login() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    const addr = normalizeEmail(email);
    if (!addr) return setErr('Zadej platný e-mail.');
    setBusy(true); setErr(null);
    const { error } = await supabase.auth.signInWithOtp({
      email: addr, options: { emailRedirectTo: `${siteUrl()}${import.meta.env.BASE_URL.replace(/\/$/, '')}/muj-ucet` },
    });
    setBusy(false);
    if (error) setErr('Přihlašovací odkaz se nepodařilo odeslat. Zkus to za chvíli.'); else setSent(true);
  }
  if (sent) return <p className="msg ok" role="status">Poslali jsme ti odkaz pro přihlášení. Otevři ho ve stejném zařízení a stránku obnov.</p>;
  return (
    <form onSubmit={submit} style={{ maxWidth: '28rem' }} noValidate>
      <p>Zadej e-mail, který jsi použil/a při nákupu. Pošleme ti jednorázový přihlašovací odkaz, heslo nepotřebuješ.</p>
      <div className="field"><label htmlFor="e">E-mail</label><input id="e" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
      {err && <p className="msg error" role="alert">{err}</p>}
      <button className="btn solid" disabled={busy}>{busy ? 'Odesílám…' : 'Poslat přihlašovací odkaz'}</button>
    </form>
  );
}

function Library({ email }: { email: string }) {
  const { data, error, loading } = useAsync(async () => {
    const { data, error } = await supabase.from('entitlements')
      .select('id,product_id,granted_at,product:products(*)').is('revoked_at', null).order('granted_at', { ascending: false });
    if (error) throw new Error('Zakoupené produkty se nepodařilo načíst.');
    return data as unknown as Owned[];
  }, []);
  return (
    <>
      <p className="row muted">Přihlášen/a: {email} <button className="link-btn" onClick={() => supabase.auth.signOut()}>Odhlásit se</button></p>
      {loading && <p role="status" className="muted">Načítám…</p>}
      {error && <p className="msg error" role="alert">{error}</p>}
      {data && data.length === 0 && <p className="msg warn">K tomuto e-mailu zatím nemáme žádný zakoupený produkt. Pokud jsi právě zaplatil/a, počkej chvíli a stránku obnov.</p>}
      {data?.map((o) => <OwnedItem key={o.id} o={o} />)}
    </>
  );
}

function OwnedItem({ o }: { o: Owned }) {
  const [files, setFiles] = useState<DlFile[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function load() {
    setBusy(true); setErr(null);
    const { data, error } = await supabase.functions.invoke('get-download', { body: { productId: o.product_id } });
    setBusy(false);
    if (error) return setErr(await functionError(error));
    setFiles((data?.files ?? []) as DlFile[]);
  }
  return (
    <section className="card" style={{ marginBlock: '1.5rem' }}>
      <h2 style={{ fontSize: '1.3rem' }}>{o.product?.name ?? 'Produkt'}</h2>
      <p className="muted">Zakoupeno {dateTime(o.granted_at)}</p>
      <button className="btn small" onClick={load} disabled={busy}>{busy ? 'Připravuji…' : 'Zobrazit soubory ke stažení'}</button>
      {err && <p className="msg error" role="alert">{err}</p>}
      {files && files.length === 0 && <p className="msg warn">Soubor zatím není nahraný. Napiš nám prosím.</p>}
      {files?.map((f) => <p key={f.id}><a className="btn solid small" href={f.url}>Stáhnout {f.name}</a> <span className="muted">({Math.round(f.size / 1024)} KB, odkaz platí 1 minutu)</span></p>)}
    </section>
  );
}
