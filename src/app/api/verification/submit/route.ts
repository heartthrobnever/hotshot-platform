import { createClient } from '@/lib/supabase/server';

export async function POST(req: Request) {
    const supabase = await createClient();
  
    const { userId, licenseNumber, expirationDate, documentUrl } =
      await req.json();
  
    const { error } = await supabase.from('driver_verifications').insert({
      user_id: userId,
      license_number: licenseNumber,
      expiration_date: expirationDate,
      document_url: documentUrl,
    });
  
    if (error) {
      return Response.json({ error: error.message }, { status: 500 });
    }
  
    return Response.json({ success: true });
  }