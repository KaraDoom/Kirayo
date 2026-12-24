# Put Kirayo online

## A private test site on Netlify

This runs Kirayo online without an SMS or email account. Signing in needs a test password that only you know. You need a Netlify plan with credits, because Netlify Database is only on those.

**The branch to deploy is `claude/project-thread-rbn7ri`** until its pull request is merged. After that, use `main`.

1. **Pick the branch.** In a new Netlify project, choose it while importing this repository from GitHub. In a project you already made, open **Project configuration**, **Developer settings**, **Continuous deployment**, **Branches and deploy contexts**, then **Configure**, and set the production branch.
2. **Leave the build settings empty.** `netlify.toml` has them.
3. **Add these environment variables** under **Project configuration**, then **Environment variables**. Mark the first two as secret.

   | Name | Value |
   | --- | --- |
   | `TEST_PASSWORD` | A password you make up, at least 16 characters |
   | `APP_SECRET` | At least 32 random characters, for example from a password manager |
   | `SMS_PROVIDER` | `private-test` |
   | `ADMIN_PHONE` | Your mobile number, like `+919800000000` |

4. **Create the database.** Open **Data & Storage**, then **Database**, and create one. Netlify connects it by itself.
5. **Deploy.** Open **Deploys** and trigger a deploy. It creates the tables and adds the demo listings. If it stops with "Kirayo can't start", the lines below that say which variable to fix.
6. **Sign in** with your number and the test password. You become the admin.

Anyone with the test password can sign in as anyone, so don't share it or enter real details. The site shows a "Test site" banner and asks search engines to skip it.

## What to try

Use a separate private window for each person. All of them use the same test password, and no texts or emails are sent.

| Person | Mobile number |
| --- | --- |
| Admin | The one in `ADMIN_PHONE` |
| Demo host, who owns the demo listings | `6000000000` |
| Guest | Any other number that starts with 6 to 9 |

1. **Guest:** open a demo listing, choose **Request to book** and send a request.
2. **Host:** open **Your spaces**, then **Requests**, and accept it.
3. **Guest:** open **My bookings**. The UPI details are there, but not the address. Mark the advance as paid without sending money.
4. **Host:** confirm the advance.
5. **Guest:** the booking now shows the exact address. Cancel it, and see the refund appear for both sides.
6. **Admin:** open **Admin**. The overview shows what needs you. **Emails** shows every email people would have received.

A booking can be marked as completed, reviewed or reported for damage only after its time has passed.

## Before real guests use it

Make a second Netlify project with its own database. Never use `private-test` there.

- **SMS:** choose a provider. Someone has to add it in `src/lib/sms`. The app refuses to start on a real site without one.
- **Email:** make a Resend account and verify your domain. Set `EMAIL_PROVIDER` to `resend`, `RESEND_API_KEY` to the key, and `EMAIL_FROM` to an address on that domain, like `Kirayo <bookings@example.com>`.
- **Terms:** have a lawyer review the terms and refund rules, then remove the draft notice in `src/app/terms/page.tsx`.
- **Backups:** check how long your database plan keeps them.

A check runs every 15 minutes to close overdue requests and send emails. It is under **Logs & metrics**, then **Functions**, as `deadlines`. It runs only on the published site, not on previews. Bookings stay correct even if it is late.
