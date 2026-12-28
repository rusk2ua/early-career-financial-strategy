#!/usr/bin/env bash
# Give someone an admin login for /stats. AWS emails them a temporary password; they choose their own at first sign-in.
#   deploy/invite.sh site|preview someone@example.com          send an invitation
#   deploy/invite.sh site|preview someone@example.com resend   send it again if the temporary password expired
#   deploy/invite.sh site|preview someone@example.com remove   take the login away
set -euo pipefail
cd "$(dirname "$0")/.."
# shellcheck disable=SC1091
[[ -f deploy/.env ]] && source deploy/.env
export AWS_PROFILE="${AWS_PROFILE:-payfutureyou}" AWS_PAGER="" AWS_REGION="${AWS_REGION:-us-east-2}"
case "${1:-}" in site) STACK=payfutureyou ;; preview) STACK=payfutureyou-preview ;; *) echo "usage: deploy/invite.sh site|preview EMAIL [resend|remove]" >&2; exit 2 ;; esac
EMAIL="${2:?Give an email address.}"
[[ "$(aws sts get-caller-identity --query Account --output text)" == "${ACCOUNT_ID:?Set ACCOUNT_ID in deploy/.env.}" ]] || { echo "Wrong AWS account." >&2; exit 1; }
pool=$(aws cloudformation describe-stacks --stack-name "$STACK" --query "Stacks[0].Outputs[?OutputKey=='UserPoolId'].OutputValue" --output text)
# Letters and numbers only, so nothing gets lost when it is copied from the email.
temporary="$(openssl rand -hex 8)a1"
case "${3:-}" in
  "") aws cognito-idp admin-create-user --user-pool-id "$pool" --username "$EMAIL" --desired-delivery-mediums EMAIL --temporary-password "$temporary" \
        --user-attributes "Name=email,Value=$EMAIL" Name=email_verified,Value=true >/dev/null; echo "Invited $EMAIL" ;;
  resend) aws cognito-idp admin-create-user --user-pool-id "$pool" --username "$EMAIL" --desired-delivery-mediums EMAIL --temporary-password "$temporary" --message-action RESEND >/dev/null; echo "Sent again to $EMAIL" ;;
  remove) aws cognito-idp admin-delete-user --user-pool-id "$pool" --username "$EMAIL"; echo "Removed $EMAIL" ;;
  *) echo "Unknown option $3" >&2; exit 2 ;;
esac
