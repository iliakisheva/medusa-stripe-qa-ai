/** Minimal shapes of the Medusa v2 Store/Admin API responses the suite relies on. */

export interface LineItem {
  id: string;
  variant_id: string;
  quantity: number;
  unit_price: number;
}

export interface Cart {
  id: string;
  email?: string;
  region_id: string;
  currency_code: string;
  total: number;
  /** Items + shipping, before tax and discounts (Medusa v2). */
  subtotal: number;
  /** Items only, before tax and discounts. */
  item_subtotal: number;
  /** Shipping only, before tax and discounts. */
  shipping_subtotal: number;
  shipping_total: number;
  tax_total: number;
  items: LineItem[];
  shipping_methods?: { id: string; shipping_option_id: string; amount: number }[];
  /** Set once the cart has been turned into an order. */
  completed_at?: string | null;
  /** Included by default in Store API cart responses, with its payment sessions (Medusa 2.18 store cart query-config). */
  payment_collection?: PaymentCollection | null;
}

export interface PaymentSession {
  id: string;
  provider_id: string;
  amount: number;
  currency_code: string;
  status: string;
  /** For Stripe this holds the PaymentIntent (id, client_secret, amount in minor units, ...) */
  data: { id?: string; client_secret?: string; amount?: number; currency?: string; status?: string };
}

export interface PaymentCollection {
  id: string;
  amount: number;
  currency_code: string;
  status: string;
  payment_sessions: PaymentSession[];
}

export interface Order {
  id: string;
  display_id: number;
  email: string;
  total: number;
  currency_code: string;
  payment_status?: string;
  payment_collections?: (PaymentCollection & { payments?: Payment[] })[];
}

export interface Payment {
  id: string;
  amount: number;
  provider_id: string;
  captured_at?: string | null;
  captures?: { id: string; amount: number }[];
  refunds?: { id: string; amount: number }[];
}

export type CompleteCartResult =
  | { type: 'order'; order: Order }
  | { type: 'cart'; cart: Cart; error: { message: string; name?: string; type?: string } };

export interface ProductVariant {
  id: string;
  title: string;
  calculated_price?: { calculated_amount: number; currency_code: string };
}

export interface Product {
  id: string;
  title: string;
  handle: string;
  variants: ProductVariant[];
}

export interface ShippingOption {
  id: string;
  name: string;
  amount: number;
}
