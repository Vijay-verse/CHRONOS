import { useState } from "react";
import { type Account, call } from "@/lib/account";
import { message } from "@/lib/cloud";
import { download } from "@/lib/model";
type Mode = "signup" | "login" | "forgot" | "reset";
export default function AccountForm({
  mode,
  open,
  done,
}: {
  mode: Mode;
  open: (mode: Mode) => void;
  done: (user: Account, key?: string) => void;
}) {
  const [pending, setPending] = useState(false),
    [error, setError] = useState("");
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setPending(true);
    setError("");
    try {
      const result = await call<{ user: Account; recovery?: string }>(
        mode === "forgot" ? "recover" : mode,
        Object.fromEntries(data.entries()),
      );
      done(result.user, result.recovery);
    } catch (err) {
      setError(message(err));
    } finally {
      setPending(false);
    }
  }
  return (
    <form className="form-stack" onSubmit={submit}>
      <p className="muted">
        {mode === "signup"
          ? "Start with a private, empty universe. Save the recovery key shown after signup."
          : mode === "forgot"
            ? "Enter your original username and recovery key to choose a new password. This signs out other devices."
            : "Sign in to your private CHRONOS workspace."}
      </p>
      <label>
        Username
        <input
          required
          autoComplete="username"
          name="username"
          pattern="[a-zA-Z0-9][a-zA-Z0-9_\-]{2,39}"
          minLength={3}
          maxLength={40}
          placeholder="Your username"
          title="3–40 letters, numbers, hyphens or underscores. Start with a letter or number."
        />
      </label>
      {mode === "signup" && (
        <small>
          Use 3–40 letters, numbers, underscores or hyphens. Begin with a letter
          or number.
        </small>
      )}
      {mode === "forgot" && (
        <label>
          Recovery key
          <input
            name="recovery"
            type="password"
            autoComplete="off"
            required
            minLength={20}
            maxLength={100}
          />
        </label>
      )}
      <label>
        {mode === "forgot" ? "New password" : "Password"}
        <input
          name="password"
          type="password"
          minLength={12}
          maxLength={256}
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          placeholder={mode === "login" ? "" : "At least 12 characters"}
          required
        />
      </label>
      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}
      <button className="gold-button" disabled={pending}>
        {pending
          ? "Working…"
          : mode === "signup"
            ? "Create account"
            : mode === "login"
              ? "Sign in"
              : "Reset password"}
      </button>
      {mode === "login" && (
        <button
          type="button"
          className="text-btn"
          onClick={() => open("forgot")}
        >
          Forgot your password?
        </button>
      )}
      <button
        type="button"
        className="quiet"
        onClick={() => open(mode === "login" ? "signup" : "login")}
      >
        {mode === "login" ? "Create a new account" : "Back to sign in"}
      </button>
    </form>
  );
}
export function Recovery({
  name,
  code,
  done,
}: {
  name: string;
  code: string;
  done: () => void;
}) {
  return (
    <div className="form-stack">
      <p>
        Keep this key somewhere safe. You’ll need it to reset the password for{" "}
        <strong>{name}</strong>. It appears only once.
      </p>
      <code className="recovery-key">{code}</code>
      <button
        className="ghost-button"
        onClick={() =>
          download(
            "chronos-recovery.txt",
            "CHRONOS account recovery\nUsername: " +
              name +
              "\nRecovery key: " +
              code +
              "\nKeep this key private. Use it at " +
              window.location.origin +
              " to reset your password.\n",
          )
        }
      >
        Download recovery key
      </button>
      <button className="gold-button" onClick={done}>
        I’ve saved my key
      </button>
    </div>
  );
}
