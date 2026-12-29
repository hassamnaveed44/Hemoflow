import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

const isProtectedRoute = createRouteMatcher([
  "/portal(.*)",
  "/donor(.*)",
  "/facility(.*)",
  "/admin(.*)",
  "/notifications(.*)",
  "/api/me(.*)",
  "/api/admin(.*)",
  "/api/units(.*)",
  "/api/stock(.*)",
  "/api/facilities(.*)",
  "/api/requests(.*)",
  "/api/donor(.*)",
  "/api/notifications(.*)",
]);

export default clerkMiddleware(async (auth, req) => {
  if (isProtectedRoute(req)) {
    await auth.protect();
  }
});

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
