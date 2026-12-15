import { redirect } from "next/navigation";
import { resolveSession } from "@/lib/auth";
import { getPortalPathForRole } from "@/lib/utils";

/**
 * Role router page: resolves authenticated actor server-side and redirects to the proper portal.
 */
export default async function PortalRouterPage() {
  const session = await resolveSession();

  if (session.state === "UNAUTHENTICATED") {
    redirect("/sign-in");
  }
  if (session.state === "UNREGISTERED") {
    redirect("/sign-in?status=unregistered");
  }
  if (session.state === "EMAIL_UNVERIFIED") {
    redirect("/sign-in?status=unverified");
  }
  if (session.state === "SUSPENDED") {
    redirect("/sign-in?status=suspended");
  }

  redirect(getPortalPathForRole(session.actor.role));
}
