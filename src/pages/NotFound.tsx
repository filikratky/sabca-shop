import { Link } from 'react-router-dom';
import { useSeo } from '../lib/hooks';

export default function NotFound() {
  useSeo({ title: 'Stránka nenalezena', noindex: true });
  return (
    <div className="wrap state">
      <h1>Stránka nenalezena</h1>
      <p className="muted">Odkaz je neplatný, nebo už stránka neexistuje.</p>
      <Link className="btn" to="/obchod">Zpět do obchodu</Link>
    </div>
  );
}
