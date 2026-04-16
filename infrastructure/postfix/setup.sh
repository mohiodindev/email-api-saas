#!/bin/bash
# ============================================================
# Postfix SMTP Server Setup Script — Email API SaaS
# ============================================================
# Usage: sudo bash setup.sh <your-domain.com>
# Example: sudo bash setup.sh example.com
#
# Prerequisites:
#   - Ubuntu 22.04
#   - Root access
#   - Public static IP
#   - Domain DNS pointing to this server
# ============================================================

set -euo pipefail

# --- Validate arguments ---
if [ -z "${1:-}" ]; then
    echo "Usage: sudo bash setup.sh <your-domain.com>"
    echo "Example: sudo bash setup.sh example.com"
    exit 1
fi

DOMAIN="$1"
MAIL_HOSTNAME="mail.${DOMAIN}"
DKIM_SELECTOR="mail"

echo "============================================"
echo "  Postfix SMTP Setup for: ${DOMAIN}"
echo "  Mail hostname: ${MAIL_HOSTNAME}"
echo "============================================"

# --- Step 1: Install packages ---
echo ""
echo "[1/8] Installing packages..."
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y postfix libsasl2-modules sasl2-bin \
    opendkim opendkim-tools \
    dovecot-core \
    certbot \
    mailutils

# --- Step 2: Generate Let's Encrypt TLS certificate ---
echo ""
echo "[2/8] Generating Let's Encrypt TLS certificate..."
echo "  Stopping Postfix temporarily for standalone certbot..."
systemctl stop postfix 2>/dev/null || true
certbot certonly --standalone -d "${MAIL_HOSTNAME}" --agree-tos --non-interactive --register-unsafely-without-email || {
    echo "  WARNING: certbot failed. Using self-signed cert as fallback."
    mkdir -p /etc/ssl/postfix
    openssl req -new -x509 -days 365 -nodes \
        -out /etc/ssl/postfix/smtp.crt \
        -keyout /etc/ssl/postfix/smtp.key \
        -subj "/CN=${MAIL_HOSTNAME}"
    chmod 600 /etc/ssl/postfix/smtp.key
}

# --- Step 3: Configure OpenDKIM ---
echo ""
echo "[3/8] Configuring OpenDKIM..."
mkdir -p /etc/opendkim/keys/${DOMAIN}

# Generate DKIM key pair
opendkim-genkey -b 2048 -d "${DOMAIN}" \
    -D "/etc/opendkim/keys/${DOMAIN}" \
    -s "${DKIM_SELECTOR}" -v

chown -R opendkim:opendkim /etc/opendkim
chmod 700 "/etc/opendkim/keys/${DOMAIN}"
chmod 600 "/etc/opendkim/keys/${DOMAIN}/${DKIM_SELECTOR}.private"

# OpenDKIM main config
cat > /etc/opendkim.conf << DKIMEOF
AutoRestart             Yes
AutoRestartRate         10/1h
Canonicalization        relaxed/simple
ExternalIgnoreList      refile:/etc/opendkim/TrustedHosts
InternalHosts           refile:/etc/opendkim/TrustedHosts
KeyTable                refile:/etc/opendkim/KeyTable
SigningTable            refile:/etc/opendkim/SigningTable
Mode                    sv
PidFile                 /run/opendkim/opendkim.pid
SignatureAlgorithm      rsa-sha256
UserID                  opendkim:opendkim
Socket                  inet:12301@localhost
Logwhy                  Yes
SyslogSuccess           Yes
DKIMEOF

# KeyTable
cat > /etc/opendkim/KeyTable << KTEOF
${DKIM_SELECTOR}._domainkey.${DOMAIN} ${DOMAIN}:${DKIM_SELECTOR}:/etc/opendkim/keys/${DOMAIN}/${DKIM_SELECTOR}.private
KTEOF

# SigningTable
cat > /etc/opendkim/SigningTable << STEOF
*@${DOMAIN} ${DKIM_SELECTOR}._domainkey.${DOMAIN}
STEOF

# TrustedHosts
cat > /etc/opendkim/TrustedHosts << THEOF
127.0.0.1
localhost
${DOMAIN}
*.${DOMAIN}
THEOF

# --- Step 4: Configure Dovecot SASL ---
echo ""
echo "[4/8] Configuring Dovecot SASL authentication..."
cat > /etc/dovecot/conf.d/10-master.conf << DOVEOF
service auth {
  unix_listener /var/spool/postfix/private/auth {
    mode = 0660
    user = postfix
    group = postfix
  }
}
DOVEOF

cat > /etc/dovecot/conf.d/10-auth.conf << DOVEOF
disable_plaintext_auth = yes
auth_mechanisms = plain login
!include auth-system.conf.ext
DOVEOF

# --- Step 5: Install Postfix configs ---
echo ""
echo "[5/8] Installing Postfix configuration..."
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

# Copy main.cf and substitute domain
cp "${SCRIPT_DIR}/main.cf" /etc/postfix/main.cf
sed -i "s/yourdomain.com/${DOMAIN}/g" /etc/postfix/main.cf
sed -i "s|smtpd_tls_cert_file = /etc/ssl/postfix/smtp.crt|smtpd_tls_cert_file = /etc/letsencrypt/live/${MAIL_HOSTNAME}/fullchain.pem|" /etc/postfix/main.cf
sed -i "s|smtpd_tls_key_file = /etc/ssl/postfix/smtp.key|smtpd_tls_key_file = /etc/letsencrypt/live/${MAIL_HOSTNAME}/privkey.pem|" /etc/postfix/main.cf

# Copy master.cf
cp "${SCRIPT_DIR}/master.cf" /etc/postfix/master.cf

# --- Step 6: Start services ---
echo ""
echo "[6/8] Starting services..."
systemctl enable opendkim
systemctl restart opendkim

systemctl enable dovecot
systemctl restart dovecot

systemctl enable postfix
systemctl restart postfix

# --- Step 7: Configure firewall ---
echo ""
echo "[7/8] Configuring firewall (UFW)..."
ufw allow 25/tcp   # SMTP
ufw allow 587/tcp  # Submission
ufw allow 465/tcp  # SMTPS
ufw allow 80/tcp   # HTTP (certbot renewal)
ufw allow 443/tcp  # HTTPS
echo "  Firewall rules added (run 'ufw enable' if not already active)"

# --- Step 8: Setup certbot auto-renewal ---
echo ""
echo "[8/8] Setting up certificate auto-renewal..."
cat > /etc/cron.d/certbot-postfix << CRONEOF
# Renew Let's Encrypt cert and reload Postfix
0 0 1 * * root certbot renew --quiet --post-hook "systemctl reload postfix"
CRONEOF

# --- Print DNS instructions ---
echo ""
echo "============================================"
echo "  SETUP COMPLETE!"
echo "============================================"
echo ""
echo "  Postfix is running on ports 25, 587, 465"
echo "  OpenDKIM is signing outbound mail"
echo "  SASL auth is enabled via Dovecot"
echo ""
echo "============================================"
echo "  REQUIRED DNS RECORDS"
echo "============================================"
echo ""
echo "  1. MX Record:"
echo "     ${DOMAIN}  MX  10  ${MAIL_HOSTNAME}"
echo ""
echo "  2. A Record:"
echo "     ${MAIL_HOSTNAME}  A  <YOUR_SERVER_IP>"
echo ""
echo "  3. SPF Record (TXT):"
echo "     ${DOMAIN}  TXT  \"v=spf1 mx a:${MAIL_HOSTNAME} ~all\""
echo ""
echo "  4. DKIM Record (TXT):"
echo "     Copy from: /etc/opendkim/keys/${DOMAIN}/${DKIM_SELECTOR}.txt"
echo ""
cat "/etc/opendkim/keys/${DOMAIN}/${DKIM_SELECTOR}.txt"
echo ""
echo "  5. DMARC Record (TXT):"
echo "     _dmarc.${DOMAIN}  TXT  \"v=DMARC1; p=quarantine; rua=mailto:dmarc@${DOMAIN}; ruf=mailto:dmarc@${DOMAIN}; fo=1\""
echo ""
echo "  6. PTR (Reverse DNS):"
echo "     Contact your hosting provider to set:"
echo "     <YOUR_SERVER_IP> → ${MAIL_HOSTNAME}"
echo ""
echo "============================================"
echo "  TEST COMMANDS"
echo "============================================"
echo ""
echo "  # Test SMTP handshake:"
echo "  openssl s_client -starttls smtp -connect ${MAIL_HOSTNAME}:587"
echo ""
echo "  # Send test email:"
echo "  echo 'Test from ${DOMAIN}' | mail -s 'SMTP Test' -r test@${DOMAIN} your@email.com"
echo ""
echo "  # Check mail log:"
echo "  sudo tail -f /var/log/mail.log"
echo ""
echo "  # Check queue:"
echo "  sudo postqueue -p"
echo ""
