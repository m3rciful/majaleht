/** Test database (`ku_test`, created by .devcontainer/db-init and in CI). */
export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? "postgres://ku:ku@db:5432/ku_test";
