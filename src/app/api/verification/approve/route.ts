import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(req: Request) {
  // 1. Get logged-in user
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return new Response("Unauthorized", { status: 401 });
  }

  // 2. Check if user is admin
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (profileError || profile?.role !== "admin") {
    return new Response("Forbidden", { status: 403 });
  }

  // 3. Parse request body
  const { verificationId, userId } = await req.json();

  // 4. Use ADMIN client for updates
  const admin = createAdminClient();

  // Approve verification
  const { error: verifyError } = await admin
    .from("driver_verifications")
    .update({
      status: "approved",
      reviewed_by: user.id,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", verificationId);

  if (verifyError) {
    return new Response(verifyError.message, { status: 500 });
  }

  // Mark user as verified
  const { error: userError } = await admin
    .from("users")
    .update({ is_verified: true })
    .eq("id", userId);

  if (userError) {
    return new Response(userError.message, { status: 500 });
  }

  return Response.json({ success: true });
}