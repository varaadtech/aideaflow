# Deploying IdeaLoop AI on AWS (free tier)

The API runs on EC2. The UI is a static site on S3. Both are served over HTTPS.

```
                     https://dxxxx.cloudfront.net  (or https://app.example.com)
 Browser ──HTTPS──▶  CloudFront ──(OAC, private)──▶  S3 bucket: frontend/out/*
    │
    └──HTTPS──▶  https://api.example.com  ──▶  EC2: Nginx :443 (Let's Encrypt)
                                                   └──▶ PM2 → Node/Express 127.0.0.1:5000
                                                                 └──▶ MongoDB Atlas (free M0)
```

**Why this shape.** S3 website endpoints only speak `http://`. A page served over HTTP that calls an HTTPS API, or the reverse, gets mixed-content blocks. So both sides use HTTPS:
- **CloudFront** gives the UI free HTTPS. Its always-free tier covers 1 TB transfer, 10 M requests and 2 M function invocations per month.
- **Nginx + Certbot** gives the API free HTTPS.

The UI is a **Next.js static export**. The build output folder is **`frontend/out/`**, not `dist/` or `build/`.

> Replace these placeholders everywhere:
> - `api.example.com`: your API hostname
> - `idealoop-frontend-<unique>`: your bucket name
> - `ap-south-1`: your region
> - `E123EXAMPLE`: your CloudFront distribution ID

---

## 0. Before you start

| Need | Notes |
|---|---|
| **The code on GitHub** | Commit and push the Next.js migration from your PC. The EC2 box gets the code with `git pull`. |
| **A domain name for the API** | Let's Encrypt needs a hostname that points at your server. Use a domain you own and add an `A` record `api.example.com → <Elastic IP>`. A free alternative is a DuckDNS subdomain. Route 53 domains cost money, but a hosted zone isn't required. Any DNS provider works. |
| **MongoDB** | Use **MongoDB Atlas M0** (free). Don't use the in-memory database in production: data is lost on every restart, and it uses about 300 MB of a micro instance's 1 GB RAM. |
| **Node.js ≥ 20.9 on EC2** | Next.js 16 needs it to build the UI. Check with `node -v`. |

## 1. EC2 networking

1. **Elastic IP.** Allocate one and associate it with the instance, so the IP doesn't change on stop/start.
   - Since 2024 AWS bills public IPv4 addresses. The EC2 free tier includes 750 h/month of one public IPv4 for the first 12 months.
2. **Security group inbound rules:**

   | Port | Source | Purpose |
   |---|---|---|
   | 22 | *My IP* | SSH |
   | 80 | 0.0.0.0/0, ::/0 | Let's Encrypt HTTP-01 challenge + redirect to HTTPS |
   | 443 | 0.0.0.0/0, ::/0 | API over HTTPS |

   **Do not open 5000.** Node listens on `127.0.0.1` only, behind Nginx.
3. **DNS.** Create `A api.example.com → <Elastic IP>`. Check it before continuing: `nslookup api.example.com`.
4. **MongoDB Atlas network access.** Add the Elastic IP to the IP access list.

## 2. Prepare the instance

SSH in (`ssh -i key.pem ec2-user@<ip>` on Amazon Linux, `ubuntu@<ip>` on Ubuntu).

**Swap.** Strongly recommended on 1 GB instances, because `next build` needs more than 1 GB of RAM:
```bash
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

If `node -v` is below 20.9, upgrade it:
```bash
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash
source ~/.bashrc && nvm install 22 && nvm alias default 22
npm i -g pm2          # reinstall pm2 under the new Node
```

## 3. API: install, configure, run with PM2

```bash
cd ~/aideaflow                      # wherever the repo lives
git fetch && git checkout dev-migrate-arc && git pull     # or main, once merged
cd backend
MONGOMS_DISABLE_POSTINSTALL=1 npm ci --omit=dev           # skip the 70 MB in-memory Mongo binary
cp .env.example .env
nano .env
```

Set at least these values in `backend/.env`:
```ini
NODE_ENV=production
PORT=5000
HOST=127.0.0.1                       # reachable only through Nginx
CLIENT_ORIGIN=https://dxxxx.cloudfront.net   # fill in after step 5; comma-separate several
MONGODB_URI=mongodb+srv://USER:PASS@cluster0.xxxxx.mongodb.net/idealoop?retryWrites=true&w=majority
USE_IN_MEMORY_DB_FALLBACK=false      # fail loudly instead of silently using a throwaway DB
AUTO_SEED=true                       # see the warning below
JWT_SECRET=<output of: openssl rand -hex 48>
AI_MODE=auto
OPENAI_API_KEY=                      # optional; empty = labelled demo AI
```

> ⚠️ **About `AUTO_SEED=true`:** it loads the demo dataset into an empty database, including demo accounts whose passwords are published in the README. That's fine for a demo. For real use, sign in once, change the passwords or create real admins, and set `AUTO_SEED=false`.

Start the API and make it survive crashes and reboots:
```bash
pm2 start ecosystem.config.cjs       # runs src/server.js as "idealoop-api"
pm2 logs idealoop-api --lines 30     # expect "Database: mongodb" and the API URL
curl -s http://127.0.0.1:5000/api/health   # {"success":true,"status":"ok",...}

pm2 startup                          # prints a "sudo env PATH=... pm2 startup systemd ..." line
#   → copy and run the printed line exactly
pm2 save                             # remember the process list for reboot
pm2 install pm2-logrotate            # keep logs from filling the disk
```
[`backend/ecosystem.config.cjs`](../backend/ecosystem.config.cjs) runs a single instance, because the reminder scheduler is in-process. It also restarts the process if memory goes above 450 MB.

## 4. Nginx + Let's Encrypt for the API

**Install.** Pick your OS:

```bash
# Ubuntu
sudo apt update && sudo apt install -y nginx certbot python3-certbot-nginx

# Amazon Linux 2023 (certbot's official pip method; AL2023 has no certbot package)
sudo dnf install -y nginx python3 augeas-libs
sudo python3 -m venv /opt/certbot && sudo /opt/certbot/bin/pip install --upgrade pip certbot certbot-nginx
sudo ln -sf /opt/certbot/bin/certbot /usr/bin/certbot
```

**Configure the proxy.** The template is [`deploy/nginx/idealoop-api.conf`](../deploy/nginx/idealoop-api.conf).
```bash
sudo cp ~/aideaflow/deploy/nginx/idealoop-api.conf /etc/nginx/conf.d/idealoop-api.conf
sudo sed -i 's/api.example.com/YOUR.API.HOSTNAME/' /etc/nginx/conf.d/idealoop-api.conf
sudo nginx -t && sudo systemctl enable --now nginx && sudo systemctl reload nginx
curl -s http://api.example.com/api/health      # works over plain HTTP now
```

**Get the certificate.** Certbot edits the file, adds `listen 443 ssl` and sets HTTP→HTTPS redirect:
```bash
sudo certbot --nginx -d api.example.com --redirect --agree-tos -m you@example.com --no-eff-email
curl -s https://api.example.com/api/health
```

**Auto-renew.** Certificates last 90 days.
- Ubuntu: the package installs a systemd timer.
- Amazon Linux 2023 (pip install): add a cron job:
  ```bash
  echo "0 3,15 * * * root /opt/certbot/bin/python -c 'import random,time;time.sleep(random.random()*3600)' && certbot renew -q --deploy-hook 'systemctl reload nginx'" | sudo tee /etc/cron.d/certbot
  ```

Check renewal on either OS with `sudo certbot renew --dry-run`.

## 5. UI: S3 bucket + CloudFront

### 5a. Bucket (private)
S3 console → **Create bucket**:
- Name `idealoop-frontend-<unique>`, same region as EC2.
- Keep **Block all public access = ON**.
- Do **not** enable "Static website hosting". CloudFront reads the bucket privately through OAC.

### 5b. CloudFront Function (directory index)
The private S3 origin doesn't map `/admin/ideas/` to `/admin/ideas/index.html`, so a small function does it.
1. CloudFront → **Functions** → *Create function* → name `idealoop-index-rewrite`, runtime **cloudfront-js-2.0**.
2. Paste the contents of [`frontend/deploy/cloudfront-index-rewrite.js`](../frontend/deploy/cloudfront-index-rewrite.js), then **Save** → **Publish**.

### 5c. Distribution
CloudFront → **Create distribution**:

| Setting | Value |
|---|---|
| Origin domain | the bucket's **REST** endpoint `idealoop-frontend-<unique>.s3.ap-south-1.amazonaws.com`, not the `s3-website` one |
| Origin access | **Origin access control settings (recommended)** → *Create new OAC* |
| Viewer protocol policy | **Redirect HTTP to HTTPS** |
| Allowed HTTP methods | GET, HEAD |
| Cache policy | **CachingOptimized**. It honours the `Cache-Control` headers the deploy script sets. |
| Function associations | **Viewer request** → CloudFront Functions → `idealoop-index-rewrite` |
| Default root object | `index.html` |
| WAF | **Do not enable** (not free) |

After it's created:
1. **Bucket policy.** Click the banner's **Copy policy** and paste it into S3 → bucket → *Permissions* → *Bucket policy*. It looks like this:
   ```json
   {
     "Version": "2012-10-17",
     "Statement": [{
       "Effect": "Allow",
       "Principal": { "Service": "cloudfront.amazonaws.com" },
       "Action": "s3:GetObject",
       "Resource": "arn:aws:s3:::idealoop-frontend-<unique>/*",
       "Condition": { "StringEquals": { "AWS:SourceArn": "arn:aws:cloudfront::<ACCOUNT_ID>:distribution/E123EXAMPLE" } }
     }]
   }
   ```
2. **Error pages.** Distribution → *Error pages*. Create custom error responses for **403** and **404**, each with response page `/404.html` and HTTP code `404`. Unknown URLs then land on the app, which redirects to login or home.
3. Note the **distribution domain** (`dxxxx.cloudfront.net`) and **ID** (`E123EXAMPLE`).

**Optional custom domain** (`app.example.com`):
1. Request a free public certificate in **ACM, region us-east-1**. It must be us-east-1 for CloudFront. Validate it via DNS.
2. Add the hostname as an *Alternate domain name* on the distribution and select the certificate.
3. Create a DNS `CNAME app.example.com → dxxxx.cloudfront.net`.

### 5d. Allow the UI origin in the API
On EC2, set the CloudFront origin. Use no trailing slash, and list every origin users will use:
```bash
cd ~/aideaflow/backend
sed -i 's#^CLIENT_ORIGIN=.*#CLIENT_ORIGIN=https://dxxxx.cloudfront.net#' .env
pm2 restart idealoop-api --update-env
```

## 6. Build and upload the UI

Build on EC2 so everything lives in one place. Give the instance S3 access with an **IAM role**, so you don't store access keys on the box.

1. IAM → Roles → *Create role* → trusted entity **EC2**. Add this inline policy:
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
2. EC2 → instance → *Actions* → *Security* → **Modify IAM role** → attach it.
3. Install the AWS CLI if needed. Amazon Linux has it already; on Ubuntu run `sudo snap install aws-cli --classic`.

Then build and deploy:
```bash
cd ~/aideaflow/frontend
npm ci
S3_BUCKET=idealoop-frontend-<unique> \
NEXT_PUBLIC_API_URL=https://api.example.com/api \
CLOUDFRONT_DISTRIBUTION_ID=E123EXAMPLE \
npm run deploy:s3
```
[`scripts/deploy-s3.sh`](../frontend/scripts/deploy-s3.sh) runs `next build` with the API URL baked in and uploads `out/` to the bucket:
- `_next/static/*` is cached for 1 year (the file names are content-hashed).
- HTML is set to revalidate every time.

It deletes stale files and then invalidates CloudFront.

> **Building on your PC instead:** run the same command in Git Bash. It needs the AWS CLI configured with an IAM user that has the policy above.

## 7. Verify

```bash
curl -sI https://api.example.com/api/health | head -1                 # HTTP/2 200 (or HTTP/1.1 200)
curl -s  -o /dev/null -w '%{http_code}\n' https://dxxxx.cloudfront.net/login/          # 200
curl -s  -o /dev/null -w '%{http_code}\n' "https://dxxxx.cloudfront.net/employee/ideas/view/?id=x"   # 200
curl -sI -X OPTIONS https://api.example.com/api/auth/login \
     -H 'Origin: https://dxxxx.cloudfront.net' -H 'Access-Control-Request-Method: POST' \
  | grep -i access-control-allow-origin                                # echoes your CloudFront origin
```

Then open `https://dxxxx.cloudfront.net` and sign in. The browser console should show no mixed-content or CORS errors. Finally, reboot the instance (`sudo reboot`) and confirm the API comes back without any action from you (`pm2 ls`).

## 8. Updating

```bash
cd ~/aideaflow && git pull
# API
cd backend && MONGOMS_DISABLE_POSTINSTALL=1 npm ci --omit=dev && pm2 reload idealoop-api
# UI
cd ../frontend && npm ci && S3_BUCKET=... NEXT_PUBLIC_API_URL=https://api.example.com/api CLOUDFRONT_DISTRIBUTION_ID=... npm run deploy:s3
```

## Optional: one domain, no CORS

You can route `/api/*` through the same CloudFront distribution instead of calling `api.example.com` directly:
1. Add a second origin: `api.example.com`, protocol **HTTPS only**.
2. Add a behavior for **`/api/*`** pointing at that origin with these settings:
   - Allowed methods: **GET, HEAD, OPTIONS, PUT, POST, PATCH, DELETE**
   - Cache policy: **CachingDisabled**
   - Origin request policy: **AllViewerExceptHostHeader**
   - **No** function association. The index-rewrite function belongs only on the default behavior.
3. Build with `NEXT_PUBLIC_API_URL=` left empty, so the UI calls `/api` on its own origin.

The browser then sees a single origin, so CORS never applies. Keep Nginx and Certbot, because CloudFront still reaches the API over HTTPS.

## Troubleshooting

| Symptom | Fix |
|---|---|
| UI shows "Network error — is the API running?" | Check `curl https://api.example.com/api/health`. Then check `pm2 logs idealoop-api`, and the browser console for CORS errors. `CLIENT_ORIGIN` must exactly match the page origin: scheme included, no trailing slash. |
| Deep link shows S3 `AccessDenied` XML | The CloudFront Function isn't attached to the default behavior's **viewer request**, or the 403→/404.html error page is missing. |
| Old UI still shows after deploy | The invalidation didn't run. Pass `CLOUDFRONT_DISTRIBUTION_ID`, or create a `/*` invalidation in the console. |
| `next build` killed / exits with 137 | Out of memory. Add the swap file from step 2. |
| API exits with `JWT_SECRET must be set in production` | Set `JWT_SECRET` in `backend/.env`, then `pm2 restart idealoop-api --update-env`. |
| API exits with Mongo connection errors | Check that the Atlas IP access list includes the Elastic IP, and the URI user/password (URL-encode special characters). |
| Certbot fails the HTTP-01 challenge | DNS doesn't point at the Elastic IP yet, or port 80 is closed in the security group. |
| 504 from Nginx during AI evaluation | Raise `proxy_read_timeout` in the Nginx config. |
