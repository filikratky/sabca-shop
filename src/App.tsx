import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { ContentProvider } from './components/Content';
import { Layout, TextPage } from './components/Layout';
import Home from './pages/Home';
import Shop from './pages/Shop';
import ProductPage from './pages/ProductPage';
import Contact from './pages/Contact';
import Portal from './pages/Portal';
import NotFound from './pages/NotFound';
import { PaymentCanceled, PaymentDone } from './pages/Result';
import { configured } from './lib/supabase';

const AdminApp = lazy(() => import('./admin/AdminApp'));

export default function App() {
  return (
    <Routes>
      <Route path="/admin/*" element={<Suspense fallback={<p className="state wrap muted" role="status">Načítám…</p>}><AdminApp /></Suspense>} />
      <Route element={configured ? <ContentProvider><Layout /></ContentProvider> : <Unconfigured />}>
        <Route index element={<Home />} />
        <Route path="obchod" element={<Shop />} />
        <Route path="produkt/:slug" element={<ProductPage />} />
        <Route path="o-mne" element={<TextPage k="about" path="/o-mne" />} />
        <Route path="faq" element={<TextPage k="faq" path="/faq" />} />
        <Route path="kontakt" element={<Contact />} />
        <Route path="obchodni-podminky" element={<TextPage k="terms" path="/obchodni-podminky" />} />
        <Route path="ochrana-osobnich-udaju" element={<TextPage k="privacy" path="/ochrana-osobnich-udaju" />} />
        <Route path="digitalni-obsah" element={<TextPage k="digital" path="/digitalni-obsah" />} />
        <Route path="muj-ucet" element={<Portal />} />
        <Route path="dokonceno" element={<PaymentDone />} />
        <Route path="platba-zrusena" element={<PaymentCanceled />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}

function Unconfigured() {
  return <div className="wrap state"><h1>Web není nakonfigurovaný</h1><p>Chybí proměnné VITE_SUPABASE_URL a VITE_SUPABASE_ANON_KEY. Viz README.</p></div>;
}
