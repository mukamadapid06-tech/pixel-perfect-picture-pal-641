import type { QueryClient } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";

/** Hentikan permintaan, buang data tersimpan, lalu akhiri sesi. Pemanggil yang menavigasi ke /auth. */
export async function signOutEverywhere(queryClient: QueryClient) {
  await queryClient.cancelQueries();
  queryClient.clear();
  await supabase.auth.signOut();
}
