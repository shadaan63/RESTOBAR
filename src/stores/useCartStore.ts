import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface CartItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
  imageUrl?: string;
  notes?: string;
}

interface CartState {
  items: CartItem[];
  // The dining-session id the current cart belongs to. A session runs from
  // the moment a table is marked OCCUPIED (customer scans QR / staff seats a
  // walk-in) until it's marked FREE (updateTableStatus deletes or completes
  // the `sessions` row). Every new occupancy period gets a brand-new session
  // id, whether it's the same table re-opened or a different table.
  sessionId: string | null;
  addItem: (item: Omit<CartItem, 'quantity' | 'notes'>) => void;
  removeItem: (id: string) => void;
  updateQuantity: (id: string, quantity: number) => void;
  updateNotes: (id: string, notes: string) => void;
  clearCart: () => void;
  // Call this whenever a table-session page mounts. If the incoming
  // sessionId differs from the one the cart was last scoped to (a different
  // table, or the same table re-occupied after being freed), the cart is
  // wiped -- nothing should carry over across sessions. If it's the first
  // time (sessionId was null) or the same session as before, the existing
  // cart is left untouched so a refresh/remount on the same session doesn't
  // lose items.
  syncSession: (sessionId: string) => void;
}

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],
      sessionId: null,
      addItem: (item) =>
        set((state) => {
          const existingIndex = state.items.findIndex((i) => i.id === item.id);
          if (existingIndex >= 0) {
            const newItems = [...state.items];
            newItems[existingIndex].quantity += 1;
            return { items: newItems };
          }
          return { items: [...state.items, { ...item, quantity: 1, notes: '' }] };
        }),
      removeItem: (id) =>
        set((state) => ({
          items: state.items.filter((item) => item.id !== id),
        })),
      updateQuantity: (id, quantity) =>
        set((state) => {
          if (quantity <= 0) {
            return { items: state.items.filter((item) => item.id !== id) };
          }
          return {
            items: state.items.map((item) =>
              item.id === id ? { ...item, quantity } : item
            ),
          };
        }),
      updateNotes: (id, notes) =>
        set((state) => ({
          items: state.items.map((item) =>
            item.id === id ? { ...item, notes } : item
          ),
        })),
      clearCart: () => set({ items: [] }),
      syncSession: (sessionId) => {
        const current = get().sessionId;
        if (current !== sessionId) {
          set({ sessionId, items: [] });
        }
      },
    }),
    {
      name: 'resto-cart-storage',
    }
  )
);
