import { useState, type FormEvent } from 'react';
import { Link, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { FILE_LIMITS, checkUpload, safeFileName, slugify } from '../../supabase/functions/_shared/validate';
import { assetUrl, centsToKc, czk, kcToCents } from '../lib/format';
import { useAsync } from '../lib/hooks';
import { supabase } from '../lib/supabase';
import type { Product, ProductFile } from '../lib/types';

export default function ProductsAdmin() {
  return <Routes><Route index element={<List />} /><Route path="novy" element={<Editor />} /><Route path=":id" element={<Editor />} /></Routes>;
}

const STATUS = { draft: 'Koncept', published: 'Publikováno', archived: 'Archivováno' } as const;

function List() {
  const { data, error, loading, reload } = useAsync(async () => {
    const { data, error } = await supabase.from('products').select('*').order('sort_order').order('created_at');
    if (error) throw new Error('Produkty se nepodařilo načíst.');
    return data as Product[];
  }, []);
  async function setStatus(p: Product, status: Product['status']) {
    await supabase.from('products').update({ status }).eq('id', p.id);
    reload();
  }
  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between' }}><h1 style={{ fontSize: '2rem' }}>Produkty</h1><Link className="btn solid small" to="/admin/produkty/novy">Nový produkt</Link></div>
      {loading && <p className="muted" role="status">Načítám…</p>}
      {error && <p className="msg error" role="alert">{error}</p>}
      {data && data.length === 0 && <p className="muted">Zatím tu není žádný produkt. Vytvoř první tlačítkem Nový produkt.</p>}
      {data && data.length > 0 && (
        <table><thead><tr><th>Název</th><th>Cena</th><th>Stav</th><th>Akce</th></tr></thead>
          <tbody>{data.map((p) => (
            <tr key={p.id}><td><Link to={`/admin/produkty/${p.id}`}>{p.name}</Link></td><td>{czk(p.price)}</td><td>{STATUS[p.status]}</td>
              <td className="row">
                <Link className="btn small" to={`/produkt/${p.slug}`} target="_blank">Náhled</Link>
                {p.status === 'published'
                  ? <button className="btn small" onClick={() => setStatus(p, 'draft')}>Odpublikovat</button>
                  : <button className="btn small" onClick={() => setStatus(p, 'published')}>Publikovat</button>}
                {p.status !== 'archived' && <button className="btn small" onClick={() => setStatus(p, 'archived')}>Archivovat</button>}
              </td></tr>))}</tbody></table>
      )}
    </>
  );
}

interface Form {
  name: string; slug: string; short_description: string; description_md: string; contents_info: string; delivery_info: string; license_info: string;
  price: string; sale_price: string; sale_ends_at: string; category: string; tags: string; cover_path: string; gallery: string[];
  status: Product['status']; is_featured: boolean; is_new: boolean; sort_order: string; seo_title: string; seo_description: string;
}
const EMPTY: Form = { name: '', slug: '', short_description: '', description_md: '', contents_info: '', delivery_info: 'Po potvrzení platby si soubor stáhneš v zákaznickém účtu.', license_info: '', price: '', sale_price: '', sale_ends_at: '', category: '', tags: '', cover_path: '', gallery: [], status: 'draft', is_featured: false, is_new: false, sort_order: '0', seo_title: '', seo_description: '' };
const toForm = (p: Product): Form => ({ ...EMPTY, ...p, price: centsToKc(p.price), sale_price: centsToKc(p.sale_price), sale_ends_at: p.sale_ends_at ? p.sale_ends_at.slice(0, 16) : '', category: p.category ?? '', tags: p.tags.join(', '), cover_path: p.cover_path ?? '', sort_order: String(p.sort_order), seo_title: p.seo_title ?? '', seo_description: p.seo_description ?? '' });

function Editor() {
  const { id } = useParams();
  const { data, error, loading } = useAsync(async () => {
    if (!id) return null;
    const { data, error } = await supabase.from('products').select('*').eq('id', id).maybeSingle();
    if (error || !data) throw new Error('Produkt nenalezen.');
    return data as Product;
  }, [id]);
  if (loading) return <p className="muted" role="status">Načítám…</p>;
  if (error) return <p className="msg error" role="alert">{error}</p>;
  return <EditorForm key={id ?? 'new'} product={data} />;
}

function EditorForm({ product }: { product: Product | null }) {
  const nav = useNavigate();
  const [id] = useState(product?.id ?? crypto.randomUUID());
  const [saved, setSaved] = useState(Boolean(product));
  const [f, setF] = useState<Form>(product ? toForm(product) : EMPTY);
  const [msg, setMsg] = useState<{ t: 'error' | 'ok'; m: string } | null>(null);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((p) => ({ ...p, [k]: v }));

  function payload() {
    const price = kcToCents(f.price);
    const sale = f.sale_price.trim() === '' ? null : kcToCents(f.sale_price);
    if (!f.name.trim()) return 'Vyplň název.';
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(f.slug)) return 'Adresa (slug) smí obsahovat jen malá písmena bez diakritiky, čísla a pomlčky.';
    if (!Number.isFinite(price) || price < 0) return 'Cena není platné číslo.';
    if (sale !== null && (!Number.isFinite(sale) || sale < 0 || sale >= price)) return 'Akční cena musí být nižší než běžná cena.';
    return {
      id, name: f.name.trim(), slug: f.slug, short_description: f.short_description, description_md: f.description_md, contents_info: f.contents_info,
      delivery_info: f.delivery_info, license_info: f.license_info, price, sale_price: sale,
      sale_ends_at: f.sale_ends_at ? new Date(f.sale_ends_at).toISOString() : null, category: f.category.trim() || null,
      tags: f.tags.split(',').map((t) => t.trim()).filter(Boolean), cover_path: f.cover_path || null, gallery: f.gallery,
      status: f.status, is_featured: f.is_featured, is_new: f.is_new, sort_order: parseInt(f.sort_order, 10) || 0,
      seo_title: f.seo_title.trim() || null, seo_description: f.seo_description.trim() || null,
    };
  }
  async function save(e: FormEvent) {
    e.preventDefault();
    const p = payload();
    if (typeof p === 'string') return setMsg({ t: 'error', m: p });
    const { error } = await supabase.from('products').upsert(p);
    if (error) return setMsg({ t: 'error', m: error.code === '23505' ? 'Tato adresa (slug) už existuje.' : 'Uložení se nezdařilo.' });
    setSaved(true); setMsg({ t: 'ok', m: 'Uloženo. Změna je okamžitě vidět na webu.' });
    if (!product) nav(`/admin/produkty/${id}`, { replace: true });
  }
  async function duplicate() {
    const p = payload();
    if (typeof p === 'string') return setMsg({ t: 'error', m: p });
    const copy = { ...p, id: crypto.randomUUID(), name: `${p.name} (kopie)`, slug: `${p.slug}-kopie-${Date.now().toString(36)}`, status: 'draft' as const };
    const { error } = await supabase.from('products').insert(copy);
    if (error) return setMsg({ t: 'error', m: 'Kopii se nepodařilo vytvořit.' });
    nav(`/admin/produkty/${copy.id}`);
  }
  async function remove() {
    if (!window.confirm('Opravdu smazat produkt včetně nahraných souborů? Zákazníci k němu ztratí přístup. Nelze vrátit.')) return;
    const { data: files } = await supabase.from('product_files').select('storage_path').eq('product_id', id);
    if (files?.length) await supabase.storage.from('product-files').remove(files.map((x) => x.storage_path));
    const { error } = await supabase.from('products').delete().eq('id', id);
    if (error) return setMsg({ t: 'error', m: 'Smazání se nezdařilo.' });
    nav('/admin/produkty');
  }
  async function uploadImage(file: File | undefined, kind: 'cover' | 'gallery') {
    if (!file) return;
    const bad = checkUpload('image', file);
    if (bad) return setMsg({ t: 'error', m: bad });
    const path = `products/${id}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
    const { error } = await supabase.storage.from('product-images').upload(path, file, { contentType: file.type });
    if (error) return setMsg({ t: 'error', m: 'Nahrání obrázku se nezdařilo.' });
    const url = supabase.storage.from('product-images').getPublicUrl(path).data.publicUrl;
    if (kind === 'cover') set('cover_path', url); else set('gallery', [...f.gallery, url]);
    setMsg({ t: 'ok', m: 'Obrázek nahrán. Nezapomeň produkt uložit.' });
  }
  const move = (i: number, d: number) => { const g = [...f.gallery]; const j = i + d; if (j < 0 || j >= g.length) return; [g[i], g[j]] = [g[j], g[i]]; set('gallery', g); };

  return (
    <form onSubmit={save} style={{ maxWidth: '48rem' }}>
      <h1 style={{ fontSize: '2rem' }}>{product ? 'Upravit produkt' : 'Nový produkt'}</h1>
      {msg && <p className={`msg ${msg.t}`} role="alert">{msg.m}</p>}
      <div className="field"><label htmlFor="n">Název</label><input id="n" type="text" value={f.name} onChange={(e) => { set('name', e.target.value); if (!product && (!f.slug || f.slug === slugify(f.name))) set('slug', slugify(e.target.value)); }} required /></div>
      <div className="field"><label htmlFor="s">Adresa (slug)</label><input id="s" type="text" value={f.slug} onChange={(e) => set('slug', e.target.value)} required /><p className="hint">Odkaz bude /produkt/{f.slug || '…'}</p></div>
      <div className="field"><label htmlFor="sd">Krátký popis</label><input id="sd" type="text" value={f.short_description} onChange={(e) => set('short_description', e.target.value)} /></div>
      <div className="field"><label htmlFor="d">Popis (Markdown)</label><textarea id="d" style={{ minHeight: '16rem' }} value={f.description_md} onChange={(e) => set('description_md', e.target.value)} /></div>
      <div className="two">
        <div className="field"><label htmlFor="p">Běžná cena (Kč)</label><input id="p" type="number" min="0" step="1" value={f.price} onChange={(e) => set('price', e.target.value)} required /></div>
        <div className="field"><label htmlFor="sp">Akční cena (Kč)</label><input id="sp" type="number" min="0" step="1" value={f.sale_price} onChange={(e) => set('sale_price', e.target.value)} /><p className="hint">Prázdné = bez slevy.</p></div>
        <div className="field"><label htmlFor="se">Sleva platí do</label><input id="se" type="datetime-local" value={f.sale_ends_at} onChange={(e) => set('sale_ends_at', e.target.value)} /><p className="hint">Prázdné = bez omezení.</p></div>
      </div>
      <div className="two">
        <div className="field"><label htmlFor="c">Kategorie</label><input id="c" type="text" value={f.category} onChange={(e) => set('category', e.target.value)} /></div>
        <div className="field"><label htmlFor="t">Štítky (oddělené čárkou)</label><input id="t" type="text" value={f.tags} onChange={(e) => set('tags', e.target.value)} /></div>
        <div className="field"><label htmlFor="so">Pořadí</label><input id="so" type="number" value={f.sort_order} onChange={(e) => set('sort_order', e.target.value)} /></div>
      </div>
      <div className="field"><label htmlFor="ci">Informace o obsahu</label><input id="ci" type="text" value={f.contents_info} onChange={(e) => set('contents_info', e.target.value)} /></div>
      <div className="field"><label htmlFor="di">Způsob dodání</label><input id="di" type="text" value={f.delivery_info} onChange={(e) => set('delivery_info', e.target.value)} /></div>
      <div className="field"><label htmlFor="li">Licence a podmínky použití</label><textarea id="li" value={f.license_info} onChange={(e) => set('license_info', e.target.value)} /></div>

      <fieldset style={{ border: '1px solid var(--line)', borderRadius: 6, marginBottom: '1.1rem' }}><legend>Obrázky</legend>
        <div className="field"><label htmlFor="cv">Hlavní obrázek (JPG, PNG, WebP, max {FILE_LIMITS.image.max / 1048576} MB)</label>
          <input id="cv" type="file" accept={FILE_LIMITS.image.types.join(',')} onChange={(e) => uploadImage(e.target.files?.[0], 'cover')} />
          {f.cover_path && <img className="cover" style={{ maxWidth: '20rem', marginTop: '.6rem' }} src={assetUrl(f.cover_path)} alt="Aktuální hlavní obrázek" />}</div>
        <div className="field"><label htmlFor="gl">Přidat do galerie</label><input id="gl" type="file" accept={FILE_LIMITS.image.types.join(',')} onChange={(e) => uploadImage(e.target.files?.[0], 'gallery')} />
          <ul style={{ listStyle: 'none', padding: 0 }}>{f.gallery.map((g, i) => (
            <li key={g} className="row" style={{ marginTop: '.5rem' }}><img src={assetUrl(g)} alt="" width={96} height={54} style={{ objectFit: 'cover' }} />
              <button type="button" className="btn small" onClick={() => move(i, -1)} aria-label="Posunout výš">↑</button>
              <button type="button" className="btn small" onClick={() => move(i, 1)} aria-label="Posunout níž">↓</button>
              <button type="button" className="btn small danger" onClick={() => set('gallery', f.gallery.filter((x) => x !== g))}>Odebrat</button></li>))}</ul></div>
      </fieldset>

      <div className="two">
        <div className="field"><label htmlFor="st">Stav</label><select id="st" value={f.status} onChange={(e) => set('status', e.target.value as Product['status'])}><option value="draft">Koncept (skrytý)</option><option value="published">Publikováno</option><option value="archived">Archivováno</option></select></div>
        <div><label className="check"><input type="checkbox" checked={f.is_featured} onChange={(e) => set('is_featured', e.target.checked)} /><span>Zobrazit na úvodní stránce</span></label>
          <label className="check"><input type="checkbox" checked={f.is_new} onChange={(e) => set('is_new', e.target.checked)} /><span>Označit jako novinku</span></label></div>
      </div>
      <div className="field"><label htmlFor="stl">SEO titulek</label><input id="stl" type="text" value={f.seo_title} onChange={(e) => set('seo_title', e.target.value)} /></div>
      <div className="field"><label htmlFor="sdd">SEO popis</label><textarea id="sdd" style={{ minHeight: '5rem' }} value={f.seo_description} onChange={(e) => set('seo_description', e.target.value)} /></div>

      <div className="row"><button className="btn solid">Uložit</button>
        {product && <><Link className="btn" to={`/produkt/${f.slug}`} target="_blank">Náhled</Link><button type="button" className="btn" onClick={duplicate}>Duplikovat</button><button type="button" className="btn danger" onClick={remove}>Smazat</button></>}</div>
      <hr style={{ borderColor: 'var(--line)', margin: '2.5rem 0' }} />
      {saved ? <Files productId={id} /> : <p className="muted">Soubory ke stažení půjdou nahrát po prvním uložení produktu.</p>}
    </form>
  );
}

function Files({ productId }: { productId: string }) {
  const [msg, setMsg] = useState<{ t: 'error' | 'ok'; m: string } | null>(null);
  const { data, reload } = useAsync(async () => {
    const { data } = await supabase.from('product_files').select('*').eq('product_id', productId).order('created_at');
    return (data ?? []) as ProductFile[];
  }, [productId]);
  async function upload(file: File | undefined) {
    if (!file) return;
    const bad = checkUpload('file', file);
    if (bad) return setMsg({ t: 'error', m: bad });
    const path = `${productId}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
    const up = await supabase.storage.from('product-files').upload(path, file, { contentType: file.type });
    if (up.error) return setMsg({ t: 'error', m: 'Nahrání souboru se nezdařilo.' });
    const { error } = await supabase.from('product_files').insert({ product_id: productId, storage_path: path, file_name: file.name, size_bytes: file.size, content_type: file.type });
    if (error) { await supabase.storage.from('product-files').remove([path]); return setMsg({ t: 'error', m: 'Soubor se nepodařilo zaevidovat.' }); }
    setMsg({ t: 'ok', m: 'Soubor nahrán. Zákazníci ho dostanou po zaplacení.' }); reload();
  }
  async function remove(f: ProductFile) {
    if (!window.confirm(`Smazat soubor ${f.file_name}?`)) return;
    await supabase.storage.from('product-files').remove([f.storage_path]);
    await supabase.from('product_files').delete().eq('id', f.id);
    reload();
  }
  return (
    <section aria-labelledby="sk">
      <h2 id="sk" style={{ fontSize: '1.4rem' }}>Soubory ke stažení (privátní)</h2>
      <p className="muted">Soubory nejsou veřejně dostupné. Zákazník je dostane jen po zaplacení. Nový soubor můžeš nahrát kdykoli, stránka produktu se nezmění.</p>
      {msg && <p className={`msg ${msg.t}`} role="alert">{msg.m}</p>}
      <div className="field"><label htmlFor="up">Nahrát soubor (PDF, PPTX, DOCX, XLSX, EPUB, ZIP, max {FILE_LIMITS.file.max / 1048576} MB)</label>
        <input id="up" type="file" accept=".pdf,.pptx,.docx,.xlsx,.epub,.zip" onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ''; }} /></div>
      {data?.length === 0 && <p className="msg warn">Produkt zatím nemá žádný soubor. Kupující by nic nedostal.</p>}
      <ul>{data?.map((f) => <li key={f.id}>{f.file_name} ({Math.round(f.size_bytes / 1024)} KB) <button type="button" className="link-btn" onClick={() => remove(f)}>smazat</button></li>)}</ul>
    </section>
  );
}
