import { cookies } from "next/headers";
import { REGISTRY_STUB_COOKIE, REGISTRY_STUB_URLS } from "@/lib/registry/stub";

/** e2e: the registry stub instead of the registries (development only). */
export async function registryOptions() {
  if (process.env.NODE_ENV !== "development") return {};
  const stub = (await cookies()).has(REGISTRY_STUB_COOKIE);
  return stub ? { baseUrls: REGISTRY_STUB_URLS } : {};
}
