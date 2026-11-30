"use client";
import { notFound, useParams } from "next/navigation";
import { PersonDetail, ProjectDetail } from "@/components/views/detail";

export default function DetailPage() {
  const { view } = useParams<{ view: string }>();
  if (view === "people") return <PersonDetail />;
  if (view === "projects") return <ProjectDetail />;
  notFound();
}
