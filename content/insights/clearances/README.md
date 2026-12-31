# Insights CLEAR attestations

Only Riley Nash creates each attestation JSON. Riley supplies the values.
Chief of Staff verifies that JSON against Riley's internal gate note (path
plus sha256) before any merge. Committing an attestation not supplied by
Riley is a process violation. The hashes are a desk check, not cryptographic
proof.

Riley files the full fact-gate note internally. That note is **not** committed
to this public repository.

What gets committed here is a minimal attestation JSON per slug that Riley
supplied:

`content/insights/clearances/<slug>.json`

```json
{
  "slug": "<slug>",
  "verdict": "CLEAR",
  "editor": "Riley Nash",
  "sourceMdSha256": "<sha256 of the filed source .md bytes>",
  "catalogSha256": "<sha256 of the rendered catalog fields>",
  "gateNoteSha256": "<sha256 of the internal gate note>",
  "gateNotePath": "internal:<desk-reference-only>",
  "clearedAt": "<ISO America/New_York>"
}
```

`gateNotePath` is an internal reference string. The evaluator does not read
that file. A RETURN (or any verdict other than CLEAR, or any editor other
than Riley Nash) means the article is not shown.

Do not add fixture attestations here. Fixture JSON lives under tests and is
honored only when `NODE_ENV==='test'`. Production rejects fixtures. There is
no env-var override.

Deployed Insights routes include this directory via Next
`outputFileTracingIncludes` (`../../content/insights/clearances/**/*`).
