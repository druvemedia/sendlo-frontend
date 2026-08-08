import { Suspense } from "react";
import { InstagramWorkspace } from "@/components/instagram/instagram-workspace";

export default function InstagramPage() {
  return (
    <Suspense fallback={null}>
      <InstagramWorkspace />
    </Suspense>
  );
}
