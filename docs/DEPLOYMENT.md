# Running CERTPATH on a server

## Settings (.env)

Copy `.env.example` to `.env` and fill it in.

| Setting | What it is |
|---|---|
| `DATABASE_URL` | The SQLite database file. |
| `APP_URL` | The public address, e.g. `https://certpath.example.com`. Links in emails use it. **Required in production**: without it, reset and confirmation emails are not sent. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | Your email provider's SMTP details. Port 587 (STARTTLS) or 465 (TLS). |
| `MAIL_FROM` | The sender, e.g. `CERTPATH <no-reply@your-domain>`. Use an address your provider allows you to send from. |

Without SMTP settings, `npm run dev` prints each email (with its link) in the terminal so you can test.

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

## Moving to another server

**Everything (students, progress, courses):** stop the app, run `npm run db:backup`, and copy the backup file from `prisma/backups/` to the new server as the file named in `DATABASE_URL`. Then run `npx prisma migrate deploy` there.

**One course only:** on the old server open the course in the admin area and press **Download course file**. On the new server go to **Admin → Import**, choose the file under **Import a course file**, check the summary and import. The course arrives exactly as it was (publish state, edits and lesson images included). Importing never deletes anything and never touches students; importing the same file again changes nothing.
