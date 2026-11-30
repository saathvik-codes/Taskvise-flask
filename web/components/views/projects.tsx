"use client";
import Link from "next/link";
import { useState } from "react";
import { api, when } from "@/lib/api";
import { apiBase } from "@/lib/nav";
import { Avatar, Badge, Bar, Field, Loading, Msg, Page, Panel, Table, useApi } from "@/components/kit";
import { Confirm, Modal } from "@/components/Modal";
import { useRole } from "./common";

type Project = { id: string; name: string; description?: string; status?: string; progress?: number; owner_name?: string; start_date?: string; end_date?: string; deadline?: string; team_members?: string; company?: string; owner_id?: string };
const blank = { name: "", description: "", status: "active", end_date: "", progress: 0, owner_id: "", teamMembers: [] as string[] };
const STATUSES = ["planning", "active", "on-hold", "completed"];

export function ProjectsView() {
  const role = useRole(); const base = apiBase(role);
  const canEdit = role !== "employee";
  const { data, loading, error, reload } = useApi<any[]>(`/api/${base}/projects`);
  const people = useApi<any[]>(canEdit ? (role === "admin" ? "/api/admin/employees" : `/api/${base}/employees`) : null);
  const [form, setForm] = useState<typeof blank & { id?: string } | null>(null);
  const [detail, setDetail] = useState<Project | null>(null);
  const [remove, setRemove] = useState<Project | null>(null);
  const [msg, setMsg] = useState("");
  const [filter, setFilter] = useState("all");
  if (loading) return <Loading />;
  const all: Project[] = Array.isArray(data) ? data : [];
  const rows = filter === "all" ? all : all.filter((p) => String(p.status || "active").toLowerCase() === filter);
  const createPath = role === "admin" ? "/api/admin/projects" : `/api/${base}/projects/create`;
  const itemPath = (id: string) => (role === "admin" ? `/api/admin/projects/${id}` : `/api/${base}/projects/${id}`);

  const openEdit = (p: Project) => setForm({ id: p.id, name: p.name, description: p.description || "", status: String(p.status || "active"), end_date: String(p.end_date || p.deadline || "").slice(0, 10), progress: Number(p.progress || 0), owner_id: p.owner_id || "", teamMembers: String(p.team_members || "").split(",").map((x) => x.trim()).filter(Boolean) });

  async function save(e: React.FormEvent) {
    e.preventDefault(); setMsg("");
    const body = { ...form, deadline: form!.end_date, team_members: form!.teamMembers.join(","), owner_id: form!.owner_id || undefined };
    try {
      if (form!.id) await api(itemPath(form!.id), { method: "PUT", body }); else await api(createPath, { body });
      setForm(null); reload();
    } catch (err) { setMsg(err instanceof Error ? err.message : "Could not save the project"); }
  }
  async function setProgress(p: Project, value: number) { await api(`/api/project/${p.id}/progress`, { method: "PUT", body: { progress: value } }); reload(); setDetail({ ...p, progress: value }); }

  return (
    <Page title="Projects" subtitle={`${all.length} projects`}
      actions={<>
        <select className="dx-input w-auto" aria-label="Filter by status" value={filter} onChange={(e) => setFilter(e.target.value)}><option value="all">All</option>{STATUSES.map((s) => <option key={s} value={s}>{s.replace("-", " ")}</option>)}</select>
        {canEdit && <button className="dx-btn dx-primary" onClick={() => { setMsg(""); setForm({ ...blank }); }}>New project</button>}
      </>}>
      {error && <Msg>{error}</Msg>}
      <Panel pad={false}>
        <Table rows={rows} empty="No projects here." art="tv-empty-projects" cols={[
          { head: "Project", cell: (r) => <button className="text-left font-semibold hover:text-orange" onClick={() => setDetail(r)}>{r.name}</button> },
          { head: "Status", cell: (r) => <Badge>{String(r.status || "active")}</Badge> },
          { head: "Progress", cell: (r) => <Bar value={Number(r.progress || 0)} /> },
          { head: "Owner", cell: (r) => r.owner_name || "-" },
          { head: "Due", cell: (r) => <span className="whitespace-nowrap text-muted">{when(r.end_date || r.deadline)}</span> },
          ...(canEdit ? [{ head: "", cell: (r: Project) => <span className="flex gap-1.5"><button className="dx-btn dx-ghost min-h-8" onClick={() => openEdit(r)}>Edit</button><button className="dx-btn dx-danger min-h-8" onClick={() => setRemove(r)}>Delete</button></span> }] : []),
        ]} />
      </Panel>

      <Modal open={!!detail} title={detail?.name || ""} onClose={() => setDetail(null)}>
        {detail && (
          <div className="grid gap-4 text-sm">
            <p className="text-slate">{detail.description || "No description yet."}</p>
            <Link className="dx-btn dx-primary w-fit" href={`/${role}/projects/${detail.id}`}>Open tasks, team and progress</Link>
            <dl className="grid grid-cols-2 gap-3">
              <div><dt className="text-xs text-muted">Status</dt><dd><Badge>{String(detail.status || "active")}</Badge></dd></div>
              <div><dt className="text-xs text-muted">Owner</dt><dd className="font-semibold">{detail.owner_name || "-"}</dd></div>
              <div><dt className="text-xs text-muted">Start</dt><dd>{when(detail.start_date) || "-"}</dd></div>
              <div><dt className="text-xs text-muted">Due</dt><dd>{when(detail.end_date || detail.deadline) || "-"}</dd></div>
            </dl>
            <div><span className="dx-label">Progress: {Math.round(Number(detail.progress || 0))}%</span>
              {canEdit ? <input type="range" min={0} max={100} step={5} value={Number(detail.progress || 0)} onChange={(e) => setDetail({ ...detail, progress: Number(e.target.value) })} onMouseUp={(e) => setProgress(detail, Number((e.target as HTMLInputElement).value))} onKeyUp={(e) => setProgress(detail, Number((e.target as HTMLInputElement).value))} className="w-full accent-[#ea580c]" aria-label="Project progress" /> : <Bar value={Number(detail.progress || 0)} />}</div>
          </div>
        )}
      </Modal>

      <Modal open={!!form} title={form?.id ? "Edit project" : "New project"} onClose={() => setForm(null)}>
        {form && (
          <form onSubmit={save} className="grid gap-3">
            <Field label="Name"><input className="dx-input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            <Field label="Description"><textarea className="dx-input" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Status"><select className="dx-input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>{STATUSES.map((s) => <option key={s} value={s}>{s.replace("-", " ")}</option>)}</select></Field>
              <Field label="Due date"><input className="dx-input" type="date" value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} /></Field>
            </div>
            {role === "admin" && <Field label="Owner"><select className="dx-input" value={form.owner_id} onChange={(e) => setForm({ ...form, owner_id: e.target.value })}><option value="">Choose an owner</option>{(people.data || []).map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>}
            <Field label="Team members">
              <div className="grid max-h-40 gap-1 overflow-auto rounded-lg border border-[#cfcdc6] p-2">
                {(people.data || []).map((p: any) => (
                  <label key={p.id} className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-[#ea580c]" checked={form.teamMembers.includes(p.id)} onChange={(e) => setForm({ ...form, teamMembers: e.target.checked ? [...form.teamMembers, p.id] : form.teamMembers.filter((x) => x !== p.id) })} /><Avatar name={p.name} />{p.name}</label>
                ))}
              </div>
            </Field>
            {msg && <Msg>{msg}</Msg>}
            <div className="flex justify-end gap-2"><button type="button" className="dx-btn dx-ghost" onClick={() => setForm(null)}>Cancel</button><button className="dx-btn dx-primary">{form.id ? "Save changes" : "Create project"}</button></div>
          </form>
        )}
      </Modal>

      <Confirm open={!!remove} title="Delete project" text={`Delete "${remove?.name}"? Its tasks stay, but they lose this project.`} onClose={() => setRemove(null)} onConfirm={async () => { await api(itemPath(remove!.id), { method: "DELETE" }); reload(); }} />
    </Page>
  );
}
