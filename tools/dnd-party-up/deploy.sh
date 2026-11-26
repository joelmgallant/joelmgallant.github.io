#!/usr/bin/env bash
# Creates or updates the Party Up backend: DynamoDB table, private S3 bucket, IAM role,
# Lambda function and its public function URL. Safe to re-run.
#
# Usage:
#   bash deploy.sh                                       # production origin only
#   EXTRA_ORIGIN=http://localhost:1313 bash deploy.sh    # also allow `hugo server` (CORS)
#
# Key hashes come from the private links made by keys.mjs (~/.secrets/tokens/dnd-party-up-<person>-link).
# They are computed here and handed to AWS through a mode-600 temp file, never on a command line.
set -euo pipefail

PROFILE=personal
REGION=ca-central-1
TABLE=dnd-party-up
ROLE=dnd-party-up-role
FUNCTION=dnd-party-up
SITE_ORIGIN=https://joelmgallant.com
HERE="$(cd "$(dirname "$0")" && pwd)"

aws_() { aws --profile "$PROFILE" --region "$REGION" "$@"; }

for person in joel robyn alex aileen; do
  [[ -f "${HOME}/.secrets/tokens/dnd-party-up-${person}-link" ]] || { echo "missing link for ${person}: run node keys.mjs ${person}" >&2; exit 1; }
done

ACCOUNT=$(aws_ sts get-caller-identity --query Account --output text)
BUCKET="dnd-party-up-files-${ACCOUNT}"
ORIGINS_JSON="[\"${SITE_ORIGIN}\"${EXTRA_ORIGIN:+,\"${EXTRA_ORIGIN}\"}]"
echo "account ${ACCOUNT}, region ${REGION}, origins ${ORIGINS_JSON}"

# --- DynamoDB -------------------------------------------------------------
if ! aws_ dynamodb describe-table --table-name "$TABLE" >/dev/null 2>&1; then
  aws_ dynamodb create-table --table-name "$TABLE" --billing-mode PAY_PER_REQUEST \
    --attribute-definitions AttributeName=pk,AttributeType=S AttributeName=sk,AttributeType=S \
    --key-schema AttributeName=pk,KeyType=HASH AttributeName=sk,KeyType=RANGE >/dev/null
  aws_ dynamodb wait table-exists --table-name "$TABLE"
  echo "created table ${TABLE}"
fi
TABLE_ARN=$(aws_ dynamodb describe-table --table-name "$TABLE" --query Table.TableArn --output text)

# --- S3 ---------------------------------------------------------------------
if ! aws_ s3api head-bucket --bucket "$BUCKET" >/dev/null 2>&1; then
  aws_ s3api create-bucket --bucket "$BUCKET" --create-bucket-configuration "LocationConstraint=${REGION}" >/dev/null
  echo "created bucket ${BUCKET}"
fi
aws_ s3api put-public-access-block --bucket "$BUCKET" --public-access-block-configuration \
  BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
aws_ s3api put-bucket-encryption --bucket "$BUCKET" --server-side-encryption-configuration \
  '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"}}]}'
aws_ s3api put-bucket-cors --bucket "$BUCKET" --cors-configuration \
  "{\"CORSRules\":[{\"AllowedOrigins\":${ORIGINS_JSON},\"AllowedMethods\":[\"POST\",\"GET\"],\"AllowedHeaders\":[\"*\"],\"MaxAgeSeconds\":3600}]}"

# --- IAM role ---------------------------------------------------------------
if ! aws_ iam get-role --role-name "$ROLE" >/dev/null 2>&1; then
  aws_ iam create-role --role-name "$ROLE" --assume-role-policy-document \
    '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"lambda.amazonaws.com"},"Action":"sts:AssumeRole"}]}' >/dev/null
  echo "created role ${ROLE}; waiting for IAM to propagate"
  sleep 12
fi
aws_ iam put-role-policy --role-name "$ROLE" --policy-name dnd-party-up-access --policy-document "{
  \"Version\": \"2012-10-17\",
  \"Statement\": [
    {\"Effect\": \"Allow\", \"Action\": [\"dynamodb:GetItem\", \"dynamodb:PutItem\", \"dynamodb:UpdateItem\", \"dynamodb:Query\"], \"Resource\": \"${TABLE_ARN}\"},
    {\"Effect\": \"Allow\", \"Action\": [\"s3:GetObject\", \"s3:PutObject\"], \"Resource\": \"arn:aws:s3:::${BUCKET}/*\"},
    {\"Effect\": \"Allow\", \"Action\": [\"logs:CreateLogGroup\", \"logs:CreateLogStream\", \"logs:PutLogEvents\"], \"Resource\": \"*\"}
  ]}"
ROLE_ARN=$(aws_ iam get-role --role-name "$ROLE" --query Role.Arn --output text)

# --- Package ----------------------------------------------------------------
DIST="${HERE}/dist"
rm -rf "$DIST" && mkdir -p "$DIST/pkg"
cp -R "${HERE}/src" "${HERE}/package.json" "${HERE}/package-lock.json" "$DIST/pkg/"
(cd "$DIST/pkg" && npm ci --omit=dev --silent && zip -qr "$DIST/function.zip" .)
echo "packaged $(du -h "$DIST/function.zip" | cut -f1)"

# --- Lambda -----------------------------------------------------------------
ENV_FILE=$(mktemp)
chmod 600 "$ENV_FILE"
trap 'rm -f "$ENV_FILE"' EXIT
TABLE="$TABLE" BUCKET="$BUCKET" node --input-type=module -e '
  import { readFileSync } from "node:fs";
  import { homedir } from "node:os";
  import { createHash } from "node:crypto";
  const Variables = { TABLE: process.env.TABLE, BUCKET: process.env.BUCKET };
  for (const person of ["joel", "robyn", "alex", "aileen"]) {
    const link = readFileSync(`${homedir()}/.secrets/tokens/dnd-party-up-${person}-link`, "utf8").trim();
    const key = new URL(link).hash.replace(/^#join=/, "");
    if (!key) throw new Error(`no key in the ${person} link`);
    Variables[`KEY_HASH_${person.toUpperCase()}`] = createHash("sha256").update(key).digest("hex");
  }
  process.stdout.write(JSON.stringify({ Variables }));' > "$ENV_FILE"
ENVIRONMENT="file://${ENV_FILE}"

if aws_ lambda get-function --function-name "$FUNCTION" >/dev/null 2>&1; then
  aws_ lambda update-function-code --function-name "$FUNCTION" --zip-file "fileb://${DIST}/function.zip" >/dev/null
  aws_ lambda wait function-updated-v2 --function-name "$FUNCTION"
  aws_ lambda update-function-configuration --function-name "$FUNCTION" --environment "$ENVIRONMENT" >/dev/null
  aws_ lambda wait function-updated-v2 --function-name "$FUNCTION"
  echo "updated function ${FUNCTION}"
else
  aws_ lambda create-function --function-name "$FUNCTION" --runtime nodejs22.x --handler src/index.handler \
    --role "$ROLE_ARN" --timeout 10 --memory-size 256 --architectures arm64 \
    --zip-file "fileb://${DIST}/function.zip" --environment "$ENVIRONMENT" >/dev/null
  aws_ lambda wait function-active-v2 --function-name "$FUNCTION"
  echo "created function ${FUNCTION}"
fi
aws_ lambda put-function-concurrency --function-name "$FUNCTION" --reserved-concurrent-executions 5 >/dev/null

# --- Function URL -------------------------------------------------------------
CORS="{\"AllowOrigins\":${ORIGINS_JSON},\"AllowMethods\":[\"GET\",\"PUT\",\"POST\"],\"AllowHeaders\":[\"authorization\",\"content-type\"],\"MaxAge\":86400}"
if aws_ lambda get-function-url-config --function-name "$FUNCTION" >/dev/null 2>&1; then
  aws_ lambda update-function-url-config --function-name "$FUNCTION" --auth-type NONE --cors "$CORS" >/dev/null
else
  aws_ lambda create-function-url-config --function-name "$FUNCTION" --auth-type NONE --cors "$CORS" >/dev/null
fi
aws_ lambda add-permission --function-name "$FUNCTION" --statement-id party-url-public \
  --action lambda:InvokeFunctionUrl --principal '*' --function-url-auth-type NONE >/dev/null 2>&1 || true
aws_ lambda add-permission --function-name "$FUNCTION" --statement-id party-url-invoke \
  --action lambda:InvokeFunction --principal '*' --invoked-via-function-url >/dev/null 2>&1 || true

URL=$(aws_ lambda get-function-url-config --function-name "$FUNCTION" --query FunctionUrl --output text)
echo "function URL: ${URL}"
