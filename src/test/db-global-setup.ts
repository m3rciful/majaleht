// Global setup of the `db` test project: a clean `ku_test` database with all
// migrations, once per test run. Tests then work in rolled-back transactions.
import { resetDatabase } from "@/db/reset";
import { TEST_DATABASE_URL } from "./db-url";

export default async function setup() {
  await resetDatabase(TEST_DATABASE_URL);
}
