import { checkUserRateLimit, type RateLimitResult } from "./user-rate-limit";

export const AI_RATE_LIMITS = {
  chat: { maxRequests: 20, windowMs: 60 * 1000 },
  nutrition: { maxRequests: 10, windowMs: 60 * 1000 },
} as const;

export type AIRateLimitEndpoint = keyof typeof AI_RATE_LIMITS;

export function checkAIRateLimit(
  userId: string,
  endpoint: AIRateLimitEndpoint,
): Promise<RateLimitResult> {
  return checkUserRateLimit(
    userId,
    `/api/recipes/${endpoint}`,
    AI_RATE_LIMITS[endpoint],
  );
}
