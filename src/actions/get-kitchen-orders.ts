'use server';

import { createClient } from '@/utils/supabase/server';

export interface KitchenOrderDetail {
  id: string;
  order_number: string;
  table_number: number;
  status: string;
  placed_at: string;
  special_notes?: string;
  items: { id: string; item_name: string; quantity: number }[];
}

/**
 * Fetch a single order's full details for the kitchen board.
 * Uses the authenticated server client so RLS is satisfied.
 */
export async function getKitchenOrderById(orderId: string): Promise<KitchenOrderDetail | null> {
  const supabase = await createClient();

  const { data } = await supabase
    .from('orders')
    .select(`
      id,
      order_number,
      status,
      placed_at,
      special_notes,
      sessions (
        restaurant_tables (
          table_number
        )
      ),
      order_items (
        id,
        item_name,
        quantity
      )
    `)
    .eq('id', orderId)
    .single();

  if (!data) return null;

  const typed = data as unknown as {
    id: string;
    order_number: string;
    status: string;
    placed_at: string;
    special_notes: string | null;
    sessions: { restaurant_tables: { table_number: number } | null } | null;
    order_items: { id: string; item_name: string; quantity: number }[];
  };

  return {
    id: typed.id,
    order_number: typed.order_number,
    table_number: typed.sessions?.restaurant_tables?.table_number || 0,
    status: typed.status,
    placed_at: typed.placed_at,
    special_notes: typed.special_notes || undefined,
    items: (typed.order_items || []).map((i) => ({
      id: i.id,
      item_name: i.item_name,
      quantity: i.quantity,
    })),
  };
}

/**
 * Fetch ALL orders for the kitchen board (all statuses).
 * Uses the authenticated server client so RLS is satisfied.
 */
export async function getAllKitchenOrders(): Promise<KitchenOrderDetail[]> {
  const supabase = await createClient();

  const { data: dbOrders } = await supabase
    .from('orders')
    .select(`
      id,
      order_number,
      status,
      placed_at,
      special_notes,
      sessions (
        restaurant_tables (
          table_number
        )
      ),
      order_items (
        id,
        item_name,
        quantity
      )
    `)
    .order('placed_at', { ascending: false });

  if (!dbOrders) return [];

  return (dbOrders as unknown as {
    id: string;
    order_number: string;
    status: string;
    placed_at: string;
    special_notes: string | null;
    sessions: { restaurant_tables: { table_number: number } | null } | null;
    order_items: { id: string; item_name: string; quantity: number }[];
  }[]).map((o) => ({
    id: o.id,
    order_number: o.order_number,
    table_number: o.sessions?.restaurant_tables?.table_number || 0,
    status: o.status,
    placed_at: o.placed_at,
    special_notes: o.special_notes || undefined,
    items: (o.order_items || []).map((i) => ({
      id: i.id,
      item_name: i.item_name,
      quantity: i.quantity,
    })),
  }));
}
