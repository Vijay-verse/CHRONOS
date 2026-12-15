"use client";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { type Account, call, setAccount } from "@/lib/account";
import AccountForm, { Recovery } from "@/components/AccountForm";
import Landing from "@/components/Landing";
import Modal from "@/components/Modal";
import { db, message } from "@/lib/cloud";
import type { Domain } from "@/lib/model";
const Workspace = dynamic(() => import("@/components/Workspace"), {
  loading: () => (
    <div className="loading-full" role="status">
      Opening your universe…
    </div>
  ),
});
type Mode = "login" | "signup" | "forgot" | "reset";
export default function Home() {
  const [user, setUser] = useState<Account | null>(null),
    [recovery, setRecovery] = useState(""),
    [sessionError, setSessionError] = useState(""),
    [demo, setDemo] = useState(false),
    [first, setFirst] = useState<Domain>(),
    [mode, setMode] = useState<Mode | null>(null),
    [privacy, setPrivacy] = useState(false),
    [note, setNote] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production")
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    if (!db) {
      let active = true;
      const leave = () => {
        setAccount(null);
        setUser(null);
        setFirst(undefined);
        setDemo(false);
        setRecovery("");
      };
      const expired = () => {
        leave();
        setMode("login");
        setSessionError("Session expired. Sign in to continue.");
      };
      call<Account | null>("session")
        .then((account) => {
          if (active && account) {
            setAccount(account);
            setUser(account);
            setDemo(false);
          }
        })
        .catch((e) => {
          if (active) setSessionError(message(e));
        });
      window.addEventListener("chronos-logout", leave);
      window.addEventListener("chronos-expired", expired);
      return () => {
        active = false;
        window.removeEventListener("chronos-logout", leave);
        window.removeEventListener("chronos-expired", expired);
      };
    }
    const { data } = db.auth.onAuthStateChange((ev, s) => {
      setUser(s?.user || null);
      if (ev === "PASSWORD_RECOVERY") {
        setMode("reset");
        setNote("");
      } else if (ev === "SIGNED_IN") {
        setMode(null);
        setDemo(false);
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);
  function open(m: Mode) {
    setMode(m);
    setNote("");
  }
  async function auth(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!db) return;
    setBusy(true);
    setNote("");
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email") || "").trim(),
      password = String(f.get("password") || "");
    try {
      const redirect = window.location.origin + "/";
      if (mode === "signup") {
        const r = await db.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: redirect },
        });
        if (r.error) throw r.error;
        if (!r.data.session)
          setNote(
            "Check your email to verify your account, then return here to sign in.",
          );
      }
      if (mode === "login") {
        const r = await db.auth.signInWithPassword({ email, password });
        if (r.error) throw r.error;
      }
      if (mode === "forgot") {
        const r = await db.auth.resetPasswordForEmail(email, {
          redirectTo: redirect,
        });
        if (r.error) throw r.error;
        setNote(
          "If an account exists, a password reset link will arrive by email.",
        );
      }
      if (mode === "reset") {
        const r = await db.auth.updateUser({ password });
        if (r.error) throw r.error;
        setMode(null);
      }
    } catch (err) {
      setNote(message(err));
    } finally {
      setBusy(false);
    }
  }
  function explore(d?: Domain) {
    setFirst(d);
    setMode(null);
    setDemo(true);
    window.scrollTo(0, 0);
  }
  return (
    <>
      {demo || user ? (
        <Workspace
          key={user?.id || "demo"}
          user={user}
          demo={demo && !user}
          initial={first}
          exit={() => {
            setDemo(false);
            setFirst(undefined);
            open("login");
          }}
        />
      ) : (
        <Landing enter={open} demo={explore} privacy={() => setPrivacy(true)} />
      )}
      {mode && (
        <Modal
          title={
            {
              login: "Welcome back.",
              signup: "Begin your universe.",
              forgot: "Reset your password.",
              reset: "Choose a new password.",
            }[mode]
          }
          onClose={() => setMode(null)}
        >
          {db ? (
            <form className="form-stack" onSubmit={auth}>
              <p className="muted">
                {mode === "signup"
                  ? "Start with an empty, private universe."
                  : mode === "forgot"
                    ? "Enter the email address for your account."
                    : mode === "login"
                      ? "Sign in to your private CHRONOS workspace."
                      : "Set a password of at least eight characters."}
              </p>
              {mode !== "reset" && (
                <label>
                  Email address
                  <input
                    required
                    type="email"
                    name="email"
                    autoComplete="email"
                    maxLength={254}
                  />
                </label>
              )}
              {mode !== "forgot" && (
                <label>
                  Password
                  <input
                    type="password"
                    name="password"
                    required
                    minLength={mode === "login" ? 1 : 8}
                    autoComplete={
                      mode === "login" ? "current-password" : "new-password"
                    }
                  />
                </label>
              )}
              {note && (
                <p role="status" className="notice">
                  {note}
                </p>
              )}
              <button className="gold-button" disabled={busy}>
                {busy
                  ? "Working…"
                  : {
                      login: "Sign in",
                      signup: "Create account",
                      forgot: "Send reset link",
                      reset: "Save password",
                    }[mode]}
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
          ) : (
            <AccountForm
              key={mode}
              mode={mode}
              open={open}
              done={(account, key) => {
                setAccount(account);
                setUser(account);
                setFirst(undefined);
                setDemo(false);
                setMode(null);
                setSessionError("");
                if (key) setRecovery(key);
              }}
            />
          )}
        </Modal>
      )}
      {recovery && user && (
        <Modal
          title="Save your recovery key"
          onClose={() => {
            if (window.confirm("Close this one-time recovery key?"))
              setRecovery("");
          }}
        >
          <Recovery
            name={user.username || ""}
            code={recovery}
            done={() => setRecovery("")}
          />
        </Modal>
      )}
      {sessionError && !demo && !user && (
        <button
          className="notice session-notice"
          onClick={() => setSessionError("")}
        >
          {sessionError} · Dismiss
        </button>
      )}
      {privacy && (
        <Modal title="Your privacy" onClose={() => setPrivacy(false)}>
          <div className="prose">
            <h3>Your records</h3>
            <p>
              Account records belong to the signed-in user. Server-side access
              controls enforce ownership across search, relationships, and
              history. The sample universe stays separate from private accounts.
            </p>
            <h3>Oracle</h3>
            <p>
              Every record starts with AI access disabled. External generation
              requires an additional confirmation. Mirror also has a module-wide
              permission.
            </p>
            <h3>Private files</h3>
            <p>
              Vault encrypts file contents in your browser before upload. Its
              passphrase is needed to decrypt them. Folder names, labels, and
              file sizes are visible to the storage service.
            </p>
            <h3>Portability</h3>
            <p>
              Export your records in Settings. Download and back up Vault files
              separately.
            </p>
          </div>
        </Modal>
      )}
    </>
  );
}
