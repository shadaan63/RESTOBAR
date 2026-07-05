import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createCategory, deleteCategory } from '../manage-categories';
import { createMockSupabaseClient, mockDbSuccess, mockDbError } from '@/__tests__/helpers/mock-supabase';
import { createClient } from '@/utils/supabase/server';
import { requireRole } from '@/lib/auth-guard';
import { revalidateTag } from 'next/cache';

vi.mock('@/utils/supabase/server', () => ({ createClient: vi.fn() }));
vi.mock('@/lib/auth-guard', () => ({ requireRole: vi.fn() }));
vi.mock('next/cache', () => ({ revalidateTag: vi.fn() }));

describe('manage-categories actions', () => {
  let mockSupabase: ReturnType<typeof createMockSupabaseClient>;
  let mockRequireRole: any;

  beforeEach(() => {
    vi.clearAllMocks();
    mockSupabase = createMockSupabaseClient();
    
    vi.mocked(createClient).mockResolvedValue(mockSupabase.client as any);
    mockRequireRole = vi.mocked(requireRole);
  });

  describe('createCategory', () => {
    describe('authorization', () => {
      it('should reject unauthorized users', async () => {
        mockRequireRole.mockResolvedValueOnce({ authorized: false, error: 'Insufficient permissions.' });
        const result = await createCategory({ name: 'Appetizers' });
        expect(result.error).toBe('Insufficient permissions.');
      });

      it('should allow ADMIN users', async () => {
        mockRequireRole.mockResolvedValueOnce({ authorized: true, role: 'ADMIN' });
        mockSupabase.mocks.single.mockResolvedValue(mockDbSuccess({ id: 'rest-1' }));
        mockSupabase.mocks.insert.mockResolvedValue(mockDbSuccess({}));
        const result = await createCategory({ name: 'Appetizers' });
        expect(result.success).toBe(true);
      });
    });

    describe('validation', () => {
      beforeEach(() => {
        mockRequireRole.mockResolvedValue({ authorized: true, role: 'ADMIN' });
      });

      it('should reject empty name', async () => {
        const result = await createCategory({ name: '' });
        expect(result.error).toContain('required');
      });

      it('should reject name longer than 100 characters', async () => {
        const result = await createCategory({ name: 'A'.repeat(101) });
        expect(result.error).toContain('too long');
      });

      it('should reject description longer than 500 characters', async () => {
        const result = await createCategory({ name: 'Appetizers', description: 'A'.repeat(501) });
        expect(result.error).toContain('too long');
      });
    });

    describe('happy path', () => {
      beforeEach(() => {
        mockRequireRole.mockResolvedValue({ authorized: true, role: 'ADMIN' });
        mockSupabase.mocks.single.mockResolvedValue(mockDbSuccess({ id: 'rest-1' }));
        mockSupabase.mocks.insert.mockResolvedValue(mockDbSuccess({}));
      });

      it('should successfully create category', async () => {
        const result = await createCategory({ name: 'Appetizers', description: 'Starter dishes' });
        expect(result.success).toBe(true);
        expect(mockSupabase.mocks.insert).toHaveBeenCalledWith(
          expect.objectContaining({ name: 'Appetizers', description: 'Starter dishes' })
        );
      });
    });
  });

  describe('deleteCategory', () => {
    describe('authorization', () => {
      it('should reject unauthorized users', async () => {
        mockRequireRole.mockResolvedValueOnce({ authorized: false, error: 'Insufficient permissions.' });
        const result = await deleteCategory('cat-123');
        expect(result.error).toBe('Insufficient permissions.');
      });
    });

    describe('happy path', () => {
      beforeEach(() => {
        mockRequireRole.mockResolvedValue({ authorized: true, role: 'ADMIN' });
        mockSupabase.mocks.delete.mockResolvedValue(mockDbSuccess({}));
      });

      it('should successfully delete category', async () => {
        const result = await deleteCategory('cat-123');
        expect(result.success).toBe(true);
        expect(mockSupabase.mocks.delete).toHaveBeenCalled();
      });
    });
  });
});
