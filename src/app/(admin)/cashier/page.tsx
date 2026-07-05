import { createClient } from '@/utils/supabase/server';
import { CashierDashboard, type ActiveSession } from '@/components/cashier/cashier-dashboard';
import { redirect } from 'next/navigation';
import { Lock } from 'lucide-react';

export const revalidate = 0;

interface Props {
  searchParams: Promise<{ tableId?: string }>;
}

export default async function CashierPage({ searchParams }: Props) {
  const { tableId } = await searchParams;
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    redirect('/portal');
  }

  // Fetch logged in staff role to verify CASHIER permissions
  const { data: staff } = await supabase
    .from('staff')
    .select('role')
    .eq('auth_user_id', user.id)
    .single();

  if (!staff || !['CASHIER', 'ADMIN', 'MANAGER', 'WAITER'].includes(staff.role)) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen p-8 text-center font-sans space-y-4 bg-zinc-50 dark:bg-black">
        <div className="bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-400 p-4 rounded-full border border-red-100 dark:border-red-900/30">
          <Lock className="w-8 h-8" />
        </div>
        <div className="space-y-1">
          <h2 className="text-xl font-black text-zinc-900 dark:text-zinc-50">Access Denied</h2>
          <p className="text-zinc-500 dark:text-zinc-400 text-sm max-w-sm">
            You do not have administrative or CASHIER permissions to view the cashier dashboard.
          </p>
        </div>
      </div>
    );
  }

  const { data: restaurant } = await supabase
    .from('restaurants')
    .select('name')
    .limit(1)
    .single();

  const restaurantName = restaurant?.name || 'Spice & Stone';

  const { data: dbSessions } = await supabase
    .from('sessions')
    .select(`
      id,
      table_id,
      customer_name,
      customer_token,
      status,
      total_amount,
      created_at,
      restaurant_tables (
        table_number
      ),
      orders (
        id,
        order_number,
        total,
        status,
        order_items (
          item_name,
          quantity,
          unit_price
        )
      )
    `)
    .in('status', ['ACTIVE', 'PAYMENT_PENDING'])
    .gt('total_amount', 0) // Only show tables with orders placed (amount > 0)
    .order('created_at', { ascending: false });

  const mappedSessions: ActiveSession[] = ((dbSessions as unknown as {
    id: string;
    table_id: string;
    customer_name: string;
    customer_token: string;
    status: ActiveSession['status'];
    total_amount: number;
    created_at: string;
    restaurant_tables: { table_number: number } | null;
    orders: {
      id: string;
      order_number: string;
      total: number;
      status: string;
      order_items: {
        item_name: string;
        quantity: number;
        unit_price: number;
      }[];
    }[];
  }[]) || []).map((s) => ({
    id: s.id,
    table_id: s.table_id,
    table_number: s.restaurant_tables?.table_number || 0,
    customer_name: s.customer_name,
    customer_token: s.customer_token,
    status: s.status,
    total_amount: Number(s.total_amount),
    created_at: s.created_at,
    orders: (s.orders || []).map((o) => ({
      id: o.id,
      order_number: o.order_number,
      total: Number(o.total),
      status: o.status,
      order_items: (o.order_items || []).map((i) => ({
        item_name: i.item_name,
        quantity: i.quantity,
        unit_price: Number(i.unit_price),
      })),
    })),
  }));

  return <CashierDashboard initialSessions={mappedSessions} restaurantName={restaurantName} selectedTableId={tableId} />;
}
