#!/usr/bin/env bash
# Build the static Next.js export and upload it to S3 (optionally invalidating CloudFront).
#
# Usage:
#   S3_BUCKET=my-idealoop-frontend \
#   [API_BASE_URL=https://api.example.com]   # omit → same-origin /api (CloudFront /api/*)
#   [CLOUDFRONT_DISTRIBUTION_ID=E123ABC] [AWS_PROFILE=...] [SKIP_BUILD=1] \
#   npm run deploy:s3
#
# Requires the AWS CLI v2 with credentials that can write to the bucket.
set -euo pipefail
cd "$(dirname "$0")/.."

: "${S3_BUCKET:?Set S3_BUCKET to the target bucket name}"

if [ -z "${SKIP_BUILD:-}" ]; then
  if [ -n "${API_BASE_URL:-}" ]; then echo "API base: ${API_BASE_URL%/}/api"; else echo "API base: /api (same origin; CloudFront routes /api/* to EC2)"; fi
  npm run build
fi

[ -f out/index.html ] || { echo "out/ is missing - build first" >&2; exit 1; }

# 1) Fingerprinted assets: cache for a year.
aws s3 sync out/_next/static "s3://${S3_BUCKET}/_next/static" \
  --delete --cache-control "public,max-age=31536000,immutable"

# 2) Everything else (HTML, RSC payloads, icons): always revalidate so deploys show up at once.
aws s3 sync out "s3://${S3_BUCKET}" \
  --delete --exclude "_next/static/*" --cache-control "public,max-age=0,must-revalidate"

if [ -n "${CLOUDFRONT_DISTRIBUTION_ID:-}" ]; then
  aws cloudfront create-invalidation --distribution-id "$CLOUDFRONT_DISTRIBUTION_ID" --paths "/*" >/dev/null
  echo "CloudFront invalidation requested for $CLOUDFRONT_DISTRIBUTION_ID"
fi

echo "Deployed to s3://${S3_BUCKET}"
