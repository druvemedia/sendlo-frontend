"use client";

import { motion } from "framer-motion";
import { MessageCircle, Webhook, Send } from "lucide-react";

const STEPS = [
  {
    icon: MessageCircle,
    title: "Someone comments",
    description: "\"link\" on your Instagram Reel or post.",
  },
  {
    icon: Webhook,
    title: "Instagram notifies Sendlo",
    description: "A webhook fires instantly the moment the comment is posted.",
  },
  {
    icon: Send,
    title: "Sendlo replies via DM",
    description: "\"Hey 👋 Here's your link.\" — delivered automatically, every time.",
  },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" className="bg-muted/30 px-6 py-24">
      <div className="mx-auto max-w-6xl">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="font-heading text-3xl font-semibold tracking-tight sm:text-4xl">How it works</h2>
          <p className="mt-3 text-muted-foreground">Three steps. Zero manual replying.</p>
        </div>

        <div className="relative mt-14 grid grid-cols-1 gap-8 md:grid-cols-3">
          <div className="absolute top-7 right-0 left-0 hidden h-px bg-border md:block" />
          {STEPS.map((step, i) => (
            <motion.div
              key={step.title}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-60px" }}
              transition={{ duration: 0.5, delay: i * 0.12 }}
              className="relative flex flex-col items-center gap-4 text-center"
            >
              <div className="relative flex size-14 items-center justify-center rounded-full border border-border bg-background shadow-subtle">
                <step.icon className="size-6 text-primary" strokeWidth={1.75} />
                <span className="absolute -top-2 -right-2 flex size-6 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                  {i + 1}
                </span>
              </div>
              <h3 className="font-heading text-lg font-semibold">{step.title}</h3>
              <p className="max-w-xs text-sm text-muted-foreground">{step.description}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
