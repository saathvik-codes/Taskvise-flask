"use client";
import { useParams } from "next/navigation";
import { VIEWS } from "@/components/views";
import { Page } from "@/components/kit";

export default function ViewPage() {
  const { role, view } = useParams<{ role: string; view: string }>();
  const Component = VIEWS[role]?.[view];
  if (!Component) return <Page title="Page not found" subtitle="That screen does not exist for your role."><p className="text-sm text-muted">Use the menu to pick another one.</p></Page>;
  return <Component />;
}
