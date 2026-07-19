"use client";

import { motion } from "framer-motion";
import { Star } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

const TESTIMONIALS = [
  {
    name: "Priya Nair",
    handle: "@priya.designs",
    avatar: "https://i.pravatar.cc/150?img=47",
    quote:
      "Sendlo replaced three hours a day of manually replying to comments. My conversion rate on link drops nearly doubled.",
  },
  {
    name: "Marcus Bell",
    handle: "@marcusfit",
    avatar: "https://i.pravatar.cc/150?img=13",
    quote:
      "Setup took five minutes and it just works. My community gets instant replies and I get my evenings back.",
  },
  {
    name: "Sofia Reyes",
    handle: "@sofia.creates",
    avatar: "https://i.pravatar.cc/150?img=25",
    quote:
      "The analytics alone are worth it — I finally know which Reels actually drive link clicks, not just likes.",
  },
];

export function Testimonials() {
  return (
    <section className="px-6 py-24">
      <div className="mx-auto max-w-6xl">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
            Loved by creators and agencies
          </h2>
        </div>

        <div className="mt-14 grid grid-cols-1 gap-5 md:grid-cols-3">
          {TESTIMONIALS.map((t, i) => (
            <motion.div
              key={t.handle}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-60px" }}
              transition={{ duration: 0.5, delay: i * 0.1 }}
            >
              <Card className="h-full">
                <CardContent className="flex h-full flex-col gap-4">
                  <div className="flex gap-0.5 text-amber-400">
                    {Array.from({ length: 5 }).map((_, s) => (
                      <Star key={s} className="size-4 fill-current" />
                    ))}
                  </div>
                  <p className="flex-1 text-sm leading-relaxed text-foreground/90">&quot;{t.quote}&quot;</p>
                  <div className="flex items-center gap-3 pt-2">
                    <Avatar className="size-9">
                      <AvatarImage src={t.avatar} alt={t.name} />
                      <AvatarFallback>{t.name[0]}</AvatarFallback>
                    </Avatar>
                    <div>
                      <p className="text-sm font-medium">{t.name}</p>
                      <p className="text-xs text-muted-foreground">{t.handle}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
