'use server';

import { createClient } from '@/utils/supabase/server';
import { z } from 'zod';

const reservationSchema = z.object({
  customerName: z.string().min(2, 'Customer name is required.'),
  contactPhone: z.string().min(10, 'Contact phone is invalid.'),
  partySize: z.number().int().positive(),
  reservationTime: z.string(),
});

export async function createReservation(payload: unknown) {
  const validation = reservationSchema.safeParse(payload);
  if (!validation.success) {
    return { error: validation.error.issues.map((i) => i.message).join(' ') };
  }

  const { customerName, contactPhone, partySize, reservationTime } = validation.data;

  try {
    const supabase = await createClient();

    const { data: restaurant } = await supabase
      .from('restaurants')
      .select('id, enable_reservation_limit, max_reservation_capacity')
      .limit(1)
      .single();

    if (!restaurant) {
      return { error: 'No restaurant configured.' };
    }

    // Capacity checking (date-wise)
    if (restaurant.enable_reservation_limit) {
      const maxCap = restaurant.max_reservation_capacity ?? 10;
      
      // Calculate start and end of the local day in target timezone
      const timeZone = (restaurant as any).timezone || 'Asia/Kolkata';
      const targetDateObj = new Date(reservationTime);
      
      // Helper to format/get the date part (YYYY-MM-DD) in the target timezone
      const formatter = new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      });
      const dateStr = formatter.format(targetDateObj);

      // Helper to extract numeric GMT offset (+HH:MM / -HH:MM)
      const tzString = targetDateObj.toLocaleString('en-US', { timeZone, timeZoneName: 'longOffset' });
      const match = tzString.match(/GMT([+-]\d+):?(\d+)?/);
      let offsetStr = '+00:00';
      if (match) {
        const sign = match[1][0];
        const hours = match[1].slice(1).padStart(2, '0');
        const minutes = (match[2] || '00').padStart(2, '0');
        offsetStr = `${sign}${hours}:${minutes}`;
      }

      const startOfDay = new Date(`${dateStr}T00:00:00${offsetStr}`);
      const endOfDay = new Date(`${dateStr}T23:59:59.999${offsetStr}`);

      // Count active bookings on this date (PENDING, CONFIRMED, SEATED)
      const { count, error: countError } = await supabase
        .from('reservations')
        .select('*', { count: 'exact', head: true })
        .eq('restaurant_id', restaurant.id)
        .in('status', ['PENDING', 'CONFIRMED', 'SEATED'])
        .gte('reservation_time', startOfDay.toISOString())
        .lte('reservation_time', endOfDay.toISOString());

      if (countError) {
        return { error: `Failed to verify capacity: ${countError.message}` };
      }

      if ((count ?? 0) >= maxCap) {
        const formattedDate = targetDateObj.toLocaleDateString('en-IN', {
          day: 'numeric',
          month: 'long',
          year: 'numeric'
        });
        return { error: `Reservation capacity reached for ${formattedDate}. Cannot accept more than ${maxCap} bookings on this date.` };
      }
    }

    const { error } = await supabase
      .from('reservations')
      .insert({
        restaurant_id: restaurant.id,
        customer_name: customerName,
        phone: contactPhone,
        guests: partySize,
        reservation_time: reservationTime,
        status: 'CONFIRMED',
      });

    if (error) {
      return { error: `Failed to save booking: ${error.message}` };
    }

    return { success: true };
  } catch {
    return { error: 'An unexpected database error occurred.' };
  }
}

export async function deleteReservation(reservationId: string) {
  try {
    const supabase = await createClient();
    const { error } = await supabase
      .from('reservations')
      .delete()
      .eq('id', reservationId);

    if (error) {
      return { error: `Failed to delete reservation: ${error.message}` };
    }
    return { success: true };
  } catch {
    return { error: 'An unexpected database error occurred.' };
  }
}

export async function updateReservationSettings(payload: { 
  enableLimit: boolean; 
  maxCapacity: number;
  openingTime?: string;
  closingTime?: string;
}) {
  try {
    const supabase = await createClient();

    const { data: restaurant } = await supabase
      .from('restaurants')
      .select('id')
      .limit(1)
      .single();

    if (!restaurant) {
      return { error: 'No restaurant configured.' };
    }

    const updateData: any = {
      enable_reservation_limit: payload.enableLimit,
      max_reservation_capacity: payload.maxCapacity,
      updated_at: new Date().toISOString(),
    };

    // Add business hours if provided
    if (payload.openingTime) {
      updateData.opening_time = payload.openingTime;
    }
    if (payload.closingTime) {
      updateData.closing_time = payload.closingTime;
    }

    const { error } = await supabase
      .from('restaurants')
      .update(updateData)
      .eq('id', restaurant.id);

    if (error) {
      return { error: `Failed to update settings: ${error.message}` };
    }
    return { success: true };
  } catch {
    return { error: 'An unexpected database error occurred.' };
  }
}
