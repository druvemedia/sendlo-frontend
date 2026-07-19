"use client";

import { useState } from "react";
import { toast } from "sonner";
import { BookOpen, LifeBuoy, MessageCircle, PlayCircle, Search } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

const FAQS = [
  { q: "How do I connect my Instagram account?", a: "Go to Instagram Accounts and click \"Add Instagram account\" to start the OAuth flow." },
  { q: "Why isn't my automation triggering?", a: "Check that your keyword matching settings (case sensitivity, whole word) match the comment text, and that the account is connected." },
  { q: "Can I run automations on multiple accounts?", a: "Yes, automations are scoped per Instagram account. Add more accounts on your plan to run automations across all of them." },
  { q: "How do refunds work?", a: "Reach out to support within 14 days of a charge and we'll issue a full refund, no questions asked." },
];

const TUTORIALS = [
  { title: "Getting started with Sendlo", duration: "3:12" },
  { title: "Building your first automation", duration: "5:44" },
  { title: "Understanding analytics", duration: "4:08" },
];

export default function HelpPage() {
  const [search, setSearch] = useState("");

  const filteredFaqs = FAQS.filter((f) => f.q.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Help Center" description="Find answers, watch tutorials, or talk to our team." />

      <div className="relative max-w-lg">
        <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search help articles..."
          className="h-10 pl-9"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="flex flex-col items-start gap-2">
            <BookOpen className="size-5 text-primary" strokeWidth={1.75} />
            <p className="text-sm font-semibold">Documentation</p>
            <p className="text-xs text-muted-foreground">Guides for every feature.</p>
            <Button variant="link" className="h-auto p-0" onClick={() => toast("This would open the docs.")}>
              Browse docs
            </Button>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex flex-col items-start gap-2">
            <MessageCircle className="size-5 text-primary" strokeWidth={1.75} />
            <p className="text-sm font-semibold">Live chat</p>
            <p className="text-xs text-muted-foreground">Chat with our support team.</p>
            <Button variant="link" className="h-auto p-0" onClick={() => toast("This would open live chat.")}>
              Start chat
            </Button>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex flex-col items-start gap-2">
            <LifeBuoy className="size-5 text-primary" strokeWidth={1.75} />
            <p className="text-sm font-semibold">Contact support</p>
            <p className="text-xs text-muted-foreground">We reply within a few hours.</p>
            <Button variant="link" className="h-auto p-0" onClick={() => toast("This would open a support ticket form.")}>
              Contact us
            </Button>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardContent className="flex flex-col gap-1">
            <p className="mb-2 text-sm font-semibold">Video tutorials</p>
            {TUTORIALS.map((t) => (
              <button
                key={t.title}
                onClick={() => toast(`Playing "${t.title}"`)}
                className="flex items-center gap-3 rounded-lg px-2 py-2.5 text-left hover:bg-accent/40"
              >
                <div className="flex size-9 items-center justify-center rounded-lg bg-accent">
                  <PlayCircle className="size-4 text-accent-foreground" />
                </div>
                <div className="flex-1">
                  <p className="text-sm font-medium">{t.title}</p>
                </div>
                <span className="text-xs text-muted-foreground">{t.duration}</span>
              </button>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardContent>
            <p className="mb-2 text-sm font-semibold">Frequently asked questions</p>
            <Accordion>
              {filteredFaqs.map((faq, i) => (
                <AccordionItem key={faq.q} value={`item-${i}`}>
                  <AccordionTrigger>{faq.q}</AccordionTrigger>
                  <AccordionContent className="text-muted-foreground">{faq.a}</AccordionContent>
                </AccordionItem>
              ))}
              {filteredFaqs.length === 0 && (
                <p className="py-4 text-sm text-muted-foreground">No results for &ldquo;{search}&rdquo;.</p>
              )}
            </Accordion>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
