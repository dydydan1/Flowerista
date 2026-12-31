# Flowerista QR message cards

Next.js (App Router), TypeScript, Tailwind CSS, and Supabase (Postgres and Auth).

## Run it locally

Docker Desktop must be running.

1. `npm install`
2. `npm run db:start` starts local Supabase and applies `supabase/migrations`.
3. Copy `.env.example` to `.env.local`. Fill in the publishable key from `npx supabase status`.
4. `npm run dev`, then open http://localhost:3000

This project uses ports 55321 to 55329, so it can run beside other local Supabase projects.

## Add a staff account

Public sign-up is off. An account has no access until it also has a `profiles` row.

1. In Supabase Studio (local: http://127.0.0.1:55323), open Authentication > Users and add a user with an email and password.
2. In the SQL editor, run:

   ```sql
   insert into public.profiles (id, display_name)
   select id, 'Staff name' from auth.users where email = 'staff@example.com';
   ```

To remove access, delete that `profiles` row. It works on the next request. If a device is lost,
change that person's password and run this to sign them out everywhere:

```sql
delete from auth.sessions
where user_id = (select id from auth.users where email = 'staff@example.com');
```

Staff sign in again after 7 days. The limit is in `private.is_staff()`.

`supabase/config.jsonc` only configures the local stack. On the hosted project, turn off
"Allow new users to sign up" in the Auth settings.

## QR codes

Each QR code opens `/c/<slug>` at the site's address: `SITE_URL` if set, else the Vercel project's
production address, else `http://localhost:3000`. Printed codes keep that address forever, so
never rename the Vercel project or change `SITE_URL` after the first print.

## Checks

| Command | What it does |
| --- | --- |
| `npm run lint` | ESLint |
| `npm run typecheck` | Route types and TypeScript |
| `npm test` | Access rules, card list, drafts, form links, edit links, review and public cards, against local Supabase |
| `npm run test:site` | Builds the app and follows one order through the real pages, against local Supabase |
| `npm run build` | Production build |

After pulling a new migration, run `npx supabase migration up`. It keeps your local data.
`npm run db:reset` rebuilds the local database from the migrations and deletes all local data.

## Old drafts

A database job (`delete-old-drafts`, through `pg_cron`) runs daily at 3:17 AM Manila time. It
deletes drafts, including rejected cards that went back to Draft, 30 days after their last change.

## Deployment

See [DEPLOY.md](DEPLOY.md).
