// Shared caller check for functions that spend money on the Claude API.
//
// The public anon key is a valid JWT, so gateway-level verify_jwt does not
// tell a signed-in user apart from a guest. This check does.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.0'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

// True for a signed-in user, or for another of our own edge functions
// (advisor-chat calls these with the service role key).
export async function isTrustedCaller(req: Request): Promise<boolean> {
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '')
  if (!token) return false
  if (SERVICE_ROLE_KEY && token === SERVICE_ROLE_KEY) return true
  try {
    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY)
    const { data, error } = await admin.auth.getUser(token)
    return !error && !!data?.user
  } catch {
    return false
  }
}

export function signInRequired(corsHeaders: Record<string, string>): Response {
  return new Response(JSON.stringify({ error: 'Sign in required' }), {
    status: 401,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}
