# Deploying IdeaLoop AI on AWS (free tier, no domain needed)

One CloudFront distribution serves both the UI and the API on the same free HTTPS address.

```
                                  ┌─ default (*)  ──OAC──▶  S3 bucket (private): frontend/out/*
 Browser ──HTTPS──▶ CloudFront ───┤
   https://dxxxx.cloudfront.net   └─ /api/*  ──HTTP :80──▶  EC2: Nginx ──▶ PM2 → Express 127.0.0.1:5000
                                                                                   └──▶ MongoDB Atlas (M0)
```

**Why this setup:**
- **No domain or Certbot.** CloudFront's `*.cloudfront.net` certificate covers both the UI and the API.
- **No mixed content.** The browser only ever talks HTTPS to CloudFront.
- **No CORS.** The UI calls `/api/...` on its own origin. `NEXT_PUBLIC_API_URL` is left empty.
- **Cost.** CloudFront's always-free tier covers 1 TB transfer, 10 M requests and 2 M function invocations per month.

**Deploys are automatic.** [`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml) runs on every push to `main`:
- `backend/**` changes → SSH to EC2 → `git pull` → `npm ci` → `pm2 reload` → health check.
- `frontend/**` changes → `next build` → S3 sync → CloudFront invalidation.

> Placeholders used below:
> - `idealoop-frontend-<unique>`: your bucket name
> - `ap-south-1`: your region
> - `E123EXAMPLE`: your distribution ID
> - `dxxxx.cloudfront.net`: your distribution domain
> - `<ACCOUNT_ID>`: your 12-digit AWS account ID

> **Next.js, not Create React App.** This UI is a Next.js static export:
> - The build output is **`frontend/out/`**, not `dist/` or `build/`.
> - Every route has its own `index.html`, so **do not** map 403/404 → `/index.html` (that is the React Router trick). It would break deep links here. Use the CloudFront Function and `/404.html` (§6).

---

## 1. Prerequisites

| Item | Notes |
|---|---|
| **Elastic IP** on the instance | **Required.** The EC2 public DNS changes on every stop/start, which would break the CloudFront origin and the `EC2_HOST` secret. Allocate one, associate it, and use the matching DNS name `ec2-<ip-dashed>.<region>.compute.amazonaws.com`. The free tier includes 750 h/month of one public IPv4 for 12 months. |
| **MongoDB Atlas M0** (free) | Add the Elastic IP to Atlas → Network Access. Don't use the in-memory database in production: data is lost on restart, and it uses about 300 MB of a 1 GB instance. |
| **Node.js ≥ 20.9, git, pm2** on EC2 | `node -v` |
| **Repo cloned on EC2** at `~/aideaflow` | If the repo is private, `git pull` must work without a password. Add an SSH **deploy key** (read-only) to the repo and clone via `git@github.com:…`. |

## 2. EC2 security group

| Type | Port | Source | Why |
|---|---|---|---|
| SSH | 22 | 0.0.0.0/0 | GitHub Actions runners have changing IPs. Login is key-only, and the key lives only in the GitHub secret. |
| HTTP | 80 | **Prefix list `com.amazonaws.global.cloudfront.origin-facing`** | Only CloudFront can reach Nginx. Without this, anyone could call the API over plain HTTP at the EC2 address. |

Notes:
- **Don't open 5000 or 443.**
- In the console, pick the prefix list from the *Source* dropdown (start typing `cloudfront`).
- The prefix list counts as about 55 rules against the default limit of 60 per security group, so keep this group small.

## 3. EC2 one-time setup

SSH in (`ubuntu@<ip>` on Ubuntu, `ec2-user@<ip>` on Amazon Linux).

**Swap.** Recommended on 1 GB instances:
```bash
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

**API config.** `backend/.env` is not in git. Create it once on the server:
```bash
cd ~/aideaflow && git checkout main && git pull
cd backend
cp .env.example .env && nano .env
```
```ini
NODE_ENV=production
PORT=5000
HOST=127.0.0.1                       # only Nginx can reach Node
MONGODB_URI=mongodb+srv://USER:PASS@cluster0.xxxxx.mongodb.net/idealoop?retryWrites=true&w=majority
USE_IN_MEMORY_DB_FALLBACK=false
AUTO_SEED=true                       # demo data on an empty DB, see the warning below
JWT_SECRET=<output of: openssl rand -hex 48>
AI_MODE=auto
OPENAI_API_KEY=                      # optional; empty = labelled demo AI
AI_TIMEOUT_MS=50000                  # stays under CloudFront's 60 s origin timeout
CLIENT_ORIGIN=https://dxxxx.cloudfront.net   # harmless; same-origin requests don't need CORS
```

> ⚠️ **About `AUTO_SEED=true`:** it creates the demo accounts listed in the README, with their published passwords. For anything beyond a demo, change those passwords (or create real admins), then set `AUTO_SEED=false`.

**First start with PM2, plus start on boot:**
```bash
MONGOMS_DISABLE_POSTINSTALL=1 npm ci --omit=dev
pm2 start ecosystem.config.cjs           # process name: idealoop-api
curl -s http://127.0.0.1:5000/api/health # {"success":true,"status":"ok",...}
pm2 startup                              # run the "sudo env PATH=..." line it prints
pm2 save
pm2 install pm2-logrotate
```
[`backend/ecosystem.config.cjs`](../backend/ecosystem.config.cjs) runs one instance, because reminders are scheduled in-process. It restarts the process if memory goes above 450 MB.

## 4. Nginx (HTTP only; CloudFront handles HTTPS)

```bash
# Ubuntu
sudo apt update && sudo apt install -y nginx
sudo rm -f /etc/nginx/sites-enabled/default

# Amazon Linux 2023
sudo dnf install -y nginx
sudo nano /etc/nginx/nginx.conf   # comment out the whole built-in "server { listen 80 ... }" block
```
Then on both:
```bash
sudo cp ~/aideaflow/deploy/nginx/idealoop-api.conf /etc/nginx/conf.d/idealoop-api.conf
sudo nginx -t && sudo systemctl enable --now nginx && sudo systemctl reload nginx
curl -s http://127.0.0.1/api/health     # proxied to Node
```
[`deploy/nginx/idealoop-api.conf`](../deploy/nginx/idealoop-api.conf):
- Listens as `default_server` with `server_name _`, because CloudFront forwards the `dxxxx.cloudfront.net` Host header.
- Proxies only `/api/`.
- Answers 404 for everything else.

If `nginx -t` reports *duplicate default server*, the distro default from the step above is still enabled.

## 5. S3 bucket and CloudFront Function

1. **S3 → Create bucket:**
   - Name `idealoop-frontend-<unique>`, same region as EC2.
   - Keep **Block all public access ON**.
   - Leave static website hosting **off**.
2. **CloudFront → Functions → Create function:**
   - Name `idealoop-index-rewrite`, runtime **cloudfront-js-2.0**.
   - Paste [`frontend/deploy/cloudfront-index-rewrite.js`](../frontend/deploy/cloudfront-index-rewrite.js), then **Save** → **Publish**.
   - It maps `/admin/ideas/` → `/admin/ideas/index.html`, which a private S3 origin doesn't do on its own.

## 6. CloudFront distribution

**A. Create the distribution (Origin 1 = S3):**

| Setting | Value |
|---|---|
| Origin domain | pick the bucket (`idealoop-frontend-<unique>.s3.ap-south-1.amazonaws.com`) |
| Origin access | **Origin access control settings (recommended)** → *Create new OAC* |
| Viewer protocol policy | **Redirect HTTP to HTTPS** |
| Allowed methods | GET, HEAD |
| Cache policy | **CachingOptimized** |
| Function associations | **Viewer request → CloudFront Functions → `idealoop-index-rewrite`** |
| WAF | **Do not enable** (not free) |
| Default root object | `index.html` |

After creating it, click **Copy policy** on the banner and paste it into S3 → bucket → *Permissions* → *Bucket policy*.

**B. Origins tab → Create origin (Origin 2 = EC2):**

| Setting | Value |
|---|---|
| Origin domain | `ec2-13-233-xx-xx.ap-south-1.compute.amazonaws.com` (EC2 *Public IPv4 DNS* for the Elastic IP; a raw IP is not accepted) |
| Protocol | **HTTP only**, port **80** |
| Response timeout | **60** seconds (the maximum without a quota increase) |
| Keep-alive timeout | 5 (default) |

**C. Behaviors tab → Create behavior:**

| Setting | Value |
|---|---|
| Path pattern | `/api/*` |
| Origin | the EC2 origin |
| Viewer protocol policy | **Redirect HTTP to HTTPS** |
| Allowed methods | **GET, HEAD, OPTIONS, PUT, POST, PATCH, DELETE** |
| Cache policy | **CachingDisabled** |
| Origin request policy | **AllViewer** (forwards `Authorization`, query strings and bodies) |
| Function associations | **none.** The index-rewrite function must stay off `/api/*`. |

`/api/*` takes precedence over the default `*` behavior automatically.

**D. Error pages tab** (create two):

| HTTP error code | Response page path | HTTP response code | Error caching minimum TTL |
|---|---|---|---|
| 403 | `/404.html` | **403** (keep the original) | 0 |
| 404 | `/404.html` | **404** (keep the original) | 0 |

The app's 404 page sends visitors to login or their home page. A private S3 origin answers a missing file with 403, which is why both codes are mapped.

> **Why the original codes are kept:**
> - Error pages apply to the whole distribution, including `/api/*`. So an API 403 (no access) or 404 (record not found) reaches the browser with the HTML page as its body.
> - Keeping the status code unchanged means the app still knows what happened. Its API client ([`api.js`](../frontend/src/services/api.js)) shows a status-based message ("You don't have permission…", "Not found…") whenever the body isn't JSON.
> - The minimum TTL of 0 stops CloudFront from caching those error responses.
> - Other API errors (400, 401, 409, 422, 500) pass through untouched.

Wait until the status changes from *Deploying* to *Enabled*, then note the **domain** (`dxxxx.cloudfront.net`) and **ID** (`E123EXAMPLE`).

## 7. GitHub Actions setup (one workflow, both parts)

**IAM user for the frontend deploy:**
1. IAM → Users → *Create user* `github-deployer`. Don't give it console access.
2. Add this **inline policy** (least privilege, instead of S3FullAccess/CloudFrontFullAccess):
   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       { "Effect": "Allow", "Action": "s3:ListBucket", "Resource": "arn:aws:s3:::idealoop-frontend-<unique>" },
       { "Effect": "Allow", "Action": ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"], "Resource": "arn:aws:s3:::idealoop-frontend-<unique>/*" },
       { "Effect": "Allow", "Action": "cloudfront:CreateInvalidation", "Resource": "arn:aws:cloudfront::<ACCOUNT_ID>:distribution/E123EXAMPLE" }
     ]
   }
   ```
3. *Security credentials* → *Create access key* → **Third-party service**. Copy both values.

**Repository → Settings → Secrets and variables → Actions:**

| Kind | Name | Value |
|---|---|---|
| Secret | `EC2_HOST` | Elastic IP |
| Secret | `EC2_USER` | `ubuntu` or `ec2-user` |
| Secret | `EC2_SSH_KEY` | full `.pem` contents, including the `BEGIN`/`END` lines |
| Secret | `AWS_ACCESS_KEY_ID` | from `github-deployer` |
| Secret | `AWS_SECRET_ACCESS_KEY` | from `github-deployer` |
| Secret | `S3_BUCKET_NAME` | `idealoop-frontend-<unique>` |
| Secret | `CLOUDFRONT_DIST_ID` | `E123EXAMPLE` |
| Variable (optional) | `AWS_REGION` | default `ap-south-1` |
| Variable (optional) | `EC2_APP_DIR` | default `$HOME/aideaflow` |

**What the workflow does** ([`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml)):
- **changes** uses `dorny/paths-filter` to decide which part changed. A manual *Run workflow* deploys both.
- **backend** runs over SSH (`appleboy/ssh-action`):
  - loads nvm if present
  - `git pull --ff-only` of the pushed branch
  - `npm ci --omit=dev`
  - `pm2 reload ecosystem.config.cjs`
  - polls `/api/health` for 30 s, and on failure prints the last 50 log lines and fails
- **frontend** runs `npm ci && npm run build` with `NEXT_PUBLIC_API_URL` empty, then [`scripts/deploy-s3.sh`](../frontend/scripts/deploy-s3.sh):
  - `_next/static` is cached for a year (content-hashed file names)
  - HTML always revalidates
  - stale files are deleted (`--delete`)
  - finishes with a `/*` invalidation

  It skips the deploy if a backend deploy in the same run failed.
- Deploys never overlap (`concurrency: deploy-production`).

**First deploy:** merge into `main`, or go to Actions → *Deploy* → **Run workflow**.

## 8. Verify

```bash
curl -s https://dxxxx.cloudfront.net/api/health                                         # {"success":true,...}
curl -s -o /dev/null -w '%{http_code}\n' https://dxxxx.cloudfront.net/login/             # 200
curl -s -o /dev/null -w '%{http_code}\n' "https://dxxxx.cloudfront.net/employee/ideas/view/?id=x"   # 200
curl -s -m 5 http://<ELASTIC-IP>/api/health || echo "blocked (good: only CloudFront reaches EC2)"
```

Then:
1. Open `https://dxxxx.cloudfront.net`, sign in, and open an idea.
2. Refresh the page on that deep link. It should reload the same idea.
3. Finally, `sudo reboot` the instance and confirm `pm2 ls` shows `idealoop-api` online afterwards.

## 9. Day-to-day

```bash
git push origin main      # that's it — only the changed part redeploys
```
Changing `backend/.env` on the server is a manual step: `pm2 restart idealoop-api --update-env`. A change to the Nginx config is deployed by the pipeline (the git pull), but you still have to apply it:
```bash
sudo cp ~/aideaflow/deploy/nginx/idealoop-api.conf /etc/nginx/conf.d/
sudo nginx -t && sudo systemctl reload nginx
```

## Optional: your own domain later

1. Request a free public certificate in **ACM in us-east-1** and validate it by DNS.
2. Add `app.example.com` as an *Alternate domain name* on the distribution and select the certificate.
3. Create a `CNAME app.example.com → dxxxx.cloudfront.net`.

Nothing else changes, because the API stays at `/api` on the same origin.

## Troubleshooting

| Symptom | Fix |
|---|---|
| `504` on AI-heavy actions | CloudFront waited 60 s. Keep `AI_TIMEOUT_MS` ≤ 50000, or request a higher origin response timeout quota. |
| `502` on `/api/*` | Check, in order: Nginx down (`sudo systemctl status nginx`), Node down (`pm2 ls`, `pm2 logs idealoop-api`), origin protocol not *HTTP only* / port 80, or the security group not allowing the CloudFront prefix list. |
| Deep link shows S3 `AccessDenied` XML | The function isn't on the **default** behavior's *Viewer request*, or the 403 → `/404.html` error page is missing. |
| `/api/...` returns a 301 to `/api/.../` | The index-rewrite function was attached to the `/api/*` behavior. Remove it there. |
| UI calls `http://localhost:5000` | The build had `NEXT_PUBLIC_API_URL` set. The workflow forces it empty, so check any local builds. |
| Old UI after deploy | The invalidation failed. Check `CLOUDFRONT_DIST_ID` and the IAM policy's distribution ARN. |
| Backend job: `node: command not found` / `pm2: command not found` | Node and pm2 aren't on the non-login PATH. The script loads `~/.nvm`; for other installs, symlink them into `/usr/local/bin`. |
| Backend job: `git pull` asks for credentials | The repo is private. Set up a deploy key on EC2 (§1). |
| Backend job: `Not possible to fast-forward` | Someone edited tracked files on the server. Run `git status` there, discard the edits, and keep config in `backend/.env`. |
| API exits with `JWT_SECRET must be set in production` | Set it in `backend/.env`, then run `pm2 restart idealoop-api --update-env`. |
