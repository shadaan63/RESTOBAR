import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { unstable_cache } from 'next/cache';

const supabase = createSupabaseClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

export const getCachedRestaurant = unstable_cache(
  async () => {
    const { data, error } = await supabase
      .from('restaurants')
      .select('name, banner_url')
      .limit(1)
      .single();
    if (error) {
      console.error('getCachedRestaurant database error:', error);
      throw error;
    }
    console.log('getCachedRestaurant returned:', data);
    return data;
  },
  ['restaurant-profile-v2'],
  {
    tags: ['settings'],
    revalidate: 3600,
  }
);

export const getCachedCategories = unstable_cache(
  async () => {
    const { data, error } = await supabase
      .from('categories')
      .select('id, name, display_order')
      .eq('is_active', true)
      .order('display_order', { ascending: true });
    if (error) {
      console.error('getCachedCategories database error:', error);
      throw error;
    }
    return data || [];
  },
  ['restaurant-categories-v2'],
  {
    tags: ['categories'],
    revalidate: 3600,
  }
);

export const getCachedMenuItems = unstable_cache(
  async () => {
    const { data, error } = await supabase
      .from('menu_items')
      .select('id, name, description, price, image_url, calories, is_veg, is_featured, is_available, category_id, created_at')
      .order('created_at', { ascending: false });
    if (error) {
      console.error('getCachedMenuItems database error:', error);
      throw error;
    }
    return data || [];
  },
  ['restaurant-menu-items-v2'],
  {
    tags: ['menu-items'],
    revalidate: 3600,
  }
);
