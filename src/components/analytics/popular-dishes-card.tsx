import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Utensils, Flame } from 'lucide-react';
import { createClient } from '@/utils/supabase/server';
import Image from 'next/image';

export async function PopularDishesCard() {
  const supabase = await createClient();

  // Query top 10 dishes by order count
  const { data: popularDishes } = await supabase
    .from('order_items')
    .select(`
      menu_item_id,
      menu_items (
        id,
        name,
        image_url,
        is_veg
      ),
      quantity,
      total_price
    `)
    .not('menu_items', 'is', null);

  // Aggregate by menu item
  const dishesMap: Record<string, {
    id: string;
    name: string;
    image_url: string | null;
    is_veg: boolean;
    totalOrders: number;
    totalRevenue: number;
  }> = {};

  (popularDishes || []).forEach((item: any) => {
    if (!item.menu_items) return;
    
    const menuItem = item.menu_items;
    const key = menuItem.id;

    if (dishesMap[key]) {
      dishesMap[key].totalOrders += Number(item.quantity);
      dishesMap[key].totalRevenue += Number(item.total_price);
    } else {
      dishesMap[key] = {
        id: menuItem.id,
        name: menuItem.name,
        image_url: menuItem.image_url,
        is_veg: menuItem.is_veg,
        totalOrders: Number(item.quantity),
        totalRevenue: Number(item.total_price),
      };
    }
  });

  // Convert to array and sort by order count
  const topDishes = Object.values(dishesMap)
    .sort((a, b) => b.totalOrders - a.totalOrders)
    .slice(0, 10);

  // Check if we have any data
  const hasData = topDishes.length > 0 && topDishes.some(d => d.totalOrders > 0);

  return (
    <Card className="border border-zinc-200/50 dark:border-zinc-900 bg-white dark:bg-zinc-950 rounded-2xl shadow-none">
      <CardContent className="p-6">
        <div className="flex justify-between items-center mb-6">
          <div>
            <h3 className="font-bold text-sm text-zinc-900 dark:text-zinc-50 uppercase tracking-wider mb-1 flex items-center gap-1.5">
              <Flame className="w-4 h-4 text-orange-500" />
              Most Popular Dishes - Top 10
            </h3>
            <p className="text-zinc-500 text-xs">Top menu items ordered by total quantity sold.</p>
          </div>
        </div>

        {!hasData ? (
          // Empty State
          <div className="flex flex-col items-center justify-center py-16">
            <div className="relative">
              {/* Animated icon with pulse */}
              <div className="w-16 h-16 rounded-2xl bg-zinc-100 dark:bg-zinc-900 flex items-center justify-center animate-pulse">
                <Utensils className="w-8 h-8 text-zinc-300 dark:text-zinc-700" />
              </div>
              {/* Glow effect */}
              <div className="absolute inset-0 bg-zinc-200/20 dark:bg-zinc-800/20 rounded-2xl blur-xl animate-pulse" />
            </div>
            <p className="text-lg font-bold text-zinc-700 dark:text-zinc-300 mt-4">
              Waiting for orders to get started...
            </p>
            <p className="text-sm text-zinc-400 dark:text-zinc-600 mt-1">
              This section will populate as customers place orders
            </p>
          </div>
        ) : (
          // Data Grid
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
            {topDishes.map((dish, idx) => (
              <div
                key={dish.id}
                className="relative bg-zinc-50 dark:bg-zinc-900/50 rounded-xl p-4 border border-zinc-200/50 dark:border-zinc-800 hover:shadow-md transition-all"
              >
                {/* Rank Badge */}
                <div className="absolute -top-2 -left-2 w-7 h-7 rounded-full bg-zinc-900 dark:bg-white text-white dark:text-black flex items-center justify-center text-xs font-black shadow-sm z-10">
                  #{idx + 1}
                </div>

                {/* Dish Image */}
                {dish.image_url ? (
                  <div className="w-full h-20 rounded-lg overflow-hidden bg-zinc-200 dark:bg-zinc-800 mb-3">
                    <Image
                      src={dish.image_url}
                      alt={dish.name}
                      width={120}
                      height={80}
                      className="w-full h-full object-cover"
                    />
                  </div>
                ) : (
                  <div className="w-full h-20 rounded-lg bg-zinc-200 dark:bg-zinc-800 flex items-center justify-center mb-3">
                    <Utensils className="w-6 h-6 text-zinc-400 dark:text-zinc-600" />
                  </div>
                )}

                {/* Dish Name with Veg/Non-veg Indicator */}
                <div className="flex items-start gap-1.5 mb-2">
                  <div
                    className={`w-3 h-3 rounded-sm border-2 flex items-center justify-center shrink-0 mt-0.5 ${
                      dish.is_veg
                        ? 'border-green-500'
                        : 'border-red-500'
                    }`}
                  >
                    <div
                      className={`w-1.5 h-1.5 rounded-full ${
                        dish.is_veg ? 'bg-green-500' : 'bg-red-500'
                      }`}
                    />
                  </div>
                  <h4 className="text-xs font-bold text-zinc-900 dark:text-zinc-100 leading-tight line-clamp-2">
                    {dish.name}
                  </h4>
                </div>

                {/* Stats */}
                <div className="space-y-1">
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-zinc-500 dark:text-zinc-400 font-semibold">Orders</span>
                    <span className="text-zinc-900 dark:text-zinc-100 font-black">{dish.totalOrders}</span>
                  </div>
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-zinc-500 dark:text-zinc-400 font-semibold">Revenue</span>
                    <span className="text-zinc-900 dark:text-zinc-100 font-black">₹{dish.totalRevenue.toLocaleString()}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
