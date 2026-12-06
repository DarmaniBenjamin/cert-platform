# Running CERTPATH on a server

## Settings

`.env` only needs `DATABASE_URL` (the SQLite database file). See `.env.example`.

Email is set up in **Admin → Settings → Email**:

- **Site address**: the address students use, e.g. `https://certpath.example.com`. Links in emails point here. On a live server, reset and confirmation emails are not sent until it is set.
- **Email provider**: pick Gmail, Outlook, Zoho, Brevo or Resend to fill in the server and port, or enter your own SMTP details.
- **Username and password**: your provider's SMTP login. For Gmail use an app password, not your normal password. The password is stored in the database and never shown again.
- **Sender name and address**: what students see in the From line. Use an address your provider lets you send from.
- **Send test**: sends an email with the saved settings and shows the email server's exact error if it fails.

While no email server is set, `npm run dev` prints each email (with its link) in the terminal so you can test.

## Billing (free trial and monthly plan)

Set in **Admin → Billing**. It starts **off**: everyone can open everything, exactly as before.

- **Test mode** turns on the free trial and the monthly plan with test cards (`4242 4242 4242 4242` works). No real money moves, so keep billing off on the live site until a real payment provider is connected.
- **Free during the trial**: tick the modules (their lessons, lesson labs and quiz) and extra catalogue labs that trial students can open. Course-wide exams need the paid plan.
- New students save a card and the trial starts. When it ends the card is charged every month until they cancel. Cancelling keeps access until the end of the trial or paid month. A failed charge locks the course until the card is updated.
- **Give free access** gives a student full access with no charge, until a date or with no end.
- Only the card brand, last four digits and expiry are stored, never the card number.
- In test mode, charges that are due are made when the student next visits or when an admin opens Admin → Billing.

## HTTPS and the reverse proxy

Run the app behind nginx or Caddy with HTTPS. The proxy must pass the original host and scheme so sign-in cookies are marked Secure and cross-site checks work:

```nginx
location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    client_max_body_size 60m;   # course files can be up to 50 MB
}
```

Sign-in throttling is kept in the app's memory, which is right for a single app server.

## Security in place

- Sessions: random 256-bit tokens in httpOnly, SameSite cookies; only a SHA-256 hash is stored. Students: 14 days; admins: 12 hours.
- Passwords: scrypt with a random salt. Changing or resetting a password signs out other devices.
- Sign-in throttling for students and admins; limits on registration, reset emails and confirmation emails.
- Every API write must come from this site (cross-site requests are refused).
- Security headers on every page: Content-Security-Policy, X-Frame-Options, HSTS, nosniff, Referrer-Policy, Permissions-Policy.
- Reset and confirmation links: single use, hashed in the database, 1 hour (reset) or 2 days (confirm).
- Database backups contain the saved SMTP password, so keep backups private.

## Moving to another server

**Everything (students, progress, courses):** stop the app, run `npm run db:backup`, and copy the backup file from `prisma/backups/` to the new server as the file named in `DATABASE_URL`. Then run `npx prisma migrate deploy` there.

**One course only:** on the old server open the course in the admin area and press **Download course file**. On the new server go to **Admin → Import**, choose the file under **Import a course file**, check the summary and import. The course arrives exactly as it was (publish state, edits and lesson images included). Importing never deletes anything and never touches students; importing the same file again changes nothing.
