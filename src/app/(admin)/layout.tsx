'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { 
  LayoutDashboard, 
  Users, 
  UtensilsCrossed, 
  CalendarDays, 
  LogOut, 
  Coffee, 
  BarChart3, 
  Settings, 
  Loader2, 
  Lock, 
  User,
  ChefHat,
  Bell,
  CreditCard,
  History
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { logout } from '@/actions/logout';
import { cn } from '@/lib/utils';
import { createClient } from '@/utils/supabase/client';
import { NotificationProvider } from '@/components/notifications/notification-provider';

interface StaffProfile {
  full_name: string;
  role: 'ADMIN' | 'MANAGER' | 'KITCHEN' | 'CASHIER' | 'WAITER';
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  const [staff, setStaff] = useState<StaffProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchStaffProfile() {
      try {
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          const { data } = await supabase
            .from('staff')
            .select('full_name, role')
            .eq('auth_user_id', user.id)
            .single();
          if (data) {
            setStaff(data as StaffProfile);
          }
        }
      } catch (err) {
        console.error('Failed to fetch staff profile:', err);
      } finally {
        setLoading(false);
      }
    }
    fetchStaffProfile();
  }, []);

  const getAllowedNavigation = (role: 'ADMIN' | 'MANAGER' | 'KITCHEN' | 'CASHIER' | 'WAITER') => {
    const allItems = [
      { name: 'Overview', href: '/dashboard', icon: LayoutDashboard },
      { name: 'Tables & QR', href: '/dashboard/tables', icon: Users },
      { name: 'Reservations', href: '/dashboard/reservations', icon: CalendarDays },
      { name: 'Menu Inventory', href: '/dashboard/menu', icon: UtensilsCrossed },
      { name: 'Live Orders', href: '/kitchen/orders', icon: ChefHat },
      { name: 'Assistance', href: '/dashboard/assistance', icon: Bell },
      { name: 'Cashier Board', href: '/cashier', icon: CreditCard },
      { name: 'Analytics', href: '/dashboard/analytics', icon: BarChart3 },
      { name: 'Order History', href: '/dashboard/order-history', icon: History },
      { name: 'Settings', href: '/dashboard/settings', icon: Settings },
    ];

    if (role === 'ADMIN' || role === 'MANAGER') return allItems;

    if (role === 'KITCHEN') {
      return [
        { name: 'Live Orders', href: '/kitchen/orders', icon: UtensilsCrossed },
        { name: 'Menu Inventory', href: '/dashboard/menu', icon: UtensilsCrossed },
      ];
    }

    if (role === 'WAITER') {
      return [
        { name: 'Cashier Board', href: '/cashier', icon: CreditCard },
        { name: 'Assistance', href: '/dashboard/assistance', icon: Bell },
      ];
    }

    if (role === 'CASHIER') {
      return [
        { name: 'Analytics', href: '/dashboard/analytics', icon: BarChart3 },
        { name: 'Cashier Board', href: '/cashier', icon: CreditCard },
        { name: 'Order History', href: '/dashboard/order-history', icon: History },
      ];
    }
    return [];
  };

  const allowedNav = React.useMemo(() => {
    return staff ? getAllowedNavigation(staff.role) : [];
  }, [staff]);

  useEffect(() => {
    if (!loading && staff) {
      const allowed = getAllowedNavigation(staff.role);
      const isOverviewOrEmpty = pathname === '/dashboard' || pathname === '/';
      if (isOverviewOrEmpty && staff.role !== 'ADMIN' && staff.role !== 'MANAGER') {
        if (allowed.length > 0) {
          router.replace(allowed[0].href);
        }
      }
    }
  }, [loading, staff, pathname, router]);

  const handleSignOut = async () => {
    await logout();
    router.push('/portal');
    router.refresh();
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-50 dark:bg-black font-sans">
        <div className="flex flex-col items-center gap-2">
          <Loader2 className="w-8 h-8 animate-spin text-zinc-500" />
          <p className="text-xs text-zinc-500">Loading your profile...</p>
        </div>
      </div>
    );
  }

  const getRoleBadgeColor = (role: string) => {
    switch (role) {
      case 'ADMIN': return 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/20 dark:text-red-400 dark:border-red-900/30';
      case 'MANAGER': return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/20 dark:text-amber-400 dark:border-amber-900/30';
      case 'CASHIER': return 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/20 dark:text-indigo-400 dark:border-indigo-900/30';
      case 'KITCHEN': return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/20 dark:text-emerald-400 dark:border-emerald-900/30';
      default: return 'bg-zinc-50 text-zinc-700 border-zinc-200 dark:bg-zinc-950/20 dark:text-zinc-400 dark:border-zinc-900/30';
    }
  };

  return (
    <NotificationProvider userRole={staff?.role}>
      <div className="flex min-h-screen bg-gradient-to-b from-white via-white to-[#e5e0ff] dark:from-zinc-950 dark:via-zinc-950 dark:to-[#171233] font-sans">
      {/* Sidebar - Desktop */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 border-r border-zinc-200/50 dark:border-zinc-900 bg-white dark:bg-zinc-950 p-6 z-30 justify-between">
        <div className="space-y-8 flex-1 flex flex-col">
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <div className="bg-zinc-950 text-white dark:bg-white dark:text-black p-2 rounded-xl shadow-sm">
                <Coffee className="w-5 h-5" />
              </div>
              <span className="font-extrabold text-sm text-zinc-900 dark:text-zinc-50 tracking-tight">
                RestoOS Workspace
              </span>
            </div>
            {staff && (
              <div>
                <span className={cn(
                  'inline-block px-2.5 py-1 text-[9px] font-extrabold tracking-wider border rounded-full uppercase leading-none',
                  getRoleBadgeColor(staff.role)
                )}>
                  {staff.role} Portal
                </span>
              </div>
            )}
          </div>

          <nav className="flex-1 space-y-1">
            {allowedNav.map((item) => {
              const isActive = pathname === item.href;
              const Icon = item.icon;
              
              return (
                <Link key={item.name} href={item.href} passHref>
                  <span className={cn(
                    'flex items-center gap-3 px-4 h-11 rounded-xl text-xs font-bold transition-all cursor-pointer',
                    isActive 
                      ? 'bg-zinc-950 text-white dark:bg-white dark:text-black shadow-xs' 
                      : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-zinc-900 dark:hover:text-zinc-100'
                  )}>
                    <Icon className="w-4 h-4 shrink-0" />
                    {item.name}
                  </span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="pt-4 border-t border-zinc-100 dark:border-zinc-900">
          <Button
            onClick={handleSignOut}
            variant="ghost"
            className="w-full rounded-xl h-11 justify-start gap-3 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/20 font-bold text-xs"
          >
            <LogOut className="w-4 h-4" />
            Log Out
          </Button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 md:pl-64 flex flex-col min-h-screen">
        {/* Mobile Nav Header */}
        <header className="md:hidden sticky top-0 z-40 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-md border-b border-zinc-200/50 dark:border-zinc-800/50 px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="bg-zinc-950 text-white dark:bg-white dark:text-black p-1.5 rounded-lg">
              <Coffee className="w-4 h-4" />
            </div>
            <span className="font-extrabold text-xs text-zinc-900 dark:text-zinc-50">
              RestoOS
            </span>
          </div>

          <div className="flex gap-1 overflow-x-auto no-scrollbar max-w-[240px]">
            {allowedNav.map((item) => {
              const isActive = pathname === item.href;
              const Icon = item.icon;
              return (
                <Link key={item.name} href={item.href} passHref>
                  <Button
                    variant={isActive ? 'default' : 'ghost'}
                    size="sm"
                    className="rounded-full h-8 px-3 text-[10px] gap-1 shrink-0"
                  >
                    <Icon className="w-3 h-3" />
                    {item.name.split(' ')[0]}
                  </Button>
                </Link>
              );
            })}
          </div>
        </header>

        <main className="flex-1">
          {children}
        </main>
      </div>
      </div>
    </NotificationProvider>
  );
}
