"use client";
import { useState } from "react";
import { api, when } from "@/lib/api";
import { apiBase } from "@/lib/nav";
import { Badge, Bar, Field, Loading, Msg, Page, Panel, Table, useApi } from "@/components/kit";
import { Confirm, Modal } from "@/components/Modal";
import { useRole } from "./common";

type Task = { id: string; title: string; description?: string; status: string; priority?: string; due_date?: string; assignee_id?: string; assignee_name?: string; project_id?: string; progress?: number; estimated_hours?: string; actual_hours?: string };
const blank = { title: "", description: "", assignee_id: "", project_id: "", priority: "medium", due_date: "", estimated_hours: "" };
const STATUSES: [string, string][] = [["todo", "To do"], ["in-progress", "In progress"], ["review", "In review"], ["done", "Done"]];

export function TasksView() {
  const role = useRole(); const base = apiBase(role);
  const canManage = role !== "employee";
  const { data, loading, error, reload } = useApi<Task[]>(`/api/${base}/tasks`);
  const people = useApi<any[]>(canManage ? (role === "admin" ? "/api/admin/employees" : `/api/${base}/employees`) : null);
  const projects = useApi<any[]>(canManage || role === "employee" ? `/api/${base}/projects` : null);
  const [form, setForm] = useState<(typeof blank & { id?: string }) | null>(null);
  const [detail, setDetail] = useState<Task | null>(null);
  const [remove, setRemove] = useState<Task | null>(null);
  const [msg, setMsg] = useState("");
  const [filter, setFilter] = useState("all");
  const [q, setQ] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [notes, setNotes] = useState("");
  const [hours, setHours] = useState("");
  if (loading) return <Loading />;

  const all = Array.isArray(data) ? data : [];
  const rows = all.filter((t) => (filter === "all" || String(t.status).toLowerCase() === filter) && `${t.title} ${t.assignee_name || ""}`.toLowerCase().includes(q.trim().toLowerCase()));
  const createPath = role === "admin" ? "/api/admin/tasks" : `/api/${base}/tasks/assign`;
  const itemPath = (id: string) => (role === "admin" ? `/api/admin/tasks/${id}` : `/api/${base}/tasks/${id}`);
  const projectName = (id?: string) => (projects.data || []).find((p: any) => p.id === id)?.name || "";

  async function save(ev: React.FormEvent) {
    ev.preventDefault(); setMsg("");
    try {
      if (form!.id) await api(itemPath(form!.id), { method: "PUT", body: { ...form, assignedTo: form!.assignee_id } }); else await api(createPath, { body: { ...form, assignedTo: form!.assignee_id } });
      setForm(null); reload();
    } catch (err) { setMsg(err instanceof Error ? err.message : "Could not save the task"); }
  }
  async function setStatus(t: Task, status: string) {
    if (role === "employee") await api("/api/employee/tasks/update-status", { body: { id: t.id, status } });
    else await api(itemPath(t.id), { method: "PUT", body: { status } });
    reload(); if (detail?.id === t.id) setDetail({ ...t, status });
  }
  async function logTime(t: Task) {
    try {
      const r = await api<{ actualHours: string; status: string; progress: string }>("/api/employee/tasks/log-time", { body: { task_id: t.id, hours: Number(hours) } });
      setHours(""); setMsg(`Logged. ${r.actualHours}h used so far, ${r.progress}% complete.`);
      reload(); setDetail({ ...t, actual_hours: r.actualHours, status: r.status, progress: Number(r.progress) });
    } catch (e) { setMsg(e instanceof Error ? e.message : "Could not log time"); }
  }
  async function startTimer(t: Task) { try { await api("/api/employee/tasks/start-timer", { body: { task_id: t.id } }); setMsg("Timer started. The task is now in progress."); reload(); setDetail({ ...t, status: "in-progress" }); } catch (e) { setMsg(e instanceof Error ? e.message : "Could not start the timer"); } }
  async function upload(t: Task) {
    if (!file) return;
    const body = new FormData(); body.set("task_id", t.id); body.set("notes", notes); body.set("file", file);
    const res = await fetch("/api/employee/tasks/upload", { method: "POST", body, credentials: "same-origin" });
    const out = await res.json().catch(() => ({}));
    setMsg(res.ok ? "Delivered. Your manager and team lead were notified." : out.error || "Upload failed");
    if (res.ok) { setFile(null); setNotes(""); }
  }

  return (
    <Page title={canManage ? "Tasks" : "My tasks"} subtitle={`${all.length} tasks`}
      actions={<>
        <input className="dx-input w-48" type="search" placeholder="Search tasks" aria-label="Search tasks" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="dx-input w-auto" aria-label="Filter by status" value={filter} onChange={(e) => setFilter(e.target.value)}><option value="all">All</option>{STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        {canManage && <button className="dx-btn dx-primary" onClick={() => { setMsg(""); setForm({ ...blank }); }}>Assign a task</button>}
      </>}>
      {error && <Msg>{error}</Msg>}
      <Panel pad={false}>
        <Table rows={rows} empty="No tasks here." art="tv-empty-tasks" cols={[
          { head: "Task", cell: (t) => <button className="max-w-xs truncate text-left font-semibold hover:text-orange" onClick={() => { setMsg(""); setDetail(t); }}>{t.title}</button> },
          ...(canManage ? [{ head: "Assignee", cell: (t: Task) => t.assignee_name || t.assignee_id || "-" }] : [{ head: "Project", cell: (t: Task) => projectName(t.project_id) || "-" }]),
          { head: "Priority", cell: (t) => <Badge>{t.priority || "medium"}</Badge> },
          { head: "Due", cell: (t) => <span className="whitespace-nowrap text-muted">{when(t.due_date)}</span> },
          { head: "Status", cell: (t) => (
            <select className="dx-input min-h-8 w-auto py-0.5 text-xs" aria-label={`Status of ${t.title}`} value={String(t.status).toLowerCase()} onChange={(e) => setStatus(t, e.target.value)}>
              {STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>) },
          { head: "Actions", cell: (t: Task) => <span className="flex gap-1.5"><button className="dx-btn dx-ghost min-h-8" onClick={() => { setMsg(""); setDetail(t); }}>View</button>{canManage && <><button className="dx-btn dx-ghost min-h-8" onClick={() => { setMsg(""); setForm({ id: t.id, title: t.title, description: t.description || "", assignee_id: t.assignee_id || "", project_id: t.project_id || "", priority: String(t.priority || "medium"), due_date: String(t.due_date || "").slice(0, 10), estimated_hours: String(t.estimated_hours || "") }); }}>Edit</button><button className="dx-btn dx-danger min-h-8" onClick={() => setRemove(t)}>Delete</button></>}</span> },
        ]} />
      </Panel>

      <Modal open={!!detail} title={detail?.title || ""} onClose={() => setDetail(null)} wide>
        {detail && (
          <div className="grid gap-4 text-sm">
            <p className="whitespace-pre-line text-slate">{detail.description || "No description."}</p>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div><dt className="text-xs text-muted">Status</dt><dd><Badge>{String(detail.status)}</Badge></dd></div>
              <div><dt className="text-xs text-muted">Priority</dt><dd><Badge>{detail.priority || "medium"}</Badge></dd></div>
              <div><dt className="text-xs text-muted">Due</dt><dd className="font-semibold">{when(detail.due_date) || "-"}</dd></div>
              <div><dt className="text-xs text-muted">Hours</dt><dd className="font-semibold">{detail.actual_hours || 0} / {detail.estimated_hours || "?"}</dd></div>
              {canManage && <div><dt className="text-xs text-muted">Assignee</dt><dd className="font-semibold">{detail.assignee_name || "-"}</dd></div>}
              <div><dt className="text-xs text-muted">Project</dt><dd className="font-semibold">{projectName(detail.project_id) || "-"}</dd></div>
            </dl>
            <div><span className="dx-label">Progress</span><Bar value={Number(detail.progress || 0)} />
              <p className="mt-1 text-xs text-muted">Calculated from the task&apos;s status and the hours used against the estimate. Update the status or log time and it moves by itself.</p></div>
            {role === "employee" && (
              <div className="grid gap-3 rounded-xl border border-line p-3">
                <div className="flex items-center justify-between"><b>Work on this task</b><button className="dx-btn dx-ghost" onClick={() => startTimer(detail)}>Start task</button></div>
                <div className="flex items-end gap-2"><Field label="Log time worked (hours)"><input className="dx-input w-40" type="number" min={0.25} max={24} step={0.25} value={hours} onChange={(e) => setHours(e.target.value)} placeholder="e.g. 2.5" /></Field><button className="dx-btn dx-primary" disabled={!hours} onClick={() => logTime(detail)}>Log time</button></div>
                <Field label="Deliver a package (ZIP, RAR or 7Z)"><input className="dx-input" type="file" accept=".zip,.rar,.7z" onChange={(e) => setFile(e.target.files?.[0] || null)} /></Field>
                <Field label="Notes for your manager"><textarea className="dx-input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
                <button className="dx-btn dx-primary justify-self-start" disabled={!file} onClick={() => upload(detail)}>Deliver</button>
              </div>
            )}
            {msg && <Msg ok>{msg}</Msg>}
          </div>
        )}
      </Modal>

      <Modal open={!!form} title={form?.id ? "Edit task" : "Assign a task"} onClose={() => setForm(null)}>
        {form && (
          <form onSubmit={save} className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2"><Field label="Title"><input className="dx-input" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field></div>
            <div className="sm:col-span-2"><Field label="Description"><textarea className="dx-input" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field></div>
            <Field label="Assign to"><select className="dx-input" required value={form.assignee_id} onChange={(e) => setForm({ ...form, assignee_id: e.target.value })}><option value="">Choose a person</option>{(people.data || []).map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
            <Field label="Project"><select className="dx-input" value={form.project_id} onChange={(e) => setForm({ ...form, project_id: e.target.value })}><option value="">No project</option>{(projects.data || []).map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
            <Field label="Priority"><select className="dx-input" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}><option>low</option><option>medium</option><option>high</option><option>critical</option></select></Field>
            <Field label="Due date"><input className="dx-input" type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} /></Field>
            <Field label="Estimated hours"><input className="dx-input" type="number" min={0} value={form.estimated_hours} onChange={(e) => setForm({ ...form, estimated_hours: e.target.value })} /></Field>
            {msg && <div className="sm:col-span-2"><Msg>{msg}</Msg></div>}
            <div className="flex justify-end gap-2 sm:col-span-2"><button type="button" className="dx-btn dx-ghost" onClick={() => setForm(null)}>Cancel</button><button className="dx-btn dx-primary">{form.id ? "Save changes" : "Assign task"}</button></div>
          </form>
        )}
      </Modal>

      <Confirm open={!!remove} title="Delete task" text={`Delete "${remove?.title}"?`} onClose={() => setRemove(null)} onConfirm={async () => { await api(itemPath(remove!.id), { method: "DELETE" }); reload(); }} />
    </Page>
  );
}
