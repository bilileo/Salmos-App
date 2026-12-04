import { createClient } from '@supabase/supabase-js';

// Cliente de servidor con privilegios completos (todas las mutaciones pasan por Server Actions validadas)
export const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  {
    auth: { persistSession: false },
  }
);