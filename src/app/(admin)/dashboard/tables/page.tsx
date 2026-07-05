'use client';

import React, { useEffect, useState, useRef, useTransition, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/utils/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { createTable, deleteTable, updateTableStatus, deleteActiveSession, toggleQrAccess } from '@/actions/manage-tables';
import { getTableDetails } from '@/actions/get-table-details';
import type { TableDetails } from '@/actions/get-table-details';
import {
  QrCode, Trash2, Printer, Plus, Users, Loader2,
  Clock, X, TrendingUp, History, Utensils, CreditCard,
  ChevronDown, ChevronRight, Copy, ExternalLink, ShieldCheck,
} from 'lucide-react';
import Image from 'next/image';
import { Switch } from '@/components/ui/switch';

/* ─── Types ─────────────────────────────────────────────── */
interface SessionInfo {
  id: string;
  status: string;
  total_amount: number;
  completed_at: string | null;
}

interface Table {
  id: string;
  table_number: number;
  capacity: number;
  status: string;
  qr_token: string;
  occupied_since: string | null;
  qr_access_enabled?: boolean;
  sessions?: SessionInfo[];
}
type StatusFilter = 'ALL' | 'FREE' | 'OCCUPIED' | 'RESERVED';

/* ─── Constants ──────────────────────────────────────────── */
const STATUS_STYLES: Record<string, { badge: string; border: string; dot: string; label: string; bg: string }> = {
  FREE:        { badge: 'bg-emerald-100/80 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-400', border: 'border-emerald-200/60 dark:border-emerald-900/30', dot: 'bg-emerald-500', label: 'Free',        bg: 'bg-emerald-50/50' },
  OCCUPIED:    { badge: 'bg-rose-100/80    text-rose-800    dark:bg-rose-950/40    dark:text-rose-400 font-extrabold',    border: 'border-rose-200/60    dark:border-rose-900/30',    dot: 'bg-rose-500',    label: 'Occupied',    bg: 'bg-rose-50/50'    },
  RESERVED:    { badge: 'bg-amber-100/80  text-amber-800  dark:bg-amber-950/40  dark:text-amber-400',   border: 'border-amber-200/60   dark:border-amber-900/30',   dot: 'bg-amber-500',   label: 'Reserved',   bg: 'bg-amber-50/50'   },
  MAINTENANCE: { badge: 'bg-zinc-100/80   text-zinc-700   dark:bg-zinc-850/40   dark:text-zinc-400',    border: 'border-zinc-200/60    dark:border-zinc-900/30',    dot: 'bg-zinc-400',    label: 'Maintenance',bg: 'bg-zinc-50/50'    },
};
const FILTER_TABS: { key: StatusFilter; label: string }[] = [
  { key: 'ALL',      label: 'All'      },
  { key: 'FREE',     label: 'Free'     },
  { key: 'OCCUPIED', label: 'Occupied' },
  { key: 'RESERVED', label: 'Reserved' },
];

/* ─── Elapsed-time hook ──────────────────────────────────── */
function useElapsed(since: string | null) {
  const [elapsed, setElapsed] = useState('');
  useEffect(() => {
    if (!since) { setElapsed(''); return; }
    const compute = () => {
      const diff = Math.max(0, Math.floor((Date.now() - new Date(since).getTime()) / 1000));
      const h = Math.floor(diff / 3600);
      const m = Math.floor((diff % 3600) / 60);
      const s = diff % 60;
      setElapsed(h > 0 ? `${h}h ${m}m ${s}s` : `${m}m ${s}s`);
    };
    compute();
    const id = setInterval(compute, 1000);
    return () => clearInterval(id);
  }, [since]);
  return elapsed;
}

/* ─── Currency helper ────────────────────────────────────── */
const fmt = (n: number) => `₹${Number(n).toFixed(2)}`;

/* ═══════════════════════════════════════════════════════════
   POPUP COMPONENT
═══════════════════════════════════════════════════════════ */
function TablePopup({
  table,
  onClose,
  onDeleted,
}: {
  table: Table;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const router = useRouter();
  const [details, setDetails] = useState<TableDetails | null>(null);
  const [loading, setLoading]   = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [tab, setTab]           = useState<'live' | 'history'>('live');
  const [expandedSession, setExpandedSession] = useState<string | null>(null);
  const elapsed = useElapsed(table.occupied_since);

  const handleDeleteBill = async () => {
    if (!confirm('⚠️ Are you sure you want to force-close this session? This will delete all orders and payments. This action cannot be undone.')) {
      return;
    }

    setDeleting(true);
    const res = await deleteActiveSession(table.id);
    if (res.error) {
      alert(res.error);
      setDeleting(false);
    } else {
      onDeleted();
      onClose();
    }
  };

  useEffect(() => {
    getTableDetails(table.id).then(({ data }) => {
      if (data) setDetails(data);
      setLoading(false);
    });
  }, [table.id]);

  /* ── Statistics ── */
  const stats = React.useMemo(() => {
    if (!details) return null;
    const h = details.history;
    const totalVisits   = h.length;
    const totalRevenue  = h.reduce((s, x) => s + Number(x.total_amount), 0);
    const avgBill       = totalVisits ? totalRevenue / totalVisits : 0;
    const durItems      = h.filter(x => x.duration_minutes != null);
    const avgDuration   = durItems.length ? durItems.reduce((s, x) => s + (x.duration_minutes ?? 0), 0) / durItems.length : 0;
    const itemCounts: Record<string, number> = {};
    h.forEach(s => s.orders.forEach(o => o.items.forEach(i => {
      itemCounts[i.item_name] = (itemCounts[i.item_name] ?? 0) + i.quantity;
    })));
    const topItems = Object.entries(itemCounts).sort((a, b) => b[1] - a[1]).slice(0, 3);
    return { totalVisits, totalRevenue, avgBill, avgDuration, topItems };
  }, [details]);

  /* ── Active session bill ── */
  const sessionTotal = React.useMemo(() => {
    if (!details?.active_session) return { subtotal: 0, tax: 0, total: 0 };
    const orders = details.active_session.orders;
    const subtotal = orders.reduce((s, o) => s + Number(o.subtotal), 0);
    const tax      = orders.reduce((s, o) => s + Number(o.tax),      0);
    return { subtotal, tax, total: subtotal + tax };
  }, [details]);

  const handlePayRedirect = () => {
    onClose();
    router.push(`/dashboard/analytics?tableId=${table.id}`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/40 backdrop-blur-xs" onClick={onClose} />

      {/* Panel */}
      <div className="relative z-10 w-full max-w-2xl bg-white rounded-3xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-100 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-rose-100 flex items-center justify-center">
              <Utensils className="w-5 h-5 text-rose-600" />
            </div>
            <div>
              <h2 className="text-base font-black text-zinc-900">Table T-{table.table_number}</h2>
              <p className="text-[11px] text-zinc-500 font-medium flex items-center gap-1 mt-0.5">
                <Users className="w-3 h-3" /> {table.capacity} seats
                {details?.active_session && (
                  <> · <span className="text-zinc-700 font-semibold">{details.active_session.customer_name}</span></>
                )}
              </p>
            </div>
          </div>
          {/* Live timer */}
          <div className="flex items-center gap-3">
            {elapsed && (
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-100">
                <Clock className="w-3.5 h-3.5 text-rose-500" />
                <span className="text-xs font-bold text-rose-700 tabular-nums">{elapsed}</span>
              </div>
            )}
            <button onClick={onClose} className="w-8 h-8 rounded-full bg-zinc-100 hover:bg-zinc-200 flex items-center justify-center transition-colors">
              <X className="w-4 h-4 text-zinc-600" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-zinc-100 shrink-0 px-6">
          {[{ key: 'live', label: 'Live Session', icon: Utensils }, { key: 'history', label: 'History & Stats', icon: History }].map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => setTab(key as 'live' | 'history')}
              className={`flex items-center gap-1.5 px-4 py-3 text-xs font-bold border-b-2 transition-all ${
                tab === key
                  ? 'border-zinc-900 text-zinc-900'
                  : 'border-transparent text-zinc-400 hover:text-zinc-600'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="overflow-y-auto flex-1 p-6">
          {loading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="w-6 h-6 animate-spin text-zinc-400" />
            </div>
          ) : tab === 'live' ? (
            /* ─── LIVE SESSION TAB ─── */
            <div className="space-y-5">
              {!details?.active_session || details.active_session.orders.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <div className="text-4xl mb-3">🍽️</div>
                  <p className="text-lg font-black text-zinc-800">Currently Deciding!!</p>
                  <p className="text-xs text-zinc-400 mt-1">No orders placed yet for this session.</p>
                </div>
              ) : (
                <>
                  {details.active_session.orders.map((order) => (
                    <div key={order.id} className="rounded-2xl border border-zinc-100 overflow-hidden">
                      <div className="flex items-center justify-between px-4 py-2.5 bg-zinc-50">
                        <span className="text-[11px] font-bold text-zinc-700">#{order.order_number}</span>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          order.status === 'SERVED'    ? 'bg-emerald-100 text-emerald-700' :
                          order.status === 'PREPARING' ? 'bg-amber-100 text-amber-700'    :
                          order.status === 'PLACED'    ? 'bg-blue-100 text-blue-700'       :
                          'bg-zinc-100 text-zinc-600'
                        }`}>{order.status}</span>
                      </div>
                      <div className="divide-y divide-zinc-50">
                        {order.items.map((item) => (
                          <div key={item.id} className="flex items-center justify-between px-4 py-2.5">
                            <div className="flex items-center gap-2">
                              <span className="w-5 h-5 rounded-full bg-zinc-100 text-[10px] font-bold text-zinc-600 flex items-center justify-center">{item.quantity}</span>
                              <span className="text-xs font-medium text-zinc-800">{item.item_name}</span>
                            </div>
                            <span className="text-xs font-bold text-zinc-700">{fmt(item.total_price)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}

                  {/* Bill summary & Pay button row */}
                  <div className="rounded-2xl border border-zinc-200 p-4 space-y-4">
                    <div className="space-y-2">
                      <div className="flex justify-between text-xs text-zinc-500">
                        <span>Subtotal</span><span className="font-semibold text-zinc-700">{fmt(sessionTotal.subtotal)}</span>
                      </div>
                      <div className="flex justify-between text-xs text-zinc-500">
                        <span>Tax</span><span className="font-semibold text-zinc-700">{fmt(sessionTotal.tax)}</span>
                      </div>
                      <div className="flex justify-between text-sm font-black text-zinc-900 border-t border-zinc-100 pt-2">
                        <span>Total</span><span>{fmt(sessionTotal.total)}</span>
                      </div>
                    </div>

                     <div className="flex justify-end gap-2 border-t border-zinc-100 pt-3 shrink-0">
                       <Button
                         onClick={handleDeleteBill}
                         disabled={deleting}
                         variant="outline"
                         className="border-red-200 text-red-500 hover:bg-red-50 hover:text-red-650 rounded-xl h-10 px-3 shadow-none animate-in fade-in zoom-in duration-100"
                         title="Delete active session and orders (Admin password required)"
                       >
                         <Trash2 className="w-4 h-4" />
                       </Button>
                       <Button
                         onClick={handlePayRedirect}
                         disabled={deleting}
                         className="bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold px-6 h-10 gap-1.5 shadow-none"
                       >
                         <CreditCard className="w-4 h-4" />
                         Pay &amp; Checkout
                       </Button>
                     </div>
                  </div>
                </>
              )}
            </div>
          ) : (
            /* ─── HISTORY & STATS TAB ─── */
            <div className="space-y-6">
              {/* Stats cards */}
              {stats && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { label: 'Total Visits',    value: String(stats.totalVisits),           icon: TrendingUp, color: 'text-indigo-600 bg-indigo-50' },
                    { label: 'Total Revenue',   value: fmt(stats.totalRevenue),              icon: CreditCard, color: 'text-emerald-600 bg-emerald-50' },
                    { label: 'Avg Bill',        value: fmt(stats.avgBill),                   icon: Utensils,   color: 'text-rose-600 bg-rose-50' },
                    { label: 'Avg Duration',    value: `${Math.round(stats.avgDuration)}m`,  icon: Clock,      color: 'text-amber-600 bg-amber-50' },
                  ].map(({ label, value, icon: Icon, color }) => (
                    <div key={label} className="rounded-2xl border border-zinc-100 p-3 flex flex-col gap-2">
                      <div className={`w-7 h-7 rounded-xl flex items-center justify-center ${color}`}>
                        <Icon className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <p className="text-sm font-black text-zinc-900">{value}</p>
                        <p className="text-[10px] text-zinc-400 font-medium">{label}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Top items */}
              {stats && stats.topItems.length > 0 && (
                <div className="rounded-2xl border border-zinc-100 p-4">
                  <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest mb-3">Most Ordered</p>
                  <div className="space-y-2">
                    {stats.topItems.map(([name, count], i) => (
                      <div key={name} className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-zinc-100 text-[10px] font-black text-zinc-500 flex items-center justify-center shrink-0">{i + 1}</span>
                        <span className="text-xs font-medium text-zinc-700 flex-1">{name}</span>
                        <span className="text-[10px] font-bold text-zinc-500">×{count}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Session history */}
              <div>
                <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest mb-3">Past Sessions</p>
                {details?.history.length === 0 ? (
                  <div className="text-center py-8">
                    <History className="w-8 h-8 text-zinc-200 mx-auto mb-2" />
                    <p className="text-xs text-zinc-400">No past sessions yet.</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {details?.history.map((s) => (
                      <div key={s.id} className="rounded-2xl border border-zinc-100 overflow-hidden">
                        <button
                          onClick={() => setExpandedSession(expandedSession === s.id ? null : s.id)}
                          className="w-full flex items-center justify-between px-4 py-3 hover:bg-zinc-50 transition-colors text-left"
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-zinc-100 flex items-center justify-center text-xs font-black text-zinc-500">
                              {s.customer_name.charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <p className="text-xs font-bold text-zinc-800">{s.customer_name}</p>
                              <p className="text-[10px] text-zinc-400">
                                {new Date(s.started_at).toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit' })}
                                {s.duration_minutes != null && <> · {s.duration_minutes}m</>}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            <div className="text-right">
                              <p className="text-xs font-black text-zinc-900">{fmt(s.total_amount)}</p>
                              {s.payment && (
                                <span className="text-[10px] font-bold text-zinc-400">{s.payment.payment_method}</span>
                              )}
                            </div>
                            <ChevronRight className={`w-3.5 h-3.5 text-zinc-300 transition-transform ${expandedSession === s.id ? 'rotate-90' : ''}`} />
                          </div>
                        </button>
                        {expandedSession === s.id && (
                          <div className="border-t border-zinc-50 px-4 pb-3 pt-2 space-y-1">
                            {s.orders.flatMap(o => o.items).map(item => (
                              <div key={item.id} className="flex justify-between text-[11px] text-zinc-600">
                                <span>{item.quantity}× {item.item_name}</span>
                                <span className="font-semibold">{fmt(item.total_price)}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   MAIN PAGE
═══════════════════════════════════════════════════════════ */
export default function TablesManagementPage() {
  const router = useRouter();
  const supabase = createClient();
  const [tables,       setTables]       = useState<Table[]>([]);
  const [loading,      setLoading]      = useState(true);
  const [activeFilter, setActiveFilter] = useState<StatusFilter>('ALL');
  const [updatingId,   setUpdatingId]   = useState<string | null>(null);
  const [popupTable,   setPopupTable]   = useState<Table | null>(null);
  const [qrModalOpen,  setQrModalOpen]  = useState(false);
  const [activeQrUrl,  setActiveQrUrl]  = useState('');
  const [activeQrTbl,  setActiveQrTbl]  = useState<number | null>(null);
  const [activeTableToken, setActiveTableToken] = useState<string>('');
  const [formError,    setFormError]    = useState<string | null>(null);
  const [formSuccess,  setFormSuccess]  = useState(false);
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const [globalToggling, setGlobalToggling] = useState(false);

  /* ── Fetch ── */
  const fetchTables = useCallback(async () => {
    const { data, error } = await supabase
      .from('restaurant_tables')
      .select(`
        id, table_number, capacity, status, qr_token, occupied_since, qr_access_enabled,
        sessions(id, status, total_amount, completed_at)
      `)
      .order('table_number', { ascending: true });
    
    if (error) {
      console.error('Error fetching tables:', error);
      setLoading(false);
      return;
    }
    
    if (data) {
      setTables(data as Table[]);
    }
    setLoading(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    fetchTables();

    // Subscribe to realtime database changes for tables and sessions
    const channel = supabase
      .channel('tables-manager-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'restaurant_tables' },
        () => {
          fetchTables();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'sessions' },
        () => {
          fetchTables();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchTables]);

  /* ── Counts ── */
  const counts: Record<StatusFilter, number> = {
    ALL:      tables.length,
    FREE:     tables.filter(t => t.status === 'FREE').length,
    OCCUPIED: tables.filter(t => t.status === 'OCCUPIED').length,
    RESERVED: tables.filter(t => t.status === 'RESERVED').length,
  };

  const filtered = activeFilter === 'ALL' ? tables : tables.filter(t => t.status === activeFilter);

  /* ── Handlers ── */
  const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null); setFormSuccess(false);
    const fd = new FormData(e.currentTarget);
    const res = await createTable({ tableNumber: Number(fd.get('tableNumber')), capacity: Number(fd.get('capacity')) });
    if (res.error) { setFormError(res.error); } else { setFormSuccess(true); await fetchTables(); (e.target as HTMLFormElement).reset(); }
  };

  const handleDelete = async (tableId: string) => {
    if (!confirm('Delete this table?')) return;
    const res = await deleteTable(tableId);
    if (res.error) alert(res.error);
    else setTables(prev => prev.filter(t => t.id !== tableId));
  };

  const handleStatusChange = (tableId: string, prev: string, next: string) => {
    if (prev === next) return;

    // Redirection check for occupied table to free status
    if (prev === 'OCCUPIED' && next === 'FREE') {
      const targetTable = tables.find(t => t.id === tableId);
      const currentSession = targetTable?.sessions?.find(s => s.status === 'ACTIVE' || s.status === 'PAYMENT_PENDING');
      const currentBill = currentSession ? currentSession.total_amount : 0;

      if (currentBill > 0) {
        router.push(`/cashier?tableId=${tableId}`);
        return;
      }
    }

    setUpdatingId(tableId);
    // Optimistic
    setTables(ts => ts.map(t => t.id === tableId ? {
      ...t,
      status: next,
      occupied_since: next === 'OCCUPIED' ? new Date().toISOString() : null,
      sessions: next === 'OCCUPIED' 
        ? [{ id: 'temp', status: 'ACTIVE', total_amount: 0, completed_at: null }, ...(t.sessions || [])]
        : (t.sessions || []).map(s => s.status === 'ACTIVE' || s.status === 'PAYMENT_PENDING' ? { ...s, status: 'COMPLETED', completed_at: new Date().toISOString() } : s)
    } : t));
    
    startTransition(async () => {
      const res = await updateTableStatus(tableId, next);
      if (res.error) {
        // Rollback
        await fetchTables();
        alert(res.error);
      } else {
        await fetchTables();
      }
      setUpdatingId(null);
    });
  };

  const showQr = (table: Table) => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    setActiveQrUrl(`https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(`${origin}/session/${table.qr_token}`)}`);
    setActiveQrTbl(table.table_number);
    setActiveTableToken(table.qr_token);
    setQrModalOpen(true);
  };

  const openPopup = (table: Table) => {
    if (table.status === 'OCCUPIED') setPopupTable(table);
  };

  const handleQrAccessToggle = async (tableId: string, currentValue: boolean) => {
    // Optimistic update
    setTables(ts => ts.map(t => t.id === tableId ? { ...t, qr_access_enabled: !currentValue } : t));
    
    const res = await toggleQrAccess(tableId, !currentValue);
    if (res.error) {
      // Rollback on error and show user-friendly message
      setTables(ts => ts.map(t => t.id === tableId ? { ...t, qr_access_enabled: currentValue } : t));
      if (res.error.includes('column') || res.error.includes('qr_access_enabled')) {
        alert('⚠️ Database migration required!\n\nPlease run the migration file:\ndocs/migrations/add_qr_access_control_to_tables.sql\n\nin your Supabase SQL Editor to enable this feature.');
      } else {
        alert(res.error);
      }
    }
  };

  const handleGlobalToggle = async (enable: boolean) => {
    // Filter out occupied tables
    const eligibleTables = tables.filter(t => t.status !== 'OCCUPIED');
    const occupiedCount = tables.length - eligibleTables.length;

    if (eligibleTables.length === 0) {
      alert('No tables available to update. All tables are currently occupied.');
      return;
    }

    let confirmMessage = `Are you sure you want to ${enable ? 'ENABLE' : 'DISABLE'} QR access for ALL tables?\n\nThis will affect ${eligibleTables.length} table(s).`;
    
    if (occupiedCount > 0) {
      confirmMessage += `\n\n⚠️ Note: ${occupiedCount} occupied table(s) will be skipped to protect active customer sessions.`;
    }

    if (!confirm(confirmMessage)) {
      return;
    }

    setGlobalToggling(true);

    // Optimistic update for eligible tables only
    setTables(ts => ts.map(t => 
      t.status === 'OCCUPIED' ? t : { ...t, qr_access_enabled: enable }
    ));

    // Update only eligible tables in parallel
    const updatePromises = eligibleTables.map(table => toggleQrAccess(table.id, enable));
    const results = await Promise.all(updatePromises);

    // Check for errors
    const errors = results.filter(r => r.error);
    if (errors.length > 0) {
      // Show first error and rollback
      await fetchTables();
      if (errors[0].error?.includes('column') || errors[0].error?.includes('qr_access_enabled')) {
        alert('⚠️ Database migration required!\n\nPlease run the migration file:\ndocs/migrations/add_qr_access_control_to_tables.sql\n\nin your Supabase SQL Editor to enable this feature.');
      } else {
        alert(`Failed to update some tables: ${errors[0].error}`);
      }
    } else {
      // Success - refresh to confirm
      await fetchTables();
      
      // Show success message with details
      let successMsg = `✅ Successfully ${enable ? 'enabled' : 'disabled'} QR access for ${eligibleTables.length} table(s).`;
      if (occupiedCount > 0) {
        successMsg += `\n\n${occupiedCount} occupied table(s) were skipped.`;
      }
      alert(successMsg);
    }

    setGlobalToggling(false);
  };

  /* ── Loading ── */
  if (loading) return (
    <div className="flex items-center justify-center p-20">
      <Loader2 className="w-8 h-8 animate-spin text-zinc-400" />
    </div>
  );

  /* ── Render ── */
  return (
    <div className="p-8 space-y-8 font-sans bg-transparent min-h-screen">

      {/* Page header */}
      <div>
        <h1 className="text-3xl font-black text-zinc-900 tracking-tight">Tables &amp; QR Manager</h1>
        <p className="text-zinc-500 text-sm mt-1.5">Manage table status, bills, generate QR codes, and view session history.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">

        {/* ── Left panel ── */}
        <Card className="border border-zinc-200/50 bg-white rounded-2xl p-6 shadow-none">
          <h2 className="text-xs font-bold text-zinc-900 mb-4 uppercase tracking-wider">Add Dining Table</h2>
          <form onSubmit={handleCreate} className="space-y-4">
            {formError   && <div className="p-3 rounded-xl bg-red-50 text-red-600 text-xs border border-red-100">{formError}</div>}
            {formSuccess && <div className="p-3 rounded-xl bg-emerald-50 text-emerald-600 text-xs border border-emerald-100">Table added!</div>}
            <div className="space-y-2">
              <Label htmlFor="tableNumber" className="text-zinc-700 text-xs font-semibold">Table Number</Label>
              <Input id="tableNumber" name="tableNumber" type="number" placeholder="e.g. 21" required className="rounded-xl border-zinc-200" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="capacity" className="text-zinc-700 text-xs font-semibold">Seating Capacity</Label>
              <Input id="capacity" name="capacity" type="number" placeholder="e.g. 4" required className="rounded-xl border-zinc-200" />
            </div>
            <Button type="submit" className="w-full rounded-xl h-11 font-bold text-xs shadow-none">
              <Plus className="w-4 h-4 mr-2" />Add Table
            </Button>
          </form>

          {/* Global QR Access Control */}
          <div className="mt-6 pt-5 border-t border-zinc-100">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-zinc-500" />
                <h3 className="text-[10px] font-bold text-zinc-700 uppercase tracking-widest">Global QR Access</h3>
              </div>
            </div>
            <p className="text-[10px] text-zinc-500 leading-relaxed mb-3">
              Control QR access for all tables at once. Occupied tables are automatically skipped to protect active customer sessions.
            </p>
            <div className="flex gap-2">
              <Button
                type="button"
                onClick={() => handleGlobalToggle(true)}
                disabled={globalToggling}
                className="flex-1 rounded-xl h-9 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 shadow-none"
              >
                {globalToggling ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5 mr-1.5" />}
                Enable All
              </Button>
              <Button
                type="button"
                onClick={() => handleGlobalToggle(false)}
                disabled={globalToggling}
                variant="outline"
                className="flex-1 rounded-xl h-9 text-xs font-bold border-zinc-200 text-zinc-700 hover:bg-zinc-50 shadow-none"
              >
                {globalToggling ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <X className="w-3.5 h-3.5 mr-1.5" />}
                Disable All
              </Button>
            </div>
          </div>

          {/* Status legend */}
          <div className="mt-8 pt-5 border-t border-zinc-100 space-y-2">
            <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest mb-3">Status Overview</p>
            {(['FREE','OCCUPIED','RESERVED'] as const).map(s => (
              <div key={s} className="flex items-center gap-2.5">
                <span className={`w-2 h-2 rounded-full ${STATUS_STYLES[s].dot}`} />
                <span className="text-xs text-zinc-600 font-medium">{STATUS_STYLES[s].label}</span>
                <span className="ml-auto text-xs font-black text-zinc-800">{counts[s]}</span>
              </div>
            ))}
            <p className="text-[10px] text-zinc-400 pt-2 leading-relaxed">
              Use the custom dropdown on each card to change status. Click an <span className="font-bold text-rose-500">Occupied</span> card to view order and bill details.
            </p>
          </div>
        </Card>

        {/* ── Right grid ── */}
        <div className="lg:col-span-2 space-y-4">

          {/* Filter tabs */}
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="text-xs font-bold text-zinc-900 uppercase tracking-wider">
              Active Seating Map ({filtered.length})
            </h2>
            <div className="flex items-center gap-1 bg-white border border-zinc-200/60 rounded-xl p-1">
              {FILTER_TABS.map(tab => (
                <button
                  key={tab.key}
                  onClick={() => setActiveFilter(tab.key)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all duration-150 flex items-center gap-1.5 ${
                    activeFilter === tab.key
                      ? 'bg-zinc-900 text-white shadow-sm'
                      : 'text-zinc-400 hover:text-zinc-700'
                  }`}
                >
                  {tab.label}
                  {tab.key !== 'ALL' && counts[tab.key] > 0 && (
                    <span className={`w-4 h-4 rounded-full text-[9px] font-black flex items-center justify-center ${
                      activeFilter === tab.key ? 'bg-white/20 text-white' : 'bg-zinc-100 text-zinc-600'
                    }`}>{counts[tab.key]}</span>
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Empty state */}
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <div className="w-12 h-12 rounded-2xl bg-zinc-100 flex items-center justify-center mb-3">
                <Users className="w-5 h-5 text-zinc-300" />
              </div>
              <p className="text-sm font-semibold text-zinc-400">No {activeFilter !== 'ALL' ? activeFilter.toLowerCase() : ''} tables</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {filtered.map(t => {
                const st = STATUS_STYLES[t.status] ?? STATUS_STYLES['FREE'];
                const isUpdating = updatingId === t.id;

                // Bills calculations
                const currentSession = t.sessions?.find(s => s.status === 'ACTIVE' || s.status === 'PAYMENT_PENDING');
                const currentBill = currentSession ? currentSession.total_amount : 0;

                const completedSessions = t.sessions?.filter(s => s.status === 'COMPLETED' || s.status === 'ARCHIVED') || [];
                const prevSession = completedSessions.length > 0 
                  ? [...completedSessions].sort((a,b) => new Date(b.completed_at || '').getTime() - new Date(a.completed_at || '').getTime())[0]
                  : null;
                const prevBill = prevSession ? prevSession.total_amount : 0;

                return (
                  <Card
                    key={t.id}
                    onClick={() => openPopup(t)}
                    className={`border ${st.border} bg-white shadow-none rounded-2xl overflow-hidden transition-all duration-200 ${
                      t.status === 'OCCUPIED' ? 'cursor-pointer hover:shadow-md hover:-translate-y-0.5' : ''
                    }`}
                  >
                    <CardContent className="p-4 space-y-3.5 flex flex-col justify-between h-full min-h-[190px]">
                      
                      {/* Top Row: Title, seats and Dropdown */}
                      <div className="flex justify-between items-start">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-xl font-black text-zinc-900">T-{t.table_number}</span>
                            <a
                              href={`/session/${t.qr_token}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="text-zinc-400 hover:text-zinc-750 dark:hover:text-zinc-300 transition-colors p-0.5"
                              title="Open Customer Ordering Portal"
                            >
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                          <span className="text-[10px] text-zinc-400 font-semibold mt-1 flex items-center gap-1">
                            <Users className="w-3.5 h-3.5" />Seats {t.capacity}
                          </span>
                        </div>

                        {/* Beautiful Custom Dropdown */}
                        <div className="relative" onClick={e => e.stopPropagation()}>
                          {isUpdating ? (
                            <div className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[10px] font-bold ${st.badge}`}>
                              <Loader2 className="w-3 h-3 animate-spin" />
                              {st.label}
                            </div>
                          ) : (
                            <button
                              onClick={() => setOpenDropdownId(openDropdownId === t.id ? null : t.id)}
                              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-all cursor-pointer select-none active:scale-95 border-zinc-200/50 ${st.badge}`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
                              {st.label}
                              <ChevronDown className="w-2.5 h-2.5 opacity-60" />
                            </button>
                          )}

                          {openDropdownId === t.id && (
                            <>
                              {/* Overlay click catcher to close */}
                              <div className="fixed inset-0 z-10" onClick={() => setOpenDropdownId(null)} />
                              <div className="absolute right-0 mt-1.5 w-28 bg-white border border-zinc-200/80 rounded-xl shadow-lg py-1 z-20 animate-in fade-in slide-in-from-top-1 duration-150">
                                {(['FREE', 'OCCUPIED', 'RESERVED'] as const).map(statusVal => {
                                  const valSt = STATUS_STYLES[statusVal];
                                  return (
                                    <button
                                      key={statusVal}
                                      onClick={() => {
                                        setOpenDropdownId(null);
                                        handleStatusChange(t.id, t.status, statusVal);
                                      }}
                                      className={`w-full flex items-center gap-2 px-3 py-1.5 text-[10px] font-bold hover:bg-zinc-50 transition-colors text-left ${
                                        t.status === statusVal ? 'text-zinc-900 font-extrabold bg-zinc-50/50' : 'text-zinc-500'
                                      }`}
                                    >
                                      <span className={`w-1.5 h-1.5 rounded-full ${valSt.dot}`} />
                                      {valSt.label}
                                    </button>
                                  );
                                })}
                              </div>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Middle: Bills In 2 Rows */}
                      <div className="border-t border-zinc-100 pt-3 space-y-1.5 text-[11px] font-semibold">
                        <div className="flex justify-between items-center text-zinc-500">
                          <span>Current Bill:</span>
                          <span className={t.status === 'OCCUPIED' ? 'text-rose-600 font-extrabold' : 'text-zinc-400 font-medium'}>
                            {t.status === 'OCCUPIED' ? fmt(currentBill) : '—'}
                          </span>
                        </div>
                        <div className="flex justify-between items-center text-zinc-500">
                          <span>Previous Bill:</span>
                          <span className="text-zinc-600">{prevBill > 0 ? fmt(prevBill) : '—'}</span>
                        </div>
                      </div>

                      {/* QR Access Control Toggle */}
                      <div 
                        className="flex justify-between items-center border-t border-zinc-100 pt-3"
                        onClick={e => e.stopPropagation()}
                      >
                        <div className="flex items-center gap-1.5">
                          <ShieldCheck className="w-3.5 h-3.5 text-zinc-400" />
                          <span className="text-[10px] font-semibold text-zinc-600">QR Access</span>
                        </div>
                        <div className="flex items-center gap-2">
                          {t.status === 'OCCUPIED' ? (
                            <span className="text-[9px] font-bold text-amber-600 italic">
                              Locked (Table Occupied)
                            </span>
                          ) : (
                            <>
                              <span className={`text-[10px] font-bold ${(t.qr_access_enabled ?? true) ? 'text-emerald-600' : 'text-zinc-400'}`}>
                                {(t.qr_access_enabled ?? true) ? 'Enabled' : 'Disabled'}
                              </span>
                              <Switch
                                checked={t.qr_access_enabled ?? true}
                                onCheckedChange={() => handleQrAccessToggle(t.id, t.qr_access_enabled ?? true)}
                              />
                            </>
                          )}
                        </div>
                      </div>

                      {/* Bottom actions row */}
                      <div className="flex gap-2 border-t border-zinc-100 pt-3" onClick={e => e.stopPropagation()}>
                        <Button
                          variant="outline" size="sm"
                          onClick={() => showQr(t)}
                          className="flex-1 rounded-xl h-9 text-[10px] font-bold border-zinc-200"
                        >
                          <QrCode className="w-3.5 h-3.5 mr-1" />View QR
                        </Button>
                        <Button
                          variant="ghost" size="icon"
                          onClick={() => handleDelete(t.id)}
                          className="rounded-xl w-9 h-9 text-red-400 hover:bg-red-50 shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ── OCCUPIED Popup ── */}
      {popupTable && <TablePopup table={popupTable} onClose={() => setPopupTable(null)} onDeleted={fetchTables} />}

      {/* ── QR Dialog ── */}
       {activeQrTbl !== null && (
        <Dialog open={qrModalOpen} onOpenChange={setQrModalOpen}>
          <DialogContent className="max-w-xs bg-white p-6 rounded-2xl text-center flex flex-col items-center gap-4">
            <DialogHeader>
              <DialogTitle className="text-base font-bold">Table {activeQrTbl} QR Code</DialogTitle>
              <DialogDescription className="text-xs">Scan or copy the ordering portal URL.</DialogDescription>
            </DialogHeader>
            <div className="border p-2 bg-white rounded-2xl">
              <Image src={activeQrUrl} alt={`Table ${activeQrTbl} QR`} unoptimized width={192} height={192} className="w-48 h-48" />
            </div>
            
            {(() => {
              const tableUrl = typeof window !== 'undefined' ? `${window.location.origin}/session/${activeTableToken}` : '';
              return (
                <div className="w-full space-y-2 mt-1">
                  <div className="flex gap-1.5 items-center w-full bg-zinc-50 border border-zinc-200/60 p-2.5 rounded-xl text-[10px] break-all font-mono select-all text-left relative">
                    <span className="flex-1 select-all">{tableUrl}</span>
                    <button
                      type="button"
                      title="Copy Link"
                      onClick={() => {
                        navigator.clipboard.writeText(tableUrl);
                        alert('Table portal link copied to clipboard!');
                      }}
                      className="text-zinc-500 hover:text-zinc-800 transition-colors p-1 rounded hover:bg-zinc-200 shrink-0 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <a
                    href={tableUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[10px] text-zinc-500 hover:text-zinc-800 flex items-center justify-center gap-1 font-bold underline"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> Open Ordering Portal
                  </a>
                </div>
              );
            })()}

            <div className="flex gap-2 w-full pt-2">
              <Button onClick={() => window.print()} className="flex-1 rounded-xl h-10 font-bold gap-1 text-xs">
                <Printer className="w-3.5 h-3.5" />Print QR
              </Button>
              <Button variant="outline" onClick={() => setQrModalOpen(false)} className="rounded-xl h-10 font-bold text-xs px-3 border-zinc-200">
                Close
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
