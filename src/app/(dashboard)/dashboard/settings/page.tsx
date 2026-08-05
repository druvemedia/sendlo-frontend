"use client";

// import { useState } from "react";
// import { toast } from "sonner";
// import { Copy, Plus, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
// import { Input } from "@/components/ui/input";
// import { Label } from "@/components/ui/label";
// import { Button } from "@/components/ui/button";
// import { Switch } from "@/components/ui/switch";
// import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
// import { Badge } from "@/components/ui/badge";
// import {
//   Table,
//   TableBody,
//   TableCell,
//   TableHead,
//   TableHeader,
//   TableRow,
// } from "@/components/ui/table";
// import {
//   Select,
//   SelectContent,
//   SelectItem,
//   SelectTrigger,
//   SelectValue,
// } from "@/components/ui/select";
import { ProfileSection } from "@/features/settings/components/profile-section";
import { PasswordSection } from "@/features/settings/components/password-section";
import { SessionsSection } from "@/features/settings/components/sessions-section";
import { LoginHistorySection } from "@/features/settings/components/login-history-section";

// const TEAM = [
//   { name: "Aarav Sharma", email: "aarav@sendlo.com", role: "Owner", avatar: "https://i.pravatar.cc/150?img=12" },
//   { name: "Meera Iyer", email: "meera@sendlo.com", role: "Admin", avatar: "https://i.pravatar.cc/150?img=33" },
//   { name: "Devika Rao", email: "devika@sendlo.com", role: "Editor", avatar: "https://i.pravatar.cc/150?img=44" },
// ];

// Tabs below are commented out (imports + JSX together, so a future
// uncomment is a single, mechanical action) — every one of them has zero
// backend support today: no workspace/team/role concept (frontend handbook
// §18-not-implemented.md §18.7), no notifications feed (§18.4), no developer
// API keys, no outbound webhooks (§18.11), no account-deletion endpoint.
// Only Profile/Password/Sessions/Login History are real (auth-service).
export default function SettingsPage() {
  // const [notifs, setNotifs] = useState({
  //   automationFailed: true,
  //   accountDisconnected: true,
  //   planExpiring: true,
  //   productUpdates: false,
  // });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Settings" description="Manage your account and security." />

      <Tabs defaultValue="profile">
        <TabsList className="flex-wrap">
          <TabsTrigger value="profile">Profile</TabsTrigger>
          <TabsTrigger value="password">Password</TabsTrigger>
          <TabsTrigger value="sessions">Sessions</TabsTrigger>
          <TabsTrigger value="login-history">Login history</TabsTrigger>
          {/* <TabsTrigger value="notifications">Notifications</TabsTrigger> */}
          {/* <TabsTrigger value="workspace">Workspace</TabsTrigger> */}
          {/* <TabsTrigger value="api-keys">API Keys</TabsTrigger> */}
          {/* <TabsTrigger value="webhooks">Webhooks</TabsTrigger> */}
          {/* <TabsTrigger value="team">Team</TabsTrigger> */}
          {/* <TabsTrigger value="danger">Danger Zone</TabsTrigger> */}
        </TabsList>

        {/*
        <TabsContent value="workspace" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle>Workspace</CardTitle>
              <CardDescription>General information about your workspace.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4 sm:max-w-md">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="workspaceName">Workspace name</Label>
                <Input id="workspaceName" defaultValue="Sendlo Creators" />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="timezone">Timezone</Label>
                <Select defaultValue="ist">
                  <SelectTrigger id="timezone"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ist">India Standard Time (IST)</SelectItem>
                    <SelectItem value="pst">Pacific Time (PST)</SelectItem>
                    <SelectItem value="est">Eastern Time (EST)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button className="w-fit" onClick={() => toast.success("Workspace updated")}>Save changes</Button>
            </CardContent>
          </Card>
        </TabsContent>
        */}

        <TabsContent value="profile" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle>Profile</CardTitle>
              <CardDescription>Your personal account details — email, phone, and Google link.</CardDescription>
            </CardHeader>
            <CardContent>
              <ProfileSection />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="sessions" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle>Sessions</CardTitle>
              <CardDescription>Devices currently signed in to your account.</CardDescription>
            </CardHeader>
            <CardContent>
              <SessionsSection />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="login-history" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle>Login history</CardTitle>
              <CardDescription>Your most recent sign-ins, including revoked sessions.</CardDescription>
            </CardHeader>
            <CardContent>
              <LoginHistorySection />
            </CardContent>
          </Card>
        </TabsContent>

        {/*
        <TabsContent value="notifications" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle>Notifications</CardTitle>
              <CardDescription>Choose what you want to be notified about.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {[
                { key: "automationFailed" as const, label: "Automation failed", description: "When an automation fails to send a message" },
                { key: "accountDisconnected" as const, label: "Account disconnected", description: "When an Instagram account loses connection" },
                { key: "planExpiring" as const, label: "Plan expiring", description: "Reminders before your plan renews" },
                { key: "productUpdates" as const, label: "Product updates", description: "New features and announcements" },
              ].map((item) => (
                <div key={item.key} className="flex items-center justify-between rounded-lg border border-border p-3">
                  <div>
                    <p className="text-sm font-medium">{item.label}</p>
                    <p className="text-xs text-muted-foreground">{item.description}</p>
                  </div>
                  <Switch
                    checked={notifs[item.key]}
                    onCheckedChange={(checked) => setNotifs((n) => ({ ...n, [item.key]: checked }))}
                  />
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
        */}

        <TabsContent value="password" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle>Password</CardTitle>
              <CardDescription>Update the password used to log in. Other devices will be logged out.</CardDescription>
            </CardHeader>
            <CardContent>
              <PasswordSection />
            </CardContent>
          </Card>
        </TabsContent>

        {/*
        <TabsContent value="api-keys" className="mt-6">
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <div>
                <CardTitle>API Keys</CardTitle>
                <CardDescription>Use these keys to access the Sendlo public API.</CardDescription>
              </div>
              <Button size="sm" onClick={() => toast.success("New API key generated")}>
                <Plus className="size-3.5" />
                Generate key
              </Button>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              {[
                { name: "Production", key: "sk_live_••••••••••••4f2a" },
                { name: "Development", key: "sk_test_••••••••••••9c31" },
              ].map((k) => (
                <div key={k.name} className="flex items-center justify-between rounded-lg border border-border p-3">
                  <div>
                    <p className="text-sm font-medium">{k.name}</p>
                    <code className="text-xs text-muted-foreground">{k.key}</code>
                  </div>
                  <div className="flex gap-1">
                    <Button variant="ghost" size="icon-xs" onClick={() => toast.success("Copied to clipboard")}>
                      <Copy className="size-3.5" />
                    </Button>
                    <Button variant="ghost" size="icon-xs">
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="webhooks" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle>Webhooks</CardTitle>
              <CardDescription>Send automation events to your own endpoint.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4 sm:max-w-md">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="webhookUrl">Endpoint URL</Label>
                <Input id="webhookUrl" placeholder="https://yourapp.com/webhooks/sendlo" />
              </div>
              <div className="flex items-center justify-between rounded-lg border border-border p-3">
                <div>
                  <p className="text-sm font-medium">message.sent</p>
                  <p className="text-xs text-muted-foreground">Fires when a DM is sent</p>
                </div>
                <Switch defaultChecked />
              </div>
              <div className="flex items-center justify-between rounded-lg border border-border p-3">
                <div>
                  <p className="text-sm font-medium">automation.failed</p>
                  <p className="text-xs text-muted-foreground">Fires when an automation fails</p>
                </div>
                <Switch defaultChecked />
              </div>
              <Button className="w-fit" onClick={() => toast.success("Webhook saved")}>Save webhook</Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="team" className="mt-6">
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <div>
                <CardTitle>Team members</CardTitle>
                <CardDescription>Manage who has access to this workspace.</CardDescription>
              </div>
              <Button size="sm" onClick={() => toast("This would open an invite dialog.")}>
                <Plus className="size-3.5" />
                Invite member
              </Button>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Member</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead className="w-10" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {TEAM.map((member) => (
                    <TableRow key={member.email}>
                      <TableCell>
                        <div className="flex items-center gap-2.5">
                          <Avatar className="size-7">
                            <AvatarImage src={member.avatar} alt={member.name} />
                            <AvatarFallback>{member.name[0]}</AvatarFallback>
                          </Avatar>
                          <div>
                            <p className="text-sm font-medium">{member.name}</p>
                            <p className="text-xs text-muted-foreground">{member.email}</p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{member.role}</Badge>
                      </TableCell>
                      <TableCell>
                        {member.role !== "Owner" && (
                          <Button variant="ghost" size="icon-xs">
                            <Trash2 className="size-3.5" />
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="danger" className="mt-6">
          <Card className="border-destructive/30">
            <CardHeader>
              <CardTitle className="text-destructive">Danger zone</CardTitle>
              <CardDescription>These actions are irreversible. Proceed with caution.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <div className="flex items-center justify-between rounded-lg border border-destructive/30 p-3">
                <div>
                  <p className="text-sm font-medium">Delete workspace</p>
                  <p className="text-xs text-muted-foreground">Permanently deletes all automations, contacts, and data.</p>
                </div>
                <Button variant="destructive" onClick={() => toast.error("This would require typing the workspace name to confirm.")}>
                  Delete workspace
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
        */}
      </Tabs>
    </div>
  );
}
