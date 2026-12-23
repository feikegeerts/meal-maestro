import { fireEvent, render, renderHook, screen } from "@testing-library/react";
import { useUnsavedChangesGuard } from "../use-unsaved-changes-guard";

const confirmMock = vi.fn();

function setup({ isDirty }: { isDirty: boolean }) {
  const { result, unmount } = renderHook(() => useUnsavedChangesGuard());
  result.current.setDirty(isDirty);
  return { guard: result.current, unmount };
}

function renderLink(props: React.ComponentProps<"a">) {
  // Stands in for next/link, which navigates from its own click handler
  const onNavigate = vi.fn((event: React.MouseEvent) => event.preventDefault());
  render(
    <a {...props} onClick={onNavigate}>
      <span>link</span>
    </a>,
  );
  return onNavigate;
}

describe("useUnsavedChangesGuard", () => {
  beforeEach(() => {
    confirmMock.mockReset().mockReturnValue(false);
    vi.stubGlobal("confirm", confirmMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("does not ask anything without changes", () => {
    const { guard } = setup({ isDirty: false });
    const onNavigate = renderLink({ href: "/nl/recipes" });

    fireEvent.click(screen.getByText("link"));

    expect(guard.confirmDiscard()).toBe(true);
    expect(onNavigate).toHaveBeenCalledOnce();
    expect(confirmMock).not.toHaveBeenCalled();
  });

  it("stops link navigation when the user wants to stay", () => {
    setup({ isDirty: true });
    const onNavigate = renderLink({ href: "/nl/recipes" });

    fireEvent.click(screen.getByText("link"));

    expect(confirmMock).toHaveBeenCalledOnce();
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it("asks only once when the user leaves", () => {
    confirmMock.mockReturnValue(true);
    const { guard } = setup({ isDirty: true });
    const onNavigate = renderLink({ href: "/nl/recipes" });

    fireEvent.click(screen.getByText("link"));

    expect(onNavigate).toHaveBeenCalledOnce();
    expect(guard.confirmDiscard()).toBe(true);
    expect(confirmMock).toHaveBeenCalledOnce();
  });

  it.each([
    ["a new tab", { href: "/nl/recipes", target: "_blank" }, {}],
    ["ctrl+click", { href: "/nl/recipes" }, { ctrlKey: true }],
    ["an anchor on the same page", { href: "#ingredients" }, {}],
  ])("ignores %s", (_case, props, init) => {
    setup({ isDirty: true });
    renderLink(props);

    fireEvent.click(screen.getByText("link"), init);

    expect(confirmMock).not.toHaveBeenCalled();
  });

  it("warns before closing the tab until it is unmounted", () => {
    const { unmount } = setup({ isDirty: true });
    const closeTab = () =>
      window.dispatchEvent(new Event("beforeunload", { cancelable: true }));

    expect(closeTab()).toBe(false); // false: the event was cancelled
    unmount();
    expect(closeTab()).toBe(true);
  });

  it("guards the back button where the Navigation API is available", () => {
    const navigation = new EventTarget();
    vi.stubGlobal("navigation", navigation);
    setup({ isDirty: true });
    const navigate = (navigationType: string) =>
      navigation.dispatchEvent(
        Object.assign(new Event("navigate", { cancelable: true }), { navigationType }),
      );

    expect(navigate("replace")).toBe(true);
    expect(navigate("traverse")).toBe(false);
    expect(confirmMock).toHaveBeenCalledOnce();
  });
});
