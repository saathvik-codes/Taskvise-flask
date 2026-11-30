"use client";
import { useState } from "react";
import { api } from "@/lib/api";

export type CompanyChoice = { mode: "new" | "join"; companyName: string; company: string; code: string; managerId: string };
export const emptyCompany: CompanyChoice = { mode: "join", companyName: "", company: "", code: "", managerId: "" };
type Manager = { id: string; name: string; position?: string; role: string };

const ROLE_LABEL: Record<string, string> = { manager: "Manager", teamlead: "Team lead", hr: "HR", admin: "Administrator" };

// Step shared by sign-up and Google onboarding: start a company, or join one with its code and pick who you report to.
export default function CompanyStep({ value, onChange, onError }: { value: CompanyChoice; onChange: (v: CompanyChoice) => void; onError: (m: string) => void }) {
  const [managers, setManagers] = useState<Manager[] | null>(null);
  const [checking, setChecking] = useState(false);
  const set = (patch: Partial<CompanyChoice>) => onChange({ ...value, ...patch });

  async function verify() {
    onError(""); setChecking(true);
    try {
      const r = await api<{ company: string; managers: Manager[] }>("/api/auth/company/check", { body: { company: value.company, code: value.code } });
      setManagers(r.managers); set({ company: r.company });
    } catch (e) { setManagers(null); onError(e instanceof Error ? e.message : "Could not check the company"); } finally { setChecking(false); }
  }

  return (
    <>
      <fieldset className="step" style={{ gap: ".6rem" }}>
        <legend style={{ fontSize: ".85rem", fontWeight: 600, color: "var(--slate)", marginBottom: ".4rem" }}>How are you using TaskVise?</legend>
        {([["join", "Join my company", "Use the join code your administrator shared."], ["new", "Set up a new company", "You become its administrator and get a join code for your team."]] as const).map(([k, t, d]) => (
          <label key={k} style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: ".6rem", padding: ".75rem .9rem", border: `1px solid ${value.mode === k ? "var(--orange)" : "#cfcdc6"}`, borderRadius: 12, background: value.mode === k ? "#fff7ed" : "#fff", cursor: "pointer" }}>
            <input type="radio" name="mode" checked={value.mode === k} onChange={() => { set({ mode: k }); setManagers(null); }} style={{ accentColor: "#ea580c", marginTop: ".25rem" }} />
            <span><b style={{ display: "block" }}>{t}</b><span style={{ color: "var(--muted)", fontSize: ".9rem" }}>{d}</span></span>
          </label>
        ))}
      </fieldset>

      {value.mode === "new" ? (
        <label className="field"><span>Company name</span><input required minLength={2} value={value.companyName} onChange={(e) => set({ companyName: e.target.value })} placeholder="Acme Studio" /></label>
      ) : (
        <>
          <div className="row">
            <label className="field"><span>Company name</span><input required value={value.company} onChange={(e) => { set({ company: e.target.value }); setManagers(null); }} placeholder="As your administrator wrote it" /></label>
            <label className="field"><span>Join code</span><input required value={value.code} onChange={(e) => { set({ code: e.target.value.toUpperCase() }); setManagers(null); }} placeholder="8 characters" autoCapitalize="characters" /></label>
          </div>
          {managers === null ? (
            <button type="button" className="btn btn-ghost" onClick={verify} disabled={checking || !value.company.trim() || !value.code.trim()}>{checking ? "Checking…" : "Check company and code"}</button>
          ) : (
            <label className="field"><span>Who do you report to?</span>
              <select required value={value.managerId} onChange={(e) => set({ managerId: e.target.value })}>
                <option value="">Choose a person</option>
                {managers.map((m) => <option key={m.id} value={m.id}>{m.name} ({ROLE_LABEL[m.role] || m.role}{m.position ? `, ${m.position}` : ""})</option>)}
              </select>
              <span className="hint">You will be placed on their team.</span></label>
          )}
        </>
      )}
    </>
  );
}

export const companyReady = (c: CompanyChoice) => (c.mode === "new" ? c.companyName.trim().length >= 2 : !!c.company.trim() && !!c.code.trim() && !!c.managerId);
