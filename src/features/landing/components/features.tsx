"use client";

import { motion } from "framer-motion";
import { Zap, MessageSquareText, LineChart, KeyRound, Users, Link2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

const FEATURES = [
  {
    icon: Zap,
    title: "Instant DM automation",
    description: "The moment someone comments your keyword, Sendlo replies via DM in under a second.",
  },
  {
    icon: KeyRound,
    title: "Smart keyword triggers",
    description: "Match exact words, whole phrases, or case-sensitive terms across any post or Reel.",
  },
  {
    icon: MessageSquareText,
    title: "Rich DM templates",
    description: "Personalize messages with variables, buttons, and emoji — reusable across campaigns.",
  },
  {
    icon: Link2,
    title: "Built-in link tracking",
    description: "Shorten, brand, and tag every link with UTM parameters to see what converts.",
  },
  {
    icon: LineChart,
    title: "Real-time analytics",
    description: "Track messages, clicks, and conversion rate across every account and automation.",
  },
  {
    icon: Users,
    title: "Contact intelligence",
    description: "Every follower who interacts becomes a searchable, taggable contact profile.",
  },
];

export function Features() {
  return (
    <section id="features" className="px-6 py-24">
      <div className="mx-auto max-w-6xl">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
            Everything you need to automate DMs
          </h2>
          <p className="mt-3 text-muted-foreground">
            Built for creators and agencies who want more engagement without more manual work.
          </p>
        </div>

        <div className="mt-14 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature, i) => (
            <motion.div
              key={feature.title}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-60px" }}
              transition={{ duration: 0.5, delay: (i % 3) * 0.08 }}
            >
              <Card className="h-full">
                <CardContent className="flex flex-col gap-3">
                  <div className="flex size-10 items-center justify-center rounded-xl bg-primary/10">
                    <feature.icon className="size-5 text-primary" strokeWidth={1.75} />
                  </div>
                  <h3 className="font-heading text-base font-semibold">{feature.title}</h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">{feature.description}</p>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
