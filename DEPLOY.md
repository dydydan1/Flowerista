# Put Flowerista online for free

You need a GitHub repository with this code, a Supabase account and a Netlify account. No card is
needed. Follow the steps in order. The website needs the database to exist first.

## What the free plans give you

- **Netlify** runs the website. You get 300 credits a month. Each deploy uses 15, each GB sent
  uses 20, and 10,000 requests use 2. If the credits run out, **every site on the account goes
  offline until the next month**, and no QR code opens. Look at the usage page each week, and
  collect several changes into one push. https://www.netlify.com/pricing/
- **Supabase** holds the cards. You get 500 MB. A free project is paused after a week with too
  little activity. `netlify/functions/keep-awake.mts` sends a request every 4 hours to prevent
  that, but Supabase does not promise it is enough. It emails a warning first: open the project
  when you get one. **There are no automatic backups**, see "Backups" below.
  https://supabase.com/pricing

Vercel also has a free plan, but only for non-commercial use.

## 1. Create the database

1. In Supabase, create a project. Choose the **East US (Ohio)** region. Netlify runs the website in Ohio,
   and the website asks the database several times per page, so they must be close together. The
   region cannot be changed later.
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

1. In Netlify, add a new project and import the GitHub repository. Leave the build settings as
   they are: `netlify.toml` sets them.
2. **Choose the project name carefully.** It becomes the address inside every QR code, such as
   `https://your-name.netlify.app`.
3. Add these environment variables before the first deploy. Where Netlify offers different values
   per deploy context, fill in only Production, so test deploys never touch real cards.

   | Name | Value |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | Project URL, from Connect in Supabase |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key, from the same place |
   | `SITE_URL` | The website address, such as `https://your-name.netlify.app` |

   Never add the Supabase secret key or `service_role` key. This app does not use them.
4. Deploy. Use the deploy that Netlify makes from GitHub. The Netlify command line tool fails on
   Windows with this version of Next.js.
5. In the deploy log, check that the rate limit rule for `limit-posts` is listed. It allows 20
   sign-ins or form sends a minute from one internet address.
6. Under Functions, open `keep-awake` and press **Run now**. Its log must show no error.

After the first print, never change `SITE_URL`, never rename the Netlify project, and never remove
that address. You can move to a paid plan later and keep the same address.

## 5. Check it before the first real order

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

## Backups

Once a week, with Docker running, save a copy of the cards outside this folder:

```bash
npx supabase db dump --remote --data-only -f ../flowerista-backup.sql
```

The file has customer names, messages and contact details. Keep it private and never commit it.

## Later changes

Netlify publishes every push to the `main` branch. If a change has a new file in
`supabase/migrations`, run `npx supabase db push --remote` before you push the code.

Before each release, with Docker running: `npm run lint`, `npm run typecheck`, `npm test`, and
`npm run test:site`.

If a release goes wrong, open the last good deploy in Netlify and publish it again. It does not undo database changes.
