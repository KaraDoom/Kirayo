# Put Kirayo online

Use Vercel or Netlify, not both. Either one runs Kirayo as a private test site, without an SMS or email account. Signing in needs a test password that only you know.

**The branch to deploy is `main`.** A branch without the app in it deploys without an error, then shows "404: NOT_FOUND".

## A private test site on Vercel

1. **Check the branch.** Open your project, then **Settings**, **Environments**, **Production**, **Branch Tracking**. It should say `main`.
2. **Create the database.** Open **Storage** and create a **Neon** database. Choose the **Washington, D.C.** region, because the site runs there too, and leave **OIDC tokens** off. Connect it to this project with **Production** and **Preview** ticked and no name prefix. That sets `DATABASE_URL` by itself.
3. **Add these environment variables** under **Settings**, then **Environment Variables**, for Production and Preview.

   | Name | Value |
   | --- | --- |
   | `TEST_PASSWORD` | A password you make up, at least 16 characters |
   | `APP_SECRET` | At least 32 random characters, for example from a password manager |
   | `SMS_PROVIDER` | `private-test` |
   | `ADMIN_PHONE` | Your mobile number, like `+919800000000` |
   | `CRON_SECRET` | At least 16 random letters and numbers, different from the others |

4. **Leave the build settings alone.** `vercel.json` sets them, including the Next.js preset. **Root Directory** must be empty.
5. **Deploy.** Open **Deployments**, choose **Create Deployment** and enter `main`. It creates the tables and adds the demo listings. If it stops with "Kirayo can't start", the lines below that say which variable to fix. Variables only reach new deployments, so deploy again after changing one.
6. **Sign in** on the site with your number and the test password. You become the admin.

Vercel runs the check for overdue requests and waiting emails once a day, at about 9 am in India, because its free plan allows no more. Bookings stay correct, because deadlines are also checked whenever a booking is opened or changed. Reminder emails can be late. On a paid plan, change `schedule` in `vercel.json` to `*/15 * * * *`.

## A private test site on Netlify

You need a Netlify plan with credits, because Netlify Database is only on those.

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

A check runs every 15 minutes to close overdue requests and send emails. It is under **Logs & metrics**, then **Functions**, as `deadlines`. It runs only on the published site, not on previews. Bookings stay correct even if it is late.

## Keep it private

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

Make a second project with its own database. Never use `private-test` there.

- **SMS:** open an [MSG91](https://msg91.com) account. Indian rules need your business registered on a telecom operator's DLT site first, with an approved sender name and code message. Add an OTP template with that wording to MSG91. Set `SMS_PROVIDER` to `msg91`, `MSG91_AUTH_KEY` to the key and `MSG91_TEMPLATE_ID` to the template. If the key is limited to certain IP addresses, turn that off, because Vercel's addresses change. Try one real sign-in before you tell anyone. Another provider can be added in `src/lib/sms`.
- **Settings:** use a new `APP_SECRET` and `CRON_SECRET`, leave out `TEST_PASSWORD`, and put your real number in `ADMIN_PHONE` before the first sign-in.
- **Email:** make a Resend account and verify your domain. Set `EMAIL_PROVIDER` to `resend`, `RESEND_API_KEY` to the key, and `EMAIL_FROM` to an address on that domain, like `Kirayo <bookings@example.com>`.
- **Terms:** have a lawyer review the terms and refund rules, then remove the draft notice in `src/app/terms/page.tsx`.
- **Backups:** check how long your database plan keeps them.
