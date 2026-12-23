import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-server";
import { db } from "@/db";
import { feedback } from "@/db/schema";
import { getAppVersion } from "@/lib/version";
import { parseBody, FeedbackBodySchema } from "@/lib/request-schemas";
import { checkUserRateLimit } from "@/lib/user-rate-limit";

const FEEDBACK_RATE_LIMIT = { maxRequests: 5, windowMs: 60 * 60 * 1000 };

interface FeedbackResponse {
  success: boolean;
  error?: string;
}

export async function POST(request: NextRequest) {
  const authResult = await requireAuth();

  if (authResult instanceof Response) {
    return authResult;
  }

  const { user } = authResult;

  try {
    // Check rate limiting (5 submissions per hour)
    const rateLimitCheck = await checkUserRateLimit(
      user.id,
      "/api/feedback",
      FEEDBACK_RATE_LIMIT,
    );
    if (!rateLimitCheck.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: `Too many feedback submissions. Try again in ${rateLimitCheck.retryAfter} seconds.`,
        },
        {
          status: 429,
          headers: {
            "X-RateLimit-Reset": new Date(
              rateLimitCheck.resetTime,
            ).toISOString(),
            "Retry-After": rateLimitCheck.retryAfter.toString(),
          },
        },
      );
    }

    const parsed = parseBody(FeedbackBodySchema, await request.json());
    if (!parsed.success) return parsed.error;

    const { feedbackType, subject, message } = parsed.data;

    // Get additional context
    const { version } = getAppVersion();
    const referer = request.headers.get("referer") || "";

    // Extract locale from Accept-Language header or use default
    const acceptLanguage = request.headers.get("accept-language") || "";
    const locale = acceptLanguage.split(",")[0]?.split("-")[0] || "en";

    // Insert feedback into database
    await db.insert(feedback).values({
      userId: user.id,
      userEmail: user.email || "",
      feedbackType,
      subject: subject.trim(),
      message: message.trim(),
      appVersion: version,
      locale,
      pageUrl: referer,
      status: "open",
    });

    const response: FeedbackResponse = {
      success: true,
    };

    return NextResponse.json(response, { status: 201 });
  } catch (error) {
    console.error("🔴 [Feedback] API error:", error);
    return NextResponse.json(
      {
        success: false,
        error: "Internal server error while submitting feedback",
      },
      { status: 500 },
    );
  }
}

export async function GET() {
  return NextResponse.json(
    { error: "Method not allowed. Use POST to submit feedback." },
    { status: 405 },
  );
}
