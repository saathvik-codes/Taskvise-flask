import Link from "next/link";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center bg-paper px-6 text-center text-ink">
      <div className="grid justify-items-center gap-3">
        <h1 className="font-[family-name:var(--font-head)] text-3xl font-bold">We could not find that page</h1>
        <p className="text-muted">The link may be old, or you may not have access to it.</p>
        <Link href="/" className="dx-btn dx-primary">Back to TaskVise</Link>
      </div>
    </main>
  );
}
