import { describe, it, expect, vi, beforeEach } from 'vitest';
import { updateRestaurantProfile } from '../manage-settings';
import { createMockSupabaseClient, mockDbSuccess, mockDbError } from '@/__tests__/helpers/mock-supabase';
import { createClient } from '@/utils/supabase/server';
import { revalidateTag } from 'next/cache';

vi.mock('@/utils/supabase/server', () => ({ createClient: vi.fn() }));
vi.mock('next/cache', () => ({ revalidateTag: vi.fn() }));

describe('updateRestaurantProfile action', () => {
  let mockSupabase: ReturnType<typeof createMockSupabaseClient>;

  beforeEach(() => {
    vi.clearAllMocks();
    mockSupabase = createMockSupabaseClient();
    
    vi.mocked(createClient).mockResolvedValue(mockSupabase.client as any);
  });

  describe('validation', () => {
    it('should reject invalid UUID', async () => {
      const result = await updateRestaurantProfile({
        id: 'invalid-uuid',
        name: 'Restaurant',
        address: '123 Main St',
        phone: '1234567890',
        email: 'test@example.com',
      });
      expect(result.error).toContain('Invalid UUID');
    });

    it('should reject empty name', async () => {
      const result = await updateRestaurantProfile({
        id: '550e8400-e29b-41d4-a716-446655440000',
        name: '',
        address: '123 Main St',
        phone: '1234567890',
        email: 'test@example.com',
      });
      expect(result.error).toContain('required');
    });

    it('should reject invalid email', async () => {
      const result = await updateRestaurantProfile({
        id: '550e8400-e29b-41d4-a716-446655440000',
        name: 'Restaurant',
        address: '123 Main St',
        phone: '1234567890',
        email: 'invalid-email',
      });
      expect(result.error).toContain('Valid contact email');
    });

    it('should reject phone shorter than 10 chars', async () => {
      const result = await updateRestaurantProfile({
        id: '550e8400-e29b-41d4-a716-446655440000',
        name: 'Restaurant',
        address: '123 Main St',
        phone: '123',
        email: 'test@example.com',
      });
      expect(result.error).toContain('Valid contact phone');
    });

    it('should reject invalid reset time format', async () => {
      const result = await updateRestaurantProfile({
        id: '550e8400-e29b-41d4-a716-446655440000',
        name: 'Restaurant',
        address: '123 Main St',
        phone: '1234567890',
        email: 'test@example.com',
        daily_reset_time: '25:00',
      });
      expect(result.error).toContain('HH:MM format');
    });
  });

  describe('happy path', () => {
    it('should successfully update restaurant profile', async () => {
      mockSupabase.mocks.select.mockResolvedValueOnce(
        mockDbSuccess([{ id: 'rest-1', name: 'Updated Restaurant' }])
      );

      const result = await updateRestaurantProfile({
        id: '550e8400-e29b-41d4-a716-446655440000',
        name: 'Updated Restaurant',
        address: '456 New St',
        phone: '9876543210',
        email: 'updated@example.com',
        daily_reset_time: '03:00',
      });

      expect(result.success).toBe(true);
      expect(mockSupabase.mocks.update).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Updated Restaurant',
          address: '456 New St',
          phone: '9876543210',
          email: 'updated@example.com',
          daily_reset_time: '03:00:00',
        })
      );
    });

    it('should use default reset time if not provided', async () => {
      mockSupabase.mocks.select.mockResolvedValueOnce(
        mockDbSuccess([{ id: 'rest-1' }])
      );

      await updateRestaurantProfile({
        id: '550e8400-e29b-41d4-a716-446655440000',
        name: 'Restaurant',
        address: '123 Main St',
        phone: '1234567890',
        email: 'test@example.com',
      });

      expect(mockSupabase.mocks.update).toHaveBeenCalledWith(
        expect.objectContaining({ daily_reset_time: '00:00:00' })
      );
    });
  });

  describe('error handling', () => {
    it('should return error when update fails', async () => {
      mockSupabase.mocks.select.mockResolvedValueOnce(
        mockDbError('Update failed')
      );

      const result = await updateRestaurantProfile({
        id: '550e8400-e29b-41d4-a716-446655440000',
        name: 'Restaurant',
        address: '123 Main St',
        phone: '1234567890',
        email: 'test@example.com',
      });

      expect(result.error).toBe('Failed to update restaurant settings. Please try again.');
    });

    it('should return error when no rows updated (RLS)', async () => {
      mockSupabase.mocks.select.mockResolvedValueOnce(mockDbSuccess([]));

      const result = await updateRestaurantProfile({
        id: '550e8400-e29b-41d4-a716-446655440000',
        name: 'Restaurant',
        address: '123 Main St',
        phone: '1234567890',
        email: 'test@example.com',
      });

      expect(result.error).toBe('Update failed. Please check your permissions.');
    });

    it('should handle unexpected errors', async () => {
      mockSupabase.mocks.update.mockRejectedValueOnce(new Error('Network error'));

      const result = await updateRestaurantProfile({
        id: '550e8400-e29b-41d4-a716-446655440000',
        name: 'Restaurant',
        address: '123 Main St',
        phone: '1234567890',
        email: 'test@example.com',
      });

      expect(result.error).toBe('An unexpected error occurred. Please try again.');
    });
  });
});
