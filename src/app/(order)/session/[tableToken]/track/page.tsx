import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { redirect } from 'next/navigation';
import TrackPageClient from './track-client';

interface Props {
  params: Promise<{ tableToken: string }>;
}

export default async function TableTrackPage({ params }: Props) {
  const { tableToken } = await params;
  const cookieStore = await cookies();

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return cookieStore.getAll(); },
        setAll() {},
      },
    }
  );

  // 1. Resolve the table from the token
  const { data: table } = await supabase
    .from('restaurant_tables')
    .select('id, table_number, status')
    .eq('qr_token', tableToken)
    .single();

  if (!table) {
    redirect(`/session/${tableToken}`);
  }

  // 2. Check customer cookie
  const customerToken = cookieStore.get('resto_customer_token')?.value;
  if (!customerToken) {
    redirect(`/session/${tableToken}`);
  }

  // 3. Verify the session belongs to this table and is active
  const supabaseWithToken = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return cookieStore.getAll(); },
        setAll() {},
      },
      global: {
        headers: { 'x-customer-token': customerToken },
      },
    }
  );

  const { data: session } = await supabaseWithToken
    .from('sessions')
    .select('id, status')
    .eq('table_id', table.id)
    .eq('customer_token', customerToken)
    .in('status', ['ACTIVE', 'PAYMENT_PENDING'])
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!session) {
    // Token exists but no active session for this table — restart flow
    redirect(`/session/${tableToken}`);
  }

  return (
    <TrackPageClient
      tableToken={tableToken}
      tableNumber={table.table_number}
      sessionId={session.id}
      sessionStatus={session.status as string}
      customerToken={customerToken}
    />
  );
}
