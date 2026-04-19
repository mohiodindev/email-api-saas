#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────
# Dovecot IMAP / POP3 Setup Script
#
# Usage:
#   sudo bash setup.sh <primary-domain> [api-url] [auth-secret]
#
# Example:
#   sudo bash setup.sh example.com http://127.0.0.1:3000 my-secret-token
#
# This script:
#   1. Installs Dovecot (IMAP + POP3 + LMTP)
#   2. Creates vmail user/group for virtual mailbox storage
#   3. Configures auth via HTTP (our auth bridge)
#   4. Sets up Maildir storage under /var/mail/vhosts/
#   5. Enables quota plugin
#   6. Generates self-signed TLS cert (replace with Let's Encrypt for prod)
# ─────────────────────────────────────────────────────────────────

set -euo pipefail

DOMAIN="${1:?Usage: setup.sh <domain> [api-url] [auth-secret]}"
API_URL="${2:-http://127.0.0.1:3000}"
AUTH_SECRET="${3:-}"

echo "=== Dovecot Setup for ${DOMAIN} ==="
echo "    API URL:     ${API_URL}"
echo "    Auth Secret: ${AUTH_SECRET:+(set)}"
echo ""

# ── 1. Install Dovecot ──────────────────────────────────────────
echo "[1/7] Installing Dovecot..."
apt-get update -qq
apt-get install -y dovecot-imapd dovecot-pop3d dovecot-lmtpd dovecot-core curl jq

# ── 2. Create vmail user ────────────────────────────────────────
echo "[2/7] Creating vmail user..."
if ! id vmail &>/dev/null; then
  groupadd -g 5000 vmail
  useradd -g vmail -u 5000 -d /var/mail/vhosts -s /usr/sbin/nologin -m vmail
fi
mkdir -p "/var/mail/vhosts/${DOMAIN}"
chown -R vmail:vmail /var/mail/vhosts
chmod -R 770 /var/mail/vhosts

# ── 3. TLS certificate (self-signed — replace for prod) ────────
echo "[3/7] Generating self-signed TLS certificate..."
mkdir -p /etc/dovecot/ssl
if [ ! -f /etc/dovecot/ssl/dovecot.pem ]; then
  openssl req -new -x509 -days 3650 -nodes \
    -out /etc/dovecot/ssl/dovecot.pem \
    -keyout /etc/dovecot/ssl/dovecot.key \
    -subj "/CN=${DOMAIN}/O=Email-API-SaaS/C=US" 2>/dev/null
  chmod 600 /etc/dovecot/ssl/dovecot.key
  echo "    Self-signed cert created. Replace with Let's Encrypt for production."
else
  echo "    TLS cert already exists, skipping."
fi

# ── 4. Dovecot checkpassword script ────────────────────────────
echo "[4/7] Installing checkpassword auth script..."
cat > /usr/local/bin/dovecot-checkpw << 'CHECKPW_EOF'
#!/usr/bin/env bash
# Dovecot checkpassword protocol bridge to our HTTP auth API.
# Dovecot passes credentials via fd 3 as: "username\0password\0"
#
# Environment:
#   DOVECOT_AUTH_API_URL  — base URL of the auth bridge
#   DOVECOT_AUTH_SECRET   — shared secret header
#   AUTHORIZED_PROGRAM    — Dovecot passes $1 as the program to exec on success

set -euo pipefail

API_URL="${DOVECOT_AUTH_API_URL:-http://127.0.0.1:3000}"
SECRET="${DOVECOT_AUTH_SECRET:-}"

# Read credentials from fd 3 (checkpassword protocol)
CREDENTIALS=""
if [ -e /dev/fd/3 ]; then
  CREDENTIALS=$(cat <&3)
fi

# Parse null-separated username\0password\0
USERNAME=$(echo -n "$CREDENTIALS" | cut -d $'\0' -f1)
PASSWORD=$(echo -n "$CREDENTIALS" | cut -d $'\0' -f2)

if [ -z "$USERNAME" ] || [ -z "$PASSWORD" ]; then
  exit 2  # permanent failure
fi

# Build JSON payload safely using jq (prevents shell injection)
JSON_PAYLOAD=$(jq -n \
  --arg u "$USERNAME" \
  --arg p "$PASSWORD" \
  --arg proto "${AUTH_PROTOCOL:-imap}" \
  '{username: $u, password: $p, protocol: $proto}')

# Call our auth bridge
RESPONSE=$(curl -s -w "\n%{http_code}" \
  -X POST "${API_URL}/internal/dovecot/auth" \
  -H "Content-Type: application/json" \
  -H "X-Dovecot-Auth-Secret: ${SECRET}" \
  -d "$JSON_PAYLOAD" \
  --connect-timeout 5 --max-time 10 2>/dev/null) || {
  exit 111  # temporary failure — Dovecot will retry
}

HTTP_CODE=$(echo "$RESPONSE" | tail -1)
BODY=$(echo "$RESPONSE" | sed '$d')

if [ "$HTTP_CODE" = "200" ]; then
  # Extract userdb fields from JSON response
  HOME=$(echo "$BODY" | grep -o '"home":"[^"]*"' | cut -d'"' -f4)
  MAIL=$(echo "$BODY" | grep -o '"mail":"[^"]*"' | cut -d'"' -f4)
  QUOTA=$(echo "$BODY" | grep -o '"quota_rule":"[^"]*"' | cut -d'"' -f4)

  # Set userdb environment for Dovecot
  export USER="$USERNAME"
  export HOME="${HOME:-/var/mail/vhosts/$(echo "$USERNAME" | cut -d@ -f2)/$(echo "$USERNAME" | cut -d@ -f1)}"
  export userdb_uid="vmail"
  export userdb_gid="vmail"
  export userdb_mail="${MAIL:-maildir:${HOME}/Maildir}"
  [ -n "$QUOTA" ] && export userdb_quota_rule="$QUOTA"

  # Execute the authorized program (Dovecot passes this as $1)
  exec "$@"
else
  exit 2  # authentication failed
fi
CHECKPW_EOF
chmod 755 /usr/local/bin/dovecot-checkpw

# Write environment config for the checkpassword script
cat > /etc/dovecot/checkpw-env << EOF
DOVECOT_AUTH_API_URL=${API_URL}
DOVECOT_AUTH_SECRET=${AUTH_SECRET}
EOF
chmod 600 /etc/dovecot/checkpw-env

# ── 5. Main Dovecot configuration ──────────────────────────────
echo "[5/7] Writing Dovecot configuration..."

cat > /etc/dovecot/dovecot.conf << 'DOVECOT_CONF'
# ─────────────────────────────────────────────────────────────
# Dovecot configuration for Email API SaaS
# Virtual-user IMAP + POP3 with HTTP-based auth bridge
# ─────────────────────────────────────────────────────────────

protocols = imap pop3 lmtp

# Listen on all interfaces (restrict via firewall in production)
listen = *, ::

# Logging
log_path = /var/log/dovecot/dovecot.log
info_log_path = /var/log/dovecot/dovecot-info.log

# Disable plaintext auth on non-TLS connections
disable_plaintext_auth = yes
auth_mechanisms = plain login

# ── Mail location (virtual users) ──────────────────────────
mail_location = maildir:/var/mail/vhosts/%d/%n/Maildir
mail_uid = vmail
mail_gid = vmail
first_valid_uid = 5000
last_valid_uid = 5000

# ── TLS ────────────────────────────────────────────────────
ssl = required
ssl_cert = </etc/dovecot/ssl/dovecot.pem
ssl_key = </etc/dovecot/ssl/dovecot.key
ssl_min_protocol = TLSv1.2
ssl_prefer_server_ciphers = yes

# ── Authentication ─────────────────────────────────────────
# Use checkpassword driver pointing to our HTTP auth bridge
passdb {
  driver = checkpassword
  args = /usr/bin/env $(cat /etc/dovecot/checkpw-env | tr '\n' ' ') /usr/local/bin/dovecot-checkpw
}

userdb {
  driver = checkpassword
  args = /usr/bin/env $(cat /etc/dovecot/checkpw-env | tr '\n' ' ') /usr/local/bin/dovecot-checkpw
}

# ── Quota ──────────────────────────────────────────────────
mail_plugins = $mail_plugins quota

protocol imap {
  mail_plugins = $mail_plugins imap_quota
}

plugin {
  # Default quota — overridden per-user via checkpassword userdb
  quota = maildir:User quota
  quota_rule = *:storage=1G
  quota_grace = 10%%
  quota_status_success = DUNNO
  quota_status_nouser = DUNNO
  quota_status_overquota = "552 5.2.2 Mailbox is full"
}

# ── Service configuration ──────────────────────────────────
service imap-login {
  inet_listener imap {
    port = 143
  }
  inet_listener imaps {
    port = 993
    ssl = yes
  }
}

service pop3-login {
  inet_listener pop3 {
    port = 110
  }
  inet_listener pop3s {
    port = 995
    ssl = yes
  }
}

service auth {
  unix_listener auth-userdb {
    mode = 0660
    user = vmail
    group = vmail
  }
}

# ── Namespace ──────────────────────────────────────────────
namespace inbox {
  inbox = yes
  separator = /

  mailbox Drafts {
    special_use = \Drafts
    auto = subscribe
  }
  mailbox Sent {
    special_use = \Sent
    auto = subscribe
  }
  mailbox Trash {
    special_use = \Trash
    auto = subscribe
  }
  mailbox Spam {
    special_use = \Junk
    auto = subscribe
  }
}
DOVECOT_CONF

# ── 6. Create log directory ────────────────────────────────────
echo "[6/7] Setting up log directory..."
mkdir -p /var/log/dovecot
chown root:root /var/log/dovecot

# ── 7. Enable and start Dovecot ────────────────────────────────
echo "[7/7] Starting Dovecot..."
systemctl enable dovecot
systemctl restart dovecot

echo ""
echo "=== Dovecot Setup Complete ==="
echo ""
echo "Services:"
echo "  IMAP:  143 (STARTTLS), 993 (TLS)"
echo "  POP3:  110 (STARTTLS), 995 (TLS)"
echo ""
echo "Auth bridge: ${API_URL}/internal/dovecot/auth"
echo ""
echo "Mail storage: /var/mail/vhosts/<domain>/<user>/Maildir"
echo ""
echo "Next steps:"
echo "  1. Replace self-signed TLS cert with Let's Encrypt"
echo "  2. Set DOVECOT_AUTH_SECRET in both .env and this script"
echo "  3. Configure firewall to allow ports 143, 993, 110, 995"
echo "  4. Test: openssl s_client -connect localhost:993"
echo "  5. Test auth: curl -X POST http://localhost:3000/internal/dovecot/auth \\"
echo "       -H 'Content-Type: application/json' \\"
echo "       -d '{\"username\":\"user@${DOMAIN}\",\"password\":\"test\"}'"
echo ""
