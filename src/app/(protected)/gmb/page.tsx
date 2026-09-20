import { Suspense } from "react";
import { GmbWorkspace } from "@/components/gmb/gmb-workspace";

export default function GmbPage() {
  return (
    <Suspense fallback={null}>
      <GmbWorkspace />
    </Suspense>
  );
}
