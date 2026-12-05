import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { useContent } from './Content';
import { Markdown } from './Markdown';
import { useSeo } from '../lib/hooks';
import { assetUrl } from '../lib/format';

export function Layout() {
  const c = useContent();
  const [open, setOpen] = useState(false);
  const insta = c.contact?.instagram_url;
  return (
    <>
      <a className="skip" href="#obsah">Přejít na obsah</a>
      <header className="site-header">
        <div className="wrap">
          <Link className="brand" to="/">SABINA JANEČKOVÁ</Link>
          <button className="btn small menu-btn" aria-expanded={open} aria-controls="hlavni-nav" onClick={() => setOpen((o) => !o)}>Menu</button>
          <nav id="hlavni-nav" className={`nav${open ? ' open' : ''}`} aria-label="Hlavní navigace" onClick={() => setOpen(false)}>
            <NavLink to="/obchod">Obchod</NavLink>
            <NavLink to="/o-mne">O mně</NavLink>
            <NavLink to="/faq">Časté otázky</NavLink>
            <NavLink to="/kontakt">Kontakt</NavLink>
            <NavLink to="/muj-ucet">Můj účet</NavLink>
          </nav>
        </div>
      </header>
      <main id="obsah"><Outlet /></main>
      <footer className="site-footer">
        <div className="wrap cols">
          <div>
            <p>{c.footer?.text}</p>
            <p>{c.footer?.seller}</p>
            <p>{c.footer?.vat_note}</p>
          </div>
          <ul>
            <li><Link to="/obchodni-podminky">Obchodní podmínky</Link></li>
            <li><Link to="/ochrana-osobnich-udaju">Ochrana osobních údajů</Link></li>
            <li><Link to="/digitalni-obsah">Digitální obsah a reklamace</Link></li>
          </ul>
          <ul>
            {insta && <li><a href={insta} rel="noopener noreferrer" target="_blank">Instagram @{c.contact?.instagram_handle}</a></li>}
            {c.contact?.email && <li><a href={`mailto:${c.contact.email}`}>{c.contact.email}</a></li>}
          </ul>
        </div>
      </footer>
    </>
  );
}

export function TextPage({ k, path }: { k: string; path: string }) {
  const c = useContent();
  const page = c[k];
  useSeo({ title: page?.title ? `${page.title} – Sabina Janečková` : undefined, description: page?.body?.replace(/[#*\[\]]/g, '').slice(0, 155), path });
  return (
    <div className="wrap section">
      <h1 style={{ fontSize: 'clamp(1.8rem,4vw,2.8rem)' }}>{page?.title ?? ''}</h1>
      {page?.image && <img className="cover" style={{ maxWidth: '32rem' }} src={assetUrl(page.image)} alt="" />}
      {page?.body && <Markdown text={page.body} />}
    </div>
  );
}
