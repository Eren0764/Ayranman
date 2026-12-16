# Security

For a security issue, use the repository's private vulnerability reporting option if enabled. Otherwise contact [Mnilax](https://x.com/mnilax) privately to arrange a reporting channel. Never paste tokens, browser profiles, cookies or private logs into a public issue.

AEGIS builds and runs without credentials. Keep hosting configuration and deployment credentials outside the checkout. Serve only the built game. Keep diagnostics, local captures and Blender backups private.

Before a release, review the staged files, run `npm run check` after building, and scan Git history with `gitleaks git . --redact`. Scan a clean export separately with `gitleaks dir . --redact`. If a real secret was exposed, revoke or rotate it before cleanup.
