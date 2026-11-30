"use client";

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="en" style={{ colorScheme: "only light", background: "#f7f6f3" }}>
      <body style={{ margin: 0, background: "#f7f6f3", color: "#1e293b", fontFamily: "system-ui, sans-serif", display: "grid", minHeight: "100dvh", placeItems: "center", textAlign: "center" }}>
        <div>
          <h1 style={{ fontSize: "1.75rem" }}>Something went wrong</h1>
          <p style={{ color: "#64748b" }}>Please try again. If it keeps happening, sign out and back in.</p>
          <button onClick={reset} style={{ marginTop: 12, padding: "10px 18px", borderRadius: 8, border: 0, background: "#ea580c", color: "#fff", fontWeight: 600, cursor: "pointer" }}>Try again</button>
        </div>
      </body>
    </html>
  );
}
