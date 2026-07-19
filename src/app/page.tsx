import { Navbar } from "@/features/landing/components/navbar";
import { Hero } from "@/features/landing/components/hero";
import { Features } from "@/features/landing/components/features";
import { HowItWorks } from "@/features/landing/components/how-it-works";
import { Testimonials } from "@/features/landing/components/testimonials";
import { Pricing } from "@/features/landing/components/pricing";
import { Faq } from "@/features/landing/components/faq";
import { Footer } from "@/features/landing/components/footer";

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex-1">
        <Hero />
        <Features />
        <HowItWorks />
        <Testimonials />
        <Pricing />
        <Faq />
      </main>
      <Footer />
    </div>
  );
}
