'use client';

import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { updateRestaurantProfile } from '@/actions/manage-settings';
import { Save, Check, Loader2, Info } from 'lucide-react';

interface SettingsFormProps {
  initialData: {
    id: string;
    name: string;
    address: string | null;
    phone: string | null;
    email: string | null;
    daily_reset_time: string | null;
  };
}

export function SettingsForm({ initialData }: SettingsFormProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  // Format DB time "HH:MM:SS" → "HH:MM" for the <input type="time">
  const formatTimeForInput = (t: string | null) => {
    if (!t) return '00:00';
    return t.slice(0, 5);
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccess(false);

    const formData = new FormData(e.currentTarget);
    const name = formData.get('name') as string;
    const address = formData.get('address') as string;
    const phone = formData.get('phone') as string;
    const email = formData.get('email') as string;
    const daily_reset_time = formData.get('daily_reset_time') as string;

    try {
      const res = await updateRestaurantProfile({
        id: initialData.id,
        name,
        address,
        phone,
        email,
        daily_reset_time,
      });

      if (res.error) {
        setError(res.error);
      } else {
        setSuccess(true);
      }
    } catch {
      setError('An unexpected update error occurred.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card className="border border-zinc-200/50 dark:border-zinc-900 bg-white dark:bg-zinc-950 rounded-2xl shadow-none p-6">
        <form onSubmit={handleSubmit} className="space-y-6">
          {error && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-400 text-xs border border-red-200/50 dark:border-red-900/30">
              {error}
            </div>
          )}
          {success && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 text-xs border border-emerald-200/50 dark:border-emerald-900/30 flex items-center gap-1.5 font-semibold">
              <Check className="w-4 h-4" />
              Restaurant profile updated successfully!
            </div>
          )}

          {/* Restaurant Name */}
          <div className="space-y-2">
            <Label htmlFor="name" className="text-zinc-700 dark:text-zinc-300 text-xs font-bold">Restaurant Name</Label>
            <Input
              id="name"
              name="name"
              type="text"
              defaultValue={initialData.name}
              required
              disabled={loading}
              className="rounded-xl border-zinc-200 dark:border-zinc-800 h-11"
            />
          </div>

          {/* Phone + Email */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="phone" className="text-zinc-700 dark:text-zinc-300 text-xs font-bold">Contact Phone</Label>
              <Input
                id="phone"
                name="phone"
                type="tel"
                defaultValue={initialData.phone || ''}
                required
                disabled={loading}
                className="rounded-xl border-zinc-200 dark:border-zinc-800 h-11"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="email" className="text-zinc-700 dark:text-zinc-300 text-xs font-bold">Contact Email</Label>
              <Input
                id="email"
                name="email"
                type="email"
                defaultValue={initialData.email || ''}
                required
                disabled={loading}
                className="rounded-xl border-zinc-200 dark:border-zinc-800 h-11"
              />
            </div>
          </div>

          {/* Address */}
          <div className="space-y-2">
            <Label htmlFor="address" className="text-zinc-700 dark:text-zinc-300 text-xs font-bold">Street Address</Label>
            <Textarea
              id="address"
              name="address"
              defaultValue={initialData.address || ''}
              required
              disabled={loading}
              className="rounded-xl border-zinc-200 dark:border-zinc-800 min-h-[100px]"
            />
          </div>

          {/* Daily Reset Time */}
          <div className="pt-2 border-t border-zinc-100 dark:border-zinc-900 space-y-3">
            <div>
              <Label htmlFor="daily_reset_time" className="text-zinc-700 dark:text-zinc-300 text-xs font-bold">
                Daily Order Reset Time
              </Label>
              <p className="text-zinc-400 dark:text-zinc-500 text-[11px] mt-1 leading-relaxed">
                Assistance &amp; Live Orders board auto-clears at this time every day. Default is <strong>00:00</strong>.
              </p>
            </div>
            <Input
              id="daily_reset_time"
              name="daily_reset_time"
              type="time"
              defaultValue={formatTimeForInput(initialData.daily_reset_time)}
              disabled={loading}
              className="rounded-xl border-zinc-200 dark:border-zinc-800 h-11 w-40"
            />
            <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-900/30">
              <Info className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <p className="text-[11px] text-amber-700 dark:text-amber-400 font-medium leading-relaxed">
                <strong>Recommendation:</strong> Set this at least <strong>30 minutes after your closing time</strong> to ensure all end-of-day orders are captured before the board resets. Default is <strong>00:00</strong> (midnight).
              </p>
            </div>
          </div>

          <Button
            type="submit"
            disabled={loading}
            className="w-full md:w-max rounded-xl h-11 px-6 font-bold text-xs shadow-none flex items-center justify-center gap-2 hover:scale-[1.01] active:scale-[0.99] transition-transform"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            Save Settings
          </Button>
        </form>
      </Card>
    </div>
  );
}
