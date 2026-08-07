import { Sparkles, MessageCircle, Star } from "lucide-react";

const BUILDING = [
  { label: "AI Suggestions", icon: Sparkles },
  { label: "WhatsApp", icon: MessageCircle },
  { label: "Google Reviews", icon: Star },
];

export function CurrentlyBuilding() {
  return (
    <section className="rounded-2xl border border-dashed border-border p-5">
      <h2 className="text-[15px] font-semibold tracking-tight">🚧 Currently Building</h2>
      <p className="mt-0.5 text-sm text-muted-foreground">What we&apos;re actively shipping next.</p>
      <ul className="mt-3 flex flex-wrap gap-2">
        {BUILDING.map((item) => (
          <li
            key={item.label}
            className="flex items-center gap-1.5 rounded-full border border-border bg-secondary/60 px-3 py-1.5 text-[12.5px] font-medium text-muted-foreground"
          >
            <item.icon className="size-3.5" />
            {item.label}
          </li>
        ))}
      </ul>
    </section>
  );
}
