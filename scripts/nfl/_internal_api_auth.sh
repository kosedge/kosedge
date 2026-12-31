# C10 fail-closed helper — source from NFL HTTP job scripts.
# Does not print the secret. Does not read Railway/Vercel env stores.
: "${INTERNAL_API_SECRET:?INTERNAL_API_SECRET is required (C10 fail-closed)}"
# shellcheck disable=SC2034
KOSEDGE_INTERNAL_CURL_AUTH=(-H "x-kosedge-secret: ${INTERNAL_API_SECRET}")
