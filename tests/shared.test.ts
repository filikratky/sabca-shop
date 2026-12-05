import { describe, expect, it } from 'vitest';
import { effectivePrice, saleActive } from '../supabase/functions/_shared/pricing';
import { signStripePayload, verifyStripeSignature } from '../supabase/functions/_shared/stripe';
import { checkUpload, isSlug, normalizeEmail, parseAccessCsv, safeFileName, slugify } from '../supabase/functions/_shared/validate';

const now = new Date('2026-12-04T12:00:00Z');

describe('ceny', () => {
  it('používá běžnou cenu bez slevy', () => expect(effectivePrice({ price: 20000, sale_price: null, sale_ends_at: null }, now)).toBe(20000));
  it('používá slevu bez data konce', () => expect(effectivePrice({ price: 20000, sale_price: 10000, sale_ends_at: null }, now)).toBe(10000));
  it('používá slevu před koncem platnosti', () => expect(saleActive({ price: 20000, sale_price: 10000, sale_ends_at: '2026-12-05T00:00:00Z' }, now)).toBe(true));
  it('po skončení slevy se vrací běžná cena', () => expect(effectivePrice({ price: 20000, sale_price: 10000, sale_ends_at: '2026-12-01T00:00:00Z' }, now)).toBe(20000));
});

describe('validace', () => {
  it('normalizuje e-mail', () => expect(normalizeEmail('  Jan@Example.CZ ')).toBe('jan@example.cz'));
  it.each(['', 'abc', 'a@b', '@x.cz', 'a b@x.cz', 5])('odmítne neplatný e-mail %s', (v) => expect(normalizeEmail(v)).toBeNull());
  it('kontroluje slug', () => { expect(isSlug('online-podnikani')).toBe(true); expect(isSlug('Online')).toBe(false); expect(isSlug('a--b')).toBe(false); expect(isSlug('../x')).toBe(false); });
  it('slugifikuje češtinu', () => expect(slugify('Jak mít větší sebevědomí – e-book')).toBe('jak-mit-vetsi-sebevedomi-e-book'));
  it('čistí názvy souborů', () => { expect(safeFileName('Můj Soubor (1).PDF')).toBe('muj-soubor-1.pdf'); expect(safeFileName('../../etc/passwd')).toBe('passwd'); expect(safeFileName('C:\\temp\\kniha.pdf')).toBe('kniha.pdf'); });
  it('omezuje nahrávání', () => {
    expect(checkUpload('file', { size: 1000, type: 'application/pdf' })).toBeNull();
    expect(checkUpload('file', { size: 1000, type: 'application/x-msdownload' })).toMatch(/typ/);
    expect(checkUpload('image', { size: 6 * 1048576, type: 'image/png' })).toMatch(/velký/);
    expect(checkUpload('image', { size: 0, type: 'image/png' })).toMatch(/prázdný/);
  });
  it('parsuje CSV přístupů', () => {
    const r = parseAccessCsv('email;produkt\nJan@x.cz;sebevedomi-ebook\nspatny;x\n\na@b.cz,online-podnikani');
    expect(r.rows).toEqual([{ email: 'jan@x.cz', slug: 'sebevedomi-ebook' }, { email: 'a@b.cz', slug: 'online-podnikani' }]);
    expect(r.errors).toHaveLength(1);
  });
});

describe('podpis webhooku', () => {
  const secret = 'whsec_test'; const body = '{"id":"evt_1"}'; const t = 1_800_000_000;
  it('přijme platný podpis', async () => {
    const sig = await signStripePayload(body, secret, t);
    expect(await verifyStripeSignature(body, `t=${t},v1=${sig}`, secret, 300, t + 10)).toBe(true);
  });
  it('odmítne pozměněné tělo', async () => {
    const sig = await signStripePayload(body, secret, t);
    expect(await verifyStripeSignature(body + ' ', `t=${t},v1=${sig}`, secret, 300, t)).toBe(false);
  });
  it('odmítne špatné tajemství, chybějící hlavičku a starý čas', async () => {
    const sig = await signStripePayload(body, secret, t);
    expect(await verifyStripeSignature(body, `t=${t},v1=${sig}`, 'jine', 300, t)).toBe(false);
    expect(await verifyStripeSignature(body, null, secret)).toBe(false);
    expect(await verifyStripeSignature(body, `t=${t},v1=${sig}`, secret, 300, t + 1000)).toBe(false);
  });
});
