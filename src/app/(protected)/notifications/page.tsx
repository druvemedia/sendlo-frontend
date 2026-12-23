import { Suspense } from "react";
import { NotificationsInbox } from "@/components/notifications/notifications-inbox";

/** The full in-app notification inbox (`?tab=&category=&page=`); the bell's "View all notifications" opens it. */
export default function NotificationsPage() {
  return (
    <Suspense fallback={null}>
      <NotificationsInbox />
    </Suspense>
  );
}
