# roamnotes

A private travel-photo journal built with Next.js, Google Maps, and Supabase. Sign in, choose a spot on the map, and save a photo and note there. Each account can only access its own photos and locations.

## Requirements

- Node.js 20.9 or later
- A [Supabase](https://supabase.com/) project
- A Google Maps Platform API key with the **Maps JavaScript API** enabled and billing configured

## Run locally

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env.local` and fill in the values below.
3. In the Supabase Dashboard, open **SQL Editor**, run [`supabase/schema.sql`](supabase/schema.sql), and make sure Email authentication is enabled under **Authentication → Providers**. The SQL can be safely rerun if setup needs repair.
4. In Supabase **Authentication → URL Configuration**, set the Site URL to `http://localhost:3000` (and add any deployed URL to the redirect URLs).
5. In Google Cloud Console, enable the Maps JavaScript API, create an API key, and restrict it to your app's HTTP referrers (for local development, `http://localhost:3000/*`).
6. Start the app with `npm run dev`, then open [http://localhost:3000](http://localhost:3000).

```env
NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=your-google-maps-api-key
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-or-publishable-key
```

The Supabase anon/publishable key and a referrer-restricted Google Maps browser key are intended for browser use. **Never put a Supabase `service_role` key in a `NEXT_PUBLIC_` variable or in this app.** Row-level security and private Storage policies in the SQL schema protect user data.

## First launch and missing configuration

The app opens to a Tokyo map preview so the empty state is visible before setup. Until a Google Maps key is configured, the preview is illustrative only and map clicks are unavailable; **Choose Tokyo** can still save a photo at the default Tokyo coordinates. Until both Supabase values are set, authentication and photo saving are disabled. The page shows which service is not configured and points back to this guide. Restart the dev server after changing `.env.local`.

When a user signs up with email confirmation enabled, they must follow the confirmation link before signing in. Saved images are stored in the private `travel-photos` bucket; the app generates short-lived signed URLs to display them.

## Checks

```bash
npm run lint
npm run build
```
