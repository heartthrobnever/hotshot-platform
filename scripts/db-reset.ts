import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function resetDatabase() {
  console.log("Resetting database...");

  // Delete in foreign-key-safe order
  const tables = [
    "messages",
    "load_status_updates",
    "loads",
    "profiles",
    "users",
    "vehicles",
    "companies",
  ];

  for (const table of tables) {
    const { error } = await supabase.from(table).delete().neq("id", "00000000-0000-0000-0000-000000000000");
    if (error) {
      console.error(`  Failed to clear ${table}:`, error.message);
    } else {
      console.log(`  Cleared ${table}`);
    }
  }

  console.log("Done! All user data has been wiped.");
}

resetDatabase();
