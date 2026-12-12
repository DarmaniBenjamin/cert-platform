---
key: 4.4
title: Application Security and Network Services
description: Protect secrets, encrypt data at rest and in transit, handle data safely, understand the top OWASP threats - XSS, SQL injection and CSRF - and the role of firewalls, DNS, load balancers and reverse proxies in deploying an application.
objectives: 4.8, 4.9, 4.10
---

## Secrets and Data

### Keep secrets out of code

- **Never hard-code** passwords, API keys or tokens in scripts or commit them to Git: anyone with the repository, including its history, has them.
- Use **environment variables** (`os.environ["MERAKI_API_KEY"]`), a **secrets manager** (HashiCorp Vault, AWS Secrets Manager) or the CI/CD system's protected variables.
- Add secret files to `.gitignore`; rotate any secret that leaked.

```python Read a secret from the environment
import os

os.environ["MERAKI_API_KEY"] = "demo-key-123"          # in real life this is set outside the script
api_key = os.environ.get("MERAKI_API_KEY")
if not api_key:
    raise SystemExit("Set MERAKI_API_KEY first")
print("Key loaded:", api_key[:4] + "*" * (len(api_key) - 4))
```

### Encryption and data handling

- **In transit**: TLS (HTTPS, SSH, NETCONF over SSH). Validate certificates.
- **At rest**: encrypt disks and databases; **hash** passwords with a slow salted algorithm (bcrypt, scrypt, Argon2), never store them in plain text or with a fast hash like MD5.
- **Data handling**: collect only what you need, mask personal data in logs, validate all input, and apply least privilege to who can read it.

? [a44-store] How should an application store user passwords?
( ) Encrypted with a key kept in the same database
( ) In plain text, protected by database permissions
(x) As salted hashes with a slow algorithm such as bcrypt
( ) Base64-encoded

## OWASP Top Threats

### XSS, SQL injection, CSRF

**OWASP** (Open Worldwide Application Security Project) publishes the most critical web application risks. The exam focuses on three:

- **SQL injection**: user input is pasted into a database query, so input like `' OR '1'='1` changes the query itself. **Fix**: parameterized queries (prepared statements), input validation, least-privilege database accounts.
- **Cross-site scripting (XSS)**: an attacker gets their **script** into a page other users view (a comment containing `<script>`), which runs in victims' browsers and can steal sessions. **Fix**: encode output, validate input, Content Security Policy.
- **Cross-site request forgery (CSRF)**: a malicious site makes a logged-in user's browser send a request to your app (change a password, transfer money) using the user's cookies. **Fix**: anti-CSRF tokens, SameSite cookies, re-authentication for sensitive actions.

```python SQL injection, and the fix
#! expect: WHERE name = ?
attack = "' OR '1'='1"

# Unsafe: the input is pasted into the SQL text, so it becomes part of the query
unsafe = f"SELECT name FROM users WHERE name = '{attack}'"
print("Unsafe:", unsafe)
print("  -> the WHERE clause is now always true, so every user is returned")

# Safe: a parameterized query keeps the SQL fixed and sends the input separately, as data
query = "SELECT name FROM users WHERE name = ?"
params = (attack,)
print("Safe:  ", query, params)
print("  -> the database looks for a user literally named", repr(attack), "and finds none")
```

? [a44-sqli] What is the main defence against SQL injection? = parameterized queries | prepared statements | parameterised queries | parameterized query

? [a44-xss] An attacker posts a comment containing a script that runs in other users' browsers. Which attack is this?
(x) Cross-site scripting (XSS)
( ) SQL injection
( ) CSRF
( ) DNS spoofing

## Network Services in Deployment

### What sits in front of an application

- **Firewall**: allows only the ports the application needs (443 to the web tier, the database port only from the app tier).
- **DNS**: maps the application's name to its address; changing DNS records is also how traffic is moved during migrations or failover (keep TTLs low beforehand).
- **Load balancer**: spreads requests across several servers (round robin, least connections), runs **health checks** and removes failed servers, often terminates TLS.
- **Reverse proxy**: receives client requests on behalf of the servers (NGINX, HAProxy): hides the servers, terminates TLS, caches, compresses and routes by URL path. A load balancer is a kind of reverse proxy.

? [a44-lb] Which component removes a failed web server from service using health checks? = load balancer | a load balancer

## Lesson Summary

### What to remember

- Secrets: never in code or Git; environment variables, secrets managers, CI/CD protected variables.
- Encrypt **in transit** (TLS) and **at rest**; hash passwords with salted slow algorithms; minimize and mask data.
- **SQLi** → parameterized queries; **XSS** → output encoding, CSP; **CSRF** → anti-CSRF tokens, SameSite cookies.
- **Firewall** (allowed ports), **DNS** (names, migrations), **load balancer** (distribution, health checks), **reverse proxy** (front door: TLS, caching, routing).
