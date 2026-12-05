import { Link } from 'react-router-dom';
import { effectivePrice, saleActive } from '../../supabase/functions/_shared/pricing';
import { assetUrl, czk } from '../lib/format';
import type { Product } from '../lib/types';

export function Price({ p }: { p: Product }) {
  const sale = saleActive(p);
  return (
    <span className="price">
      {czk(effectivePrice(p))}
      {sale && <s aria-label={`původní cena ${czk(p.price)}`}>{czk(p.price)}</s>}
    </span>
  );
}

export function Cover({ p }: { p: Product }) {
  return p.cover_path
    ? <img className="cover" src={assetUrl(p.cover_path)} alt={`Obal produktu ${p.name}`} loading="lazy" width={1280} height={720} />
    : <div className="cover missing" role="img" aria-label="Obrázek chybí">Bez obrázku</div>;
}

export function ProductCard({ p }: { p: Product }) {
  return (
    <Link className="card" to={`/produkt/${p.slug}`}>
      <Cover p={p} />
      <div className="row" style={{ marginBottom: '.4rem' }}>
        {p.is_new && <span className="badge">Novinka</span>}
        {saleActive(p) && <span className="badge">Sleva</span>}
      </div>
      <h3>{p.name}</h3>
      <p className="muted">{p.short_description}</p>
      <Price p={p} />
    </Link>
  );
}
