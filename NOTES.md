# Notes

## The AI connection

The AI connects through `getKey()` in
[`supabase/functions/_shared/getKey.ts`](supabase/functions/_shared/getKey.ts).
It fetches a short-lived OpenAI key from the MindDo key service, reuses it
until it expires, and asks for a new one if OpenAI refuses it.

Only the server calls `getKey()`. The phone app and the website receive the
AI's answers and never the key, because anything they can read, a user can
read too.

Settings: `KEYGEN_URL` and `KEYGEN_TOKEN`, in `.env` locally and as Supabase
secrets on the server. `KEYGEN_TOKEN` is a password and belongs in neither
git nor a chat message.

**Status: not connected yet.** `getKey()` is written and tested, but nothing
calls it. The AI in the app today is Google Gemini, in
`supabase/functions/talk/`, using its own key. Switching over means rewriting
that function's four handlers to call OpenAI through `withKey()`.
