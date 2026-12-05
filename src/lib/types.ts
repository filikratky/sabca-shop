export interface Product {
  id: string; slug: string; name: string; short_description: string; description_md: string;
  contents_info: string; delivery_info: string; license_info: string;
  price: number; sale_price: number | null; sale_ends_at: string | null;
  category: string | null; tags: string[]; cover_path: string | null; gallery: string[];
  status: 'draft' | 'published' | 'archived'; is_featured: boolean; is_new: boolean; sort_order: number;
  seo_title: string | null; seo_description: string | null; created_at: string; updated_at: string;
}
export interface ProductFile { id: string; product_id: string; storage_path: string; file_name: string; size_bytes: number; content_type: string | null; }
export interface Order {
  id: string; number: number; email: string; status: 'pending' | 'paid' | 'failed' | 'canceled' | 'refunded';
  total_amount: number; currency: string; provider: string; provider_session_id: string | null;
  provider_payment_id: string | null; created_at: string; paid_at: string | null;
}
export interface Entitlement { id: string; email: string; product_id: string; source: string; granted_at: string; revoked_at: string | null; }
export type Content = Record<string, Record<string, string>>;
