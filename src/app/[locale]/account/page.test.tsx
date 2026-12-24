import { render, screen } from "@testing-library/react";
import AccountPage from "./page";

const authState = vi.hoisted(() => ({
  user: null as { id: string; email: string } | null,
  loading: true,
}));

const router = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
}));

vi.mock("@/lib/auth-context", () => ({
  useAuth: () => authState,
}));

vi.mock("@/app/i18n/routing", () => ({
  useRouter: () => router,
}));

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

vi.mock("@/components/ui/page-loading", () => ({
  PageLoading: () => <div data-testid="page-loading" />,
}));

vi.mock("@/components/theme-menu", () => ({ ThemeMenu: () => null }));
vi.mock("@/components/settings/delete-account-modal", () => ({
  DeleteAccountModal: () => null,
}));
vi.mock("@/components/settings/language-preference-setting", () => ({
  LanguagePreferenceSetting: () => null,
}));
vi.mock("@/components/settings/unit-preference-setting", () => ({
  UnitPreferenceSetting: () => null,
}));
vi.mock("@/components/settings/partner-sharing-section", () => ({
  PartnerSharingSection: () => null,
}));

const user = { id: "user-1", email: "kok@example.com" };

describe("AccountPage auth routing", () => {
  beforeEach(() => {
    authState.user = null;
    authState.loading = true;
    vi.clearAllMocks();
  });

  it("waits for the session after a refresh instead of redirecting", () => {
    const view = render(<AccountPage />);

    expect(screen.getByTestId("page-loading")).toBeInTheDocument();
    expect(router.push).not.toHaveBeenCalled();

    authState.user = user;
    authState.loading = false;
    view.rerender(<AccountPage />);

    expect(screen.getByText(user.email)).toBeInTheDocument();
    expect(router.push).not.toHaveBeenCalled();
  });

  it("sends signed-out visitors to the homepage", () => {
    authState.loading = false;
    render(<AccountPage />);

    expect(router.push).toHaveBeenCalledWith("/");
  });

  it("keeps the page in place while a known session is refreshed", () => {
    authState.user = user;
    render(<AccountPage />);

    expect(screen.getByText(user.email)).toBeInTheDocument();
    expect(screen.queryByTestId("page-loading")).not.toBeInTheDocument();
  });
});
