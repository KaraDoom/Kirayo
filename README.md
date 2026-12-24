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

## Put a private test site on Netlify

This runs Kirayo online without an SMS provider. Signing in needs a test password that only you know. You need a Netlify plan with credits, because Netlify Database is only on those.

1. In Netlify, choose **Add new project**, then **Import an existing project**, and pick this repository from GitHub. Choose the branch to deploy. Leave the build settings alone: `netlify.toml` has them.
2. Add these environment variables. Mark the first two as secret.

   | Name | Value |
   | --- | --- |
   | `TEST_PASSWORD` | A password you make up, at least 16 characters |
   | `APP_SECRET` | At least 32 random characters, for example from a password manager |
   | `SMS_PROVIDER` | `private-test` |
   | `ADMIN_PHONE` | Your mobile number, like `+919800000000` |

3. Deploy. The first deploy stops with "DATABASE_URL is required" if there is no database yet.
4. Open **Data & Storage**, then **Database**, and create one. Then deploy again. Netlify connects it by itself, and the deploy creates the tables and adds the demo listings.
5. Open the site and sign in with your number and the test password. You become the admin. Use any other mobile number with the same password to try a host or a guest. No texts are sent.

Anyone with the test password can sign in as anyone, so don't share it or put real details on the test site. The site shows a "Test site" banner and asks search engines to skip it. Use a separate site and database for the real launch.

## Production

The app stops at startup if a setting is missing or `SMS_PROVIDER` is `test`. A real SMS provider has to be added before launch. Never use `private-test` on the real site.
