// Jediný zdroj pravdy pro výpočet ceny: používá frontend i serverové funkce.
export interface PriceFields {
  price: number;
  sale_price: number | null;
  sale_ends_at: string | null;
}

export function saleActive(p: PriceFields, now: Date = new Date()): boolean {
  if (p.sale_price === null || p.sale_price === undefined) return false;
  if (p.sale_ends_at === null || p.sale_ends_at === undefined) return true;
  return new Date(p.sale_ends_at).getTime() > now.getTime();
}

/** Aktuální cena v haléřích. */
export function effectivePrice(p: PriceFields, now: Date = new Date()): number {
  return saleActive(p, now) ? (p.sale_price as number) : p.price;
}
