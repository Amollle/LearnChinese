// Getting the AI key from MindDo.
//
// WHERE THIS RUNS. This project has no Node server — the server side is the
// Supabase Edge Functions next to this file. So this lives here, where the
// server is. It imports nothing and uses only `fetch`, which both Deno and
// Node 18+ provide, so the same file runs unchanged in either.
//
// WHY ONLY THE SERVER. KEYGEN_TOKEN fetches a working AI key. Anything the
// phone app or the website can read, a user can read too — so the token, and
// the key it returns, must never leave the server. Callers here get answers
// from the AI, never the key itself.
//
// SETTINGS. KEYGEN_URL and KEYGEN_TOKEN. In Supabase they are secrets:
//   npx supabase secrets set KEYGEN_URL=... KEYGEN_TOKEN=...

/** What the key service sends back when it works. */
type KeyReply = { apiKey?: string; expiresAt?: string | number };

/** What it sends back when it does not. */
type ErrorReply = { error?: { message?: string; fix?: string } };

/**
 * A problem worth showing the person using the app.
 *
 * `message` is written for them and is safe to put on screen. The service's
 * `fix` is for whoever runs the server, so it goes to the log instead and is
 * never shown.
 */
export class KeyServiceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'KeyServiceError';
  }
}

/** Ask for a new key this many ms before the old one runs out. */
const EXPIRY_MARGIN_MS = 60_000;

const env = (name: string): string => {
  // Deno on Supabase, or Node if this is ever reused there.
  const value =
    typeof Deno !== 'undefined'
      ? Deno.env.get(name)
      : (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env?.[name];
  if (!value) throw new Error(`${name} is not set on the server`);
  return value;
};

let cached: { apiKey: string; expiresAtMs: number } | null = null;
/** Two requests at once should fetch one key, not two. */
let inFlight: Promise<string> | null = null;

function expiryToMs(expiresAt: string | number | undefined): number {
  if (typeof expiresAt === 'number') {
    // Seconds or milliseconds — anything this small must be seconds.
    return expiresAt < 1e12 ? expiresAt * 1000 : expiresAt;
  }
  const parsed = expiresAt ? Date.parse(expiresAt) : NaN;
  // No usable expiry: treat the key as good for five minutes rather than
  // caching something that might already be dead.
  return Number.isNaN(parsed) ? Date.now() + 5 * 60_000 : parsed;
}

async function fetchKey(): Promise<string> {
  const url = env('KEYGEN_URL').replace(/\/+$/, '') + '/api/lookup-key';

  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env('KEYGEN_TOKEN')}`,
        'Content-Type': 'application/json',
      },
      body: '{}',
    });
  } catch {
    throw new KeyServiceError('Can’t reach the AI service right now. Please try again in a moment.');
  }

  const text = await res.text();
  let body: KeyReply & ErrorReply;
  try {
    body = JSON.parse(text);
  } catch {
    console.error('getKey: the key service did not return JSON:', text.slice(0, 300));
    throw new KeyServiceError('The AI service is not answering properly. Please try again later.');
  }

  // An error reply: show the message, log the fix, and stop. One try only.
  if (body.error) {
    const message = body.error.message || 'The AI is unavailable right now.';
    if (body.error.fix) console.error('getKey: how to fix this —', body.error.fix);
    throw new KeyServiceError(message);
  }

  if (!res.ok || !body.apiKey) {
    console.error(`getKey: unexpected reply, HTTP ${res.status}`);
    throw new KeyServiceError('The AI is unavailable right now. Please try again later.');
  }

  cached = { apiKey: body.apiKey, expiresAtMs: expiryToMs(body.expiresAt) };
  return cached.apiKey;
}

/**
 * The current AI key, fetched if there isn't a good one already.
 *
 * Pass `{ forceRefresh: true }` to throw the cached key away first — do that
 * when OpenAI has just refused it.
 */
export function getKey(options?: { forceRefresh?: boolean }): Promise<string> {
  if (options?.forceRefresh) {
    cached = null;
    inFlight = null;
  } else if (cached && Date.now() < cached.expiresAtMs - EXPIRY_MARGIN_MS) {
    return Promise.resolve(cached.apiKey);
  }
  if (!inFlight) {
    inFlight = fetchKey().finally(() => {
      inFlight = null;
    });
  }
  return inFlight;
}

/** Forget the cached key, so the next getKey() asks for a fresh one. */
export function keyWasRejected(): void {
  cached = null;
}

/**
 * Run an AI call with a key, and if OpenAI refuses the key, get a new one and
 * run it again — once. A second refusal is a real problem, not a stale key,
 * so it is not retried a third time.
 *
 *   const reply = await withKey((key) => callOpenAI(key, prompt));
 *
 * `rejected` decides what counts as "OpenAI turned the key down": by default
 * an error carrying status 401 or 403.
 */
export async function withKey<T>(
  run: (apiKey: string) => Promise<T>,
  rejected: (e: unknown) => boolean = isAuthFailure,
): Promise<T> {
  try {
    return await run(await getKey());
  } catch (e) {
    if (e instanceof KeyServiceError || !rejected(e)) throw e;
    console.error('getKey: OpenAI refused the key — asking for a new one and trying once more');
    return await run(await getKey({ forceRefresh: true }));
  }
}

function isAuthFailure(e: unknown): boolean {
  const status = (e as { status?: number; statusCode?: number })?.status
    ?? (e as { statusCode?: number })?.statusCode;
  return status === 401 || status === 403;
}

declare const Deno: { env: { get(name: string): string | undefined } } | undefined;
