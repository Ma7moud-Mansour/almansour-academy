# Deployment Guide — Campus Ambassador Recruitment Platform

> **Deployment Status Note**: Production VPS / DNS / Cloudflare / Hostinger credentials are not accessible from this local development workspace. No live production server was modified. Follow the exact verified steps below to deploy safely without interrupting `https://elmansour.online`.

## 1. Production infrastructure

The existing academy runs under PM2 on 127.0.0.1:3010. Keep its environment file and the ambassadors.elmansour.online virtual host intact.

## 2. DNS

Create only the ambassadorsform A record pointing to the academy VPS. Verify it with dig +short ambassadorsform.elmansour.online before requesting TLS.

## 3. Environment

Set RECRUITMENT_PUBLIC_URL=https://ambassadorsform.elmansour.online in the existing .env.production. Keep the main academy URL as the origin for activation and session cookies. Check that TRUST_PROXY is true and Nginx overwrites incoming forwarded headers.

## 4. HTTPS

For a fresh setup install only the HTTP block from deploy/nginx-ambassadors-recruitment.conf. Create the webroot /var/lib/letsencrypt/ambassadorsform, check nginx -t and reload Nginx. Request the certificate with the command below using the existing Certbot account.

    certbot certonly --webroot -w /var/lib/letsencrypt/ambassadorsform -d ambassadorsform.elmansour.online --deploy-hook 'nginx -t && systemctl reload nginx'

Install the HTTPS block, check nginx -t again and reload Nginx. Check that certbot.timer is active.

## 5. Safe Production Release Procedure

Always back up PostgreSQL BEFORE running migration `0017_ambassador_recruitment.sql` (note: migration `0017` is strictly additive and does not drop or alter existing student/course/financial data):

```bash
cd /home/almansour/htdocs/elmansour.online
set -a
source .env.production
set +a

# 1. Install dependencies & run quality checks
npm ci
npm test
npm run build

# 2. Mandatory verified PostgreSQL backup before migration
bash scripts/backup-postgres.sh

# 3. Apply additive migration 0017 & verify all expected tables
npm run db:migrate
npm run db:check

# 4. Reload PM2 with updated env vars
pm2 startOrReload ecosystem.config.cjs --update-env
pm2 save
```

## 6. Post-Deployment Verification Checklist

1. **Main Platform Regression**:
   - `curl -fsS https://elmansour.online/api/health` returns `200 OK`.
   - Main courses, student login, and `/control/login` load normally.
2. **Recruitment Subdomain Verification**:
   - `curl -I https://ambassadorsform.elmansour.online/` returns `200` with HTTPS, `Strict-Transport-Security`, and `Content-Security-Policy`.
   - `https://ambassadorsform.elmansour.online/` renders Arabic RTL by default; `?lang=en` renders English LTR.
   - `https://ambassadorsform.elmansour.online/apply` loads the 4-step wizard with active Egyptian universities.
   - `https://ambassadorsform.elmansour.online/courses` returns `308` redirect to `https://elmansour.online/courses`.
3. **End-to-End Smoke Test in staging with email disabled**:
   - Submit a test application, confirm reference code & private status token work on `/status`, review & evaluate inside `/control/ambassadors/applications`, then archive the test submission.
4. **Super Admin Initial Configuration**:
   - Open `/control/ambassadors/applications?tab=settings` as `super_admin` to configure approved commission & payout FAQ wording, optional response-time notice, and data retention days.

## 7. Rollback Procedure

If an unexpected issue occurs after release:
1. Disable new submissions immediately via `/control/ambassadors/applications?tab=settings` (`applications_open = false`) without downtime.
2. Or restore the previous Git commit / build artifact and reload PM2 (`pm2 reload ecosystem.config.cjs`). Because migration `0017` is strictly additive (new tables + nullable columns with defaults), older application builds continue operating safely against the migrated database.
