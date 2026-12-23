// @vitest-environment node
const sendTestEmail = vi.hoisted(() => vi.fn());
const requireAdmin = vi.hoisted(() => vi.fn());

vi.mock("@/lib/auth-server", () => ({ requireAdmin }));
vi.mock("@/lib/email/email-service", () => ({
  EmailService: class {
    sendTestEmail = sendTestEmail;
    validateConfiguration = () => ({ valid: true });
  },
}));

import { NextRequest } from "next/server";

async function loadRoute(nodeEnv: string, vercelEnv: string) {
  vi.stubEnv("NODE_ENV", nodeEnv);
  vi.stubEnv("VERCEL_ENV", vercelEnv);
  vi.resetModules(); // the environment is read when the module loads
  return import("../route");
}

const request = () =>
  new NextRequest("http://localhost/api/email/test", {
    method: "POST",
    body: JSON.stringify({ type: "test", to: "victim@example.com" }),
  });

describe("/api/email/test access", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sendTestEmail.mockResolvedValue({ success: true, messageId: "m-1" });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("refuses anonymous callers on preview deployments", async () => {
    requireAdmin.mockResolvedValue(new Response(null, { status: 401 }));
    const { GET, POST } = await loadRoute("production", "preview");

    expect((await POST(request())).status).toBe(401);
    expect((await GET()).status).toBe(401);
    expect(sendTestEmail).not.toHaveBeenCalled();
  });

  it("allows admins on preview deployments", async () => {
    requireAdmin.mockResolvedValue({ user: { id: "admin", role: "admin" } });
    const { POST } = await loadRoute("production", "preview");

    expect((await POST(request())).status).toBe(200);
    expect(sendTestEmail).toHaveBeenCalledOnce();
  });

  it("stays closed in production, even for admins", async () => {
    const { POST } = await loadRoute("production", "production");

    expect((await POST(request())).status).toBe(403);
    expect(requireAdmin).not.toHaveBeenCalled();
  });

  it("needs no login in local development", async () => {
    const { POST } = await loadRoute("development", "");

    expect((await POST(request())).status).toBe(200);
    expect(requireAdmin).not.toHaveBeenCalled();
  });
});
