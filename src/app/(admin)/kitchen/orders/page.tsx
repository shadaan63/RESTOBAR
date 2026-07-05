import { createClient } from '@/utils/supabase/server';
import KitchenOrdersClient from './orders-client';
import { redirect } from 'next/navigation';
import { Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';

export const revalidate = 0;

export default async function KitchenOrdersPage() {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    redirect('/portal');
  }

  // Fetch logged in staff role to verify KITCHEN permissions
  const { data: staff } = await supabase
    .from('staff')
    .select('role')
    .eq('auth_user_id', user.id)
    .single();

  if (!staff || !['KITCHEN', 'ADMIN', 'MANAGER'].includes(staff.role)) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen p-8 text-center font-sans space-y-4 bg-zinc-50 dark:bg-black">
        <div className="bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-400 p-4 rounded-full border border-red-100 dark:border-red-900/30">
          <Lock className="w-8 h-8" />
        </div>
        <div className="space-y-1">
          <h2 className="text-xl font-black text-zinc-900 dark:text-zinc-50">Access Denied</h2>
          <p className="text-zinc-500 dark:text-zinc-400 text-sm max-w-sm">
            You do not have KITCHEN or administrative permissions to access the kitchen orders board.
          </p>
        </div>
      </div>
    );
  }

  // Fetch restaurant reset time
  const { data: restaurant } = await supabase
    .from('restaurants')
    .select('daily_reset_time')
    .limit(1)
    .single();

  const resetTime = restaurant?.daily_reset_time
    ? String(restaurant.daily_reset_time).slice(0, 5)
    : '00:00';

  // Compute the start-of-day boundary based on reset time
  const [hh, mm] = resetTime.split(':').map(Number);
  const now = new Date();
  const boundary = new Date();
  boundary.setHours(hh, mm, 0, 0);
  if (now < boundary) {
    boundary.setDate(boundary.getDate() - 1);
  }

  // Initial fetch of orders with their items, table number and guest name starting from the daily reset boundary
  const { data: dbOrders } = await supabase
    .from('orders')
    .select(`
      id,
      order_number,
      status,
      placed_at,
      special_notes,
      sessions (
        customer_name,
        table_id,
        restaurant_tables (
          table_number
        )
      ),
      order_items (
        id,
        item_name,
        quantity,
        notes
      )
    `)
    .gte('placed_at', boundary.toISOString())
    .order('placed_at', { ascending: false });

  const mappedOrders = ((dbOrders as any[]) || []).map(o => ({
    id: o.id,
    order_number: o.order_number,
    status: o.status,
    placed_at: o.placed_at,
    special_notes: o.special_notes || null,
    guest_name: o.sessions?.customer_name || 'Walk-in Guest',
    table_number: o.sessions?.restaurant_tables?.table_number || 0,
    items: (o.order_items || []).map((i: any) => ({
      id: i.id,
      item_name: i.item_name,
      quantity: i.quantity,
      notes: i.notes || null,
    })),
  }));

  return (
    <div className="p-8 space-y-8 font-sans bg-transparent min-h-screen">
      <div className="flex justify-between items-center flex-wrap gap-4">
        <div>
          <h1 className="text-3xl font-black text-zinc-900 dark:text-zinc-50 tracking-tight">
            Kitchen Live Orders
          </h1>
          <p className="text-zinc-500 dark:text-zinc-400 text-sm mt-1.5 leading-none">
            Manage kitchen queues, view guest instructions, and track order completion times.
          </p>
        </div>
      </div>

      <KitchenOrdersClient initialOrders={mappedOrders} resetTime={resetTime} />
    </div>
  );
}
