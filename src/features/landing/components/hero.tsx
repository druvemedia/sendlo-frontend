"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, MessageCircle, Sparkles, PlayCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export function Hero() {
  return (
    <section className="relative overflow-hidden px-6 pt-20 pb-24 sm:pt-28">
      <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[560px] bg-[radial-gradient(60%_50%_at_50%_0%,color-mix(in_oklch,var(--primary)_16%,transparent),transparent)]" />

      <div className="mx-auto flex max-w-4xl flex-col items-center gap-6 text-center">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-medium text-muted-foreground shadow-subtle"
        >
          <Sparkles className="size-3.5 text-primary" />
          Turn Instagram comments into conversions
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.05 }}
          className="text-balance font-heading text-4xl font-semibold tracking-tight sm:text-5xl md:text-6xl"
        >
          Turn &quot;link&quot; comments into
          <span className="text-primary"> instant DMs</span>
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.1 }}
          className="max-w-xl text-balance text-lg text-muted-foreground"
        >
          Sendlo watches your Instagram comments and automatically DMs followers the
          link they asked for — no manual replying, ever.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.15 }}
          className="flex flex-col gap-3 sm:flex-row"
        >
          <Button size="lg" className="h-11 px-6 text-[0.95rem]" render={<Link href="/signup" />}>
            Start Free
            <ArrowRight className="size-4" />
          </Button>
          <Button
            size="lg"
            variant="outline"
            className="h-11 px-6 text-[0.95rem]"
            render={<Link href="#demo" />}
          >
            <PlayCircle className="size-4" />
            Book Demo
          </Button>
        </motion.div>

        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.5, delay: 0.25 }}
          className="text-xs text-muted-foreground"
        >
          No credit card required · Setup in under 5 minutes
        </motion.p>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 32, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.7, delay: 0.3, ease: [0.16, 1, 0.3, 1] }}
        className="relative mx-auto mt-16 max-w-5xl"
      >
        <Card className="overflow-hidden p-0 shadow-subtle">
          <div className="flex items-center gap-1.5 border-b border-border bg-muted/40 px-4 py-3">
            <span className="size-2.5 rounded-full bg-red-400/70" />
            <span className="size-2.5 rounded-full bg-amber-400/70" />
            <span className="size-2.5 rounded-full bg-emerald-400/70" />
            <span className="ml-3 text-xs text-muted-foreground">sendlo.com/dashboard</span>
          </div>
          <div className="grid grid-cols-1 gap-4 p-6 sm:grid-cols-3">
            {[
              { label: "Messages Sent Today", value: "842", tone: "up" },
              { label: "Comments Triggered", value: "1,290", tone: "up" },
              { label: "Conversion Rate", value: "34.2%", tone: "down" },
            ].map((stat, i) => (
              <motion.div
                key={stat.label}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.5 + i * 0.08 }}
                className="rounded-lg border border-border bg-card p-4"
              >
                <p className="text-xs text-muted-foreground">{stat.label}</p>
                <p className="mt-2 font-heading text-2xl font-semibold">{stat.value}</p>
              </motion.div>
            ))}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.75 }}
              className="col-span-full flex items-center gap-3 rounded-lg border border-border bg-card p-4"
            >
              <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10">
                <MessageCircle className="size-4 text-primary" />
              </div>
              <div className="flex-1 text-left">
                <p className="text-sm font-medium">@jane_doe commented &quot;link&quot; on your Reel</p>
                <p className="text-xs text-muted-foreground">Sendlo replied via DM in 0.8s</p>
              </div>
              <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                Sent
              </span>
            </motion.div>
          </div>
        </Card>
      </motion.div>
    </section>
  );
}
