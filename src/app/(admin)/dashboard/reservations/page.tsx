'use client';

import React, { useEffect, useState, useTransition } from 'react';
import { createClient } from '@/utils/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { CalendarDays, Users, Phone, Plus, Loader2, Trash2, Sliders, ShieldAlert } from 'lucide-react';
import { createReservation, deleteReservation, updateReservationSettings } from '@/actions/manage-reservations';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { Switch } from '@/components/ui/switch';

interface Reservation {
  id: string;
  customer_name: string;
  phone: string;
  guests: number;
  reservation_time: string;
  status: string;
}

export default function ReservationsManagementPage() {
  const supabase = createClient();
  const [bookings, setBookings] = useState<Reservation[]>([]);
  const [previousBookings, setPreviousBookings] = useState<Reservation[]>([]);
  const [loading, setLoading] = useState(true);

  // Date filters
  const [currentDateFilter, setCurrentDateFilter] = useState<string>('');
  const [previousDateFilter, setPreviousDateFilter] = useState<string>('');

  // Settings state
  const [enableLimit, setEnableLimit] = useState(true);
  const [maxCapacity, setMaxCapacity] = useState(10);
  const [openingTime, setOpeningTime] = useState('09:00');
  const [closingTime, setClosingTime] = useState('23:00');
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsMessage, setSettingsMessage] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [, startTransition] = useTransition();

  const fetchBookingsAndSettings = async () => {
    const now = new Date();
    
    const [bookingsRes, settingsRes] = await Promise.all([
      supabase
        .from('reservations')
        .select('id, customer_name, phone, guests, reservation_time, status')
        .order('reservation_time', { ascending: true }),
      supabase
        .from('restaurants')
        .select('enable_reservation_limit, max_reservation_capacity, opening_time, closing_time')
        .limit(1)
        .single()
    ]);

    if (bookingsRes.data) {
      // Separate current/upcoming reservations from previous ones
      const current: Reservation[] = [];
      const previous: Reservation[] = [];
      
      (bookingsRes.data as Reservation[]).forEach((booking) => {
        const reservationDateTime = new Date(booking.reservation_time);
        
        // Compare full date and time - if reservation time has passed, it's previous
        if (reservationDateTime > now) {
          current.push(booking);
        } else {
          previous.push(booking);
        }
      });
      
      // Sort current ascending (earliest first), previous descending (latest first)
      current.sort((a, b) => new Date(a.reservation_time).getTime() - new Date(b.reservation_time).getTime());
      previous.sort((a, b) => new Date(b.reservation_time).getTime() - new Date(a.reservation_time).getTime());
      
      setBookings(current);
      setPreviousBookings(previous);

      // Auto-select the most recent previous booking date
      if (previous.length > 0) {
        const mostRecentDate = new Date(previous[0].reservation_time).toISOString().split('T')[0];
        setPreviousDateFilter(mostRecentDate);
      } else {
        setPreviousDateFilter('');
      }
    }
    
    if (settingsRes.data) {
      setEnableLimit(settingsRes.data.enable_reservation_limit ?? true);
      setMaxCapacity(settingsRes.data.max_reservation_capacity ?? 10);
      setOpeningTime(settingsRes.data.opening_time?.substring(0, 5) ?? '09:00');
      setClosingTime(settingsRes.data.closing_time?.substring(0, 5) ?? '23:00');
    }
    setLoading(false);
    setSettingsLoading(false);
  };

  useEffect(() => {
    fetchBookingsAndSettings();
    
    // Auto-refresh every 30 seconds to update current/previous status
    const interval = setInterval(() => {
      fetchBookingsAndSettings();
    }, 30000); // 30 seconds
    
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setSuccess(false);

    const formData = new FormData(e.currentTarget);
    const customerName = formData.get('customerName') as string;
    const contactPhone = formData.get('contactPhone') as string;
    const partySize = Number(formData.get('partySize'));
    const date = formData.get('date') as string;
    const time = formData.get('time') as string;

    const reservationTime = new Date(`${date}T${time}`).toISOString();

    const res = await createReservation({
      customerName,
      contactPhone,
      partySize,
      reservationTime,
    });

    if (res.error) {
      setError(res.error);
    } else {
      setSuccess(true);
      await fetchBookingsAndSettings();
      (e.target as HTMLFormElement).reset();
    }
  };

  const handleDelete = async (reservationId: string) => {
    if (!confirm('Are you sure you want to delete this reservation?')) return;
    const res = await deleteReservation(reservationId);
    if (res.error) {
      alert(res.error);
    } else {
      setBookings((prev) => prev.filter((b) => b.id !== reservationId));
      setPreviousBookings((prev) => prev.filter((b) => b.id !== reservationId));
    }
  };

  // Get today's date in YYYY-MM-DD format for min/max attributes
  const today = new Date().toISOString().split('T')[0];

  // Filter current bookings by date
  const filteredCurrentBookings = currentDateFilter
    ? bookings.filter((b) => {
        const bookingDate = new Date(b.reservation_time).toISOString().split('T')[0];
        return bookingDate === currentDateFilter;
      })
    : bookings;

  // Filter previous bookings by date
  const filteredPreviousBookings = previousDateFilter
    ? previousBookings.filter((b) => {
        const bookingDate = new Date(b.reservation_time).toISOString().split('T')[0];
        return bookingDate === previousDateFilter;
      })
    : previousBookings;

  const handleSaveSettings = async () => {
    setSettingsSaving(true);
    setSettingsMessage(null);

    const res = await updateReservationSettings({
      enableLimit,
      maxCapacity,
      // Keep the current business hours unchanged
      openingTime: openingTime + ':00',
      closingTime: closingTime + ':00',
    });

    setSettingsSaving(false);
    if (res.error) {
      setSettingsMessage(`❌ ${res.error}`);
    } else {
      setSettingsMessage('✅ Settings saved!');
      setTimeout(() => setSettingsMessage(null), 3000);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'PENDING':
        return 'bg-amber-500/10 text-amber-500 border border-amber-500/20';
      case 'CONFIRMED':
        return 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20';
      case 'COMPLETED':
        return 'bg-zinc-500/10 text-zinc-500 border border-zinc-500/20';
      case 'CANCELLED':
        return 'bg-red-500/10 text-red-500 border border-red-500/20';
      default:
        return 'bg-zinc-500/10 text-zinc-500 border border-zinc-500/20';
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-20">
        <Loader2 className="w-8 h-8 animate-spin text-zinc-500" />
      </div>
    );
  }

  return (
    <div className="p-8 space-y-8 font-sans bg-transparent min-h-screen">
      <div>
        <h1 className="text-3xl font-black text-zinc-900 dark:text-zinc-50 tracking-tight">
          Reservation Log
        </h1>
        <p className="text-zinc-500 dark:text-zinc-400 text-sm mt-1.5 leading-none">
          Log phone bookings, manage total capacity, and monitor occupancy lists.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
        {/* Left Column: Form & Settings */}
        <div className="space-y-6">
          {/* Card: Add Booking */}
          <Card className="border border-zinc-200/50 dark:border-zinc-900 bg-white dark:bg-zinc-950 rounded-2xl p-6 shadow-none">
            <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-50 mb-4 uppercase tracking-wider">
              Create Booking Log
            </h2>
            <form onSubmit={handleCreate} className="space-y-4">
              {error && (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-400 text-xs border border-red-200/50 dark:border-red-900/30">
                  {error}
                </div>
              )}
              {success && (
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 text-xs border border-emerald-200/50 dark:border-emerald-900/30">
                  Reservation recorded successfully!
                </div>
              )}
              
              <div className="space-y-2">
                <Label htmlFor="customerName" className="text-zinc-700 dark:text-zinc-300 text-xs font-semibold">Guest Name</Label>
                <Input id="customerName" name="customerName" type="text" placeholder="E.g. Richard Hendricks" required className="rounded-xl border-zinc-200 dark:border-zinc-800" />
              </div>

              <div className="space-y-2">
                <Label htmlFor="contactPhone" className="text-zinc-700 dark:text-zinc-300 text-xs font-semibold">Phone Number</Label>
                <Input id="contactPhone" name="contactPhone" type="tel" placeholder="E.g. 9876543210" required className="rounded-xl border-zinc-200 dark:border-zinc-800" />
              </div>

              <div className="space-y-2">
                <Label htmlFor="partySize" className="text-zinc-700 dark:text-zinc-300 text-xs font-semibold">Party Size (guests)</Label>
                <Input id="partySize" name="partySize" type="number" placeholder="E.g. 6" required className="rounded-xl border-zinc-200 dark:border-zinc-800" />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="date" className="text-zinc-700 dark:text-zinc-300 text-xs font-semibold">Date</Label>
                  <Input id="date" name="date" type="date" required className="rounded-xl border-zinc-200 dark:border-zinc-800" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="time" className="text-zinc-700 dark:text-zinc-300 text-xs font-semibold">Time</Label>
                  <Input 
                    id="time" 
                    name="time" 
                    type="time" 
                    required 
                    className="rounded-xl border-zinc-200 dark:border-zinc-800" 
                  />
                </div>
              </div>

              <Button type="submit" className="w-full rounded-xl h-11 font-bold text-xs shadow-none">
                <Plus className="w-4 h-4 mr-2" />
                Log Reservation
              </Button>
            </form>
          </Card>

          {/* Card: Capacity Settings */}
          <Card className="border border-zinc-200/50 dark:border-zinc-900 bg-white dark:bg-zinc-950 rounded-2xl p-6 shadow-none">
            <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-50 mb-4 uppercase tracking-wider flex items-center gap-1.5">
              <Sliders className="w-4 h-4 text-zinc-500" />
              Booking Capacity
            </h2>
            
            {settingsLoading ? (
              <div className="flex items-center justify-center py-4">
                <Loader2 className="w-5 h-5 animate-spin text-zinc-400" />
              </div>
            ) : (
              <div className="space-y-4">
                {settingsMessage && (
                  <div className="p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 text-xs font-semibold border border-zinc-100 dark:border-zinc-800">
                    {settingsMessage}
                  </div>
                )}
                
                <div className="flex items-center justify-between py-1">
                  <div className="flex flex-col gap-0.5">
                    <Label htmlFor="enableLimit" className="text-zinc-700 dark:text-zinc-300 text-xs font-semibold cursor-pointer">
                      Limit Reservations
                    </Label>
                    <span className="text-[9px] text-zinc-400">Do not accept over capacity (per date basis)</span>
                  </div>
                  <Switch
                    id="enableLimit"
                    checked={enableLimit}
                    onCheckedChange={setEnableLimit}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="maxCapacity" className="text-zinc-700 dark:text-zinc-300 text-xs font-semibold">Max Bookings Per Date</Label>
                  <Input
                    id="maxCapacity"
                    type="number"
                    value={maxCapacity}
                    onChange={(e) => setMaxCapacity(Number(e.target.value))}
                    disabled={!enableLimit}
                    className="rounded-xl border-zinc-200 dark:border-zinc-800 h-9 text-xs"
                  />
                </div>

                <Button
                  onClick={handleSaveSettings}
                  disabled={settingsSaving}
                  className="w-full rounded-xl h-10 font-bold text-xs shadow-none border border-zinc-200 dark:border-zinc-800"
                  variant="outline"
                >
                  {settingsSaving ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                      Saving Settings...
                    </>
                  ) : (
                    'Save Settings'
                  )}
                </Button>
              </div>
            )}
          </Card>
        </div>

        {/* Right List: Active Guest Logs */}
        <div className="lg:col-span-2 space-y-8">
          {/* Current/Upcoming Reservations */}
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-50 uppercase tracking-wider">
                Guest Reservation Log ({filteredCurrentBookings.length})
              </h2>
              <div className="flex items-center gap-2">
                <Label htmlFor="currentDateFilter" className="text-xs text-zinc-500 font-semibold whitespace-nowrap">
                  Filter Date:
                </Label>
                <Input
                  id="currentDateFilter"
                  type="date"
                  value={currentDateFilter}
                  onChange={(e) => setCurrentDateFilter(e.target.value)}
                  min={today}
                  className="rounded-xl border-zinc-200 dark:border-zinc-800 h-9 text-xs w-40"
                />
                {currentDateFilter && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setCurrentDateFilter('')}
                    className="h-9 px-2 text-xs rounded-xl"
                  >
                    Clear
                  </Button>
                )}
              </div>
            </div>

            <div className={cn(
              "space-y-3",
              filteredCurrentBookings.length > 4 && "max-h-[600px] overflow-y-auto pr-2 scrollbar-thin scrollbar-thumb-zinc-300 dark:scrollbar-thumb-zinc-700 scrollbar-track-transparent"
            )}>
              {filteredCurrentBookings.length === 0 ? (
                <div className="text-center py-20 rounded-2xl border border-dashed border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-6 text-zinc-400">
                  <CalendarDays className="w-12 h-12 stroke-[1.5] mx-auto mb-2 text-zinc-300" />
                  <p className="text-sm font-medium">
                    {currentDateFilter ? 'No bookings found for selected date.' : 'No upcoming bookings logged.'}
                  </p>
                </div>
              ) : (
                filteredCurrentBookings.map((b) => (
                  <Card key={b.id} className="border border-zinc-200/50 dark:border-zinc-900 bg-white dark:bg-zinc-950 shadow-none rounded-2xl">
                    <CardContent className="p-4 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-4">
                        <div className="bg-zinc-50 dark:bg-zinc-900 p-2.5 rounded-xl text-zinc-400">
                          <CalendarDays className="w-5 h-5" />
                        </div>
                        <div className="flex flex-col">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-zinc-900 dark:text-zinc-50 text-sm">{b.customer_name}</span>
                            <Badge className={cn('text-[8px] font-bold px-1.5 h-4.5 rounded-full shadow-none border-none uppercase', getStatusBadge(b.status))}>
                              {b.status}
                            </Badge>
                          </div>
                          <div className="flex items-center gap-4 text-[10px] text-zinc-500 font-semibold mt-1">
                            <span className="flex items-center gap-1">
                              <Users className="w-3.5 h-3.5" />
                              Party of {b.guests}
                            </span>
                            <span className="flex items-center gap-1">
                              <Phone className="w-3.5 h-3.5" />
                              {b.phone}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-5 shrink-0">
                        <div className="text-right">
                          <span className="font-extrabold text-sm text-zinc-900 dark:text-zinc-50">
                            {new Date(b.reservation_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                          <p className="text-[9px] text-zinc-400 mt-0.5 font-bold uppercase">
                            {new Date(b.reservation_time).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                          </p>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleDelete(b.id)}
                          className="rounded-xl w-9 h-9 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/20 shrink-0"
                          aria-label="Delete reservation"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))
              )}
            </div>
          </div>

          {/* Previous Reservations Section */}
          {previousBookings.length > 0 ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-50 uppercase tracking-wider">
                    Previous Reservations ({filteredPreviousBookings.length})
                  </h2>
                  <ShieldAlert className="w-4 h-4 text-zinc-400" />
                </div>
                <div className="flex items-center gap-2">
                  <Label htmlFor="previousDateFilter" className="text-xs text-zinc-500 font-semibold whitespace-nowrap">
                    Filter Date:
                  </Label>
                  <Input
                    id="previousDateFilter"
                    type="date"
                    value={previousDateFilter}
                    onChange={(e) => setPreviousDateFilter(e.target.value)}
                    max={today}
                    className="rounded-xl border-zinc-200 dark:border-zinc-800 h-9 text-xs w-40"
                  />
                  {previousDateFilter && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        // Reset to most recent booking date
                        if (previousBookings.length > 0) {
                          const mostRecentDate = new Date(previousBookings[0].reservation_time).toISOString().split('T')[0];
                          setPreviousDateFilter(mostRecentDate);
                        } else {
                          setPreviousDateFilter('');
                        }
                      }}
                      className="h-9 px-2 text-xs rounded-xl"
                    >
                      Reset
                    </Button>
                  )}
                </div>
              </div>

              <div className={cn(
                "space-y-3",
                filteredPreviousBookings.length > 3 && "max-h-[480px] overflow-y-auto pr-2 scrollbar-thin scrollbar-thumb-zinc-300 dark:scrollbar-thumb-zinc-700 scrollbar-track-transparent"
              )}>
                {filteredPreviousBookings.length === 0 ? (
                  <div className="text-center py-12 rounded-2xl border border-dashed border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/30 p-6 text-zinc-400">
                    <CalendarDays className="w-10 h-10 stroke-[1.5] mx-auto mb-2 text-zinc-300" />
                    <p className="text-sm font-medium">No previous bookings found for selected date.</p>
                  </div>
                ) : (
                  filteredPreviousBookings.map((b) => (
                    <Card key={b.id} className="border border-zinc-200/50 dark:border-zinc-900 bg-zinc-50 dark:bg-zinc-900/30 shadow-none rounded-2xl opacity-75">
                      <CardContent className="p-4 flex items-center justify-between gap-4">
                        <div className="flex items-center gap-4">
                          <div className="bg-zinc-100 dark:bg-zinc-800 p-2.5 rounded-xl text-zinc-400">
                            <CalendarDays className="w-5 h-5" />
                          </div>
                          <div className="flex flex-col">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-zinc-700 dark:text-zinc-300 text-sm">{b.customer_name}</span>
                              <Badge className={cn('text-[8px] font-bold px-1.5 h-4.5 rounded-full shadow-none border-none uppercase', getStatusBadge(b.status))}>
                                {b.status}
                              </Badge>
                            </div>
                            <div className="flex items-center gap-4 text-[10px] text-zinc-500 font-semibold mt-1">
                              <span className="flex items-center gap-1">
                                <Users className="w-3.5 h-3.5" />
                                Party of {b.guests}
                              </span>
                              <span className="flex items-center gap-1">
                                <Phone className="w-3.5 h-3.5" />
                                {b.phone}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="text-right">
                          <span className="font-extrabold text-sm text-zinc-700 dark:text-zinc-400">
                            {new Date(b.reservation_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                          <p className="text-[9px] text-zinc-400 mt-0.5 font-bold uppercase">
                            {new Date(b.reservation_time).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}
                          </p>
                        </div>
                      </CardContent>
                    </Card>
                  ))
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-50 uppercase tracking-wider">
                    Previous Reservations (0)
                  </h2>
                  <ShieldAlert className="w-4 h-4 text-zinc-400" />
                </div>
                <div className="flex items-center gap-2">
                  <Label htmlFor="previousDateFilterEmpty" className="text-xs text-zinc-500 font-semibold whitespace-nowrap">
                    Filter Date:
                  </Label>
                  <Input
                    id="previousDateFilterEmpty"
                    type="text"
                    value="Add booking"
                    disabled
                    className="rounded-xl border-zinc-200 dark:border-zinc-800 h-9 text-xs w-40 text-zinc-400 cursor-not-allowed"
                  />
                </div>
              </div>
              <div className="text-center py-12 rounded-2xl border border-dashed border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/30 p-6 text-zinc-400">
                <CalendarDays className="w-10 h-10 stroke-[1.5] mx-auto mb-2 text-zinc-300" />
                <p className="text-sm font-medium">No previous bookings.</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
