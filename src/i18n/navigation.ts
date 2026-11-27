import { createNavigation } from "next-intl/navigation";
import { routing } from "./routing";

// Locale-aware replacements for next/link and next/navigation.
// Add redirect/getPathname here when they are needed.
export const { Link, usePathname, useRouter } = createNavigation(routing);
