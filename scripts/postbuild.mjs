// 1) 404.html = kopie index.html: GitHub Pages tak obslouží přímé URL podstránek (SPA fallback).
// 2) robots.txt a sitemap.xml (sitemap jen pokud je k dispozici Supabase a veřejná adresa).

import { loadEnv } from 'vite';
import { copyFileSync, writeFileSync } from 'node:fs';

copyFileSync('dist/index.html', 'dist/404.html');

const env = loadEnv('production', process.cwd(), '');

const site = (env.VITE_SITE_URL || process.env.VITE_SITE_URL || '').replace(/\/$/, '');
const base = (env.VITE_BASE || process.env.VITE_BASE || '/').replace(/\/$/, '');
const url = env.VITE_SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const key = env.VITE_SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;


writeFileSync('dist/robots.txt', `User-agent: *\nDisallow: /admin\n${site ? `Sitemap: ${site}${base}/sitemap.xml\n` : ''}`);

if (site && url && key) {
  try {
    const r = await fetch(`${url}/rest/v1/products?select=slug,updated_at&status=eq.published`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const products = await r.json();
    const pages = ['', '/obchod', '/o-mne', '/faq', '/kontakt', '/obchodni-podminky', '/ochrana-osobnich-udaju', '/digitalni-obsah'];
    const urls = [...pages.map((p) => `<url><loc>${site}${base}${p}</loc></url>`), ...products.map((p) => `<url><loc>${site}${base}/produkt/${p.slug}</loc><lastmod>${p.updated_at.slice(0, 10)}</lastmod></url>`)];
    writeFileSync('dist/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`);
    console.log(`sitemap.xml: ${urls.length} URL`);
  } catch (e) { console.warn('sitemap.xml přeskočen:', e.message); }
} else console.warn('sitemap.xml přeskočen (chybí VITE_SITE_URL / Supabase proměnné).');
