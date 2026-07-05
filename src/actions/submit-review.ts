'use server';

import { createClient } from '@/utils/supabase/server';

export async function submitReview(sessionId: string, rating: number) {
  try {
    // Validate rating
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return { error: 'Rating must be between 1 and 5' };
    }

    const supabase = await createClient();

    // Check if this session has already submitted a review (spam prevention)
    const { data: session, error: sessionError } = await supabase
      .from('sessions')
      .select('reviewed_at')
      .eq('id', sessionId)
      .single();

    if (sessionError) {
      console.error('Session lookup error:', sessionError);
      return { error: 'Failed to verify session. Please try again.' };
    }

    if (session?.reviewed_at) {
      return { error: 'You have already submitted a review for this session.' };
    }

    // Increment the counter for the chosen star level (1–5).
    // Uses the increment_review RPC (SECURITY DEFINER) which bumps
    // reviews.count where id = rating.
    const { error: rpcError } = await supabase.rpc('increment_review', { star: rating });

    if (rpcError) {
      console.error('Review increment error:', rpcError);
      return { error: 'Failed to submit review. Please try again.' };
    }

    // Mark this session as having submitted a review
    const { error: updateError } = await supabase
      .from('sessions')
      .update({ reviewed_at: new Date().toISOString() })
      .eq('id', sessionId);

    if (updateError) {
      console.error('Failed to mark session as reviewed:', updateError);
      // Don't fail the entire operation - the review was already counted
      // This just means they might be able to submit again (rare edge case)
    }

    return { success: true };
  } catch (error) {
    console.error('Submit review error:', error);
    return { error: 'An unexpected error occurred. Please try again.' };
  }
}
