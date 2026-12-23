import { db } from "@/db";
import { rateLimitUser } from "@/db/schema";
import { and, count, eq, gte, lt, min } from "drizzle-orm";

// Longest window in use; older entries no longer influence any limit
const RETENTION_MS = 60 * 60 * 1000;

export interface RateLimitResult {
  allowed: boolean;
  retryAfter: number; // seconds
  resetTime: number; // Unix ms
}

/** Sliding-window rate limit per user and endpoint, stored in Postgres. */
export async function checkUserRateLimit(
  userId: string,
  endpoint: string,
  { maxRequests, windowMs }: { maxRequests: number; windowMs: number },
): Promise<RateLimitResult> {
  const now = Date.now();
  const allowed = { allowed: true, retryAfter: 0, resetTime: now + windowMs };

  try {
    await db
      .delete(rateLimitUser)
      .where(lt(rateLimitUser.timestamp, BigInt(now - RETENTION_MS)));

    const [result] = await db
      .select({ count: count(), oldest: min(rateLimitUser.timestamp) })
      .from(rateLimitUser)
      .where(
        and(
          eq(rateLimitUser.userId, userId),
          eq(rateLimitUser.endpoint, endpoint),
          gte(rateLimitUser.timestamp, BigInt(now - windowMs)),
        ),
      );

    if ((result?.count ?? 0) >= maxRequests) {
      // A slot frees up once the oldest request leaves the window
      const resetTime = Number(result.oldest ?? now) + windowMs;
      return {
        allowed: false,
        retryAfter: Math.max(1, Math.ceil((resetTime - now) / 1000)),
        resetTime,
      };
    }

    await db
      .insert(rateLimitUser)
      .values({ userId, endpoint, timestamp: BigInt(now) });

    return allowed;
  } catch (error) {
    // Fail open: a DB outage shouldn't block users
    console.warn(
      `Rate limit check failed for ${endpoint}, allowing request:`,
      error,
    );
    return allowed;
  }
}
