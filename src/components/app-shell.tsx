"use client";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dashboard } from "./dashboard";
import { ChatPanel } from "./chat/chat-panel";

export function AppShell() {
  return (
    <Tabs defaultValue="monitor" className="gap-6">
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <h1 className="text-base font-medium">Mac Studio M3 Ultra</h1>
        <TabsList>
          <TabsTrigger value="monitor" className="px-3">Monitor</TabsTrigger>
          <TabsTrigger value="chat" className="px-3">Chat</TabsTrigger>
        </TabsList>
      </header>
      <TabsContent value="monitor"><Dashboard /></TabsContent>
      <TabsContent value="chat"><ChatPanel /></TabsContent>
    </Tabs>
  );
}
