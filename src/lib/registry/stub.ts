// e2e: with this cookie the dev server asks the registry stub
// (e2e/registry-stub.mjs) instead of the real registries. Honoured only in
// development (`next dev`, which e2e uses locally and in CI), never in a
// production build.
export const REGISTRY_STUB_COOKIE = "majaleht_registry_stub";
export const REGISTRY_STUB_PORT = 4010;

const origin = `http://localhost:${REGISTRY_STUB_PORT}`;
export const REGISTRY_STUB_URLS = {
  inads: `${origin}/inads`,
  ehr: `${origin}/ehr`,
  rik: `${origin}/rik`,
};
