# Kirayo

Podcast rooms and kitchen studios by the hour in Gurugram and South Delhi. Guests pay hosts directly.

Built with Next.js, TypeScript, Tailwind and PostgreSQL.

## Run it on your computer

You need Node.js 22.18 or later and PostgreSQL 14 or later.

1. Create two databases: `createdb kirayo` and `createdb kirayo_test`.
2. Copy `.env.example` to `.env` and fill it in. Use `SMS_PROVIDER=test`, and put your own mobile number in `ADMIN_PHONE`.
3. Run:

   ```sh
   npm install
   npm run db:migrate
   npm run db:seed-demo
   npm run dev
   ```

4. Open http://localhost:3000. Sign in with the number in `ADMIN_PHONE` to become the first admin. The code is shown on screen.

`db:seed-demo` adds listings labelled "Demo". It only works on a database on your own computer. Run it again to reset them.

## Checks

```sh
npm run lint
npm run typecheck
npm test
```

The tests wipe the database in `TEST_DATABASE_URL`, so never point it at real data.

## How bookings stay correct

- The database refuses overlapping holds with an exclusion constraint, so two accepted bookings can never share a slot.
- Every change to a booking locks its listing first, so two people acting at once take turns.
- Deadlines are settled whenever a booking is read or changed. The scheduled check only keeps emails on time.
- Emails are saved in the same transaction as the step they are about, so an undone step sends nothing.

## Where things are

| Path | What it holds |
| --- | --- |
| `src/config/settings.ts` | Every fee, percentage, deadline, gap and limit |
| `src/config/areas.ts` | The areas people can search |
| `src/lib/sms/` | The SMS provider, MSG91 on a real site. `index.ts` says how to add another |
| `src/lib/email/` | The email provider and the queue of emails. `index.ts` says how to add another provider |
| `src/lib/listings/` | Listing rules and permissions |
| `src/lib/bookings/rules.ts` | Start times, deadlines, prices and refunds as plain functions |
| `src/lib/bookings/` | Each step of a booking, who may take it, and the emails about it |
| `src/lib/jobs.ts` | The scheduled check. `netlify/functions/` calls it every 15 minutes, `vercel.json` once a day |
| `migrations/` | Database changes, applied in name order. Never edit one that has been released |

## Put it online

[docs/deploy.md](docs/deploy.md) has the steps for a private test site on Vercel or Netlify, what to try on it, and what is needed before real guests use it.
