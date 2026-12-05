import { useContent } from '../components/Content';
import { Markdown } from '../components/Markdown';
import { useSeo } from '../lib/hooks';

export default function Contact() {
  const c = useContent().contact ?? {};
  useSeo({ title: 'Kontakt – Sabina Janečková', description: 'Kontaktní údaje.', path: '/kontakt' });
  return (
    <div className="wrap section">
      <h1 style={{ fontSize: 'clamp(1.8rem,4vw,2.8rem)' }}>Kontakt</h1>
      {c.intro && <Markdown text={c.intro} />}
      <ul style={{ listStyle: 'none', padding: 0 }}>
        {c.email ? <li><a href={`mailto:${c.email}`}>{c.email}</a></li> : <li className="muted">Kontaktní e-mail zatím není vyplněný.</li>}
        {c.instagram_url && <li><a href={c.instagram_url} target="_blank" rel="noopener noreferrer">Instagram @{c.instagram_handle}</a></li>}
      </ul>
    </div>
  );
}
