# Insights CLEAR attestations

Riley files the full fact-gate note internally. That note is **not** committed
to this public repository.

What gets committed here is a minimal attestation JSON per slug:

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
rejected when `NODE_ENV` is not `test`.

Deployed Insights routes include this directory via Next
`outputFileTracingIncludes` (`../../content/insights/clearances/**/*`).
