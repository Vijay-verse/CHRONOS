import { useState } from "react";
import { Sparkles } from "lucide-react";
import { accountHeaders } from "@/lib/account";
import { client, db, message, page } from "@/lib/cloud";
import type { Entity } from "@/lib/model";
import { RecordList } from "./Dashboard";
export default function Oracle({
  demo,
  rows,
  mirror,
  edit,
}: {
  demo: boolean;
  rows: Entity[];
  mirror: boolean;
  edit: (e: Entity) => void;
}) {
  const canGenerate =
    !demo && process.env.NEXT_PUBLIC_ORACLE_GENERATION === "enabled";
  const [q, setQ] = useState(""),
    [sources, setSources] = useState<Entity[] | null>(null),
    [asked, setAsked] = useState(""),
    [allow, setAllow] = useState(false),
    [answer, setAnswer] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const find = async () => {
    setBusy(true);
    setError("");
    setAnswer("");
    setSources(null);
    setAllow(false);
    try {
      const terms = q
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .filter(
          (s) =>
            s.length > 2 &&
            ![
              "what",
              "have",
              "can",
              "how",
              "the",
              "with",
              "about",
              "did",
              "for",
              "was",
              "and",
              "this",
              "you",
              "who",
              "does",
              "are",
              "any",
              "has",
              "that",
            ].includes(s),
        )
        .slice(0, 8);
      if (!terms.length)
        throw Error("Include a topic or name of at least three letters.");
      const data = demo
        ? rows
            .filter(
              (e) =>
                !e.archived &&
                e.ai_allowed &&
                (mirror || !e.modules.includes("Mirror")) &&
                terms.some((t) =>
                  (e.title + " " + e.content + " " + e.kind)
                    .toLowerCase()
                    .includes(t),
                ),
            )
            .slice(0, 8)
        : await page({ search: terms.join(" OR "), ai: true, mirror }, 0, 8);
      setSources(data);
      setAsked(q);
    } catch (x) {
      setError(message(x));
    } finally {
      setBusy(false);
    }
  };
  async function generate() {
    setBusy(true);
    setError("");
    try {
      const headers: Record<string, string> = accountHeaders();
      if (db) {
        const { data } = await client().auth.getSession();
        headers.Authorization = "Bearer " + data.session?.access_token;
      }
      const r = await fetch("/api/oracle", {
        method: "POST",
        headers,
        body: JSON.stringify({
          question: asked,
          ids: sources?.map((e) => e.id),
          consent: true,
        }),
      });
      const result = await r.json();
      if (!r.ok) throw Error(result.error);
      setAnswer(result.answer);
    } catch (x) {
      setError(message(x));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel oracle">
      <span className="feature-icon">
        <Sparkles />
      </span>
      <h2>Ask your universe.</h2>
      <p className="muted">
        Look for evidence in the records you have approved for Oracle.{" "}
        {!canGenerate && "Search works here. AI generation is off."}
      </p>
      <form
        className="search-form"
        onSubmit={(e) => {
          e.preventDefault();
          find();
        }}
      >
        <input
          aria-label="Question for Oracle"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setSources(null);
            setError("");
            setAnswer("");
          }}
          disabled={busy}
          maxLength={1000}
          required
          placeholder="What have I recorded about fieldwork?"
        />
        <button className="gold-button" disabled={busy}>
          Find sources
        </button>
      </form>
      {sources && (
        <>
          <h3>Recorded evidence</h3>
          <p className="muted">
            {sources.length
              ? "Open any source to read the original entry."
              : "No approved records matched this question. Try different words or change a record’s Oracle permission."}
          </p>
          <RecordList rows={sources} edit={edit} numbered />
          {!!sources.length && canGenerate && (
            <div className="form-stack">
              <label className="check">
                <input
                  type="checkbox"
                  checked={allow}
                  onChange={(e) => setAllow(e.target.checked)}
                />
                Send this question and these sources to the configured AI
                provider.
              </label>
              <button
                className="ghost-button"
                disabled={!allow || busy}
                onClick={generate}
              >
                Generate a cited interpretation
              </button>
            </div>
          )}
        </>
      )}
      {answer && (
        <div className="notice">
          <strong>AI interpretation</strong>
          <p className="preserve">{answer}</p>
        </div>
      )}
      {error && (
        <p className="notice" role="status">
          {error}
        </p>
      )}
    </section>
  );
}
