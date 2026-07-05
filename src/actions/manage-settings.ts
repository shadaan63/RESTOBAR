'use server';

import { createClient } from '@/utils/supabase/server';
import { z } from 'zod';
import { revalidateTag } from 'next/cache';

const updateRestaurantSchema = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/, 'Invalid UUID'),
  name: z.string().min(1, 'Restaurant name is required.'),
  address: z.string().min(1, 'Address is required.'),
  phone: z.string().min(10, 'Valid contact phone number is required.'),
  email: z.string().email('Valid contact email is required.'),
  daily_reset_time: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Reset time must be in HH:MM format.').optional().default('00:00'),
});

export async function updateRestaurantProfile(payload: unknown) {
  console.log('updateRestaurantProfile - Received payload:', payload);
  
  const validation = updateRestaurantSchema.safeParse(payload);
  if (!validation.success) {
    console.log('updateRestaurantProfile - Validation failed:', validation.error.issues);
    return { error: validation.error.issues.map((i) => i.message).join(' ') };
  }

  const { id, name, address, phone, email, daily_reset_time } = validation.data;
  console.log('updateRestaurantProfile - Validated data:', { id, name, address, phone, email, daily_reset_time });

  try {
    const supabase = await createClient();

    // First, check what restaurants exist
    const { data: existingRestaurants } = await supabase
      .from('restaurants')
      .select('id, name');
    console.log('updateRestaurantProfile - Existing restaurants:', existingRestaurants);

    // Check current user
    const { data: { user } } = await supabase.auth.getUser();
    console.log('updateRestaurantProfile - Current user:', user?.id);

    const updateData = {
      name,
      address,
      phone,
      email,
      daily_reset_time: `${daily_reset_time}:00`,
      updated_at: new Date().toISOString(),
    };
    console.log('updateRestaurantProfile - Updating with:', updateData);
    console.log('updateRestaurantProfile - Updating restaurant ID:', id);

    // Try update with returning all columns to debug
    const { error, data, count } = await supabase
      .from('restaurants')
      .update(updateData)
      .eq('id', id)
      .select('*');

    console.log('updateRestaurantProfile - Update result:', { error, data, count });

    if (error) {
      console.error('updateRestaurantProfile - Database error:', error);
      return { error: `Failed to update settings: ${error.message} (Code: ${error.code})` };
    }

    if (!data || data.length === 0) {
      console.error('updateRestaurantProfile - No rows updated. This may be due to RLS policy restrictions.');
      return { error: `Update failed. This may be a permissions issue. Please check your Supabase RLS policies for the restaurants table.` };
    }

    console.log('updateRestaurantProfile - Successfully updated:', data);
    revalidateTag('settings', 'max');
    return { success: true };
  } catch (err) {
    console.error('updateRestaurantProfile - Unexpected error:', err);
    return { error: 'An unexpected database error occurred.' };
  }
}

