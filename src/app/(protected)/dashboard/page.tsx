"use client";

import { motion } from "framer-motion";
import { Greeting } from "@/components/dashboard/greeting";
import { GettingStartedChecklist } from "@/components/dashboard/getting-started-checklist";
import { WorkspaceOverview } from "@/components/dashboard/workspace-overview";
import { TodaysBusiness } from "@/components/dashboard/todays-business";
import { ConnectedAccountsSection } from "@/components/dashboard/connected-accounts-section";
import { RecentActivity } from "@/components/dashboard/recent-activity";
import { AiSuggestions } from "@/components/dashboard/ai-suggestions";
import { CurrentlyBuilding } from "@/components/dashboard/currently-building";

const container = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06 } },
};

const item = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0, transition: { duration: 0.25, ease: "easeOut" as const } },
};

export default function DashboardPage() {
  return (
    <motion.div
      variants={container}
      initial="hidden"
      animate="show"
      className="mx-auto flex max-w-[1000px] flex-col gap-5 px-4 py-6 sm:px-6 sm:py-8"
    >
      <motion.div variants={item}>
        <Greeting />
      </motion.div>
      <motion.div variants={item}>
        <GettingStartedChecklist />
      </motion.div>
      <motion.div variants={item}>
        <WorkspaceOverview />
      </motion.div>
      <motion.div variants={item}>
        <TodaysBusiness />
      </motion.div>
      <motion.div variants={item}>
        <ConnectedAccountsSection />
      </motion.div>
      <div className="grid gap-5 sm:grid-cols-2">
        <motion.div variants={item}>
          <RecentActivity />
        </motion.div>
        <motion.div variants={item}>
          <AiSuggestions />
        </motion.div>
      </div>
      <motion.div variants={item}>
        <CurrentlyBuilding />
      </motion.div>
    </motion.div>
  );
}
