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

## Where things are

| Path | What it holds |
| --- | --- |
| `src/config/settings.ts` | Every fee, percentage, deadline, gap and limit |
| `src/config/areas.ts` | The areas people can search |
| `src/lib/sms/` | The SMS provider. `index.ts` says how to add a real one |
| `src/lib/listings/` | Listing rules and permissions |
| `migrations/` | Database changes, applied in name order. Never edit one that has been released |

## Production

The app stops at startup if a setting is missing or `SMS_PROVIDER` is `test`. A real SMS provider has to be added before launch.
