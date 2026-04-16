/**
 * DNS Record Utilities
 * Generates SPF, DKIM, and DMARC records for domain verification
 */

const crypto = require('crypto');

/**
 * Generate a domain verification token (TXT record value)
 */
const generateVerificationToken = () => {
  return `email-api-verify=${crypto.randomBytes(16).toString('hex')}`;
};

/**
 * Generate SPF record for the domain
 * Allows our mail server to send on behalf of the domain
 */
const generateSpfRecord = (mailServerHostname) => {
  const host = mailServerHostname || 'mail.emailapi.com';
  return `v=spf1 include:${host} ~all`;
};

/**
 * Generate DKIM key pair and record
 * Returns selector, private key, and DNS TXT record value
 */
const generateDkimRecord = (domainName) => {
  const selector = `emailapi${Date.now().toString(36)}`;

  // Generate RSA key pair for DKIM signing
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: {
      type: 'spki',
      format: 'pem',
    },
    privateKeyEncoding: {
      type: 'pkcs8',
      format: 'pem',
    },
  });

  // Extract the base64 public key (strip PEM headers and newlines)
  const publicKeyBase64 = publicKey
    .replace('-----BEGIN PUBLIC KEY-----', '')
    .replace('-----END PUBLIC KEY-----', '')
    .replace(/\n/g, '')
    .trim();

  // DKIM TXT record value
  const dkimTxtValue = `v=DKIM1; k=rsa; p=${publicKeyBase64}`;

  return {
    selector,
    privateKey,
    dnsRecord: dkimTxtValue,
    dnsName: `${selector}._domainkey.${domainName}`,
  };
};

/**
 * Generate DMARC record for the domain
 */
const generateDmarcRecord = (domainName) => {
  return `v=DMARC1; p=quarantine; rua=mailto:dmarc@${domainName}; pct=100`;
};

/**
 * Build the full set of DNS records a user needs to configure
 */
const generateDnsRecords = (domainName) => {
  const verificationToken = generateVerificationToken();
  const spfRecord = generateSpfRecord();
  const dkim = generateDkimRecord(domainName);
  const dmarcRecord = generateDmarcRecord(domainName);

  return {
    verificationToken,
    spf: {
      type: 'TXT',
      name: domainName,
      value: spfRecord,
    },
    dkim: {
      type: 'TXT',
      name: dkim.dnsName,
      selector: dkim.selector,
      value: dkim.dnsRecord,
      privateKey: dkim.privateKey,
    },
    dmarc: {
      type: 'TXT',
      name: `_dmarc.${domainName}`,
      value: dmarcRecord,
    },
  };
};

module.exports = {
  generateVerificationToken,
  generateSpfRecord,
  generateDkimRecord,
  generateDmarcRecord,
  generateDnsRecords,
};
