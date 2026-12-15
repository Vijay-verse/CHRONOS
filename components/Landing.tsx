"use client";
import { useState } from "react";
import {
  Menu,
  Orbit,
  LockKeyhole,
  Sparkles,
  Mouse,
  ChevronDown,
} from "lucide-react";
import { Brand } from "./Brand";
import { Glyph } from "./Icons";
import type { Domain } from "@/lib/model";
const tour: { name: Domain; verb: string; desc: string }[] = [
  {
    name: "Atlas",
    verb: "What you know",
    desc: "Collect the books, questions, and concepts that shape your thinking. Revisit ideas and follow the connections between them.",
  },
  {
    name: "Archive",
    verb: "What you remember",
    desc: "Preserve the people, places, and experiences you want to return to, with your own account of what they meant.",
  },
  {
    name: "Compass",
    verb: "Where you are going",
    desc: "Bring your commitments, projects, and ambitions into one view. Connect each next step to the reason it matters.",
  },
  {
    name: "Mirror",
    verb: "How you see yourself",
    desc: "Give your inner life a private place to unfold. Return to a reflection and see how your perspective has changed.",
  },
  {
    name: "Horizon",
    verb: "What could come next",
    desc: "Explore possible futures, compare their trade-offs, and choose a first step you can revisit.",
  },
];
export default function Landing({
  enter,
  demo,
  privacy,
}: {
  enter: (mode: "login" | "signup") => void;
  demo: (m?: Domain) => void;
  privacy: () => void;
}) {
  const [sel, setSel] = useState(0),
    [menu, setMenu] = useState(false);
  const t = tour[sel];
  return (
    <div className="landing">
      <header className="landing-nav">
        <a href="#top" aria-label="Chronos home">
          <Brand />
        </a>
        <nav className={menu ? "open" : ""}>
          <a href="#system" onClick={() => setMenu(false)}>
            The system
          </a>
          <button
            onClick={() => {
              setMenu(false);
              demo();
            }}
          >
            Explore demo
          </button>
          <button
            onClick={() => {
              setMenu(false);
              privacy();
            }}
          >
            Privacy
          </button>
        </nav>
        <div className="nav-end">
          <button className="signin" onClick={() => enter("login")}>
            Sign in
          </button>
          <button className="nav-create" onClick={() => enter("signup")}>
            Create account
          </button>
          <button
            className="mobile-menu icon"
            aria-label="Toggle navigation"
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
          >
            <Menu size={20} />
          </button>
        </div>
      </header>
      <main id="top">
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero-art" aria-hidden="true">
            <div className="moon-photo" />
            <svg
              className="orbits"
              viewBox="0 0 820 620"
              preserveAspectRatio="xMidYMid meet"
            >
              <g fill="none" stroke="currentColor">
                <ellipse
                  cx="440"
                  cy="312"
                  rx="310"
                  ry="125"
                  transform="rotate(-29 440 312)"
                  opacity=".6"
                />
                <ellipse
                  cx="440"
                  cy="312"
                  rx="272"
                  ry="219"
                  transform="rotate(-29 440 312)"
                  strokeDasharray="2 7"
                  opacity=".36"
                />
                <ellipse
                  cx="440"
                  cy="312"
                  rx="344"
                  ry="172"
                  transform="rotate(-29 440 312)"
                  opacity=".23"
                />
                <path d="m187 445-35 23h-52m507-324 32-25h47" opacity=".7" />
              </g>
              <g fill="#ead4a4">
                <circle cx="187" cy="445" r="3" />
                <circle cx="659" cy="144" r="3" />
              </g>
              <g
                fill="currentColor"
                fontFamily="monospace"
                fontSize="9"
                letterSpacing="2"
              >
                <text x="101" y="487">
                  PERIAPSIS
                </text>
                <text x="689" y="122">
                  ORBIT
                </text>
              </g>
            </svg>
          </div>
          <div className="hero-text">
            <div className="eyebrow gold">
              <i /> PERSONAL LIFE OPERATING SYSTEM
            </div>
            <h1 id="hero-title">
              The Universe
              <br />
              <em>of You.</em>
            </h1>
            <p>
              Everything you were. Everything you are.
              <br />
              Everything you could become.
            </p>
            <div className="hero-ctas">
              <button className="gold-button" onClick={() => enter("signup")}>
                <Sparkles size={17} /> Enter your universe
              </button>
              <button className="ghost-button" onClick={() => demo()}>
                <Orbit size={17} /> Explore demo
              </button>
            </div>
          </div>
          <a className="hero-foot" href="#system">
            <Mouse size={14} /> SCROLL TO EXPLORE <ChevronDown size={12} />
          </a>
          <div className="hero-caption" aria-hidden="true">
            <span /> LUNAR STUDY <b> / </b> SELENE
          </div>
        </section>
        <section className="system-section" id="system">
          <div className="system-intro">
            <div className="eyebrow gold">
              <i /> THE SYSTEM
            </div>
            <h2>
              A connected <em>universe.</em>
            </h2>
            <p>
              Different dimensions of your life, held together by the
              connections you make.
            </p>
          </div>
          <div className="tour-panel">
            <div
              className="tour-tabs"
              role="tablist"
              aria-label="Explore modules"
            >
              {tour.map((x, i) => (
                <button
                  key={x.name}
                  role="tab"
                  aria-selected={sel === i}
                  onClick={() => setSel(i)}
                >
                  <Glyph name={x.name} size={18} />
                  {x.name}
                </button>
              ))}
            </div>
            <div className="tour-detail" role="tabpanel">
              <div className="tour-symbol">
                <Glyph name={t.name} size={36} />
              </div>
              <div>
                <h3>{t.verb}</h3>
                <p>{t.desc}</p>
                <button className="text-btn" onClick={() => demo(t.name)}>
                  Explore {t.name} in the demo
                </button>
              </div>
            </div>
          </div>
        </section>
        <section className="privacy-strip">
          <LockKeyhole size={24} />
          <div>
            <h3>A private space, by design.</h3>
            <p>
              You choose what to capture, what to connect, and what Oracle can
              read.
            </p>
          </div>
          <button className="ghost-button" onClick={privacy}>
            Privacy details
          </button>
        </section>
      </main>
      <footer className="public-foot">
        <Brand />
        <span>Your existence, understood.</span>
        <a href="#top">Back to top</a>
      </footer>
    </div>
  );
}
