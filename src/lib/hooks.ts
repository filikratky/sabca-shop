import { useEffect, useState } from 'react';

export interface AsyncState<T> { data: T | null; error: string | null; loading: boolean; reload: () => void; }

export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]): AsyncState<T> {
  const [s, setS] = useState<{ data: T | null; error: string | null; loading: boolean }>({ data: null, error: null, loading: true });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    setS((p) => ({ ...p, loading: true, error: null }));
    fn().then(
      (data) => alive && setS({ data, error: null, loading: false }),
      (e: unknown) => alive && setS({ data: null, error: e instanceof Error ? e.message : 'Neznámá chyba', loading: false }),
    );
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { ...s, reload: () => setTick((t) => t + 1) };
}

export interface Seo { title?: string; description?: string; image?: string; path?: string; jsonLd?: object; noindex?: boolean; }

function setMeta(attr: 'name' | 'property', name: string, value: string | undefined) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${name}"]`);
  if (!value) { el?.remove(); return; }
  if (!el) { el = document.createElement('meta'); el.setAttribute(attr, name); document.head.appendChild(el); }
  el.content = value;
}

export function useSeo({ title, description, image, path, jsonLd, noindex }: Seo) {
  useEffect(() => {
    const site = ((import.meta.env.VITE_SITE_URL as string | undefined) || window.location.origin).replace(/\/$/, '');
    const base = import.meta.env.BASE_URL.replace(/\/$/, '');
    const url = path !== undefined ? `${site}${base}${path}` : undefined;
    if (title) document.title = title;
    setMeta('name', 'description', description);
    setMeta('property', 'og:title', title);
    setMeta('property', 'og:description', description);
    setMeta('property', 'og:url', url);
    setMeta('property', 'og:image', image);
    setMeta('name', 'twitter:card', 'summary_large_image');
    setMeta('name', 'robots', noindex ? 'noindex,nofollow' : undefined);
    let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (url) {
      if (!link) { link = document.createElement('link'); link.rel = 'canonical'; document.head.appendChild(link); }
      link.href = url;
    } else link?.remove();
    document.getElementById('jsonld')?.remove();
    if (jsonLd) {
      const s = document.createElement('script');
      s.id = 'jsonld'; s.type = 'application/ld+json'; s.text = JSON.stringify(jsonLd);
      document.head.appendChild(s);
    }
  }, [title, description, image, path, jsonLd, noindex]);
}
