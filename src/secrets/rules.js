// Patterns for secrets that should never be written into code.
// Each rule: what it is, how bad it is, and a regular expression that finds it.

// Real keys mix letters and digits. This skips things like CSS class names.
const looksRandom = (value) => /\d/.test(value) && /[A-Za-z]/.test(value);

export const RULES = [
  { id: 'aws-access-key', name: 'AWS access key ID', level: 'high', regex: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g },
  { id: 'github-token', name: 'GitHub token', level: 'high', regex: /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{60,})\b/g },
  { id: 'anthropic-key', name: 'Anthropic API key', level: 'high', regex: /\bsk-ant-[A-Za-z0-9_-]{20,}/g },
  { id: 'openai-key', name: 'OpenAI API key', level: 'high', regex: /\bsk-(?!ant-)(?:proj-|svcacct-|admin-)?[A-Za-z0-9_-]{32,}/g, check: looksRandom },
  { id: 'stripe-live-key', name: 'Stripe live secret key', level: 'high', regex: /\b[sr]k_live_[A-Za-z0-9]{20,}\b/g },
  { id: 'google-api-key', name: 'Google API key', level: 'high', regex: /\bAIza[0-9A-Za-z_-]{35}(?![0-9A-Za-z_-])/g },
  { id: 'slack-token', name: 'Slack token', level: 'high', regex: /\bxox[baprs]-[A-Za-z0-9-]{10,}/g },
  { id: 'slack-webhook', name: 'Slack webhook URL', level: 'high', regex: /https:\/\/hooks\.slack\.com\/services\/T[A-Za-z0-9]+\/B[A-Za-z0-9]+\/[A-Za-z0-9]+/g },
  { id: 'huggingface-token', name: 'Hugging Face token', level: 'high', regex: /\bhf_[A-Za-z0-9]{34,}\b/g },
  {
    id: 'private-key',
    name: 'Private key',
    level: 'high',
    regex: /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP |ENCRYPTED )?PRIVATE KEY(?: BLOCK)?-----/g,
    showMatch: true, // the header line itself is not secret, so it is safe to print
  },
  {
    id: 'database-url',
    name: 'Database URL with a password',
    level: 'high',
    regex: /\b(?:postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?|rediss?|amqps?):\/\/[^\s:@/'"]+:([^\s@'"]+)@/g,
    secretGroup: 1,
  },
  // The two "generic" rules must stay last: they are skipped on lines a specific rule already caught.
  {
    id: 'generic-secret',
    name: 'Hard-coded password or secret',
    level: 'medium',
    regex: /\b[\w-]*(?:api[_-]?key|secret|password|passwd|pwd|token|auth)[\w-]*["']?\s*[:=]\s*["']([^"'\s]{8,})["']/gi,
    secretGroup: 1,
    check: looksRandom,
    generic: true,
  },
  {
    id: 'env-secret',
    name: 'Hard-coded secret (KEY=value)',
    level: 'medium',
    regex: /^\s*(?:export\s+)?[A-Z0-9_]*(?:KEY|SECRET|PASSWORD|TOKEN|PASS)[A-Z0-9_]*\s*=\s*([^\s"'#]{8,})\s*$/g,
    secretGroup: 1,
    check: looksRandom,
    generic: true,
  },
];

// Values like "your_api_key_here" or "${DB_PASSWORD}" are placeholders, not real secrets.
const PLACEHOLDER = /your[_-]|example|changeme|change[_-]me|placeholder|dummy|sample|fake|redacted|<[^>]*>|\$\{|\{\{|\$\(|process\.env|os\.environ|getenv|^x+$|^\*+$|^\.+$|xxxx/i;

export function isPlaceholder(value) {
  return PLACEHOLDER.test(value);
}
