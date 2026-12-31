# Put Flowerista online

You need a GitHub repository with this code, a Supabase account and a Vercel account.
Follow the steps in order. The website needs the database to exist first.

## Before you start: plans

- **Vercel**: the free Hobby plan is limited to personal, non-commercial use. A flower shop needs
  the Pro plan. Prices: https://vercel.com/pricing
- **Supabase**: a free project is paused after about a week with too little activity, and then no
  QR code opens. Use a paid plan before real orders. It also adds daily backups.
  Prices: https://supabase.com/pricing

You can set up and test on the free plans first, then upgrade before printing for customers.

## 1. Create the database

1. In Supabase, create a project. Choose the **Singapore** region, because `vercel.json` runs the
   website there too.
2. Save the database password in a password manager.
3. In a terminal in this folder:

   ```bash
   npx supabase login
   npx supabase link
   npx supabase db push --remote --dry-run
   npx supabase db push --remote
   ```

   `link` asks which project to use. `--dry-run` only lists the migrations. Without `--remote`,
   the command changes your local database instead. Never run `db reset` with `--remote`: it
   deletes everything.

## 2. Close sign-ups

In Supabase, open Authentication and its sign-in settings:

- Turn off **Allow new users to sign up**.
- Set the minimum password length to 12 or more.
- Turn on the setting that asks for a recent sign-in before a password change.
- On a paid plan, turn on leaked password protection.

`supabase/config.jsonc` sets the first three for the local database only.

## 3. Add the staff accounts

Follow "Add a staff account" in `README.md`, in the online project this time. Your local account
is not copied. Each person gets their own account.

## 4. Create the website

1. In Vercel, import the GitHub repository. **Choose the project name carefully**, because it
   becomes the address inside every QR code.
2. Add these environment variables for **Production** only, so test deployments never touch real
   cards:

   | Name | Value |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | Project URL, from Connect in Supabase |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key, from the same place |

   Never add the Supabase secret key or `service_role` key. This app does not use them.
3. Deploy, then copy the production address, such as `https://your-project.vercel.app`.
4. Add `SITE_URL` with that address, for Production, and deploy again.

`SITE_URL` keeps the QR address the same even if you add another domain later. After the first
print, never change it, never rename the Vercel project, and never remove that domain.

## 5. Limit repeated requests

In Vercel, open the project's Firewall and add a rate limiting rule, counted by IP address:

- Method is `POST`, and the path is one of `/login`, `/form`, `/edit`.
- 20 requests in 60 seconds, then block with "429 Too Many Requests".

This slows down password guessing and form spam. Watch the first days: people on the same Wi-Fi
share one address, so raise the number if real customers are blocked.

## 6. Check it before the first real order

Sign in at `/login`, fill in the brand name and Facebook or Instagram link in Settings, then:

- [ ] Create a card, make a form link, and fill it in on a real phone.
- [ ] Approve it. The card page must no longer show the warning about this computer.
- [ ] Print one sticker on 2 x 2 inch paper at 100% scale, with no margins. Measure it.
- [ ] Scan it with an iPhone and an Android phone, on mobile data.
- [ ] Check that the scan count went up. Sign out first if you scan with the phone you work on.
- [ ] Make an edit link, change the message, and check that the old message stays until you approve.
- [ ] Scan again: the same sticker must show the new message.
- [ ] Deactivate the card and scan: it must say "Card unavailable". Then reactivate it.
- [ ] Open `/dashboard` in a private window: it must ask you to sign in.
- [ ] Sign out, then press Back and reload: it must ask you to sign in.
- [ ] In the Supabase SQL editor, run `select jobname, active from cron.job;`. It must list
      `delete-old-drafts`.

## Later changes

Vercel publishes every push to the `main` branch. If a change has a new file in
`supabase/migrations`, run `npx supabase db push --remote` before you push the code.

Before each release, with Docker running: `npm run lint`, `npm run typecheck`, `npm test`, and
`npm run test:site`.

If a release goes wrong, use Instant Rollback in Vercel. It does not undo database changes.
