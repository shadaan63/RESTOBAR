import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createSession } from '../../create-session';
import { placeOrder } from '../../place-order';
import { requestBill } from '../../request-bill';
import { processPayment } from '../../process-payment';
import { createMockSupabaseClient, mockDbSuccess } from '@/__tests__/helpers/mock-supabase';
import { createClient } from '@/utils/supabase/server';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';

/**
 * Integration Test: Complete Order-to-Payment Flow
 * 
 * This test walks through the entire customer dining experience:
 * 1. Customer scans QR code and creates session
 * 2. Customer places order with menu items
 * 3. Customer requests final bill
 * 4. Staff processes payment and closes session
 * 
 * Verifies:
 * - Session total is correctly calculated
 * - Table status transitions correctly (FREE → OCCUPIED → FREE)
 * - Payment record matches order totals
 * - Session status transitions (ACTIVE → PAYMENT_PENDING → COMPLETED)
 */

vi.mock('@/utils/supabase/server', () => ({ createClient: vi.fn() }));
vi.mock('@supabase/ssr', () => ({ createServerClient: vi.fn() }));
vi.mock('next/headers', () => ({ cookies: vi.fn() }));

describe('Integration: Order-to-Payment Flow', () => {
  let mockSupabase: ReturnType<typeof createMockSupabaseClient>;
  let mockCookies: any;

  // Test data
  const tableId = 'table-123';
  const tableToken = 'qr-token-abc123';
  const restaurantId = 'restaurant-456';
  const sessionId = 'session-789';
  const customerToken = 'cust_abc123def456';
  const orderId = 'order-101';
  const paymentId = 'payment-202';

  const menuItems = [
    { id: 'item-1', name: 'Margherita Pizza', price: 15.99 },
    { id: 'item-2', name: 'Caesar Salad', price: 8.99 },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    mockSupabase = createMockSupabaseClient();
    
    mockCookies = {
      get: vi.fn(),
      set: vi.fn(),
      getAll: vi.fn().mockReturnValue([]),
    };
    
    vi.mocked(createClient).mockResolvedValue(mockSupabase.client as any);
    vi.mocked(createServerClient).mockReturnValue(mockSupabase.client as any);
    vi.mocked(cookies).mockResolvedValue(mockCookies as any);
  });

  describe('Complete happy path flow', () => {
    it('should successfully complete entire order-to-payment journey', async () => {
      // ===== STEP 1: Create Session =====
      // Customer scans QR code at table
      mockSupabase.mocks.single
        .mockResolvedValueOnce(mockDbSuccess({
          id: tableId,
          status: 'FREE',
          qr_access_enabled: true,
          table_number: 5,
          restaurant_id: restaurantId,
        }))
        .mockResolvedValueOnce(mockDbSuccess({ id: sessionId }));

      mockSupabase.mocks.maybeSingle.mockResolvedValueOnce(mockDbSuccess(null));
      mockSupabase.mocks.update.mockResolvedValue(mockDbSuccess({}));

      const formData = new FormData();
      formData.append('customerName', 'John Doe');
      formData.append('tableToken', tableToken);

      const sessionResult = await createSession(null, formData);

      expect(sessionResult.success).toBe(true);
      expect(sessionResult.sessionId).toBe(sessionId);
      
      // Verify table was set to OCCUPIED
      expect(mockSupabase.mocks.update).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'OCCUPIED' })
      );

      // Verify httpOnly cookie was set
      expect(mockCookies.set).toHaveBeenCalledWith(
        'resto_customer_token',
        expect.stringContaining('cust_'),
        expect.objectContaining({ httpOnly: true })
      );

      // ===== STEP 2: Place Order =====
      // Customer browses menu and places order
      vi.clearAllMocks();
      mockCookies.get.mockReturnValue({ value: customerToken });

      // Mock session lookup
      mockSupabase.mocks.single
        .mockResolvedValueOnce(mockDbSuccess({
          id: sessionId,
          table_id: tableId,
          restaurant_id: restaurantId,
        }))
        .mockResolvedValueOnce(mockDbSuccess({ id: orderId }));

      // Mock menu items price verification
      mockSupabase.mocks.select.mockResolvedValueOnce(
        mockDbSuccess(menuItems)
      );

      // Mock restaurant tax rate
      mockSupabase.mocks.single.mockResolvedValueOnce(
        mockDbSuccess({ tax_percentage: 10 })
      );

      // Mock order items insertion
      mockSupabase.mocks.insert.mockResolvedValueOnce(mockDbSuccess({}));

      // Mock RPC calls
      mockSupabase.mocks.rpc.mockResolvedValue(mockDbSuccess({}));

      const orderResult = await placeOrder({
        items: [
          { menu_item_id: 'item-1', item_name: 'Pizza', quantity: 2 },
          { menu_item_id: 'item-2', item_name: 'Salad', quantity: 1 },
        ],
        notes: 'No onions please',
      });

      expect(orderResult.success).toBe(true);
      expect(orderResult.orderId).toBe(orderId);

      // Verify order was created with server-calculated prices
      // Subtotal: (15.99 * 2) + (8.99 * 1) = 40.97
      // Tax: 40.97 * 0.10 = 4.10
      // Total: 45.07
      expect(mockSupabase.mocks.insert).toHaveBeenCalledWith(
        expect.objectContaining({
          subtotal: 40.97,
          tax: 4.10,
          total: 45.07,
          status: 'PLACED',
          special_notes: 'No onions please',
        })
      );

      // Verify session total was incremented atomically
      expect(mockSupabase.mocks.rpc).toHaveBeenCalledWith('increment_session_total', {
        p_session_id: sessionId,
        p_amount: 45.07,
      });

      // Verify table was set to OCCUPIED
      expect(mockSupabase.mocks.rpc).toHaveBeenCalledWith('set_table_occupied', {
        p_table_id: tableId,
      });

      // ===== STEP 3: Request Bill =====
      // Customer finishes meal and requests bill
      vi.clearAllMocks();
      mockSupabase.mocks.update.mockResolvedValueOnce(mockDbSuccess({}));

      const billResult = await requestBill(sessionId);

      expect(billResult.success).toBe(true);

      // Verify session status changed to PAYMENT_PENDING
      expect(mockSupabase.mocks.update).toHaveBeenCalledWith({
        status: 'PAYMENT_PENDING',
      });
      expect(mockSupabase.mocks.eq).toHaveBeenCalledWith('id', sessionId);

      // ===== STEP 4: Process Payment =====
      // Staff processes payment at counter
      vi.clearAllMocks();

      // Mock session lookup
      mockSupabase.mocks.single
        .mockResolvedValueOnce(mockDbSuccess({
          table_id: tableId,
          restaurant_id: restaurantId,
        }))
        .mockResolvedValueOnce(mockDbSuccess({ id: paymentId }));

      // Mock session and table updates
      mockSupabase.mocks.update.mockResolvedValue(mockDbSuccess({}));

      const paymentResult = await processPayment({
        sessionId,
        paymentMethod: 'CASH',
        amount: 45.07,
      });

      expect(paymentResult.success).toBe(true);
      expect(paymentResult.paymentId).toBe(paymentId);

      // Verify payment record was created
      expect(mockSupabase.mocks.insert).toHaveBeenCalledWith(
        expect.objectContaining({
          session_id: sessionId,
          total: 45.07,
          payment_method: 'CASH',
          status: 'SUCCESS',
          paid_at: expect.any(String),
        })
      );

      // Verify session was marked COMPLETED
      expect(mockSupabase.mocks.update).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'COMPLETED',
          completed_at: expect.any(String),
        })
      );

      // Verify table was freed
      expect(mockSupabase.mocks.update).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'FREE',
          occupied_since: null,
        })
      );
    });
  });

  describe('Flow with multiple orders', () => {
    it('should handle multiple orders before payment', async () => {
      // Session creation
      mockSupabase.mocks.single
        .mockResolvedValueOnce(mockDbSuccess({
          id: tableId,
          status: 'FREE',
          qr_access_enabled: true,
          table_number: 5,
          restaurant_id: restaurantId,
        }))
        .mockResolvedValueOnce(mockDbSuccess({ id: sessionId }));

      mockSupabase.mocks.maybeSingle.mockResolvedValueOnce(mockDbSuccess(null));
      mockSupabase.mocks.update.mockResolvedValue(mockDbSuccess({}));

      const formData = new FormData();
      formData.append('customerName', 'Jane Doe');
      formData.append('tableToken', tableToken);

      await createSession(null, formData);

      // First order
      vi.clearAllMocks();
      mockCookies.get.mockReturnValue({ value: customerToken });
      
      mockSupabase.mocks.single
        .mockResolvedValueOnce(mockDbSuccess({ id: sessionId, table_id: tableId, restaurant_id: restaurantId }))
        .mockResolvedValueOnce(mockDbSuccess({ tax_percentage: 10 }))
        .mockResolvedValueOnce(mockDbSuccess({ id: 'order-1' }));

      mockSupabase.mocks.select.mockResolvedValueOnce(
        mockDbSuccess([{ id: 'item-1', name: 'Pizza', price: 20 }])
      );
      mockSupabase.mocks.insert.mockResolvedValueOnce(mockDbSuccess({}));
      mockSupabase.mocks.rpc.mockResolvedValue(mockDbSuccess({}));

      const order1 = await placeOrder({
        items: [{ menu_item_id: 'item-1', item_name: 'Pizza', quantity: 1 }],
      });

      expect(order1.success).toBe(true);
      // First order: 20 + (20 * 0.10) = 22
      expect(mockSupabase.mocks.rpc).toHaveBeenCalledWith('increment_session_total', {
        p_session_id: sessionId,
        p_amount: 22,
      });

      // Second order
      vi.clearAllMocks();
      
      mockSupabase.mocks.single
        .mockResolvedValueOnce(mockDbSuccess({ id: sessionId, table_id: tableId, restaurant_id: restaurantId }))
        .mockResolvedValueOnce(mockDbSuccess({ tax_percentage: 10 }))
        .mockResolvedValueOnce(mockDbSuccess({ id: 'order-2' }));

      mockSupabase.mocks.select.mockResolvedValueOnce(
        mockDbSuccess([{ id: 'item-2', name: 'Dessert', price: 10 }])
      );
      mockSupabase.mocks.insert.mockResolvedValueOnce(mockDbSuccess({}));
      mockSupabase.mocks.rpc.mockResolvedValue(mockDbSuccess({}));

      const order2 = await placeOrder({
        items: [{ menu_item_id: 'item-2', item_name: 'Dessert', quantity: 1 }],
      });

      expect(order2.success).toBe(true);
      // Second order: 10 + (10 * 0.10) = 11
      expect(mockSupabase.mocks.rpc).toHaveBeenCalledWith('increment_session_total', {
        p_session_id: sessionId,
        p_amount: 11,
      });

      // Final payment should cover both orders: 22 + 11 = 33
      vi.clearAllMocks();
      
      mockSupabase.mocks.single
        .mockResolvedValueOnce(mockDbSuccess({ table_id: tableId, restaurant_id: restaurantId }))
        .mockResolvedValueOnce(mockDbSuccess({ id: paymentId }));
      mockSupabase.mocks.update.mockResolvedValue(mockDbSuccess({}));

      const payment = await processPayment({
        sessionId,
        paymentMethod: 'CARD',
        amount: 33,
      });

      expect(payment.success).toBe(true);
      expect(mockSupabase.mocks.insert).toHaveBeenCalledWith(
        expect.objectContaining({ total: 33, payment_method: 'CARD' })
      );
    });
  });

  describe('Error recovery scenarios', () => {
    it('should handle order failure without breaking session', async () => {
      // Create session successfully
      mockSupabase.mocks.single
        .mockResolvedValueOnce(mockDbSuccess({
          id: tableId,
          status: 'FREE',
          qr_access_enabled: true,
          table_number: 5,
          restaurant_id: restaurantId,
        }))
        .mockResolvedValueOnce(mockDbSuccess({ id: sessionId }));

      mockSupabase.mocks.maybeSingle.mockResolvedValueOnce(mockDbSuccess(null));
      mockSupabase.mocks.update.mockResolvedValue(mockDbSuccess({}));

      const formData = new FormData();
      formData.append('customerName', 'John Doe');
      formData.append('tableToken', tableToken);

      const sessionResult = await createSession(null, formData);
      expect(sessionResult.success).toBe(true);

      // Attempt to place order but order insertion fails
      vi.clearAllMocks();
      mockCookies.get.mockReturnValue({ value: customerToken });
      
      mockSupabase.mocks.single
        .mockResolvedValueOnce(mockDbSuccess({ id: sessionId, table_id: tableId, restaurant_id: restaurantId }))
        .mockResolvedValueOnce(mockDbSuccess({ tax_percentage: 10 }))
        .mockRejectedValueOnce(new Error('Database error'));

      mockSupabase.mocks.select.mockResolvedValueOnce(
        mockDbSuccess([{ id: 'item-1', name: 'Pizza', price: 20 }])
      );

      const orderResult = await placeOrder({
        items: [{ menu_item_id: 'item-1', item_name: 'Pizza', quantity: 1 }],
      });

      expect(orderResult.success).toBeUndefined();
      expect(orderResult.error).toBe('An unexpected error occurred. Please try again.');

      // Session should still be valid - customer can retry
      // Verify session wasn't closed
      expect(mockSupabase.mocks.update).not.toHaveBeenCalledWith(
        expect.objectContaining({ status: 'COMPLETED' })
      );
    });

    it('should handle payment failure gracefully', async () => {
      // Mock session lookup succeeds
      mockSupabase.mocks.single.mockResolvedValueOnce(
        mockDbSuccess({ table_id: tableId, restaurant_id: restaurantId })
      );

      // Payment insertion fails
      mockSupabase.mocks.single.mockResolvedValueOnce(
        mockDbSuccess(null) // No payment ID returned
      );

      const result = await processPayment({
        sessionId,
        paymentMethod: 'CASH',
        amount: 50,
      });

      expect(result.success).toBeUndefined();
      expect(result.error).toBe('Failed to process payment. Please try again.');

      // Verify session and table weren't modified
      expect(mockSupabase.mocks.update).not.toHaveBeenCalled();
    });
  });

  describe('Session reuse scenario', () => {
    it('should allow returning customer to join existing session', async () => {
      const existingSessionId = 'existing-session-123';
      const existingToken = 'cust_existing456';

      // Mock table with existing active session
      mockSupabase.mocks.single.mockResolvedValueOnce(
        mockDbSuccess({
          id: tableId,
          status: 'OCCUPIED',
          qr_access_enabled: true,
          table_number: 5,
          restaurant_id: restaurantId,
        })
      );

      // Mock existing session found
      mockSupabase.mocks.maybeSingle.mockResolvedValueOnce(
        mockDbSuccess({
          id: existingSessionId,
          customer_token: existingToken,
        })
      );

      const formData = new FormData();
      formData.append('customerName', 'Jane Doe');
      formData.append('tableToken', tableToken);

      const result = await createSession(null, formData);

      expect(result.success).toBe(true);
      expect(result.sessionId).toBe(existingSessionId);

      // Should not create new session
      expect(mockSupabase.mocks.insert).not.toHaveBeenCalled();

      // Should reuse existing token
      expect(mockCookies.set).toHaveBeenCalledWith(
        'resto_customer_token',
        existingToken,
        expect.any(Object)
      );
    });
  });
});
