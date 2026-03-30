import { createClient } from '@/lib/supabase/server';

export async function GET() {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('driver_verifications')
    .select('*')
    .eq('status', 'pending');

  return Response.json({ data, error });
}