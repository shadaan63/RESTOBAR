import React from 'react';
import { createClient } from '@/utils/supabase/server';
import { SettingsForm } from '@/components/admin/settings-form';

export const revalidate = 0;

export default async function SettingsDashboardPage() {
  const supabase = await createClient();

  const { data: restaurant } = await supabase
    .from('restaurants')
    .select('id, name, address, phone, email, daily_reset_time')
    .limit(1)
    .single();

  if (!restaurant) {
    return (
      <div className="p-8 text-center text-zinc-500 font-sans">
        No restaurant profile configured in database.
      </div>
    );
  }

  return (
    <div className="p-8 space-y-8 font-sans bg-transparent min-h-screen">
      <div>
        <h1 className="text-3xl font-black text-zinc-900 dark:text-zinc-50 tracking-tight">
          Restaurant Settings
        </h1>
        <p className="text-zinc-500 dark:text-zinc-400 text-sm mt-1.5 leading-none">
          Configure restaurant contact details, profile, and headers.
        </p>
      </div>

      <div className="max-w-2xl">
        <SettingsForm initialData={restaurant} />
      </div>
    </div>
  );
}
