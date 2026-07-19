import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

const FAQS = [
  {
    question: "How does Sendlo detect comments?",
    answer:
      "Sendlo connects to the official Instagram Graph API and subscribes to webhook events, so new comments are detected in real time — no scraping involved.",
  },
  {
    question: "Will this get my Instagram account banned?",
    answer:
      "No. Sendlo only uses Meta's official Instagram messaging and comment APIs, respecting all rate limits and platform policies.",
  },
  {
    question: "Can I use multiple keywords per automation?",
    answer:
      "Yes. Each automation can trigger on multiple keywords with case-sensitive and whole-word matching options.",
  },
  {
    question: "What happens when I hit my message limit?",
    answer:
      "You'll get a notification before you hit your plan's limit, and can upgrade instantly without losing any automation history.",
  },
  {
    question: "Do you support accounts outside Instagram?",
    answer:
      "Instagram is fully supported today. WhatsApp, Telegram, and Facebook automation are on our roadmap and already visible in Integrations.",
  },
];

export function Faq() {
  return (
    <section id="faq" className="px-6 py-24">
      <div className="mx-auto max-w-3xl">
        <div className="text-center">
          <h2 className="font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
            Frequently asked questions
          </h2>
        </div>

        <Accordion className="mt-10 w-full">
          {FAQS.map((faq, i) => (
            <AccordionItem key={faq.question} value={`item-${i}`}>
              <AccordionTrigger className="text-left font-heading text-base font-medium">
                {faq.question}
              </AccordionTrigger>
              <AccordionContent className="text-muted-foreground">{faq.answer}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  );
}
