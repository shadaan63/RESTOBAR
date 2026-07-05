import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createClient } from '@/utils/supabase/server';
import { MenuCatalog } from '@/components/customer/menu-catalog';
import SessionStoreInitializer from './session-initializer';
import { Coffee, AlertTriangle, PhoneCall } from 'lucide-react';
import { getCachedRestaurant, getCachedCategories, getCachedMenuItems } from '@/utils/supabase/cache-utils';
import { Button } from '@/components/ui/button';

interface Props {
  params: Promise<{ tableToken: string }>;
}

export default async function TableSessionPage({ params }: Props) {
  const { tableToken } = await params;
  const cookieStore = await cookies();
  const supabase = await createClient();

  // 1. Fetch the table itself
  const { data: table, error: tableError } = await supabase
    .from('restaurant_tables')
    .select('id, status, table_number, qr_access_enabled')
    .eq('qr_token', tableToken)
    .single();

  if (tableError || !table) {
    return <ErrorScreen error="Invalid QR code. Please scan the QR code printed on your table." />;
  }

  // Check if QR access is enabled (default to true if field doesn't exist)
  if (table.qr_access_enabled === false) {
    return <ErrorScreen error="Table access is currently disabled. Please contact restaurant staff for assistance." isAccessDenied />;
  }

  if (table.status === 'MAINTENANCE') {
    return <ErrorScreen error="This table is currently under maintenance. Please contact staff." isMaintenance />;
  }

  // 2. Check if user already has an active customer session cookie
  const customerToken = cookieStore.get('resto_customer_token')?.value;

  // Looked up via a SECURITY DEFINER RPC instead of a direct table query,
  // since a plain SELECT on public.sessions depends on RLS that requires an
  // "x-customer-token" request header this server component never sets --
  // that always returned 0 rows for genuine anonymous customers and caused
  // an infinite redirect back to the name form. See
  // supabase/migrations/20260705b_get_active_session_rpc.sql.
  let activeSessionId: string | null = null;
  if (customerToken) {
    const { data } = await supabase
      .rpc('get_active_session_id', {
        p_table_id: table.id,
        p_customer_token: customerToken,
      })
      .single();
    activeSessionId = (data as string | null) ?? null;
  }

  // 3. If no active session, redirect to the name page
  if (!activeSessionId) {
    redirect(`/session/name?tableToken=${tableToken}`);
  }

  // 4. Parallel fetch of menu items, categories, and restaurant info using cache
  const [
    restaurant,
    categories,
    menuItems,
  ] = await Promise.all([
    getCachedRestaurant().catch(() => null),
    getCachedCategories().catch(() => []),
    getCachedMenuItems().catch(() => []),
  ]);

  if (!restaurant) {
    return <ErrorScreen error="Restaurant configuration error. Please contact staff." />;
  }

  // Map database format to FoodItem format expected by component
  const foodItems = (menuItems || []).map((item) => ({
    id: item.id,
    name: item.name,
    description: item.description || undefined,
    price: Number(item.price),
    imageUrl: item.image_url || undefined,
    calories: item.calories || undefined,
    isVeg: item.is_veg,
    isFeatured: item.is_featured,
    isAvailable: item.is_available,
    category_id: item.category_id || '',
  }));

  return (
    <>
      <SessionStoreInitializer
        tableId={table.id}
        restaurantId=""
        tableNumber={table.table_number.toString()}
        tableToken={tableToken}
        sessionId={activeSessionId}
      />
      <MenuCatalog
        restaurant={restaurant}
        categories={categories || []}
        menuItems={foodItems}
        tableNumber={table.table_number.toString()}
        tableToken={tableToken}
      />
    </>
  );
}

function ErrorScreen({ error, isMaintenance, isAccessDenied }: { error: string; isMaintenance?: boolean; isAccessDenied?: boolean }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-50 dark:bg-black p-6 font-sans">
      <div className="w-full max-w-md bg-white dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800/80 rounded-3xl p-8 shadow-xs flex flex-col items-center text-center gap-6">
        <div className="bg-zinc-950 text-white dark:bg-white dark:text-black p-2.5 rounded-xl shadow-sm">
          <Coffee className="w-6 h-6" />
        </div>
        <div className="space-y-4 w-full">
          <div className="flex justify-center text-red-500 mb-2">
            <AlertTriangle className="w-12 h-12" />
          </div>
          <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-50">
            {isAccessDenied ? 'Access Disabled' : 'Validation Failed'}
          </h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">{error}</p>
          {isMaintenance && (
            <div className="pt-4">
              <Button className="rounded-full w-full gap-2">
                <PhoneCall className="w-4 h-4" />
                Call Staff
              </Button>
            </div>
          )}
          {isAccessDenied && (
            <div className="pt-2">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                This security feature prevents unauthorized access to the menu system.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
