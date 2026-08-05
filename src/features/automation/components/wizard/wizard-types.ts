import type { AutomationCreateInput } from "@/types/automation";

export interface WizardStepProps {
  data: AutomationCreateInput;
  update: (patch: Partial<AutomationCreateInput>) => void;
}

export const EMPTY_WIZARD_DATA: AutomationCreateInput = {
  instagram_account_id: "",
  keyword: "",
  match_type: "CONTAINS",
  message_template: "Hey {{username}} 👋 here's what you asked for: {{link}}",
  link: "",
  instagram_media_id: null,
  priority: 0,
  cooldown_seconds: 0,
  max_triggers_per_user: null,
  dry_run: false,
};
