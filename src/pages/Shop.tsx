import { useMemo, useState } from 'react';
import { effectivePrice } from '../../supabase/functions/_shared/pricing';
import { fetchProducts } from '../lib/api';
import { useAsync, useSeo } from '../lib/hooks';
import { ProductCard } from '../components/ProductCard';

type Sort = 'default' | 'asc' | 'desc' | 'new';

export default function Shop() {
  useSeo({ title: 'Obchod – Sabina Janečková', description: 'Všechny digitální produkty: e-booky a příručky.', path: '/obchod' });
  const { data, error, loading } = useAsync(fetchProducts, []);
  const [sort, setSort] = useState<Sort>('default');
  const [cat, setCat] = useState('');
  const cats = useMemo(() => [...new Set((data ?? []).map((p) => p.category).filter(Boolean))] as string[], [data]);
  const list = useMemo(() => {
    const l = (data ?? []).filter((p) => !cat || p.category === cat);
    if (sort === 'asc') l.sort((a, b) => effectivePrice(a) - effectivePrice(b));
    if (sort === 'desc') l.sort((a, b) => effectivePrice(b) - effectivePrice(a));
    if (sort === 'new') l.sort((a, b) => b.created_at.localeCompare(a.created_at));
    return l;
  }, [data, sort, cat]);
  return (
    <div className="wrap section">
      <h1 style={{ fontSize: 'clamp(1.8rem,4vw,2.8rem)' }}>Obchod</h1>
      {loading && <p className="muted" role="status">Načítám produkty…</p>}
      {error && <p className="msg error" role="alert">{error}</p>}
      {data && data.length === 0 && <p className="state muted">Obchod je zatím prázdný. Zkus to prosím později.</p>}
      {data && data.length > 1 && (
        <div className="toolbar">
          {cats.length > 1 && (
            <div><label htmlFor="cat" className="sr">Kategorie</label>
              <select id="cat" value={cat} onChange={(e) => setCat(e.target.value)}>
                <option value="">Všechny kategorie</option>{cats.map((c) => <option key={c}>{c}</option>)}
              </select></div>
          )}
          <div><label htmlFor="sort" className="sr">Řazení</label>
            <select id="sort" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
              <option value="default">Výchozí řazení</option><option value="asc">Od nejlevnějšího</option>
              <option value="desc">Od nejdražšího</option><option value="new">Od nejnovějšího</option>
            </select></div>
        </div>
      )}
      <div className="grid">{list.map((p) => <ProductCard key={p.id} p={p} />)}</div>
    </div>
  );
}
