// apps/web/lib/sentry-build-options.ts
// Build-time Sentry wrap: no source-map upload, no auth token, no release API.

export const SENTRY_BUILD_OPTIONS = {
  silent: true,
  sourcemaps: { disable: true as const },
  release: { create: false as const, finalize: false as const },
};
