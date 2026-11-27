import { createNavigation } from "next-intl/navigation";
import { routing } from "./routing";

// Locale-aware replacements for next/link and next/navigation.
// Add usePathname/useRouter/redirect here when they are needed.
export const { Link } = createNavigation(routing);
