import * as React from "react";

/**
 * A light stand-in for `@/components/ui/popover` in jsdom unit tests. Opening the real Base UI popover
 * spins forever in jsdom (its positioner needs real layout), so a test that has to interact with popover
 * CONTENT mocks the module with this instead:
 *
 *   vi.mock("@/components/ui/popover", () => import("@/test/popover-mock"));
 *
 * It keeps the same exports and the behaviour the switchers rely on — a trigger that toggles, controlled or
 * uncontrolled `open`, `onOpenChange`, content only in the DOM while open, and Escape to close. The real
 * popover (focus, positioning, viewport collision) is exercised by the Playwright suite in a real browser.
 */
const Ctx = React.createContext<{ open: boolean; setOpen: (open: boolean) => void }>({ open: false, setOpen: () => {} });

export function Popover({
  open: controlled,
  defaultOpen = false,
  onOpenChange,
  children,
}: {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  children?: React.ReactNode;
}) {
  const [inner, setInner] = React.useState(defaultOpen);
  const open = controlled ?? inner;
  const setOpen = React.useCallback(
    (next: boolean) => {
      setInner(next);
      onOpenChange?.(next);
    },
    [onOpenChange],
  );
  return <Ctx.Provider value={{ open, setOpen }}>{children}</Ctx.Provider>;
}

export function PopoverTrigger({
  render,
  children,
  ...props
}: { render?: React.ReactElement<Record<string, unknown>>; children?: React.ReactNode } & Record<string, unknown>) {
  const { open, setOpen } = React.useContext(Ctx);
  const merged = { ...props, "aria-haspopup": "dialog" as const, "aria-expanded": open, onClick: () => setOpen(!open) };
  return render ? React.cloneElement(render, merged, children) : <button type="button" {...merged}>{children}</button>;
}

export function PopoverContent({ children, className }: { children?: React.ReactNode; className?: string }) {
  const { open, setOpen } = React.useContext(Ctx);
  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, setOpen]);
  return open ? (
    <div role="dialog" className={className}>
      {children}
    </div>
  ) : null;
}

export const PopoverHeader = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>;
export const PopoverTitle = ({ children, className }: { children?: React.ReactNode; className?: string }) => (
  <h2 className={className}>{children}</h2>
);
export const PopoverDescription = ({ children, className }: { children?: React.ReactNode; className?: string }) => (
  <p className={className}>{children}</p>
);
