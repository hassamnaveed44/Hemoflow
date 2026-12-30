import { auth, currentUser } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/auth";
import { registerAccount } from "@/lib/services/registration.service";
import { registerAccountSchema } from "@/lib/validators/registration";

/**
 * POST /api/register — Completes Hemoflow profile & facility registration for an
 * authenticated, email-verified Clerk session. Facilities always start PENDING (BR-03).
 */
export async function POST(request: Request) {
  try {
    const { userId: clerkId } = await auth();
    if (!clerkId) {
      return NextResponse.json(
        { error: "Please sign up or sign in with Clerk first.", code: "UNAUTHENTICATED" },
        { status: 401 }
      );
    }

    const clerkProfile = await currentUser();
    const primaryEmailObj =
      clerkProfile?.emailAddresses.find(
        (e) => e.id === clerkProfile.primaryEmailAddressId
      ) ?? clerkProfile?.emailAddresses[0];

    const email = primaryEmailObj?.emailAddress;
    const emailVerified = primaryEmailObj?.verification?.status === "verified";

    if (!email) {
      return NextResponse.json(
        { error: "No verified email address found on your Clerk session.", code: "EMAIL_MISSING" },
        { status: 400 }
      );
    }

    const body = await request.json();
    const parsed = registerAccountSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const result = await registerAccount({
      clerkId,
      email,
      emailVerified,
      input: parsed.data,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
