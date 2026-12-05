export const czk = (amount: number) =>
  new Intl.NumberFormat('cs-CZ', { style: 'currency', currency: 'CZK', maximumFractionDigits: 0 }).format(amount / 100);

export const dateTime = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat('cs-CZ', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso)) : '–';

/** Cesty relativní k webu (images/…) se předsadí o základ; absolutní URL zůstanou. */
export const assetUrl = (p: string | null | undefined) =>
  !p ? '' : /^https?:\/\//.test(p) ? p : import.meta.env.BASE_URL + p.replace(/^\//, '');

export const siteUrl = () => ((import.meta.env.VITE_SITE_URL as string | undefined) || window.location.origin).replace(/\/$/, '');

export const kcToCents = (kc: string) => Math.round(Number(kc.replace(',', '.')) * 100);
export const centsToKc = (c: number | null) => (c === null ? '' : String(c / 100));
