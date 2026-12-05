import { Link } from 'react-router-dom';
import { useSeo } from '../lib/hooks';

export function PaymentDone() {
  useSeo({ title: 'Platba přijata', noindex: true });
  return (
    <div className="wrap state">
      <h1>Děkujeme za nákup</h1>
      <p>Platbu potvrzuje platební brána, obvykle do minuty. Poté se přihlas do zákaznického účtu e-mailem, který jsi zadal/a při nákupu, a soubor si stáhni.</p>
      <p className="muted">Pokud produkt v účtu hned nevidíš, obnov stránku za chvíli.</p>
      <Link className="btn solid" to="/muj-ucet">Přejít do zákaznického účtu</Link>
    </div>
  );
}

export function PaymentCanceled() {
  useSeo({ title: 'Platba nebyla dokončena', noindex: true });
  return (
    <div className="wrap state">
      <h1>Platba nebyla dokončena</h1>
      <p>Nic ti nebylo strženo. Můžeš to zkusit znovu.</p>
      <Link className="btn" to="/obchod">Zpět do obchodu</Link>
    </div>
  );
}
