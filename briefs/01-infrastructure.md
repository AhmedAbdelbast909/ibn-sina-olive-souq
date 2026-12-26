<task>
Implement Phase 1 infrastructure for AutoVerse Smart Store in this empty repo at C:\Users\ahmed\Desktop\New folder.

Read AGENTS.md, docs/ARCHITECTURE.md, and docs/IMPLEMENTATION_PLAN.md first and follow them.

Create a local Docker Compose stack and bootstrap so WordPress + WooCommerce can run on this Windows machine:

1. docker-compose.yml with services:
   - mariadb (MariaDB 11, named volume, healthcheck)
   - wordpress (official WordPress image with PHP, named volume for wp-content, depends on healthy mariadb)
   - wpcli (wordpress:cli) used by bootstrap, not a long-running public service unless needed
   - backend placeholder is NOT required in this phase
2. .env.example with non-secret local defaults only. Never write real secrets. Never copy keys from the Desktop.
3. scripts/bootstrap.ps1 and scripts/bootstrap.sh that:
   - copy .env.example to .env if missing
   - docker compose up -d
   - wait for WordPress
   - install and activate WooCommerce via WP-CLI
   - set permalinks, Arabic locale if available, store currency EGP, COD enabled, other gateways disabled
   - create a WooCommerce REST API key with read/write and print instructions to save it into .env (do not print the secret into committed files)
   - activate the must-use plugin below
4. wordpress/mu-plugins/autoverse-core.php that:
   - registers custom order statuses: confirmed, preparing, shipped
   - forces COD orders to status on-hold and unpaid
   - never marks COD paid on confirm/ship/deliver
   - adds checkout fields conceptually prepared for the theme: governorate, city/area, detailed address, delivery instructions
   - exposes store settings used later (WhatsApp, phone, low-stock threshold) as WP options
5. wordpress/themes/autoverse-store/ as a minimal valid theme stub (style.css, index.php, functions.php) so later phases can flesh it out. RTL, Arabic, mobile viewport.
6. README.md with local start instructions.
7. docs/PROGRESS.md update: mark infrastructure in progress/done honestly.

Do not implement the Telegram bot, n8n node, or full storefront yet.
Do not git commit.
Do not put secrets in any committed file.
Leave Claude.lnk and .vscode untouched.
</task>

<verification_loop>
Run before finishing and fix failures:
  docker compose config
  If Docker is available: docker compose up -d, then confirm mariadb and wordpress containers are healthy/running.
  php -l is optional if PHP is missing on the host; at least ensure PHP files have no obvious syntax issues.
Confirm git status shows only intended new files.
</verification_loop>

<action_safety>
Scope strictly to infrastructure and bootstrap. No Telegram bot, no n8n package, no unrelated refactors.
Do NOT git add or git commit.
Do NOT read or copy Desktop API key files.
</action_safety>

<structured_output_contract>
End with a report:
  1. What changed and why
  2. Files touched
  3. Gate outcomes (docker compose config / container status)
  4. Anything left open or needing a decision
</structured_output_contract>
