# Postfix SMTP Server — Production Deployment Guide

## Overview

This guide configures a production-grade SMTP server for the Email API SaaS using:

- **Postfix** — Mail Transfer Agent (MTA)
- **OpenDKIM** — DKIM email signing
- **Dovecot** — SASL authentication provider
- **Let's Encrypt** — TLS certificates
- **Ports:** 25 (SMTP), 587 (Submission), 465 (SMTPS)

## Prerequisites

- Ubuntu 22.04 server
- Public static IP address
- Root/sudo access
- Domain name with DNS access
- Ports 25, 587, 465 open in firewall

## Quick Start (Automated)

```bash
# Clone the repo on your production server
git clone <repo-url>
cd email-api-saas/infrastructure/postfix

# Run the setup script with your domain
sudo bash setup.sh yourdomain.com
```

The script handles everything: package installation, TLS certs, OpenDKIM keys, SASL auth, Postfix config, firewall rules, and prints the DNS records you need to add.

---

## Manual Installation

### Step 1: Install Packages

```bash
sudo apt-get update
sudo apt-get install -y \
    postfix libsasl2-modules sasl2-bin \
    opendkim opendkim-tools \
    dovecot-core \
    certbot \
    mailutils
```

When prompted, select **Internet Site** and enter `mail.yourdomain.com` as the system mail name.

### Step 2: TLS Certificate (Let's Encrypt)

```bash
# Stop any service on port 80 temporarily
sudo systemctl stop nginx 2>/dev/null || true

# Get certificate
sudo certbot certonly --standalone -d mail.yourdomain.com

# Auto-renewal cron
echo '0 0 1 * * root certbot renew --quiet --post-hook "systemctl reload postfix"' | \
    sudo tee /etc/cron.d/certbot-postfix
```

### Step 3: Configure OpenDKIM

```bash
# Generate DKIM key pair (2048-bit RSA)
sudo mkdir -p /etc/opendkim/keys/yourdomain.com
sudo opendkim-genkey -b 2048 -d yourdomain.com \
    -D /etc/opendkim/keys/yourdomain.com -s mail -v

# Set permissions
sudo chown -R opendkim:opendkim /etc/opendkim
sudo chmod 700 /etc/opendkim/keys/yourdomain.com
sudo chmod 600 /etc/opendkim/keys/yourdomain.com/mail.private
```

Copy `opendkim.conf` to `/etc/opendkim.conf` and create the supporting files:

**`/etc/opendkim/KeyTable`:**
```
mail._domainkey.yourdomain.com yourdomain.com:mail:/etc/opendkim/keys/yourdomain.com/mail.private
```

**`/etc/opendkim/SigningTable`:**
```
*@yourdomain.com mail._domainkey.yourdomain.com
```

**`/etc/opendkim/TrustedHosts`:**
```
127.0.0.1
localhost
yourdomain.com
*.yourdomain.com
```

### Step 4: Configure Dovecot SASL

**`/etc/dovecot/conf.d/10-master.conf`:**
```
service auth {
  unix_listener /var/spool/postfix/private/auth {
    mode = 0660
    user = postfix
    group = postfix
  }
}
```

**`/etc/dovecot/conf.d/10-auth.conf`:**
```
disable_plaintext_auth = yes
auth_mechanisms = plain login
!include auth-system.conf.ext
```

### Step 5: Install Postfix Configs

```bash
# Copy config files (replace yourdomain.com with your actual domain)
sudo cp main.cf /etc/postfix/main.cf
sudo cp master.cf /etc/postfix/master.cf

# Replace placeholder domain
sudo sed -i 's/yourdomain.com/YOURDOMAIN/g' /etc/postfix/main.cf

# Update TLS paths for Let's Encrypt
sudo sed -i 's|/etc/ssl/postfix/smtp.crt|/etc/letsencrypt/live/mail.YOURDOMAIN/fullchain.pem|' /etc/postfix/main.cf
sudo sed -i 's|/etc/ssl/postfix/smtp.key|/etc/letsencrypt/live/mail.YOURDOMAIN/privkey.pem|' /etc/postfix/main.cf
```

### Step 6: Start Services

```bash
sudo systemctl enable opendkim && sudo systemctl restart opendkim
sudo systemctl enable dovecot && sudo systemctl restart dovecot
sudo systemctl enable postfix && sudo systemctl restart postfix
```

### Step 7: Firewall

```bash
sudo ufw allow 25/tcp    # SMTP
sudo ufw allow 587/tcp   # Submission (authenticated)
sudo ufw allow 465/tcp   # SMTPS (legacy SSL)
sudo ufw enable
```

---

## DNS Configuration

### 1. MX Record
```
yourdomain.com.    IN    MX    10    mail.yourdomain.com.
```

### 2. A Record
```
mail.yourdomain.com.    IN    A    <YOUR_SERVER_IP>
```

### 3. SPF Record (TXT)
```
yourdomain.com.    IN    TXT    "v=spf1 mx a:mail.yourdomain.com ~all"
```

Explanation:
- `mx` — allow servers listed in MX records
- `a:mail.yourdomain.com` — allow this specific server
- `~all` — soft-fail everything else (use `-all` for strict after testing)

### 4. DKIM Record (TXT)

Get the public key from:
```bash
sudo cat /etc/opendkim/keys/yourdomain.com/mail.txt
```

Add as a TXT record:
```
mail._domainkey.yourdomain.com.    IN    TXT    "v=DKIM1; h=sha256; k=rsa; p=<YOUR_PUBLIC_KEY>"
```

**Note:** The key is often split across multiple strings. Concatenate them into one value when adding to DNS.

### 5. DMARC Record (TXT)
```
_dmarc.yourdomain.com.    IN    TXT    "v=DMARC1; p=quarantine; rua=mailto:dmarc@yourdomain.com; ruf=mailto:dmarc@yourdomain.com; fo=1"
```

Policy options:
- `p=none` — monitoring only (start here)
- `p=quarantine` — suspicious mail goes to spam
- `p=reject` — fail authentication = reject

### 6. PTR (Reverse DNS)

Contact your hosting provider (AWS, DigitalOcean, Hetzner, etc.) to set the reverse DNS:
```
<YOUR_SERVER_IP> → mail.yourdomain.com
```

This is critical for email deliverability. Most providers have a control panel setting for this.

---

## Testing Commands

### SMTP Handshake Test
```bash
# Port 25 (SMTP)
openssl s_client -starttls smtp -connect mail.yourdomain.com:25

# Port 587 (Submission with STARTTLS)
openssl s_client -starttls smtp -connect mail.yourdomain.com:587

# Port 465 (SMTPS)
openssl s_client -connect mail.yourdomain.com:465
```

### Send Test Email
```bash
echo "Test email from Postfix" | mail -s "SMTP Test" -r test@yourdomain.com recipient@gmail.com
```

### Check Mail Log
```bash
sudo tail -f /var/log/mail.log
```

### Check Mail Queue
```bash
# View queue
sudo postqueue -p

# Flush queue (retry all)
sudo postqueue -f

# Delete all queued mail
sudo postsuper -d ALL
```

### Verify DKIM Signing
```bash
# Send email and check headers at recipient
# Look for: DKIM-Signature header in received email
# Or use: https://www.mail-tester.com/
```

### Verify DNS Records
```bash
# SPF
dig TXT yourdomain.com +short

# DKIM
dig TXT mail._domainkey.yourdomain.com +short

# DMARC
dig TXT _dmarc.yourdomain.com +short

# MX
dig MX yourdomain.com +short

# PTR (reverse DNS)
dig -x <YOUR_SERVER_IP> +short
```

---

## Security Checklist

- [x] **No open relay** — `reject_unauth_destination` in relay restrictions
- [x] **TLS enforced** — `smtpd_tls_auth_only = yes` (auth only over TLS)
- [x] **Strong ciphers** — TLSv1.2+ only, SSLv2/SSLv3/TLSv1/TLSv1.1 disabled
- [x] **SASL auth** — Only authenticated users can relay mail
- [x] **RBL checks** — Spamhaus + SpamCop blocklist checking
- [x] **HELO required** — Invalid HELO hostnames rejected
- [x] **DKIM signing** — All outbound mail signed
- [x] **Message size limit** — 25MB max
- [x] **Minimal banner** — No Postfix version exposed

## Integration with Email API SaaS

Update your `.env` file to point the Node.js app at the local Postfix:

```env
SMTP_HOST=127.0.0.1
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=<system_user>
SMTP_PASS=<system_password>
```

The Email API SaaS app connects to Postfix via port 587 (submission) with SASL authentication. Postfix handles TLS, DKIM signing, and outbound delivery.

## Troubleshooting

| Symptom | Likely Cause | Fix |
|---------|-------------|-----|
| `Connection refused :25` | Firewall blocking | `sudo ufw allow 25/tcp` |
| `relay access denied` | Not authenticated | Use port 587 with SASL auth |
| `certificate verify failed` | Self-signed cert | Install Let's Encrypt cert |
| `SASL auth failed` | Dovecot not running | `sudo systemctl restart dovecot` |
| `milter service not available` | OpenDKIM down | `sudo systemctl restart opendkim` |
| Email goes to spam | Missing DNS records | Add SPF, DKIM, DMARC, PTR |
| `host not found` in milter | Chroot DNS issue | Use `127.0.0.1` not `localhost` in milter config |

## Adding Multiple Domains

For each new domain your SaaS users add:

```bash
# Generate DKIM key
sudo opendkim-genkey -b 2048 -d newdomain.com \
    -D /etc/opendkim/keys/newdomain.com -s mail

# Add to KeyTable
echo "mail._domainkey.newdomain.com newdomain.com:mail:/etc/opendkim/keys/newdomain.com/mail.private" \
    >> /etc/opendkim/KeyTable

# Add to SigningTable
echo "*@newdomain.com mail._domainkey.newdomain.com" \
    >> /etc/opendkim/SigningTable

# Add to TrustedHosts
echo "newdomain.com" >> /etc/opendkim/TrustedHosts
echo "*.newdomain.com" >> /etc/opendkim/TrustedHosts

# Reload OpenDKIM
sudo systemctl reload opendkim
```

The DKIM public key from `/etc/opendkim/keys/newdomain.com/mail.txt` must be added as a DNS TXT record by the domain owner.
