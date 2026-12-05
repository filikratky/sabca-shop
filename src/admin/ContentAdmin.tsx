import { useState, type FormEvent } from 'react';
import { fetchContent } from '../lib/api';
import { useAsync } from '../lib/hooks';
import { supabase } from '../lib/supabase';
import { FILE_LIMITS, checkUpload, safeFileName } from '../../supabase/functions/_shared/validate';

type Kind = 'text' | 'area' | 'image' | 'url';
const SECTIONS: { key: string; title: string; fields: [string, string, Kind][] }[] = [
  { key: 'hero', title: 'Úvodní sekce', fields: [['title', 'Hlavní nadpis', 'text'], ['subtitle', 'Podnadpis', 'text'], ['cta_label', 'Text tlačítka', 'text'], ['cta_link', 'Cíl tlačítka (např. /obchod)', 'text'], ['image', 'Obrázek', 'image']] },
  { key: 'about', title: 'O mně', fields: [['title', 'Nadpis', 'text'], ['body', 'Text (Markdown)', 'area'], ['image', 'Fotografie', 'image']] },
  { key: 'contact', title: 'Kontakt a Instagram', fields: [['email', 'Kontaktní e-mail', 'text'], ['instagram_handle', 'Instagram (bez @)', 'text'], ['instagram_url', 'Odkaz na Instagram', 'url'], ['intro', 'Úvodní text', 'area']] },
  { key: 'faq', title: 'Časté otázky', fields: [['title', 'Nadpis', 'text'], ['body', 'Otázky a odpovědi (Markdown, otázky jako ### nadpis)', 'area']] },
  { key: 'footer', title: 'Patička', fields: [['text', 'Text', 'text'], ['seller', 'Údaje o prodávajícím', 'area'], ['vat_note', 'Poznámka k DPH', 'text']] },
  { key: 'terms', title: 'Obchodní podmínky', fields: [['title', 'Nadpis', 'text'], ['body', 'Text (Markdown)', 'area']] },
  { key: 'privacy', title: 'Ochrana osobních údajů', fields: [['title', 'Nadpis', 'text'], ['body', 'Text (Markdown)', 'area']] },
  { key: 'digital', title: 'Digitální obsah a reklamace', fields: [['title', 'Nadpis', 'text'], ['body', 'Text (Markdown)', 'area']] },
  { key: 'seo', title: 'SEO webu', fields: [['site_title', 'Titulek webu', 'text'], ['site_description', 'Popis webu (meta description)', 'area']] },
];

export default function ContentAdmin() {
  const { data, error, loading } = useAsync(fetchContent, []);
  const [active, setActive] = useState('hero');
  if (loading) return <p className="muted" role="status">Načítám…</p>;
  if (error || !data) return <p className="msg error" role="alert">{error}</p>;
  const sec = SECTIONS.find((s) => s.key === active)!;
  return (
    <>
      <h1 style={{ fontSize: '2rem' }}>Obsah webu</h1>
      <div className="row" role="tablist" style={{ marginBottom: '1.5rem' }}>
        {SECTIONS.map((s) => <button key={s.key} role="tab" aria-selected={s.key === active} className={`btn small${s.key === active ? ' solid' : ''}`} onClick={() => setActive(s.key)}>{s.title}</button>)}
      </div>
      <SectionForm key={sec.key} sec={sec} initial={data[sec.key] ?? {}} />
    </>
  );
}

function SectionForm({ sec, initial }: { sec: (typeof SECTIONS)[number]; initial: Record<string, string> }) {
  const [v, setV] = useState<Record<string, string>>(initial);
  const [msg, setMsg] = useState<{ t: 'error' | 'ok'; m: string } | null>(null);
  async function save(e: FormEvent) {
    e.preventDefault();
    const { error } = await supabase.from('site_content').upsert({ key: sec.key, value: v });
    setMsg(error ? { t: 'error', m: 'Uložení se nezdařilo.' } : { t: 'ok', m: 'Uloženo. Změna je okamžitě vidět na webu.' });
  }
  async function upload(field: string, f: File | undefined) {
    if (!f) return;
    const bad = checkUpload('image', f);
    if (bad) return setMsg({ t: 'error', m: bad });
    const path = `content/${crypto.randomUUID()}-${safeFileName(f.name)}`;
    const { error } = await supabase.storage.from('product-images').upload(path, f, { contentType: f.type });
    if (error) return setMsg({ t: 'error', m: 'Nahrání obrázku se nezdařilo.' });
    setV((p) => ({ ...p, [field]: supabase.storage.from('product-images').getPublicUrl(path).data.publicUrl }));
    setMsg({ t: 'ok', m: 'Obrázek nahrán. Nezapomeň uložit.' });
  }
  return (
    <form onSubmit={save} style={{ maxWidth: '44rem' }}>
      {sec.fields.map(([k, label, kind]) => (
        <div className="field" key={k}>
          <label htmlFor={`f-${k}`}>{label}</label>
          {kind === 'area' ? <textarea id={`f-${k}`} value={v[k] ?? ''} onChange={(e) => setV({ ...v, [k]: e.target.value })} style={{ minHeight: '14rem' }} />
            : kind === 'image' ? <>
              <input id={`f-${k}`} type="file" accept={FILE_LIMITS.image.types.join(',')} onChange={(e) => upload(k, e.target.files?.[0])} />
              {v[k] && <p className="hint">Aktuálně: {v[k]} <button type="button" className="link-btn" onClick={() => setV({ ...v, [k]: '' })}>odebrat</button></p>}</>
            : <input id={`f-${k}`} type={kind === 'url' ? 'url' : 'text'} value={v[k] ?? ''} onChange={(e) => setV({ ...v, [k]: e.target.value })} />}
        </div>
      ))}
      {msg && <p className={`msg ${msg.t}`} role="alert">{msg.m}</p>}
      <button className="btn solid">Uložit</button>
    </form>
  );
}
