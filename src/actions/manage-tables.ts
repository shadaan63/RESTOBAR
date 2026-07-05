'use server';

import { createClient } from '@/utils/supabase/server';
import { requireRole } from '@/lib/auth-guard';
import { z } from 'zod';
import { randomBytes } from 'crypto';

/** Generate a cryptographically secure 16-byte (32-char hex) token */
function generateQrToken(): string {
  return randomBytes(16).toString('hex');
}

const createTableSchema = z.object({
  tableNumber: z.number().int().positive(),
  capacity: z.number().int().positive(),
});

export async function createTable(payload: unknown) {
  const validation = createTableSchema.safeParse(payload);
  if (!validation.success) {
    return { error: 'Invalid table number or capacity.' };
  }

  const { tableNumber, capacity } = validation.data;

  try {
    // Role-based authorization guard
    const auth = await requireRole('ADMIN', 'MANAGER');
    if (!auth.authorized) return { error: auth.error };

    const supabase = await createClient();

    // Check if table number already exists
    const { data: existingTable } = await supabase
      .from('restaurant_tables')
      .select('id')
      .eq('table_number', tableNumber)
      .maybeSingle();

    if (existingTable) {
      return { error: `Table ${tableNumber} already exists.` };
    }

    // Generate a unique 32-char hex token for this table's QR / URL
    const qrToken = generateQrToken();

    // Fetch the restaurant ID (since the database schema still requires it)
    const { data: restaurant } = await supabase
      .from('restaurants')
      .select('id')
      .limit(1)
      .single();

    if (!restaurant) {
      return { error: 'Restaurant profile not found.' };
    }

    const { data: newTable, error } = await supabase
      .from('restaurant_tables')
      .insert({
        restaurant_id: restaurant.id,
        table_number: tableNumber,
        capacity,
        status: 'FREE',
        qr_token: qrToken,
      })
      .select('id, qr_token')
      .single();

    if (error) {
      // Check if it's an RLS error
      if (error.message.includes('row-level security') || error.message.includes('policy')) {
        return { error: 'Permission denied. Please ensure you are logged in as an administrator or manager.' };
      }
      return { error: `Failed to create table: ${error.message}` };
    }

    return { success: true, tableId: newTable.id, qrToken: newTable.qr_token };
  } catch (err) {
    console.error('Error creating table:', err);
    return { error: 'An unexpected error occurred.' };
  }
}

export async function deleteTable(tableId: string) {
  try {
    // Role-based authorization guard
    const auth = await requireRole('ADMIN', 'MANAGER');
    if (!auth.authorized) return { error: auth.error };

    const supabase = await createClient();

    // Check if table is occupied first to avoid deleting active sessions
    const { data: table } = await supabase
      .from('restaurant_tables')
      .select('status')
      .eq('id', tableId)
      .single();

    if (table && table.status === 'OCCUPIED') {
      return { error: 'Cannot delete an occupied table. Please process payment or free the table first.' };
    }

    const { error } = await supabase
      .from('restaurant_tables')
      .delete()
      .eq('id', tableId);

    if (error) {
      return { error: `Failed to delete table: ${error.message}` };
    }

    return { success: true };
  } catch {
    return { error: 'An unexpected error occurred.' };
  }
}

export async function updateTableStatus(tableId: string, status: string) {
  try {
    // Role-based authorization guard
    const auth = await requireRole('ADMIN', 'MANAGER');
    if (!auth.authorized) return { error: auth.error };

    const supabase = await createClient();

    const updatePayload: Record<string, unknown> = { status };

    if (status === 'OCCUPIED') {
      updatePayload.occupied_since = new Date().toISOString();

      // 1. Create a new active session if none exists
      const { data: activeSession } = await supabase
        .from('sessions')
        .select('id')
        .eq('table_id', tableId)
        .in('status', ['ACTIVE', 'PAYMENT_PENDING'])
        .maybeSingle();

      if (!activeSession) {
        const { data: tableData } = await supabase
          .from('restaurant_tables')
          .select('table_number, restaurant_id')
          .eq('id', tableId)
          .single();

        if (tableData) {
          // Generate cryptographically secure customer token (32 hex characters)
          const customerToken = 'walkin_' + randomBytes(16).toString('hex');
          await supabase
            .from('sessions')
            .insert({
              restaurant_id: tableData.restaurant_id,
              table_id: tableId,
              customer_name: 'Walk-in Guest',
              customer_token: customerToken,
              status: 'ACTIVE',
              total_amount: 0,
              table_number: tableData.table_number,
            });
        }
      }
    } else {
      // Clear the timer when leaving OCCUPIED
      updatePayload.occupied_since = null;

      // 2. Close the active session if leaving OCCUPIED
      const { data: activeSession } = await supabase
        .from('sessions')
        .select('id, total_amount')
        .eq('table_id', tableId)
        .in('status', ['ACTIVE', 'PAYMENT_PENDING'])
        .maybeSingle();

      if (activeSession) {
        if (Number(activeSession.total_amount) === 0) {
          // If bill is 0, delete the active session entirely so we do not save any occupied visits or duration history
          await supabase
            .from('sessions')
            .delete()
            .eq('id', activeSession.id);
        } else {
          // Complete the session
          await supabase
            .from('sessions')
            .update({
              status: 'COMPLETED',
              completed_at: new Date().toISOString(),
            })
            .eq('id', activeSession.id);

          // Record a cash payment for billing history if not already recorded
          const { data: existingPayment } = await supabase
            .from('payments')
            .select('id')
            .eq('session_id', activeSession.id)
            .maybeSingle();

          if (!existingPayment) {
            const totalVal = activeSession.total_amount || 0;
            await supabase
              .from('payments')
              .insert({
                session_id: activeSession.id,
                subtotal: totalVal,
                tax: 0,
                discount: 0,
                total: totalVal,
                payment_method: 'CASH',
                status: 'SUCCESS',
                paid_at: new Date().toISOString(),
              });
          }
        }
      }
    }

    const { error } = await supabase
      .from('restaurant_tables')
      .update(updatePayload)
      .eq('id', tableId);

    if (error) {
      return { error: `Failed to update table status: ${error.message}` };
    }

    return { success: true };
  } catch {
    return { error: 'An unexpected error occurred.' };
  }
}

export async function deleteActiveSession(tableId: string) {
  // Role-based authorization guard - ADMIN only for destructive session deletion
  const auth = await requireRole('ADMIN');
  if (!auth.authorized) return { error: auth.error };

  try {
    const supabase = await createClient();

    // 1. Find active session for this table
    const { data: session, error: sessErr } = await supabase
      .from('sessions')
      .select('id')
      .eq('table_id', tableId)
      .in('status', ['ACTIVE', 'PAYMENT_PENDING'])
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (sessErr || !session) {
      // Just update status to FREE anyway to resolve locks
      await supabase
        .from('restaurant_tables')
        .update({ status: 'FREE', occupied_since: null })
        .eq('id', tableId);
      return { success: true };
    }

    // 2. Cascade delete orders and payments and active session
    // Delete payments first
    await supabase.from('payments').delete().eq('session_id', session.id);
    
    // Fetch orders to delete order items
    const { data: orders } = await supabase
      .from('orders')
      .select('id')
      .eq('session_id', session.id);

    if (orders && orders.length > 0) {
      const orderIds = orders.map(o => o.id);
      await supabase.from('order_items').delete().in('order_id', orderIds);
      await supabase.from('orders').delete().in('id', orderIds);
    }

    // Delete session
    await supabase.from('sessions').delete().eq('id', session.id);

    // 3. Free table
    const { error: tblErr } = await supabase
      .from('restaurant_tables')
      .update({ status: 'FREE', occupied_since: null })
      .eq('id', tableId);

    if (tblErr) {
      return { error: `Failed to update table status: ${tblErr.message}` };
    }

    return { success: true };
  } catch {
    return { error: 'An unexpected database error occurred.' };
  }
}

export async function toggleQrAccess(tableId: string, enabled: boolean) {
  try {
    // Role-based authorization guard
    const auth = await requireRole('ADMIN', 'MANAGER');
    if (!auth.authorized) return { error: auth.error };

    const supabase = await createClient();

    const { error } = await supabase
      .from('restaurant_tables')
      .update({ qr_access_enabled: enabled })
      .eq('id', tableId);

    if (error) {
      return { error: `Failed to update QR access: ${error.message}` };
    }

    return { success: true };
  } catch {
    return { error: 'An unexpected error occurred.' };
  }
}
