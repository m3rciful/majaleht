/**
 * Prefix of the Better Auth cookies ("majaleht.session_token"). Shared by the auth
 * config (src/server/auth.ts) and the proxy, which must stay lightweight.
 */
export const AUTH_COOKIE_PREFIX = "majaleht";
