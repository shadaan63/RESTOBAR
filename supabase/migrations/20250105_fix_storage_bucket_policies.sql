-- Migration: Fix Storage Bucket Security - Prevent File Enumeration
-- Purpose: Remove overly broad SELECT policy on public buckets to prevent listing all files
-- Impact: Fixes 1 security warning (public bucket allows listing)
-- Reference: https://supabase.com/docs/guides/database/database-linter?lint=0025_public_bucket_allows_listing

-- ============================================================================
-- Fix menu-images bucket: Remove SELECT policy
-- ============================================================================

-- Drop the broad SELECT policy that allows listing all files in the bucket
DROP POLICY IF EXISTS "menu_images_select_policy" ON storage.objects;

-- Note: Public buckets don't need SELECT policies for URL access
-- Users can still access files via direct URL (e.g., /storage/v1/object/public/menu-images/image.jpg)
-- They just can't enumerate all files in the bucket via the storage API
-- If admin dashboard needs to list images, use service_role key on the backend

COMMENT ON SCHEMA storage IS 
  'Storage schema for file uploads. Public bucket objects are accessible via direct URL without SELECT policy.';
