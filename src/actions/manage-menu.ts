'use server';

import { createClient } from '@/utils/supabase/server';
import { requireRole } from '@/lib/auth-guard';
import { z } from 'zod';
import { revalidateTag } from 'next/cache';

const createMenuItemSchema = z.object({
  name: z.string().min(1, 'Name is required.'),
  description: z.string().optional(),
  price: z.number().positive('Price must be greater than 0.'),
  imageUrl: z.string().optional().or(z.literal('')),
  calories: z.number().int().nonnegative().optional(),
  categoryId: z.string().regex(/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/, 'Invalid UUID'),
  isVeg: z.boolean(),
  isFeatured: z.boolean().optional().default(false),
});

export async function createMenuItem(payload: unknown) {
  const validation = createMenuItemSchema.safeParse(payload);
  if (!validation.success) {
    return { error: validation.error.issues.map((i) => i.message).join(' ') };
  }

  const { name, description, price, imageUrl, calories, categoryId, isVeg, isFeatured } = validation.data;

  try {
    // Role-based authorization guard
    const auth = await requireRole('ADMIN', 'MANAGER');
    if (!auth.authorized) return { error: auth.error };

    const supabase = await createClient();

    const { data: restaurant } = await supabase
      .from('restaurants')
      .select('id')
      .limit(1)
      .single();

    if (!restaurant) {
      return { error: 'Restaurant profile not found.' };
    }

    const { error } = await supabase
      .from('menu_items')
      .insert({
        restaurant_id: restaurant.id,
        category_id: categoryId,
        name,
        description: description || '',
        price,
        image_url: imageUrl || '',
        calories: calories || null,
        is_veg: isVeg,
        is_available: true,
        is_featured: isFeatured,
      });

    if (error) {
      return { error: `Failed to create menu item: ${error.message}` };
    }

    revalidateTag('menu-items', 'max');
    return { success: true };
  } catch {
    return { error: 'An unexpected error occurred.' };
  }
}

export async function updateMenuItemAvailability(itemId: string, isAvailable: boolean) {
  try {
    // Role-based authorization guard
    const auth = await requireRole('ADMIN', 'MANAGER');
    if (!auth.authorized) return { error: auth.error };

    const supabase = await createClient();

    const { error } = await supabase
      .from('menu_items')
      .update({ is_available: isAvailable })
      .eq('id', itemId);

    if (error) {
      return { error: `Failed to update availability: ${error.message}` };
    }

    revalidateTag('menu-items', 'max');
    return { success: true };
  } catch {
    return { error: 'An unexpected error occurred.' };
  }
}

export async function updateMenuItem(itemId: string, payload: unknown) {
  const validation = createMenuItemSchema.safeParse(payload);
  if (!validation.success) {
    return { error: validation.error.issues.map((i) => i.message).join(' ') };
  }

  const { name, description, price, imageUrl, calories, categoryId, isVeg, isFeatured } = validation.data;

  try {
    // Role-based authorization guard
    const auth = await requireRole('ADMIN', 'MANAGER');
    if (!auth.authorized) return { error: auth.error };

    const supabase = await createClient();

    const { error } = await supabase
      .from('menu_items')
      .update({
        category_id: categoryId,
        name,
        description: description || '',
        price,
        image_url: imageUrl || '',
        calories: calories || null,
        is_veg: isVeg,
        is_featured: isFeatured,
      })
      .eq('id', itemId);

    if (error) {
      return { error: `Failed to update menu item: ${error.message}` };
    }

    revalidateTag('menu-items', 'max');
    return { success: true };
  } catch {
    return { error: 'An unexpected error occurred.' };
  }
}

export async function deleteMenuItem(itemId: string) {
  try {
    // Role-based authorization guard
    const auth = await requireRole('ADMIN', 'MANAGER');
    if (!auth.authorized) return { error: auth.error };

    const supabase = await createClient();

    const { error } = await supabase
      .from('menu_items')
      .delete()
      .eq('id', itemId);

    if (error) {
      return { error: `Failed to delete menu item: ${error.message}` };
    }

    revalidateTag('menu-items', 'max');
    return { success: true };
  } catch {
    return { error: 'An unexpected error occurred.' };
  }
}
