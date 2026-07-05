import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createReservation, deleteReservation } from '../manage-reservations';
import { createMockSupabaseClient, mockDbSuccess, mockDbError } from '@/__tests__/helpers/mock-supabase';
import { createClient } from '@/utils/supabase/server';

vi.mock('@/utils/supabase/server', () => ({ createClient: vi.fn() }));

describe('manage-reservations actions', () => {
  let mockSupabase: ReturnType<typeof createMockSupabaseClient>;

  beforeEach(() => {
    vi.clearAllMocks();
    mockSupabase = createMockSupabaseClient();
    
    vi.mocked(createClient).mockResolvedValue(mockSupabase.client as any);
  });

  describe('createReservation', () => {
    describe('validation', () => {
      it('should reject name shorter than 2 characters', async () => {
        const result = await createReservation({
          customerName: 'A',
          contactPhone: '1234567890',
          partySize: 4,
          reservationTime: '2026-07-10T19:00:00Z',
        });
        expect(result.error).toContain('at least 2 characters');
      });

      it('should reject invalid phone', async () => {
        const result = await createReservation({
          customerName: 'John Doe',
          contactPhone: '123',
          partySize: 4,
          reservationTime: '2026-07-10T19:00:00Z',
        });
        expect(result.error).toContain('phone is invalid');
      });

      it('should reject non-positive party size', async () => {
        const result = await createReservation({
          customerName: 'John Doe',
          contactPhone: '1234567890',
          partySize: 0,
          reservationTime: '2026-07-10T19:00:00Z',
        });
        expect(result.error).toBeDefined();
      });
    });

    describe('happy path', () => {
      it('should successfully create reservation', async () => {
        mockSupabase.mocks.single.mockResolvedValueOnce(
          mockDbSuccess({ id: 'rest-1', enable_reservation_limit: false })
        );
        mockSupabase.mocks.insert.mockResolvedValueOnce(mockDbSuccess({}));

        const result = await createReservation({
          customerName: 'John Doe',
          contactPhone: '1234567890',
          partySize: 4,
          reservationTime: '2026-07-10T19:00:00Z',
        });

        expect(result.success).toBe(true);
        expect(mockSupabase.mocks.insert).toHaveBeenCalledWith(
          expect.objectContaining({
            customer_name: 'John Doe',
            phone: '1234567890',
            guests: 4,
            status: 'CONFIRMED',
          })
        );
      });
    });

    describe('capacity checking', () => {
      it('should reject when capacity limit reached', async () => {
        mockSupabase.mocks.single.mockResolvedValueOnce(
          mockDbSuccess({
            id: 'rest-1',
            enable_reservation_limit: true,
            max_reservation_capacity: 10,
            timezone: 'Asia/Kolkata',
          })
        );
        // Mock count query returning 10 (at capacity)
        mockSupabase.mocks.select.mockResolvedValueOnce({ count: 10, error: null, data: null });

        const result = await createReservation({
          customerName: 'John Doe',
          contactPhone: '1234567890',
          partySize: 4,
          reservationTime: '2026-07-10T19:00:00Z',
        });

        expect(result.error).toContain('capacity reached');
      });
    });

    describe('error handling', () => {
      it('should return error when restaurant not found', async () => {
        mockSupabase.mocks.single.mockResolvedValueOnce(mockDbError('Not found'));

        const result = await createReservation({
          customerName: 'John Doe',
          contactPhone: '1234567890',
          partySize: 4,
          reservationTime: '2026-07-10T19:00:00Z',
        });

        expect(result.error).toBe('No restaurant configured.');
      });

      it('should return error when insertion fails', async () => {
        mockSupabase.mocks.single.mockResolvedValueOnce(
          mockDbSuccess({ id: 'rest-1', enable_reservation_limit: false })
        );
        mockSupabase.mocks.insert.mockResolvedValueOnce(mockDbError('Insert failed'));

        const result = await createReservation({
          customerName: 'John Doe',
          contactPhone: '1234567890',
          partySize: 4,
          reservationTime: '2026-07-10T19:00:00Z',
        });

        expect(result.error).toBe('Failed to create reservation. Please try again.');
      });
    });
  });

  describe('deleteReservation', () => {
    describe('happy path', () => {
      it('should successfully delete reservation', async () => {
        mockSupabase.mocks.delete.mockResolvedValueOnce(mockDbSuccess({}));

        const result = await deleteReservation('reservation-123');

        expect(result.success).toBe(true);
        expect(mockSupabase.mocks.delete).toHaveBeenCalled();
        expect(mockSupabase.mocks.eq).toHaveBeenCalledWith('id', 'reservation-123');
      });
    });

    describe('error handling', () => {
      it('should return error when deletion fails', async () => {
        mockSupabase.mocks.delete.mockResolvedValueOnce(mockDbError('Delete failed'));

        const result = await deleteReservation('reservation-123');

        expect(result.error).toBe('Failed to delete reservation. Please try again.');
      });
    });
  });
});
