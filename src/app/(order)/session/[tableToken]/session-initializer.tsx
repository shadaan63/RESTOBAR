'use client';

import { useEffect } from 'react';
import { useCartStore } from '@/stores/useCartStore';

interface SessionStoreInitializerProps {
  tableId: string;
  restaurantId: string;
  tableNumber: string;
  tableToken: string;
  sessionId: string;
}

export default function SessionStoreInitializer({
  tableId,
  restaurantId,
  tableNumber,
  tableToken,
  sessionId,
}: SessionStoreInitializerProps) {
  useEffect(() => {
    localStorage.setItem('resto_table_id', tableId);
    localStorage.setItem('resto_restaurant_id', restaurantId);
    localStorage.setItem('resto_table_number', tableNumber);
    localStorage.setItem('resto_table_token', tableToken);
    localStorage.setItem('resto_session_id', sessionId);

    // Scope the cart to this dining session. If this is a different session
    // than the one the cart was last built for (a different table, or the
    // same table re-occupied after being freed), wipe any leftover items so
    // nothing bleeds across tables/sessions. Same session (e.g. a page
    // refresh) leaves the cart untouched.
    useCartStore.getState().syncSession(sessionId);
  }, [tableId, restaurantId, tableNumber, tableToken, sessionId]);

  return null;
}
