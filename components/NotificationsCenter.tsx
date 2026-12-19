import { useState } from "react";
import {
  Bell,
  BellOff,
  BellRing,
  Check,
  Clock3,
  Plus,
  Repeat,
  Sparkles,
  Target,
  Trash2,
  Volume2,
} from "lucide-react";
import { type Entity, today } from "@/lib/model";
import {
  type NotificationPrefs,
  type Page,
  type ReminderRepeat,
  kind,
} from "@/lib/studio";
import {
  type DueAlert,
  browserNotificationPermission,
  createCustomReminder,
  deliverBrowserNotification,
  requestBrowserNotifications,
} from "@/lib/notifications";
import Modal from "./Modal";

export default function NotificationsCenter({
  prefs,
  entries,
  alerts,
  guest,
  onClose,
  onUpdatePrefs,
  onDismiss,
  onSnooze,
  onDismissAll,
  onOpenEntry,
  onNavigate,
  requestAuth,
  notify,
}: {
  prefs: NotificationPrefs;
  entries: Entity[];
  alerts: DueAlert[];
  guest: boolean;
  onClose: () => void;
  onUpdatePrefs: (patch: Partial<NotificationPrefs>) => void;
  onDismiss: (alert: DueAlert) => void;
  onSnooze: (alert: DueAlert) => void;
  onDismissAll: () => void;
  onOpenEntry: (e: Entity) => void;
  onNavigate: (p: Page) => void;
  requestAuth: () => void;
  notify: (msg: string) => void;
}) {
  const [tab, setTab] = useState<"alerts" | "reminders" | "settings">(
    alerts.length ? "alerts" : "reminders",
  );
  const [permission, setPermission] = useState(() =>
    browserNotificationPermission(),
  );
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(today());
  const [time, setTime] = useState(() => {
    const d = new Date();
    d.setMinutes(Math.ceil(d.getMinutes() / 5) * 5 + 30);
    return (
      String(d.getHours()).padStart(2, "0") +
      ":" +
      String(d.getMinutes()).padStart(2, "0")
    );
  });
  const [repeat, setRepeat] = useState<ReminderRepeat>("none");
  const [note, setNote] = useState("");

  const entryReminders = entries.filter(
    (e) => !e.archived && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(e.details.Reminder || ""),
  );

  async function enableBrowser() {
    const res = await requestBrowserNotifications();
    setPermission(res);
    if (res === "granted") {
      onUpdatePrefs({ enabled: true });
      await deliverBrowserNotification(
        {
          key: "welcome-test",
          title: "Chronos notifications enabled",
          body: "You’ll receive goal alerts and scheduled reminders here.",
          targetPage: "Dashboard",
        },
        prefs.sound,
      );
      notify("Browser notifications enabled");
    } else if (res === "denied") {
      notify("Notifications are blocked in your browser settings");
    }
  }

  async function sendTest() {
    const ok = await deliverBrowserNotification(
      {
        key: "test-" + Date.now(),
        title: "Chronos reminder test",
        body: "Your goal and reminder notifications are working!",
        targetPage: "Goals",
      },
      prefs.sound,
    );
    notify(
      ok
        ? "Test notification sent"
        : permission === "granted"
          ? "Test chime played (check OS notification focus mode)"
          : "Enable browser notifications in Settings to receive OS alerts",
    );
  }

  function addReminder(e: React.FormEvent) {
    e.preventDefault();
    if (guest) {
      requestAuth();
      return;
    }
    if (!title.trim() || !date || !time) return;
    if (prefs.custom.length >= 40) {
      notify("Maximum of 40 custom reminders reached");
      return;
    }
    const item = createCustomReminder(title, date, time, repeat, note);
    onUpdatePrefs({ custom: [item, ...prefs.custom] });
    setTitle("");
    setNote("");
    notify("Reminder scheduled");
  }

  return (
    <Modal title="Reminders & notifications" wide onClose={onClose}>
      <div className="nt-wrap">
        <div className="nt-tabs" role="tablist" aria-label="Notification sections">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "alerts"}
            onClick={() => setTab("alerts")}
          >
            <BellRing size={14} /> Alerts
            {alerts.length > 0 && <b className="nt-pill">{alerts.length}</b>}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "reminders"}
            onClick={() => setTab("reminders")}
          >
            <Clock3 size={14} /> Reminders
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "settings"}
            onClick={() => setTab("settings")}
          >
            <Bell size={14} /> Settings
          </button>
        </div>

        {permission !== "granted" && permission !== "unsupported" && (
          <div className="nt-banner">
            <div>
              <strong>
                {permission === "denied"
                  ? "Browser alerts are blocked"
                  : "Turn on browser notifications"}
              </strong>
              <small>
                {permission === "denied"
                  ? "Allow notifications for this site in your browser settings to get desktop/phone alerts."
                  : "Get instant OS alerts for due goals and custom reminders while Chronos is open or installed."}
              </small>
            </div>
            {permission !== "denied" && (
              <button
                type="button"
                className="action fill nt-banner-btn"
                onClick={() => void enableBrowser()}
              >
                Enable
              </button>
            )}
          </div>
        )}

        {tab === "alerts" && (
          <div className="nt-pane">
            {alerts.length > 0 ? (
              <>
                <div className="nt-pane-head">
                  <span>
                    {alerts.length} active {alerts.length === 1 ? "alert" : "alerts"}
                  </span>
                  <button
                    type="button"
                    className="nt-text-btn"
                    onClick={onDismissAll}
                  >
                    Mark all read
                  </button>
                </div>
                <div className="nt-list">
                  {alerts.map((a) => (
                    <article
                      key={a.key}
                      className={`nt-item urg-${a.urgency}`}
                    >
                      <span className="nt-ic">
                        {a.source === "goal" ? (
                          <Target size={16} />
                        ) : a.source === "digest" ? (
                          <Sparkles size={16} />
                        ) : (
                          <BellRing size={16} />
                        )}
                      </span>
                      <div className="nt-copy">
                        <strong>{a.title}</strong>
                        <p>{a.body}</p>
                        <small>{a.dueLabel}</small>
                      </div>
                      <div className="nt-actions">
                        <button
                          type="button"
                          onClick={() => {
                            const found = a.entryId
                              ? entries.find((x) => x.id === a.entryId)
                              : null;
                            onDismiss(a);
                            onClose();
                            if (found) onOpenEntry(found);
                            else onNavigate(a.targetPage);
                          }}
                        >
                          Open
                        </button>
                        <button
                          type="button"
                          onClick={() => onSnooze(a)}
                          title="Snooze 1 hour"
                        >
                          1h
                        </button>
                        <button
                          type="button"
                          onClick={() => onDismiss(a)}
                          aria-label="Dismiss alert"
                        >
                          <Check size={14} />
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              </>
            ) : (
              <div className="nt-empty">
                <BellOff size={24} />
                <p>You’re all caught up. No due goals or reminders right now.</p>
                <button
                  type="button"
                  className="action"
                  onClick={() => void sendTest()}
                >
                  Send test notification
                </button>
              </div>
            )}
          </div>
        )}

        {tab === "reminders" && (
          <div className="nt-pane">
            <form className="nt-form" onSubmit={addReminder}>
              <input
                type="text"
                maxLength={120}
                placeholder="Reminder title (e.g. Evening journal, Read 20 mins)"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                aria-label="Reminder title"
                required
              />
              <div className="nt-form-row">
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  aria-label="Reminder date"
                  required
                />
                <input
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  aria-label="Reminder time"
                  required
                />
                <select
                  value={repeat}
                  onChange={(e) => setRepeat(e.target.value as ReminderRepeat)}
                  aria-label="Repeat frequency"
                >
                  <option value="none">Once</option>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                </select>
              </div>
              <div className="nt-form-row">
                <input
                  type="text"
                  maxLength={200}
                  placeholder="Optional note…"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  aria-label="Reminder note"
                />
                <button
                  type="submit"
                  className="action fill nt-add-btn"
                  disabled={!title.trim()}
                >
                  <Plus size={14} /> {guest ? "Sign in" : "Add reminder"}
                </button>
              </div>
            </form>

            {prefs.custom.length > 0 && (
              <div className="nt-group">
                <h4>Your reminders ({prefs.custom.length})</h4>
                <div className="nt-list">
                  {prefs.custom.map((r) => (
                    <div
                      key={r.id}
                      className={"nt-item" + (r.enabled ? "" : " muted")}
                    >
                      <span className="nt-ic">
                        <Clock3 size={15} />
                      </span>
                      <div className="nt-copy">
                        <strong>{r.title}</strong>
                        <small>
                          {r.date} · {r.time}
                          {r.repeat !== "none" && (
                            <>
                              {" "}
                              · <Repeat size={11} /> {r.repeat}
                            </>
                          )}
                          {r.note ? ` · ${r.note}` : ""}
                        </small>
                      </div>
                      <div className="nt-actions">
                        <button
                          type="button"
                          aria-pressed={r.enabled}
                          onClick={() =>
                            onUpdatePrefs({
                              custom: prefs.custom.map((x) =>
                                x.id === r.id
                                  ? { ...x, enabled: !x.enabled }
                                  : x,
                              ),
                            })
                          }
                        >
                          {r.enabled ? "On" : "Off"}
                        </button>
                        <button
                          type="button"
                          className="danger"
                          aria-label={`Delete reminder ${r.title}`}
                          onClick={() =>
                            onUpdatePrefs({
                              custom: prefs.custom.filter((x) => x.id !== r.id),
                            })
                          }
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {entryReminders.length > 0 && (
              <div className="nt-group">
                <h4>From your entries ({entryReminders.length})</h4>
                <div className="nt-list">
                  {entryReminders.map((e) => (
                    <button
                      key={e.id}
                      type="button"
                      className="nt-item nt-item-btn"
                      onClick={() => {
                        onClose();
                        onOpenEntry(e);
                      }}
                    >
                      <span className="nt-ic">
                        {kind(e) === "Goal" ? (
                          <Target size={15} />
                        ) : (
                          <Bell size={15} />
                        )}
                      </span>
                      <div className="nt-copy">
                        <strong>{e.title}</strong>
                        <small>
                          {kind(e)} · {e.details.Reminder.replace("T", " at ")}
                          {e.details.ReminderRepeat &&
                          e.details.ReminderRepeat !== "none"
                            ? ` · ${e.details.ReminderRepeat}`
                            : ""}
                        </small>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === "settings" && (
          <div className="nt-pane nt-settings">
            <label className="nt-toggle">
              <div>
                <strong>Enable reminders & alerts</strong>
                <small>Master switch for all goals, entry, and custom reminders</small>
              </div>
              <input
                type="checkbox"
                checked={prefs.enabled}
                onChange={(e) => onUpdatePrefs({ enabled: e.target.checked })}
              />
            </label>

            <label className="nt-toggle">
              <div>
                <strong>Goal due-date alerts</strong>
                <small>Notify automatically when active goals approach their due date</small>
              </div>
              <input
                type="checkbox"
                checked={prefs.goalDueAlerts}
                onChange={(e) =>
                  onUpdatePrefs({ goalDueAlerts: e.target.checked })
                }
              />
            </label>

            <label className="nt-field">
              Remind me before goal deadline
              <select
                value={prefs.goalLeadDays}
                onChange={(e) =>
                  onUpdatePrefs({
                    goalLeadDays: Number(e.target.value) as 0 | 1 | 3 | 7,
                  })
                }
              >
                <option value={0}>On the due date</option>
                <option value={1}>1 day before</option>
                <option value={3}>3 days before</option>
                <option value={7}>7 days before</option>
              </select>
            </label>

            <label className="nt-toggle">
              <div>
                <strong>Daily goal check-in digest</strong>
                <small>A gentle once-a-day reminder to review your active goals</small>
              </div>
              <input
                type="checkbox"
                checked={prefs.dailyDigestEnabled}
                onChange={(e) =>
                  onUpdatePrefs({ dailyDigestEnabled: e.target.checked })
                }
              />
            </label>

            {prefs.dailyDigestEnabled && (
              <label className="nt-field">
                Daily check-in time
                <input
                  type="time"
                  value={prefs.dailyDigestTime}
                  onChange={(e) => {
                    if (e.target.value)
                      onUpdatePrefs({ dailyDigestTime: e.target.value });
                  }}
                />
              </label>
            )}

            <label className="nt-toggle">
              <div>
                <strong>
                  <Volume2 size={14} style={{ marginRight: 5 }} />
                  Soft chime sound
                </strong>
                <small>Play a gentle tone when a reminder arrives while open</small>
              </div>
              <input
                type="checkbox"
                checked={prefs.sound}
                onChange={(e) => onUpdatePrefs({ sound: e.target.checked })}
              />
            </label>

            <div className="nt-settings-foot">
              <span className="nt-perm">
                Browser permission:{" "}
                <b>
                  {permission === "granted"
                    ? "Allowed"
                    : permission === "denied"
                      ? "Blocked"
                      : permission === "unsupported"
                        ? "Not supported"
                        : "Not set"}
                </b>
              </span>
              <button
                type="button"
                className="action"
                onClick={() => void sendTest()}
              >
                <BellRing size={14} /> Send test alert
              </button>
            </div>
            <p className="nt-note">
              Alerts appear natively as OS notifications while Chronos is open or
              installed as an app (PWA). Settings and reminders sync privately to
              your Supabase account.
            </p>
          </div>
        )}
      </div>
    </Modal>
  );
}
