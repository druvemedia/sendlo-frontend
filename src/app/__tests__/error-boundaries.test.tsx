import { describe, it, expect, vi, afterEach } from "vitest";
import { useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ErrorBoundary } from "@/components/shared/error-boundary";
import RootError from "@/app/error";
import GlobalError from "@/app/global-error";

/**
 * GMB-RECOVERY-1: the root boundaries. Next wires `app/error.tsx` into its own boundary and passes
 * `{ error, reset }`; this test stands in for that wiring with the app's existing class boundary,
 * which has the same contract, so the component's recovery behaviour is exercised for real.
 */
const SECRET = "token=abc123 internal stack detail";

let shouldThrow = true;
function Flaky() {
  if (shouldThrow) throw new Error(SECRET);
  return <p>Recovered content</p>;
}

afterEach(() => {
  shouldThrow = true;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("app/error.tsx", () => {
  it("a component exception renders the root error UI without the error's message, and Try again recovers", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {}); // React logs the caught error
    render(
      <ErrorBoundary fallback={(error, reset) => <RootError error={error} reset={reset} />}>
        <Flaky />
      </ErrorBoundary>,
    );
    expect(screen.getByRole("heading", { name: "Something went wrong" })).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(SECRET);

    shouldThrow = false;
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(screen.getByText("Recovered content")).toBeInTheDocument();
  });

  it("Reload page reloads the browser", async () => {
    const reload = vi.fn();
    vi.stubGlobal("location", { ...window.location, reload });
    function Harness() {
      const [n] = useState(0);
      return <RootError error={new Error(SECRET)} reset={() => n} />;
    }
    render(<Harness />);
    await userEvent.click(screen.getByRole("button", { name: "Reload page" }));
    expect(reload).toHaveBeenCalledTimes(1);
  });
});

describe("app/global-error.tsx", () => {
  it("renders its own document with recovery actions and never the error's message", () => {
    const html = renderToStaticMarkup(<GlobalError error={new Error(SECRET)} reset={() => {}} />);
    expect(html).toMatch(/^<html[^>]*>(<head><\/head>)?<body/); // React 19 adds an empty <head>
    expect(html).toContain("Sendlo couldn&#x27;t load");
    expect(html).toContain("Try again");
    expect(html).toContain("Reload page");
    expect(html).not.toContain("abc123");
  });
});
