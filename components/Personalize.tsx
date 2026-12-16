import { useState, useRef, useEffect } from "react";
import { Check, Upload, RotateCcw, X } from "lucide-react";
import Modal from "./Modal";
import { call } from "@/lib/account";
import {
  type Look,
  type TabLook,
  palettes,
  pages,
  fonts,
  covers,
  defaultLook,
  compress,
  sendPhoto,
  removeFile,
  photo,
} from "@/lib/studio";
type Props = {
  settings: Look;
  preview: (v: Look | null) => void;
  apply: (v: Look) => void;
  guest: boolean;
  join: () => void;
};
export default function Personalize({
  settings,
  preview,
  apply,
  guest,
  join,
}: Props) {
  const [v, set] = useState(settings),
    [panel, show] = useState("Style"),
    [tab, selectTab] = useState<(typeof pages)[number]>("Dashboard"),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  const blob = useRef<Blob | null>(null),
    temp = useRef("");
  useEffect(
    () => () => {
      if (temp.current) URL.revokeObjectURL(temp.current);
    },
    [],
  );
  function change(p: Partial<Look>) {
    const next = { ...v, ...p };
    set(next);
    preview(next);
  }
  function range(
    key: "size" | "corners" | "columns" | "intensity" | "focus" | "contrast",
    label: string,
    min: number,
    max: number,
    suffix = "%",
  ) {
    return (
      <label>
        {label} · {v[key]}
        {suffix}
        <input
          type="range"
          aria-label={label}
          min={min}
          max={max}
          value={v[key]}
          onChange={(e) => change({ [key]: Number(e.target.value) })}
        />
      </label>
    );
  }
  function pick(
    key: "heading" | "density" | "layout" | "sort" | "landing" | "surface",
    label: string,
    choices: readonly string[],
  ) {
    return (
      <label>
        {label}
        <select
          value={v[key]}
          onChange={(e) => change({ [key]: e.target.value })}
        >
          {choices.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
    );
  }
  function tabValue(): TabLook {
    return v.tabs[tab] || v.tabs.Dashboard;
  }
  function tabChange(patch: Partial<TabLook>) {
    change({ tabs: { ...v.tabs, [tab]: { ...tabValue(), ...patch } } });
  }
  function tabPick(
    key: "layout" | "density",
    label: string,
    choices: readonly string[],
  ) {
    return (
      <label>
        {label}
        <select
          value={tabValue()[key]}
          onChange={(e) => tabChange({ [key]: e.target.value })}
        >
          {choices.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
    );
  }
  function tabRange(key: "columns", label: string, min: number, max: number) {
    return (
      <label>
        {label} · {tabValue()[key]}
        <input
          type="range"
          aria-label={label}
          min={min}
          max={max}
          value={tabValue()[key]}
          onChange={(e) => tabChange({ [key]: Number(e.target.value) })}
        />
      </label>
    );
  }
  function tabToggle(key: "showMedia" | "showMeta", label: string) {
    return (
      <button
        className="switchrow"
        role="switch"
        aria-checked={tabValue()[key]}
        onClick={() => tabChange({ [key]: !tabValue()[key] })}
      >
        {label}
        <i />
      </button>
    );
  }
  function toggle(
    key: "stars" | "motion" | "quote" | "collapsed" | "tools" | "preview",
    label: string,
  ) {
    return (
      <button
        className="switchrow"
        role="switch"
        aria-checked={v[key]}
        onClick={() => change({ [key]: !v[key] })}
      >
        {label}
        <i />
      </button>
    );
  }
  async function choose(f?: File) {
    if (!f) return;
    wait(true);
    fail("");
    try {
      const b = await compress(f);
      if (temp.current) URL.revokeObjectURL(temp.current);
      blob.current = b;
      temp.current = URL.createObjectURL(b);
      change({ cover: "Personal", photo: temp.current });
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  async function save() {
    wait(true);
    fail("");
    const next = { ...v };
    let uploaded = "";
    try {
      if (!guest) {
        if (next.photo.startsWith("blob:") && blob.current) {
          uploaded = await sendPhoto(blob.current);
          next.photo = uploaded;
        }
        await call("appearance", { settings: next });
        if (settings.photo && next.photo !== settings.photo)
          await removeFile(photo(settings.photo)).catch(() => false);
      }
      apply(next);
    } catch (e) {
      if (uploaded) await removeFile(photo(uploaded)).catch(() => false);
      fail((e as Error).message);
      wait(false);
    }
  }
  return (
    <Modal
      title="Customize"
      onClose={() => {
        if (!busy) preview(null);
      }}
    >
      <div className="custom-body">
        <div className="segments">
          {["Style", "Cover", "Layout", "Tabs"].map((p) => (
            <button key={p} aria-pressed={panel === p} onClick={() => show(p)}>
              {p}
            </button>
          ))}
        </div>
        {panel === "Style" ? (
          <>
            <h3>Color theme</h3>
            <div className="palette-box">
              {Object.entries(palettes).map(([key, [title, bg, a, t]]) => (
                <button
                  key={key}
                  aria-pressed={v.palette === key}
                  onClick={() =>
                    change({ palette: key as Look["palette"], accent: "" })
                  }
                >
                  <i style={{ background: bg, color: a }}>
                    <b style={{ background: t }} />
                    {v.palette === key && <Check size={15} />}
                  </i>
                  {title}
                </button>
              ))}
            </div>
            <h3>Accent color</h3>
            <div className="tone">
              {["", "#bea2ff", "#96cef9", "#78d8b2", "#ffa2a7", "#eabb7b"].map(
                (c) => (
                  <button
                    aria-label={c || "Default accent"}
                    key={c}
                    aria-pressed={v.accent === c}
                    style={{ background: c || palettes[v.palette][2] }}
                    onClick={() => change({ accent: c })}
                  >
                    {!c && <RotateCcw color="#242038" size={12} />}
                  </button>
                ),
              )}
              <label className="custom-color" title="Custom color">
                <input
                  type="color"
                  aria-label="Custom accent color"
                  value={v.accent || palettes[v.palette][2]}
                  onChange={(e) => change({ accent: e.target.value })}
                />
              </label>
            </div>
            {pick("heading", "Heading font", Object.keys(fonts))}
            <div className="split">
              {range("size", "Text size", 90, 125)}
              {range("corners", "Card corners", 0, 30, " px")}
            </div>
            <div className="split">
              {range("contrast", "Contrast", 80, 120, "%")}
              {pick("surface", "Panel finish", ["Glass", "Solid", "Minimal"])}
            </div>
            {toggle("motion", "Motion effects")}
          </>
        ) : panel === "Cover" ? (
          <>
            <label>
              Dashboard title
              <input
                maxLength={40}
                value={v.title}
                onChange={(e) => change({ title: e.target.value })}
              />
            </label>
            <label>
              Subtitle
              <input
                maxLength={110}
                value={v.subtitle}
                onChange={(e) => change({ subtitle: e.target.value })}
              />
            </label>
            <div className="cover-choices">
              {Object.entries({
                ...covers,
                None: "",
                ...(v.photo
                  ? {
                      Personal: v.photo.startsWith("blob:")
                        ? v.photo
                        : photo(v.photo),
                    }
                  : {}),
              }).map(([name, url]) => (
                <button
                  key={name}
                  aria-pressed={v.cover === name}
                  style={
                    url
                      ? {
                          backgroundImage:
                            "linear-gradient(transparent,#05040bdb),url(" +
                            url +
                            ")",
                        }
                      : {}
                  }
                  onClick={() => change({ cover: name })}
                >
                  {name}
                </button>
              ))}
            </div>
            {guest ? (
              <small>Sign in to upload your own cover.</small>
            ) : (
              <div className="row-actions">
                <label className="action file-label">
                  <Upload size={16} />
                  Upload cover
                  <input
                    hidden
                    type="file"
                    aria-label="Upload cover"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => choose(e.target.files?.[0])}
                  />
                </label>
                {v.photo && (
                  <button
                    className="action"
                    onClick={() => change({ photo: "", cover: "Void" })}
                  >
                    <X size={16} />
                    Remove
                  </button>
                )}
              </div>
            )}
            <div className="split">
              {range("intensity", "Brightness", 10, 100)}
              {range("focus", "Position", 0, 100)}
            </div>
            {toggle("stars", "Starry background")}
          </>
        ) : panel === "Layout" ? (
          <>
            {pick("landing", "Open Chronos on", pages)}
            <div className="split">
              {pick("layout", "Default view", ["Grid", "List"])}
              {pick("sort", "Default order", [
                "Newest",
                "Oldest",
                "Event date",
                "A–Z",
              ])}
            </div>
            <div className="split">
              {pick("density", "Spacing", ["Compact", "Relaxed", "Spacious"])}
              {range("columns", "Desktop columns", 2, 4, "")}
            </div>
            {toggle("quote", "Daily motivation on dashboard")}
            {toggle("preview", "Show text previews")}
            {toggle("collapsed", "Compact sidebar")}
            {toggle("tools", "Show Explore links")}
          </>
        ) : (
          <>
            <h3>Customize each tab</h3>
            <p className="custom-help">
              Give every space its own rhythm, color, and focus. These choices
              apply only to the selected tab.
            </p>
            <div className="tab-choices" role="list" aria-label="Choose a tab">
              {pages.map((page) => (
                <button
                  key={page}
                  aria-pressed={tab === page}
                  onClick={() => selectTab(page)}
                >
                  {page}
                </button>
              ))}
            </div>
            <label>
              Tab title
              <input
                maxLength={40}
                value={tabValue().title}
                onChange={(e) => tabChange({ title: e.target.value })}
              />
            </label>
            <label>
              Tab description
              <input
                maxLength={110}
                value={tabValue().subtitle}
                placeholder="Optional description"
                onChange={(e) => tabChange({ subtitle: e.target.value })}
              />
            </label>
            <h3>Tab accent</h3>
            <div className="tone">
              {["", "#bea2ff", "#96cef9", "#78d8b2", "#ffa2a7", "#eabb7b"].map(
                (c) => (
                  <button
                    aria-label={c || "Tab default accent"}
                    key={c}
                    aria-pressed={tabValue().accent === c}
                    style={{ background: c || palettes[v.palette][2] }}
                    onClick={() => tabChange({ accent: c })}
                  >
                    {!c && <RotateCcw color="#242038" size={12} />}
                  </button>
                ),
              )}
              <label className="custom-color" title="Custom tab color">
                <input
                  type="color"
                  aria-label="Custom tab accent color"
                  value={tabValue().accent || palettes[v.palette][2]}
                  onChange={(e) => tabChange({ accent: e.target.value })}
                />
              </label>
            </div>
            <div className="split">
              {tabPick("layout", "Tab layout", ["Grid", "List", "Focus"])}
              {tabPick("density", "Tab spacing", [
                "Compact",
                "Relaxed",
                "Spacious",
              ])}
            </div>
            {tabRange("columns", "Tab columns", 1, 4)}
            {tabToggle("showMedia", "Show images and media")}
            {tabToggle("showMeta", "Show dates and metadata")}
          </>
        )}
        {error && (
          <p role="alert" className="notice">
            {error}
          </p>
        )}
        {guest && (
          <small>
            Preview for this visit.{" "}
            <button className="low" onClick={join}>
              Sign in to sync your choices.
            </button>
          </small>
        )}
        <div className="row-actions">
          <button
            className="low"
            disabled={busy}
            onClick={() => change({ ...defaultLook, photo: v.photo })}
          >
            <RotateCcw size={15} /> Reset
          </button>
          <button className="action fill" disabled={busy} onClick={save}>
            {busy ? "Saving…" : guest ? "Apply preview" : "Save changes"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
