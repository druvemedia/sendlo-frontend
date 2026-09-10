import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Variant = Parameters<typeof buttonVariants>[0] extends infer P
  ? P extends { variant?: infer V }
    ? V
    : never
  : never;

/**
 * A real navigation link styled as a button (`role="link"`, not `role="button"`
 * — `<Button render={<Link>}>` forces `role="button"` on the anchor, which is
 * wrong for navigation and confuses AT/keyboard expectations).
 */
export function ButtonLink({
  href,
  variant = "outline",
  size = "sm",
  className,
  children,
}: {
  href: string;
  variant?: Variant;
  size?: "default" | "xs" | "sm" | "lg";
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Link href={href} className={cn(buttonVariants({ variant, size }), className)}>
      {children}
    </Link>
  );
}
