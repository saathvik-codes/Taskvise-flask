"use client";
import { useParams } from "next/navigation";
import { PersonDetail, ProjectDetail } from "@/components/views/detail";
import { Page } from "@/components/kit";

export default function DetailPage() {
  const { view } = useParams<{ view: string }>();
  if (view === "people") return <PersonDetail />;
  if (view === "projects") return <ProjectDetail />;
  return <Page title="Page not found" subtitle="That screen does not exist."><p className="text-sm text-muted">Use the menu to pick another one.</p></Page>;
}
