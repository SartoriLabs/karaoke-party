# Karaoke Party 🎤

Party karaoke controller: the TV plays the queue, guests join by QR code from their phones.

- **TV** (or a laptop mirrored to the TV) opens `/admin`, logs in, creates a room and keeps the QR code on screen.
- **Guests** scan the QR code, pick a name and an emoji, request YouTube karaoke videos, send reactions and vote 1 to 10.
- Each room has its own ranking. When a song ends the TV shows the score and a (not always kind) phrase.

UI is in Brazilian Portuguese.

## Stack

- Next.js (App Router) + TypeScript + Tailwind CSS, deployed on Vercel
- Supabase: Postgres (RLS on every table), Auth (anonymous sign-in for guests, password for admins), Realtime
- YouTube Data API v3 (one key, server-side only) + YouTube IFrame Player API

## Local setup

```bash
pnpm install
cp .env.example .env.local   # fill in the values
pnpm dev                     # http://localhost:3000
```

Create (or reset) an admin. The password comes only from the environment:

```bash
ADMIN_USERNAME=admin ADMIN_PASSWORD='<password>' \
NEXT_PUBLIC_SUPABASE_URL=... SUPABASE_SECRET_KEY=... pnpm seed:admin
```

Checks:

```bash
pnpm typecheck && pnpm lint && pnpm test
```

## Database

Migrations live in `supabase/migrations/` and are deployed to the Supabase project on merge to `main` (Supabase GitHub integration). To apply them by hand:

```bash
pnpm exec supabase link --project-ref <ref>
pnpm exec supabase db push --remote
```

Rules: RLS on every table, explicit grants (auto-grant is off), clients only read tables and write through `SECURITY DEFINER` functions that validate every request. Votes are only readable by the guest who cast them.

Anonymous sign-ins must be enabled in the Supabase project (Authentication > Sign In / Providers).

## Deploy

Vercel builds every PR as a preview; merging to `main` deploys production. Environment variables are listed in `.env.example`. A weekly Vercel cron (`/api/keepalive`) keeps the free Supabase project from pausing.

## YouTube quota

The API has 10,000 units/day; a search costs 100 and checking a video costs 1. The app searches the shared library first, caches YouTube searches for 14 days, limits each guest to 20 YouTube searches per hour, and accepts pasted YouTube links (1 unit). Only one API key is used.

## License

[PolyForm Noncommercial 1.0.0](LICENSE): free for noncommercial use. Commercial use requires permission from the owner.

Contributions are welcome. Opening a pull request grants Junior Sartori / SartoriLabs the right to use your contribution commercially. See [CONTRIBUTING.md](CONTRIBUTING.md).
