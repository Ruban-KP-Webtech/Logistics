import { EmptyState } from "@/components/ui/kit";
import { useAuthStore } from "@/store/authStore";
import type { ReactNode } from "react";

/**
 * AuthGuardService for a single screen: a user who reaches a page without
 * the permission (deep link, a stale tab) sees this instead of the page.
 */
export default function Guard({ module, children }: { module: string; children: ReactNode }) {
  const can = useAuthStore((s) => s.can);
  // Re-render when permissions change.
  useAuthStore((s) => s.permissions);
  if (!can(module)) {
    return <EmptyState icon="lock-closed-outline" title="No access" hint="Ask an administrator to give you access to this page." />;
  }
  return <>{children}</>;
}
