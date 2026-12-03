// What the "About" section shows: the version and commit are set at build
// time (`env` in next.config.ts), the source address is fixed. AGPL-3.0
// § 13: people who use the app over the network can get its source here.
export const SOURCE_URL = "https://github.com/m3rciful/majaleht";
export const LICENSE = "AGPL-3.0";

export function buildInfo() {
  return {
    version: process.env.APP_VERSION ?? "",
    commit: process.env.APP_COMMIT || null,
  };
}
