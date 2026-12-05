// Deleting an account, for good.
//
// Apple requires that an app which lets people create an account also lets
// them delete it from inside the app (App Store Review Guideline 5.1.1(v)).
//
// This has to run on the server. Removing someone from the login system needs
// the project's service-role key, which can read and write everything and so
// must never be anywhere near the phone. Supabase hands that key to this
// function automatically; it never appears in the app or in this repository.
//
// A caller can only ever delete themselves. Supabase checks the login token
// before this code runs, and the id used below comes from that token — not
// from anything the caller sends. There is no way to pass someone else's id.
//
// Deploy with:
//   npx supabase functions deploy delete-account --use-api

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}

/** Who is asking? Read from the login token, never from the request body. */
async function callerId(url: string, anonKey: string, authHeader: string) {
  const res = await fetch(`${url}/auth/v1/user`, {
    headers: { apikey: anonKey, Authorization: authHeader },
  });
  if (!res.ok) return null;
  const user = await res.json();
  return typeof user?.id === 'string' ? user.id : null;
}

/** One table row set, removed with the service-role key. */
async function removeRows(url: string, key: string, path: string) {
  const res = await fetch(`${url}/rest/v1/${path}`, {
    method: 'DELETE',
    headers: { apikey: key, Authorization: `Bearer ${key}`, Prefer: 'return=minimal' },
  });
  // A table that has nothing for this person is a success, not a failure.
  if (!res.ok) throw new Error(`Could not clear ${path}: ${res.status} ${await res.text()}`);
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405);

  const url = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !anonKey || !serviceKey) {
    return json({ error: 'The server is missing its Supabase settings.' }, 500);
  }

  const authHeader = req.headers.get('Authorization') ?? '';
  const userId = await callerId(url, anonKey, authHeader);
  if (!userId) return json({ error: 'You are not logged in.' }, 401);

  try {
    // The learning progress and the profile go first. The login record goes
    // last, so that if anything fails the account still exists and the whole
    // thing can simply be tried again.
    await removeRows(url, serviceKey, `progress?user_id=eq.${userId}`);
    await removeRows(url, serviceKey, `profiles?id=eq.${userId}`);

    const gone = await fetch(`${url}/auth/v1/admin/users/${userId}`, {
      method: 'DELETE',
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
    });
    if (!gone.ok) throw new Error(`Could not remove the login: ${gone.status} ${await gone.text()}`);

    return json({ deleted: true });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    console.error('delete-account failed:', message);
    return json({ error: 'Could not finish deleting the account. Please try again.' }, 500);
  }
});
