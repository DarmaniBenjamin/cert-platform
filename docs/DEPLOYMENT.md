# Running PassPath on a server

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

### Putting the site on its domain

Point the domain at the server first (a DNS `A` record for the domain, and one for `www`, with the server's IP). Then, on the server as root:

```bash
bash /opt/certpath/app/deploy/set-domain.sh passpath.org you@example.com
```

It sets the domain in nginx, gets a Let's Encrypt certificate (renewed automatically) and sets the site address used in emails.

## Security in place

- Sessions: random 256-bit tokens in httpOnly, SameSite cookies; only a SHA-256 hash is stored. Students: 14 days; admins: 12 hours.
- Passwords: scrypt with a random salt. Changing or resetting a password signs out other devices.
- Sign-in throttling for students and admins; limits on registration, reset emails and confirmation emails.
- Every API write must come from this site (cross-site requests are refused).
- Security headers on every page: Content-Security-Policy, X-Frame-Options, HSTS, nosniff, Referrer-Policy, Permissions-Policy.
- Reset and confirmation links: single use, hashed in the database, 1 hour (reset) or 2 days (confirm).
- Database backups contain the saved SMTP password, so keep backups private.

## Moving to a new server (Linode or any Ubuntu VPS)

Everything the site has lives in one SQLite database: students, progress, admins, courses, lessons, question banks, lesson images, billing and email settings. Moving is: export that one file, set up the new server with it.

1. **On the current machine** (in the project folder): `npm run site:export`. It writes `exports/certpath-site-<date>.db.gz` and prints how many students, courses and lessons it holds. It is safe while the site runs. Keep the file private: it has password hashes and the saved email password.
2. **Create the server**: Ubuntu 24.04 LTS, at least 2 GB of memory recommended (1 GB works; the setup adds swap for building).
3. **Copy the export and the setup script to it**: `scp exports/certpath-site-<date>.db.gz deploy/linode-setup.sh root@<server-ip>:/root/`
4. **Run the setup on the server**: `ssh root@<server-ip>` then `bash /root/linode-setup.sh`. It asks for the domain (optional), the branch and, for a private repository, a GitHub token; it finds the export in /root by itself. It installs Node.js 22, nginx, SQLite and the firewall, downloads the code, loads the export, creates or updates every table (`prisma migrate deploy`), builds, starts the site as the `certpath` service, sets up nginx (and HTTPS when the domain already points to the server) and daily database backups.
5. **After it finishes**: sign in at `/admin-login` with your usual admin account and set **Admin → Settings → Email → Site address** to the new address.

Without an export the same script sets up an empty site and asks you to create the first admin.

**Where things are on the server**

| What | Where |
|---|---|
| Code | `/opt/certpath/app` |
| Database | `/var/lib/certpath/certpath.db` |
| Daily backups (03:30, kept 14 days) | `/var/lib/certpath/backups` |
| Service | `systemctl status certpath`, logs: `journalctl -u certpath -f` |

**Installing new code** after you push to GitHub: `bash /opt/certpath/app/deploy/update.sh` on the server. It backs up the database, downloads the code, adds new tables, rebuilds and restarts.

**Backup now**: `sudo -u certpath certpath-backup`. **Restore a backup**: `systemctl stop certpath`, then as the certpath user in `/opt/certpath/app`: `npm run site:import -- /var/lib/certpath/backups/<file>.db.gz && npx prisma migrate deploy`, then `systemctl start certpath`. The database it replaces is kept next to it.

**One course only:** on the old server open the course in the admin area and press **Download course file**. On the new server go to **Admin → Import**, choose the file under **Import a course file**, check the summary and import. The course arrives exactly as it was (publish state, edits and lesson images included). Importing never deletes anything and never touches students; importing the same file again changes nothing.
