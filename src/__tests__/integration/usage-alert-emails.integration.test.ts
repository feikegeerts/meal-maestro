/**
 * Usage alert emails: real UsageLimitService, template, EmailDeliveryService
 * and Resend client working together.
 *
 * Replaced:
 * - @/db: in-memory database that keeps state between calls
 * - the Resend HTTP API: MSW handler that records each request. Any other
 *   request fails, because MSW runs with onUnhandledRequest: "error".
 *
 * Amounts are written out on purpose (limit $0.25, warning at 80% = $0.20,
 * resend window 60 minutes), so an accidental change in
 * src/config/usage-limits.ts is noticed.
 */
import * as cheerio from "cheerio";
import { http, HttpResponse } from "msw";
import { server } from "@/__mocks__/server";
import { UsageLimitService } from "@/lib/usage-limit-service";
import { resetUsageDb } from "@/test-support/in-memory-usage-db";

// Runs before the imports: the service module reads this configuration on load.
vi.hoisted(() => {
  vi.stubEnv("RESEND_API_KEY", "re_test_key");
  vi.stubEnv("RESEND_FROM_EMAIL", "Meal Maestro <noreply@example.com>");
  vi.stubEnv("RESEND_REPLY_TO", "reply@example.com");
  vi.stubEnv("RESEND_BASE_URL", "https://resend.test");
  // The service derives the month from local time; production runs in UTC.
  vi.stubEnv("TZ", "UTC");
});

vi.mock("@/db", () => import("@/test-support/in-memory-usage-db"));

interface SentEmail {
  from: string;
  to: string[];
  reply_to: string;
  subject: string;
  html: string;
}

const USER_A = "aaaaaaaa-0000-4000-8000-000000000001";
const USER_B = "bbbbbbbb-0000-4000-8000-000000000002";
const ENDPOINT = "/api/recipes/chat";
const START = new Date("2024-06-15T12:00:00Z");
const MINUTE = 60_000;

const WARNING_SUBJECT = `Usage warning: user ${USER_A} usage alert`;
const LIMIT_SUBJECT = `Usage limit reached: user ${USER_A} usage alert`;

let outbox: SentEmail[] = [];
let service: UsageLimitService;

function spend(costUsd: number, userId = USER_A) {
  return service.recordUsageEvent(
    userId,
    {
      model: "gpt-4.1-mini",
      promptTokens: 60,
      completionTokens: 40,
      totalTokens: 100,
    },
    { endpoint: ENDPOINT, costUsd },
  );
}

function setMinutesAfterStart(minutes: number) {
  vi.setSystemTime(START.getTime() + minutes * MINUTE);
}

function subjects() {
  return outbox.map((email) => email.subject);
}

/** Reads what the recipient sees: the heading and the "Label: value" list. */
function readEmail({ html }: SentEmail) {
  const $ = cheerio.load(html);
  const details: Record<string, string> = {};
  $("li").each((_, item) => {
    const label = $(item).find("strong").text();
    details[label.replace(/:$/, "")] = $(item)
      .text()
      .slice(label.length)
      .trim();
  });
  return { heading: $("h2").text(), details };
}

function totalSpends() {
  return outbox.map((email) => readEmail(email).details["Total spend"]);
}

describe("usage alert emails", () => {
  beforeEach(() => {
    // Only Date is faked, so network and promise timing keep working.
    vi.useFakeTimers({ toFake: ["Date"], now: START });
    resetUsageDb();
    outbox = [];
    server.use(
      http.post("https://resend.test/emails", async ({ request }) => {
        outbox.push((await request.json()) as SentEmail);
        return HttpResponse.json({ id: `email-${outbox.length}` });
      }),
    );
    service = new UsageLimitService();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  afterAll(() => {
    vi.unstubAllEnvs();
  });

  it("sends nothing while the total stays below the warning threshold", async () => {
    await spend(0.1);
    const result = await spend(0.0999);

    expect(result.summary).toMatchObject({
      total_cost: 0.1999,
      total_tokens: 200,
      total_calls: 2,
    });
    expect(outbox).toEqual([]);
  });

  it("sends a warning when the accumulated total is exactly on the threshold", async () => {
    await spend(0.15);
    expect(outbox).toEqual([]);

    await spend(0.05);

    expect(outbox).toHaveLength(1);
    expect(outbox[0]).toMatchObject({
      to: ["info@meal-maestro.com"],
      from: "Meal Maestro <noreply@example.com>",
      reply_to: "reply@example.com",
      subject: WARNING_SUBJECT,
    });
    expect(readEmail(outbox[0])).toEqual({
      heading: "Usage warning",
      details: {
        "User ID": USER_A,
        Endpoint: ENDPOINT,
        Month: "June 2024",
        "Total spend": "$0.2000",
        "Monthly limit": "$0.2500",
      },
    });
  });

  it("still sends a warning just below the limit", async () => {
    await spend(0.2499);

    expect(subjects()).toEqual([WARNING_SUBJECT]);
    expect(totalSpends()).toEqual(["$0.2499"]);
  });

  it("sends only a limit email when one event lands exactly on the limit", async () => {
    await spend(0.25);

    expect(outbox).toHaveLength(1);
    expect(outbox[0]).toMatchObject({
      to: ["info@meal-maestro.com"],
      subject: LIMIT_SUBJECT,
    });
    expect(readEmail(outbox[0])).toEqual({
      heading: "Usage limit reached",
      details: {
        "User ID": USER_A,
        Endpoint: ENDPOINT,
        Month: "June 2024",
        "Total spend": "$0.2500",
        "Monthly limit": "$0.2500",
      },
    });
  });

  it("sends the limit email straight after a warning, despite the warning's resend window", async () => {
    await spend(0.2);
    setMinutesAfterStart(1);
    await spend(0.05);

    expect(subjects()).toEqual([WARNING_SUBJECT, LIMIT_SUBJECT]);
    expect(totalSpends()).toEqual(["$0.2000", "$0.2500"]);
  });

  it("measures the limit window from the limit email, not from the earlier warning", async () => {
    await spend(0.2);
    setMinutesAfterStart(30);
    await spend(0.05);
    expect(outbox).toHaveLength(2);

    // 60 minutes after the warning, 30 after the limit email
    setMinutesAfterStart(60);
    await spend(0.01);
    expect(outbox).toHaveLength(2);

    setMinutesAfterStart(90);
    await spend(0.01);
    expect(subjects().slice(2)).toEqual([LIMIT_SUBJECT]);
    expect(totalSpends().slice(2)).toEqual(["$0.2700"]);
  });

  it.each([
    {
      level: "warning",
      first: 0.2,
      subject: WARNING_SUBJECT,
      totals: ["$0.2000", "$0.2200"],
    },
    {
      level: "limit",
      first: 0.25,
      subject: LIMIT_SUBJECT,
      totals: ["$0.2500", "$0.2700"],
    },
  ])(
    "repeats the $level email only after the resend window, with the new total",
    async ({ first, subject, totals }) => {
      await spend(first);
      expect(outbox).toHaveLength(1);

      vi.setSystemTime(START.getTime() + 60 * MINUTE - 1);
      await spend(0.01);
      expect(outbox).toHaveLength(1);

      setMinutesAfterStart(60);
      await spend(0.01);
      expect(subjects()).toEqual([subject, subject]);
      expect(totalSpends()).toEqual(totals);

      // The second email starts a new window.
      setMinutesAfterStart(119);
      await spend(0.01);
      expect(outbox).toHaveLength(2);
    },
  );

  it("keeps totals and resend windows of two users apart", async () => {
    await spend(0.15, USER_A);
    await spend(0.15, USER_B);
    expect(outbox).toEqual([]); // $0.30 together, but each is below $0.20

    await spend(0.05, USER_A);
    expect(subjects()).toEqual([WARNING_SUBJECT]);

    // A's recent warning does not hold back B's, and B's does not reopen A's.
    setMinutesAfterStart(1);
    await spend(0.06, USER_B);
    await spend(0.01, USER_A);
    expect(subjects().slice(1)).toEqual([
      `Usage warning: user ${USER_B} usage alert`,
    ]);
    expect(readEmail(outbox[1]).details).toMatchObject({
      "User ID": USER_B,
      "Total spend": "$0.2100",
    });

    // A reaching the limit leaves B's state alone.
    await spend(0.04, USER_A);
    await spend(0.01, USER_B);
    expect(subjects().slice(2)).toEqual([LIMIT_SUBJECT]);
    expect(totalSpends()[2]).toBe("$0.2500");
  });

  it("starts from zero in a new month", async () => {
    await spend(0.25);
    expect(outbox).toHaveLength(1);

    vi.setSystemTime(new Date("2024-07-15T12:00:00Z"));
    await spend(0.19);
    expect(outbox).toHaveLength(1);

    await spend(0.01);
    expect(subjects().slice(1)).toEqual([WARNING_SUBJECT]);
    expect(readEmail(outbox[1]).details).toMatchObject({
      Month: "July 2024",
      "Total spend": "$0.2000",
    });
  });
});
