#!/usr/bin/env bash
# Deploy the site to AWS (S3 + CloudFront, us-east-2).
#
#   deploy/deploy.sh site [ref]        payfutureyou.com and www, from origin/main unless you name a ref
#   deploy/deploy.sh preview [ref]     preview.payfutureyou.com, behind a password
#
# It publishes the docs/ folder of a pushed commit, never the files in your working folder.
#
# Settings, in deploy/.env (never committed) or the environment:
#   ACCOUNT_ID=123456789012   the AWS account to use; anything else is refused
#   ALERT_EMAIL=you@...       budget alert address
#   PREVIEW_REF=remote/branch what `preview` publishes by default
#   AWS_PROFILE=payfutureyou  AWS_REGION=us-east-2  APP_BUDGET_USD=5
# The preview user name is "preview". Its password is made on the first run and kept in PASSWORD_FILE.
# The stats page is at /stats on each site. Give someone a login with deploy/invite.sh.
# Needs: AWS CLI v2, AWS SAM CLI, git, openssl.
set -euo pipefail
cd "$(dirname "$0")/.."
# shellcheck disable=SC1091
[[ -f deploy/.env ]] && source deploy/.env

export AWS_PROFILE="${AWS_PROFILE:-payfutureyou}" AWS_PAGER=""
REGION="${AWS_REGION:-us-east-2}"
ZONE_NAME=payfutureyou.com
APP_TAG=payfutureyou
PASSWORD_FILE="${PASSWORD_FILE:-$HOME/.config/payfutureyou/preview-password}"

say()  { printf '\n==> %s\n' "$*"; }
fail() { printf '\nERROR: %s\n' "$*" >&2; exit 1; }

case "${1:-}" in
  site)    STACK=payfutureyou;         DOMAIN=$ZONE_NAME;         ALT=www.$ZONE_NAME; REF="${2:-origin/main}" ;;
  preview) STACK=payfutureyou-preview; DOMAIN=preview.$ZONE_NAME; ALT="";             REF="${2:-${PREVIEW_REF:-}}" ;;
  *) fail "Say which one: deploy/deploy.sh site | preview [ref]" ;;
esac
[[ -n "$REF" ]] || fail "Say what to publish: deploy/deploy.sh preview remote/branch, or set PREVIEW_REF."
[[ -n "${ACCOUNT_ID:-}" ]] || fail "Set ACCOUNT_ID in deploy/.env."

account=$(aws sts get-caller-identity --query Account --output text) \
  || fail "Not signed in. Run: aws login --profile $AWS_PROFILE"
[[ "$account" == "$ACCOUNT_ID" ]] || fail "Profile $AWS_PROFILE is account $account, not $ACCOUNT_ID. Nothing was changed."

git fetch -q "${REF%%/*}"
commit=$(git rev-parse --verify --short "$REF^{commit}") || fail "No such commit: $REF"
say "Publishing $REF ($commit) to https://$DOMAIN in account $account"
build=$(mktemp -d); trap 'rm -rf "$build"' EXIT
git archive "$REF" docs | tar -x -C "$build"
[[ -f "$build/docs/index.html" ]] || fail "$REF has no docs/index.html."
[[ -f "$build/docs/404.html" ]] || cp deploy/404.html "$build/docs/404.html"
rm -f "$build/docs/.nojekyll"

zone=$(aws route53 list-hosted-zones-by-name --dns-name "$ZONE_NAME" --max-items 1 \
  --query "HostedZones[?Name=='$ZONE_NAME.' && Config.PrivateZone==\`false\`].Id | [0]" --output text)
[[ -n "$zone" && "$zone" != None ]] || fail "No hosted zone for $ZONE_NAME in account $account."
zone="${zone##*/}"

# SAM refuses blank values, so leave those out.
params=("DomainName=$DOMAIN" "HostedZoneId=$zone" "AppTag=$APP_TAG")
if [[ -n "$ALT" ]]; then params+=("AlternateDomainName=$ALT"); fi
if [[ "$1" == preview ]]; then
  if [[ ! -s "$PASSWORD_FILE" ]]; then
    mkdir -p "$(dirname "$PASSWORD_FILE")"
    (umask 077; openssl rand -hex 10 > "$PASSWORD_FILE")
  fi
  token=$(printf 'preview:%s' "$(tr -d '\r\n' < "$PASSWORD_FILE")" | base64 | tr -d '\n')
  params+=("PasswordHash=$(printf 'Basic %s' "$token" | openssl dgst -sha256 -r | cut -d' ' -f1)")
else
  # One budget covers both sites: they share the app tag.
  params+=("AppBudgetUsd=${APP_BUDGET_USD:-5}")
  if [[ -n "${ALERT_EMAIL:-}" ]]; then params+=("AlertEmail=$ALERT_EMAIL"); fi
fi

say "Certificate (the first time can take several minutes)"
aws cloudformation deploy --region us-east-1 --stack-name "$STACK-cert" --template-file deploy/certificate.yaml \
  --no-fail-on-empty-changeset --tags "app=$APP_TAG" --parameter-overrides \
  "DomainName=$DOMAIN" "AlternateDomainName=$ALT" "HostedZoneId=$zone" "AppTag=$APP_TAG"
params+=("CertificateArn=$(aws cloudformation describe-stacks --region us-east-1 --stack-name "$STACK-cert" \
  --query "Stacks[0].Outputs[?OutputKey=='CertificateArn'].OutputValue" --output text)")

say "Stack $STACK"
sam deploy --region "$REGION" --stack-name "$STACK" --template-file deploy/template.yaml --resolve-s3 \
  --capabilities CAPABILITY_IAM --no-confirm-changeset --no-fail-on-empty-changeset --tags "app=$APP_TAG" --parameter-overrides "${params[@]}"
output() {
  aws cloudformation describe-stacks --region "$REGION" --stack-name "$STACK" \
    --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text
}

# The stats page goes next to the site's pages, with its settings and the list of pages that offer exports.
cp -R deploy/stats "$build/docs/stats"
exporters=$(cd "$build/docs" && grep -l 'id="download-pdf"' ./*.html | sed "s#^\./\(.*\)#'\1'#" | paste -sd, -)
cat > "$build/docs/stats/config.js" <<EOF
export const CONFIG = { domain: '$(output SignInDomain)', client: '$(output UserPoolClientId)' };
export const EXPORTERS = [$exporters];
EOF

say "Uploading the pages"
bucket=$(output WebsiteBucketName)
[[ -n "$bucket" && "$bucket" != None ]] || fail "The stack has no bucket."
aws s3 sync "$build/docs/" "s3://$bucket/" --delete --cache-control no-cache --region "$REGION"
aws cloudfront create-invalidation --distribution-id "$(output DistributionId)" --paths '/*' \
  --query Invalidation.Id --output text

aws ce update-cost-allocation-tags-status --region us-east-1 \
  --cost-allocation-tags-status TagKey=app,Status=Active >/dev/null 2>&1 \
  || echo "NOTE: AWS doesn't know the 'app' cost tag yet, so the budget sees no costs. Run this again tomorrow."

say "Done: https://$DOMAIN"
if [[ "$1" == preview ]]; then echo "    User name: preview. The password is in $PASSWORD_FILE"; fi
