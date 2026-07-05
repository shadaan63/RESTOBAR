'use server';

import { createClient } from '@/utils/supabase/server';
import { requireRole } from '@/lib/auth-guard';
import { z } from 'zod';
import { revalidateTag } from 'next/cache';

const createCategorySchema = z.object({
  name: z.string().min(1, 'Category name is required.'),
  description: z.string().optional(),
  displayOrder: z.number().int().nonnegative().optional(),
});

export async function createCategory(payload: unknown) {
  const validation = createCategorySchema.safeParse(payload);
  if (!validation.success) {
    return { error: validation.error.issues.map((i) => i.message).join(' ') };
  }

  const { name, description, displayOrder } = validation.data;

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

    // Get the highest display_order if not provided
    let order = displayOrder;
    if (order === undefined) {
      const { data: maxOrderResult } = await supabase
        .from('categories')
        .select('display_order')
        .eq('restaurant_id', restaurant.id)
        .order('display_order', { ascending: false })
        .limit(1)
        .single();
      
      order = maxOrderResult ? maxOrderResult.display_order + 1 : 0;
    }

    const { error } = await supabase
      .from('categories')
      .insert({
        restaurant_id: restaurant.id,
        name,
        description: description || '',
        display_order: order,
        is_active: true,
      });

    if (error) {
      return { error: `Failed to create category: ${error.message}` };
    }

    revalidateTag('categories', 'max');
    return { success: true };
  } catch {
    return { error: 'An unexpected error occurred.' };
  }
}

export async function deleteCategory(categoryId: string) {
  try {
    // Role-based authorization guard
    const auth = await requireRole('ADMIN', 'MANAGER');
    if (!auth.authorized) return { error: auth.error };

    const supabase = await createClient();

    // Get all menu items in this category
    const { data: menuItems } = await supabase
      .from('menu_items')
      .select('id')
      .eq('category_id', categoryId);

    // Delete all menu items in this category first
    if (menuItems && menuItems.length > 0) {
      const { error: itemsError } = await supabase
        .from('menu_items')
        .delete()
        .eq('category_id', categoryId);

      if (itemsError) {
        return { error: `Failed to delete menu items: ${itemsError.message}` };
      }
    }

    // Now delete the category
    const { error } = await supabase
      .from('categories')
      .delete()
      .eq('id', categoryId);

    if (error) {
      return { error: `Failed to delete category: ${error.message}` };
    }

    revalidateTag('categories', 'max');
    return { success: true };
  } catch {
    return { error: 'An unexpected error occurred.' };
  }
}
