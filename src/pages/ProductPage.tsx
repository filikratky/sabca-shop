import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { effectivePrice } from '../../supabase/functions/_shared/pricing';
import { normalizeEmail } from '../../supabase/functions/_shared/validate';
import { fetchProductBySlug, fetchProducts, functionError } from '../lib/api';
import { assetUrl, czk, siteUrl } from '../lib/format';
import { useAsync, useSeo } from '../lib/hooks';
import { supabase } from '../lib/supabase';
import { Cover, Price, ProductCard } from '../components/ProductCard';
import { Markdown } from '../components/Markdown';
import NotFound from './NotFound';

export default function ProductPage() {
  const { slug = '' } = useParams();
  const { data: p, error, loading } = useAsync(() => fetchProductBySlug(slug), [slug]);
  const { data: all } = useAsync(fetchProducts, []);
  useSeo(p ? {
    title: p.seo_title || `${p.name} – Sabina Janečková`,
    description: p.seo_description || p.short_description,
    image: p.cover_path ? assetUrl(p.cover_path).replace(/^\//, siteUrl() + '/') : undefined,
    path: `/produkt/${p.slug}`,
    noindex: p.status !== 'published',
    jsonLd: p.status === 'published' ? {
      '@context': 'https://schema.org', '@type': 'Product', name: p.name, description: p.short_description,
      image: p.cover_path ? [assetUrl(p.cover_path)] : undefined,
      offers: { '@type': 'Offer', priceCurrency: 'CZK', price: effectivePrice(p) / 100, availability: 'https://schema.org/InStock', url: `${siteUrl()}${import.meta.env.BASE_URL.replace(/\/$/, '')}/produkt/${p.slug}` },
    } : undefined,
  } : { title: 'Produkt – Sabina Janečková', noindex: true });

  if (loading) return <p className="state wrap muted" role="status">Načítám produkt…</p>;
  if (error) return <div className="state wrap"><p className="msg error" role="alert">{error}</p></div>;
  if (!p) return <NotFound />;
  const related = (all ?? []).filter((x) => x.id !== p.id).slice(0, 3);
  return (
    <div className="wrap section">
      {p.status !== 'published' && <p className="msg warn">Náhled: produkt není publikovaný a veřejnost ho nevidí.</p>}
      <div className="detail">
        <div>
          <Cover p={p} />
          {p.gallery.length > 0 && <div className="gallery">{p.gallery.map((g) => <img key={g} src={assetUrl(g)} alt="" loading="lazy" />)}</div>}
          <h1 style={{ fontSize: 'clamp(1.8rem,4vw,2.8rem)', marginTop: '1.5rem' }}>{p.name}</h1>
          <Markdown text={p.description_md} />
          <dl className="facts">
            {p.contents_info && <div><dt>Obsah</dt><dd>{p.contents_info}</dd></div>}
            {p.delivery_info && <div><dt>Dodání</dt><dd>{p.delivery_info}</dd></div>}
            {p.license_info && <div><dt>Licence</dt><dd>{p.license_info}</dd></div>}
          </dl>
        </div>
        <aside className="buybox" aria-label="Nákup">
          <p style={{ fontSize: '1.6rem', margin: '0 0 1rem' }}><Price p={p} /></p>
          {p.status === 'published' ? <BuyForm slug={p.slug} total={effectivePrice(p)} /> : <p className="muted">Nákup je možný až po publikování.</p>}
        </aside>
      </div>
      {related.length > 0 && (
        <section style={{ marginTop: '5rem' }} aria-labelledby="dalsi"><h2 id="dalsi">Další produkty</h2>
          <div className="grid">{related.map((r) => <ProductCard key={r.id} p={r} />)}</div></section>
      )}
    </div>
  );
}

function BuyForm({ slug, total }: { slug: string; total: number }) {
  const [email, setEmail] = useState('');
  const [terms, setTerms] = useState(false);
  const [digital, setDigital] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [key] = useState(() => crypto.randomUUID()); // jeden klíč na jedno otevření formuláře = ochrana proti dvojkliku

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setErr(null);
    if (!normalizeEmail(email)) return setErr('Zadej platný e-mail.');
    if (!terms || !digital) return setErr('Pro pokračování je nutný souhlas s oběma body.');
    setBusy(true);
    const { data, error } = await supabase.functions.invoke('create-checkout', {
      body: { slugs: [slug], email, acceptTerms: terms, acceptDigital: digital, idempotencyKey: key },
    });
    if (error || !data?.url) { setErr(await functionError(error)); setBusy(false); return; }
    window.location.href = data.url as string;
  }

  return (
    <form onSubmit={submit} noValidate>
      <div className="field">
        <label htmlFor="email">E-mail pro doručení</label>
        <input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} aria-describedby="email-hint" required />
        <p className="hint" id="email-hint">Pod tímto e-mailem se přihlásíš do zákaznického účtu a stáhneš soubor.</p>
      </div>
      <label className="check"><input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} />
        <span>Souhlasím s <Link to="/obchodni-podminky" target="_blank">obchodními podmínkami</Link> a beru na vědomí <Link to="/ochrana-osobnich-udaju" target="_blank">zásady ochrany osobních údajů</Link>.</span></label>
      <label className="check"><input type="checkbox" checked={digital} onChange={(e) => setDigital(e.target.checked)} />
        <span>Souhlasím s okamžitým dodáním digitálního obsahu a beru na vědomí, že tím ztrácím právo na odstoupení od smlouvy. <Link to="/digitalni-obsah" target="_blank">Více</Link></span></label>
      {err && <p className="msg error" role="alert">{err}</p>}
      <button className="btn solid" type="submit" disabled={busy} style={{ width: '100%' }}>{busy ? 'Přesměrovávám na platbu…' : `Zaplatit ${czk(total)}`}</button>
    </form>
  );
}
