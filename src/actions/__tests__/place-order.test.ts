import { describe, it, expect, vi, beforeEach } from 'vitest';
import { placeOrder } from '../place-order';
import { createMockSupabaseClient, mockDbSuccess, mockDbError } from '@/__tests__/helpers/mock-supabase';
import { createClient } from '@/utils/supabase/server';
import { cookies } from 'next/headers';

// Mock the Supabase server client and Next.js cookies
vi.mock('@/utils/supabase/server', () => ({
  createClient: vi.fn(),
}));

vi.mock('next/headers', () => ({
  cookies: vi.fn(),
}));

describe('placeOrder action', () => {
  let mockSupabase: ReturnType<typeof createMockSupabaseClient>;
  let mockCookies: any;

  beforeEach(() => {
    vi.clearAllMocks();
    mockSupabase = createMockSupabaseClient();
    
    // Mock cookies
    mockCookies = {
      get: vi.fn().mockReturnValue({ value: 'customer-token-123' }),
    };
    
    vi.mocked(createClient).mockResolvedValue(mockSupabase.client as any);
    vi.mocked(cookies).mockResolvedValue(mockCookies as any);
  });

  describe('validation', () => {
    it('should reject invalid menu_item_id format', async () => {
      const result = await placeOrder({
        items: [
          {
            menu_item_id: 'not-a-uuid',
            item_name: 'Pizza',
            quantity: 1,
          },
        ],
      });

      expect(result.success).toBeUndefined();
      expect(result.error).toContain('Invalid UUID');
    });

    it('should reject non-positive quantity', async () => {
      const result = await placeOrder({
        items: [
          {
            menu_item_id: '550e8400-e29b-41d4-a716-446655440000',
            item_name: 'Pizza',
            quantity: 0,
          },
        ],
      });

      expect(result.success).toBeUndefined();
      expect(result.error).toBeDefined();
    });

    it('should reject negative quantity', async () => {
      const result = await placeOrder({
        items: [
          {
            menu_item_id: '550e8400-e29b-41d4-a716-446655440000',
            item_name: 'Pizza',
            quantity: -5,
          },
        ],
      });

      expect(result.success).toBeUndefined();
      expect(result.error).toBeDefined();
    });

    it('should reject empty items array', async () => {
      const result = await placeOrder({
        items: [],
      });

      expect(result.success).toBeUndefined();
      expect(result.error).toBeDefined();
    });
  });

  describe('authentication', () => {
    it('should reject request without customer token cookie', async () => {
      mockCookies.get.mockReturnValueOnce(undefined);

      const result = await placeOrder({
        items: [
          {
            menu_item_id: '550e8400-e29b-41d4-a716-446655440000',
            item_name: 'Pizza',
            quantity: 1,
          },
        ],
      });

      expect(result.success).toBeUndefined();
      expect(result.error).toBe('Active session not found. Please scan the QR code again.');
    });

    it('should reject when session not found for token', async () => {
      mockSupabase.mocks.single.mockResolvedValueOnce(
        mockDbError('Session not found')
      );

      const result = await placeOrder({
        items: [
          {
            menu_item_id: '550e8400-e29b-41d4-a716-446655440000',
            item_name: 'Pizza',
            quantity: 1,
          },
        ],
      });

      expect(result.success).toBeUndefined();
      expect(result.error).toBe('Active session not found. Please scan the QR code again.');
    });
  });

  describe('server-side price verification', () => {
    it('should use database prices instead of client-supplied prices', async () => {
      const sessionId = 'session-123';
      const orderId = 'order-456';
      
      // Mock session lookup
      mockSupabase.mocks.single.mockResolvedValueOnce(
        mockDbSuccess({
          id: sessionId,
          table_id: 'table-1',
          restaurant_id: 'restaurant-1',
        })
      );

      // Mock menu items fetch - database price is 15.99, client tried to send 0.01
      mockSupabase.mocks.select.mockResolvedValueOnce(
        mockDbSuccess([
          { id: 'item-1', name: 'Pizza', price: 15.99 },
        ])
      );

      // Mock restaurant tax rate
      mockSupabase.mocks.single.mockResolvedValueOnce(
        mockDbSuccess({ tax_percentage: 10 })
      );

      // Mock order insertion
      mockSupabase.mocks.single.mockResolvedValueOnce(
        mockDbSuccess({ id: orderId })
      );

      // Mock order items insertion
      mockSupabase.mocks.insert.mockResolvedValueOnce(mockDbSuccess({}));

      // Mock RPC calls
      mockSupabase.mocks.rpc.mockResolvedValue(mockDbSuccess({}));

      const result = await placeOrder({
        items: [
          {
            menu_item_id: 'item-1',
            item_name: 'Pizza',
            quantity: 2,
          },
        ],
      });

      expect(result.success).toBe(true);
      expect(result.orderId).toBe(orderId);

      // Verify the order was created with database prices (15.99 * 2 = 31.98)
      // Tax: 31.98 * 0.10 = 3.20, Total: 35.18
      expect(mockSupabase.mocks.insert).toHaveBeenCalledWith(
        expect.objectContaining({
          subtotal: 31.98,
          tax: 3.20,
          total: 35.18,
        })
      );
    });

    it('should reject when menu items not found in database', async () => {
      // Mock session lookup
      mockSupabase.mocks.single.mockResolvedValueOnce(
        mockDbSuccess({
          id: 'session-123',
          table_id: 'table-1',
          restaurant_id: 'restaurant-1',
        })
      );

      // Mock empty menu items response
      mockSupabase.mocks.select.mockResolvedValueOnce(
        mockDbSuccess([])
      );

      mockSupabase.mocks.single.mockResolvedValueOnce(
        mockDbSuccess({ tax_percentage: 5 })
      );

      const result = await placeOrder({
        items: [
          {
            menu_item_id: '550e8400-e29b-41d4-a716-446655440000',
            item_name: 'Pizza',
            quantity: 1,
          },
        ],
      });

      expect(result.success).toBeUndefined();
      expect(result.error).toBe('Failed to verify menu item prices. Please try again.');
    });

    it('should reject when not all requested items exist', async () => {
      // Mock session lookup
      mockSupabase.mocks.single.mockResolvedValueOnce(
        mockDbSuccess({
          id: 'session-123',
          table_id: 'table-1',
          restaurant_id: 'restaurant-1',
        })
      );

      // Mock partial menu items response (only 1 out of 2 items found)
      mockSupabase.mocks.select.mockResolvedValueOnce(
        mockDbSuccess([
          { id: 'item-1', name: 'Pizza', price: 15.99 },
        ])
      );

      mockSupabase.mocks.single.mockResolvedValueOnce(
        mockDbSuccess({ tax_percentage: 5 })
      );

      const result = await placeOrder({
        items: [
          {
            menu_item_id: 'item-1',
            item_name: 'Pizza',
            quantity: 1,
          },
          {
            menu_item_id: 'item-2',
            item_name: 'Burger',
            quantity: 1,
          },
        ],
      });

      expect(result.success).toBeUndefined();
      expect(result.error).toBe('One or more menu items not found in database.');
    });
  });

  describe('happy path', () => {
    it('should successfully place order with single item', async () => {
      const sessionId = 'session-123';
      const orderId = 'order-456';

      // Mock session lookup
      mockSupabase.mocks.single
        .mockResolvedValueOnce(mockDbSuccess({
          id: sessionId,
          table_id: 'table-1',
          restaurant_id: 'restaurant-1',
        }));

      // Mock menu items and tax
      mockSupabase.mocks.select.mockResolvedValueOnce(
        mockDbSuccess([
          { id: 'item-1', name: 'Pizza', price: 20 },
        ])
      );
      mockSupabase.mocks.single
        .mockResolvedValueOnce(mockDbSuccess({ tax_percentage: 5 }))
        .mockResolvedValueOnce(mockDbSuccess({ id: orderId }));

      // Mock order items insertion
      mockSupabase.mocks.insert.mockResolvedValueOnce(mockDbSuccess({}));

      // Mock RPC calls
      mockSupabase.mocks.rpc.mockResolvedValue(mockDbSuccess({}));

      const result = await placeOrder({
        items: [
          {
            menu_item_id: 'item-1',
            item_name: 'Pizza',
            quantity: 1,
          },
        ],
        notes: 'Extra cheese please',
      });

      expect(result.success).toBe(true);
      expect(result.orderId).toBe(orderId);
      expect(result.error).toBeUndefined();
    });

    it('should successfully place order with multiple items', async () => {
      const sessionId = 'session-123';
      const orderId = 'order-456';

      mockSupabase.mocks.single
        .mockResolvedValueOnce(mockDbSuccess({
          id: sessionId,
          table_id: 'table-1',
          restaurant_id: 'restaurant-1',
        }));

      mockSupabase.mocks.select.mockResolvedValueOnce(
        mockDbSuccess([
          { id: 'item-1', name: 'Pizza', price: 20 },
          { id: 'item-2', name: 'Burger', price: 15 },
        ])
      );
      mockSupabase.mocks.single
        .mockResolvedValueOnce(mockDbSuccess({ tax_percentage: 10 }))
        .mockResolvedValueOnce(mockDbSuccess({ id: orderId }));

      mockSupabase.mocks.insert.mockResolvedValueOnce(mockDbSuccess({}));
      mockSupabase.mocks.rpc.mockResolvedValue(mockDbSuccess({}));

      const result = await placeOrder({
        items: [
          { menu_item_id: 'item-1', item_name: 'Pizza', quantity: 2 },
          { menu_item_id: 'item-2', item_name: 'Burger', quantity: 1 },
        ],
      });

      expect(result.success).toBe(true);
      // Subtotal: (20*2) + (15*1) = 55, Tax: 55*0.10 = 5.5, Total: 60.5
      expect(mockSupabase.mocks.insert).toHaveBeenCalledWith(
        expect.objectContaining({
          subtotal: 55,
          tax: 5.5,
          total: 60.5,
        })
      );
    });

    it('should handle orders without special notes', async () => {
      mockSupabase.mocks.single
        .mockResolvedValueOnce(mockDbSuccess({
          id: 'session-123',
          table_id: 'table-1',
          restaurant_id: 'restaurant-1',
        }));

      mockSupabase.mocks.select.mockResolvedValueOnce(
        mockDbSuccess([{ id: 'item-1', name: 'Pizza', price: 20 }])
      );
      mockSupabase.mocks.single
        .mockResolvedValueOnce(mockDbSuccess({ tax_percentage: 5 }))
        .mockResolvedValueOnce(mockDbSuccess({ id: 'order-456' }));

      mockSupabase.mocks.insert.mockResolvedValueOnce(mockDbSuccess({}));
      mockSupabase.mocks.rpc.mockResolvedValue(mockDbSuccess({}));

      const result = await placeOrder({
        items: [
          { menu_item_id: 'item-1', item_name: 'Pizza', quantity: 1 },
        ],
      });

      expect(result.success).toBe(true);
      expect(mockSupabase.mocks.insert).toHaveBeenCalledWith(
        expect.objectContaining({
          special_notes: '',
        })
      );
    });
  });

  describe('error handling', () => {
    it('should return error when order insertion fails', async () => {
      mockSupabase.mocks.single
        .mockResolvedValueOnce(mockDbSuccess({
          id: 'session-123',
          table_id: 'table-1',
          restaurant_id: 'restaurant-1',
        }));

      mockSupabase.mocks.select.mockResolvedValueOnce(
        mockDbSuccess([{ id: 'item-1', name: 'Pizza', price: 20 }])
      );
      mockSupabase.mocks.single
        .mockResolvedValueOnce(mockDbSuccess({ tax_percentage: 5 }))
        .mockResolvedValueOnce(mockDbError('Order insertion failed'));

      const result = await placeOrder({
        items: [
          { menu_item_id: 'item-1', item_name: 'Pizza', quantity: 1 },
        ],
      });

      expect(result.success).toBeUndefined();
      expect(result.error).toBe('Failed to place order in kitchen queue. Please try again.');
      expect(result.error).not.toContain('Order insertion failed'); // Sanitized
    });

    it('should rollback order when order items insertion fails', async () => {
      const orderId = 'order-456';

      mockSupabase.mocks.single
        .mockResolvedValueOnce(mockDbSuccess({
          id: 'session-123',
          table_id: 'table-1',
          restaurant_id: 'restaurant-1',
        }));

      mockSupabase.mocks.select.mockResolvedValueOnce(
        mockDbSuccess([{ id: 'item-1', name: 'Pizza', price: 20 }])
      );
      mockSupabase.mocks.single
        .mockResolvedValueOnce(mockDbSuccess({ tax_percentage: 5 }))
        .mockResolvedValueOnce(mockDbSuccess({ id: orderId }));

      mockSupabase.mocks.insert.mockResolvedValueOnce(
        mockDbError('Items insertion failed')
      );

      const result = await placeOrder({
        items: [
          { menu_item_id: 'item-1', item_name: 'Pizza', quantity: 1 },
        ],
      });

      expect(result.success).toBeUndefined();
      expect(result.error).toBe('Failed to save ordered items. Please try again.');
      
      // Verify rollback was attempted
      expect(mockSupabase.mocks.delete).toHaveBeenCalled();
      expect(mockSupabase.mocks.eq).toHaveBeenCalledWith('id', orderId);
    });

    it('should handle unexpected errors gracefully', async () => {
      mockSupabase.mocks.single.mockRejectedValueOnce(
        new Error('Network error')
      );

      const result = await placeOrder({
        items: [
          { menu_item_id: '550e8400-e29b-41d4-a716-446655440000', item_name: 'Pizza', quantity: 1 },
        ],
      });

      expect(result.success).toBeUndefined();
      expect(result.error).toBe('An unexpected error occurred. Please try again.');
    });

    it('should continue even if session total update fails (order already saved)', async () => {
      const orderId = 'order-456';

      mockSupabase.mocks.single
        .mockResolvedValueOnce(mockDbSuccess({
          id: 'session-123',
          table_id: 'table-1',
          restaurant_id: 'restaurant-1',
        }));

      mockSupabase.mocks.select.mockResolvedValueOnce(
        mockDbSuccess([{ id: 'item-1', name: 'Pizza', price: 20 }])
      );
      mockSupabase.mocks.single
        .mockResolvedValueOnce(mockDbSuccess({ tax_percentage: 5 }))
        .mockResolvedValueOnce(mockDbSuccess({ id: orderId }));

      mockSupabase.mocks.insert.mockResolvedValueOnce(mockDbSuccess({}));
      
      // RPC calls - session total fails
      mockSupabase.mocks.rpc
        .mockResolvedValueOnce(mockDbSuccess({})) // increment_menu_item_order_count succeeds
        .mockResolvedValueOnce(mockDbSuccess({})) // set_table_occupied succeeds
        .mockResolvedValueOnce(mockDbError('Session total update failed')); // increment_session_total fails

      const result = await placeOrder({
        items: [
          { menu_item_id: 'item-1', item_name: 'Pizza', quantity: 1 },
        ],
      });

      // Should still succeed because order items are saved
      expect(result.success).toBe(true);
      expect(result.orderId).toBe(orderId);
    });
  });

  describe('edge cases', () => {
    it('should handle missing payload gracefully', async () => {
      const result = await placeOrder(undefined);

      expect(result.success).toBeUndefined();
      expect(result.error).toBeDefined();
    });

    it('should handle null payload', async () => {
      const result = await placeOrder(null);

      expect(result.success).toBeUndefined();
      expect(result.error).toBeDefined();
    });

    it('should use default tax rate when restaurant tax_percentage is missing', async () => {
      const orderId = 'order-456';

      mockSupabase.mocks.single
        .mockResolvedValueOnce(mockDbSuccess({
          id: 'session-123',
          table_id: 'table-1',
          restaurant_id: 'restaurant-1',
        }));

      mockSupabase.mocks.select.mockResolvedValueOnce(
        mockDbSuccess([{ id: 'item-1', name: 'Pizza', price: 100 }])
      );
      mockSupabase.mocks.single
        .mockResolvedValueOnce(mockDbSuccess({ tax_percentage: null })) // null tax
        .mockResolvedValueOnce(mockDbSuccess({ id: orderId }));

      mockSupabase.mocks.insert.mockResolvedValueOnce(mockDbSuccess({}));
      mockSupabase.mocks.rpc.mockResolvedValue(mockDbSuccess({}));

      const result = await placeOrder({
        items: [
          { menu_item_id: 'item-1', item_name: 'Pizza', quantity: 1 },
        ],
      });

      expect(result.success).toBe(true);
      // Default 5% tax: 100 * 0.05 = 5, Total: 105
      expect(mockSupabase.mocks.insert).toHaveBeenCalledWith(
        expect.objectContaining({
          subtotal: 100,
          tax: 5,
          total: 105,
        })
      );
    });
  });
});
