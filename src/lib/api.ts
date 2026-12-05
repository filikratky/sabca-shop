import { FunctionsHttpError } from '@supabase/supabase-js';
import { configured, supabase } from './supabase';
import type { Content, Product } from './types';

function assertConfigured() {
  if (!configured) throw new Error('Web není připojený k databázi (chybí VITE_SUPABASE_URL a VITE_SUPABASE_ANON_KEY).');
}

export async function fetchProducts(): Promise<Product[]> {
  assertConfigured();
  const { data, error } = await supabase.from('products').select('*').eq('status', 'published')
    .order('sort_order').order('created_at');
  if (error) throw new Error('Produkty se nepodařilo načíst.');
  return data as Product[];
}

/** Administrátor vidí díky RLS i nepublikované produkty (náhled). */
export async function fetchProductBySlug(slug: string): Promise<Product | null> {
  assertConfigured();
  const { data, error } = await supabase.from('products').select('*').eq('slug', slug).maybeSingle();
  if (error) throw new Error('Produkt se nepodařilo načíst.');
  return data as Product | null;
}

export async function fetchContent(): Promise<Content> {
  assertConfigured();
  const { data, error } = await supabase.from('site_content').select('key,value');
  if (error) throw new Error('Obsah webu se nepodařilo načíst.');
  return Object.fromEntries((data ?? []).map((r) => [r.key, r.value as Record<string, string>]));
}

/** Přečte srozumitelnou chybovou hlášku z odpovědi serverové funkce. */
export async function functionError(e: unknown): Promise<string> {
  if (e instanceof FunctionsHttpError) {
    try { const b = await e.context.json(); if (b?.message) return String(b.message); } catch { /* ignore */ }
  }
  return 'Něco se nepovedlo. Zkus to prosím znovu.';
}
