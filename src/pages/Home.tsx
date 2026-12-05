import { Link } from 'react-router-dom';
import { fetchProducts } from '../lib/api';
import { useAsync, useSeo } from '../lib/hooks';
import { assetUrl, siteUrl } from '../lib/format';
import { useContent } from '../components/Content';
import { ProductCard } from '../components/ProductCard';
import { Markdown } from '../components/Markdown';

export default function Home() {
  const c = useContent();
  const { data, error, loading } = useAsync(fetchProducts, []);
  const hero = c.hero ?? {};
  useSeo({ title: c.seo?.site_title, description: c.seo?.site_description, path: '/', image: `${siteUrl()}${import.meta.env.BASE_URL}images/og-default.jpg` });
  const featured = (data ?? []).filter((p) => p.is_featured);
  return (
    <>
      <section className="hero section">
        <div className="wrap">
          <div>
            <div className="rule" aria-hidden="true" />
            <h1>{hero.title}</h1>
            <p className="sub">{hero.subtitle}</p>
            {hero.cta_label && <Link className="btn" to={hero.cta_link || '/obchod'}>{hero.cta_label}</Link>}
          </div>
          {hero.image && <img className="hero-img" src={assetUrl(hero.image)} alt="" width={1500} height={844} />}
        </div>
      </section>
      <section className="section wrap" aria-labelledby="vybrane">
        <h2 id="vybrane">Vybrané produkty</h2>
        {loading && <p className="muted" role="status">Načítám produkty…</p>}
        {error && <p className="msg error" role="alert">{error}</p>}
        {data && featured.length === 0 && <p className="muted">Zatím tu nejsou žádné vybrané produkty. <Link to="/obchod">Zobrazit všechny</Link></p>}
        <div className="grid">{featured.map((p) => <ProductCard key={p.id} p={p} />)}</div>
      </section>
      {c.about?.body && (
        <section className="section wrap" aria-labelledby="o-mne">
          <h2 id="o-mne">{c.about.title}</h2>
          <Markdown text={c.about.body.split('\n\n')[0]} />
          <Link className="btn small" to="/o-mne">Více o mně</Link>
        </section>
      )}
      {c.contact?.instagram_url && (
        <section className="section wrap">
          <h2>Sleduj mě na Instagramu</h2>
          <a className="btn" href={c.contact.instagram_url} target="_blank" rel="noopener noreferrer">@{c.contact.instagram_handle}</a>
        </section>
      )}
    </>
  );
}
