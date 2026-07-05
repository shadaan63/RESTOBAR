'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import { createClient } from '@/utils/supabase/client';
import { Bell, Receipt, AlertCircle, CheckCircle2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { AnimatePresence, motion } from 'framer-motion';

interface Notification {
  id: string;
  type: 'BILL_REQUEST' | 'ASSISTANCE' | 'NEW_ORDER' | 'ORDER_READY';
  title: string;
  message: string;
  timestamp: Date;
  tableNumber?: string;
  orderNumber?: string;
  actionUrl?: string;
}

interface NotificationProviderProps {
  userRole?: 'ADMIN' | 'MANAGER' | 'KITCHEN' | 'CASHIER' | 'WAITER';
  children: React.ReactNode;
}

export function NotificationProvider({ userRole, children }: NotificationProviderProps) {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Play notification sound
  const playNotificationSound = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.currentTime = 0;
      audioRef.current.play().catch(() => {
        // Ignore autoplay errors
      });
    }
  }, []);

  // Add notification
  const addNotification = useCallback((notification: Omit<Notification, 'id' | 'timestamp'>) => {
    const newNotification: Notification = {
      ...notification,
      id: `notif-${Date.now()}-${Math.random()}`,
      timestamp: new Date(),
    };

    setNotifications((prev) => [newNotification, ...prev].slice(0, 5)); // Keep only last 5
    playNotificationSound();

    // Auto-dismiss after 10 seconds
    setTimeout(() => {
      setNotifications((prev) => prev.filter((n) => n.id !== newNotification.id));
    }, 10000);
  }, [playNotificationSound]);

  // Remove notification
  const removeNotification = useCallback((id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  }, []);

  // Setup Supabase realtime subscriptions based on role
  useEffect(() => {
    if (!userRole) return;

    const supabase = createClient();

    // ADMIN: Listen for bill requests (sessions changing to PAYMENT_PENDING)
    if (userRole === 'ADMIN' || userRole === 'MANAGER') {
      const billChannel = supabase
        .channel('admin-bill-requests')
        .on(
          'postgres_changes',
          {
            event: 'UPDATE',
            schema: 'public',
            table: 'sessions',
            filter: 'status=eq.PAYMENT_PENDING',
          },
          async (payload) => {
            const session = payload.new as { id: string; table_id: string; customer_name: string };
            
            // Fetch table number
            const { data: table } = await supabase
              .from('restaurant_tables')
              .select('table_number')
              .eq('id', session.table_id)
              .single();

            if (table) {
              addNotification({
                type: 'BILL_REQUEST',
                title: 'Bill Requested',
                message: `Table ${table.table_number} is requesting their final bill`,
                tableNumber: table.table_number.toString(),
                actionUrl: `/cashier`,
              });
            }
          }
        )
        .subscribe();

      return () => {
        supabase.removeChannel(billChannel);
      };
    }

    // WAITER: Listen for assistance requests (orders with status=READY)
    if (userRole === 'WAITER') {
      const readyChannel = supabase
        .channel('waiter-order-ready')
        .on(
          'postgres_changes',
          {
            event: 'UPDATE',
            schema: 'public',
            table: 'orders',
            filter: 'status=eq.READY',
          },
          async (payload) => {
            const order = payload.new as { id: string; order_number: string; session_id: string };

            // Fetch session and table info
            const { data: session } = await supabase
              .from('sessions')
              .select('table_id, restaurant_tables(table_number)')
              .eq('id', order.session_id)
              .single();

            if (session && session.restaurant_tables) {
              const tableNumber = (session.restaurant_tables as any).table_number;
              addNotification({
                type: 'ORDER_READY',
                title: 'Order Ready',
                message: `Order ${order.order_number} for Table ${tableNumber} is ready to serve`,
                tableNumber: tableNumber.toString(),
                orderNumber: order.order_number,
                actionUrl: `/dashboard/assistance`,
              });
            }
          }
        )
        .subscribe();

      return () => {
        supabase.removeChannel(readyChannel);
      };
    }

    // KITCHEN: Listen for new orders (orders with status=PLACED)
    if (userRole === 'KITCHEN') {
      const orderChannel = supabase
        .channel('kitchen-new-orders')
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'orders',
          },
          async (payload) => {
            const order = payload.new as { id: string; order_number: string; session_id: string };

            // Fetch session and table info
            const { data: session } = await supabase
              .from('sessions')
              .select('table_id, restaurant_tables(table_number)')
              .eq('id', order.session_id)
              .single();

            if (session && session.restaurant_tables) {
              const tableNumber = (session.restaurant_tables as any).table_number;
              addNotification({
                type: 'NEW_ORDER',
                title: 'New Order',
                message: `New order ${order.order_number} from Table ${tableNumber}`,
                tableNumber: tableNumber.toString(),
                orderNumber: order.order_number,
                actionUrl: `/kitchen/orders`,
              });
            }
          }
        )
        .subscribe();

      return () => {
        supabase.removeChannel(orderChannel);
      };
    }
  }, [userRole, addNotification]);

  // Get notification icon and colors
  const getNotificationStyle = (type: Notification['type']) => {
    switch (type) {
      case 'BILL_REQUEST':
        return {
          icon: Receipt,
          bgColor: 'bg-amber-50 dark:bg-amber-950/20',
          borderColor: 'border-amber-200 dark:border-amber-900/30',
          iconColor: 'text-amber-600 dark:text-amber-400',
          iconBg: 'bg-amber-100 dark:bg-amber-900/30',
        };
      case 'ASSISTANCE':
      case 'ORDER_READY':
        return {
          icon: Bell,
          bgColor: 'bg-blue-50 dark:bg-blue-950/20',
          borderColor: 'border-blue-200 dark:border-blue-900/30',
          iconColor: 'text-blue-600 dark:text-blue-400',
          iconBg: 'bg-blue-100 dark:bg-blue-900/30',
        };
      case 'NEW_ORDER':
        return {
          icon: AlertCircle,
          bgColor: 'bg-emerald-50 dark:bg-emerald-950/20',
          borderColor: 'border-emerald-200 dark:border-emerald-900/30',
          iconColor: 'text-emerald-600 dark:text-emerald-400',
          iconBg: 'bg-emerald-100 dark:bg-emerald-900/30',
        };
      default:
        return {
          icon: CheckCircle2,
          bgColor: 'bg-zinc-50 dark:bg-zinc-950/20',
          borderColor: 'border-zinc-200 dark:border-zinc-900/30',
          iconColor: 'text-zinc-600 dark:text-zinc-400',
          iconBg: 'bg-zinc-100 dark:bg-zinc-900/30',
        };
    }
  };

  return (
    <>
      {children}

      {/* Hidden audio element for notification sound */}
      <audio
        ref={audioRef}
        src="data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbq2EcBj+a2/LDciUFLIHO8tiJNwgZaLvt559NEAxQp+PwtmMcBjiR1/LMeSwFJHfH8N2QQAoUXrTp66hVFApGn+DyvmwhBTGH0fPTgjMGHm7A7+OZUA0PVKvn7qlbGA1Sn9/wv2slBjOK0/PUhDEHHG/C7eWfUQ0PVKzn7alhGg1TneHwvmwhBjGG0fPSgTIGHm/C7eSbTQ0OUqvm7KdiGQ1Snt/wv2slBjGH0fPTgzIHHm/C7eWbTA0OUarm7KdiFAxSnt/wv2slBTGG0fPTgjEGHW/D7eSbTA0OUqvl7KdiFAxSnt/wvmslBTGG0fPTgjEHHm/D7eWbSw0OU6nl7KdiFAxSnt/wvmslBTGG0fPTgzIHHm/D7eWbTAsNU6vl7KdiFAxSnt/wvmslBjGH0fPUgjEHHm/C7eaaTAsNU6vl7KdiFAxSnt/wvmslBjGG0fPUgjEHHm/C7eaaTAsNU6vl7KdiFAxSnt/wvmslBjGG0fPUgjEHHm/C7eaaTQ0NU6vl7KdiFAxSnt/wvmslBjGG0fPUgjEHHm/C7eaaTQ0NU6vl7KdiFAxSnt/wvmslBjGG0fPUgjEHHm/C7eaaTQ0NU6vl7KdiFAxSnt/wvmslBjGG0fPUgjEHHm/C7eaaTQ0NU6vl7KdiFAxSnt/wvmslBjGG0fPUgjEHHm/C7eaaTQ0NU6vl7KdiFAxSnt/wvmslBjGG0fPUgjEHHm/C7eaaTQ0NU6vl7KdiFAxSnt/wvmslBjGG0fPUgjEHHm/C7eaaTQ0NU6vl7KdiFAxSnt/wvmslBjGG0fPUgjEHHm/C7eaaTQ0NU6vl7KdiFAxSnt/wvmslBjGG0fPUgjEHHm/C7eaaTQ0NU6vl7KdiFAxSnt/wvmslBjGG0fPUgjEHHm/C7eaaTQ0NU6vl7KdiFAxSnt/wvmslBjGG0fPUgjEHHm/C7eaaTQ0NU6vl7KdiFAxSnt/wvmslBjGG0fPUgjEHHm/C7eaaTQ0NU6vl7KdiFAxSnt/wvmslBjGG0fPUgjEHHm/C7eaaTQ0NU6vl7KdiFAxSnt/wvmslBjGG0fPUgjEHHm/C7eaaTQ0NU6vl7KdiFAxSnt/wvmslBjGG0fPUgjEHHm/C7eaaTQ0NU6vl7KdiFAxSnt/wvmslBjGG0fPUgjEHHm/C7eaaTQ0NU6vl7KdiFAxSnt/wvmslBjGG0fPUgjEHHm/C7eaaTQ0NU6vl7KdiFAxSnt/wvmslBjGG0fPUgjEHHm/C7eaaTQ0NU6vl7KdiFAxSnt/wvmslBjGG0fPUgjEHHm/C7eaaTQ0NU6vl7KdiFAxSnt/wvmslBjGG0fPUgjEHHm/C7eaaTQ0NU6vl7KdiFAxSnt/wvmslBjGG0fPUgjEHHm/C7eaaTQ0NU6vl7KdiFAxSnt/wvmslBjGG0fPUgjEHHm/C7eaaTQ0NU6vl7KdiFAxSnt/wvmslBjGG0fPUgjEHHm/C7eaaTQ0NU6vl7KdiFAxSnt/wvmslBjGG0fPUgjEHHm/C7eaaTQ0NU6vl7KdiFAxSnt/wvmslBjGG0fPUgjEHHm/C7eaaTQ0NU6vl7KdiFAxSnt/wvmslBjGG0fPUgjEHHm/C7eaaTQ0NU6vl7KdiFAxSnt/wvmslBjGG0fPUgjEHHm/C7eaaTQ0NU6vl7KdiFAxSnt/wvmslBjGG0fPUgjEHHm/C7eaaTQ0NU6vl7KdiFAxSnt/wvmslBjGG0fPUgjEHHm/C7eaaTQ0NU6vl7KdiFAxSnt/wvmslBjGG0fPUgjEHHm/C7eaaTQ0NU6vl7KdiFAxSnt/wvmslBjGG0fPUgjEHHm/C7eaaTQ0NU6vl7KdiFAxSnt/wvmslBjGG0fPUgjEHHm/C7eaaTQ0NU6vl7KdiFAxSnt/wvmslBjGG0fPUgjEHHm/C7eaaTQ0NU6vl7KdiFAxSnt/wvmslBjGG0fPUgjEHHm/C7eaaTQ0NU6vl7KdiFAxSnt/wvmslBjGG0fPUgjEHHm/C7eaaTQ0NU6vl7KdiFAxSnt/wvmslBjGG0fPUgjEHHm/C7eaaTQ0NU6vl7KdiFAxSnt/wvmslBjGG0fPUgjEHHm/C7eaaTQ0NU6vl7KdiFAxSnt/wvmslBjGG0fPUgjEHHm/C7eaaTQ0NU6vl7KdiFAxSnt/wvmslBjGG0fPUgjEHHm/C7eaaTQ0NU6vl7KdiFAxSnt/wvmslBjGG0fPUgjEHHm/C7eaaTQ0NU6vl7KdiFAxSnt/wvmslBjGG0fPUgjEHHm/C7eaaTQ0NU6vl7KdiFAxSnt/wvmslBjGG0fPUgjEHHm/C7eaaTQ0NU6vl7KdiFAxSnt/wvmslBjGG0fPUgjEHHm/C7eaaTQ0NU6vl7KdiFAxSnt/wvmslBjGG0fPUgjEHHm/C7eaaTQ0NU6vl7KdiFAxSnt/wvmslBjGG0fPUgjEHHm/C7Q=="
      />

      {/* Notification Toast Container */}
      <div className="fixed bottom-6 left-6 z-50 flex flex-col gap-3 pointer-events-none max-w-sm">
        <AnimatePresence mode="popLayout">
          {notifications.map((notification) => {
            const style = getNotificationStyle(notification.type);
            const Icon = style.icon;

            return (
              <motion.div
                key={notification.id}
                initial={{ opacity: 0, x: -100, scale: 0.8 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: -100, scale: 0.8 }}
                transition={{ type: 'spring', damping: 25, stiffness: 300 }}
                className="pointer-events-auto"
              >
                <div
                  className={cn(
                    'flex items-start gap-3 p-4 rounded-2xl border-2 shadow-2xl backdrop-blur-sm',
                    style.bgColor,
                    style.borderColor
                  )}
                >
                  {/* Icon */}
                  <div className={cn('p-2 rounded-xl shrink-0', style.iconBg)}>
                    <Icon className={cn('w-5 h-5', style.iconColor)} />
                  </div>

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <h4 className="font-bold text-sm text-zinc-900 dark:text-zinc-50 leading-tight">
                      {notification.title}
                    </h4>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1 leading-snug">
                      {notification.message}
                    </p>
                    {notification.actionUrl && (
                      <a
                        href={notification.actionUrl}
                        className="text-xs font-bold text-zinc-900 dark:text-zinc-50 hover:underline mt-2 inline-block"
                      >
                        View Details →
                      </a>
                    )}
                  </div>

                  {/* Close Button */}
                  <Button
                    variant="ghost"
                    size="icon"
                    className="w-6 h-6 rounded-lg shrink-0 opacity-60 hover:opacity-100"
                    onClick={() => removeNotification(notification.id)}
                  >
                    <X className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </>
  );
}
