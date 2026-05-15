"use client";

// Landing page — light mode, public
// Dark class is on <html> by default; this page overrides it to light.
import { useEffect } from "react";
import Link from "next/link";
import { useTheme } from "@/lib/theme";

const SAMPLE_DIAGNOSIS = {
  category: "State/Timing Issue",
  badge: "state",
  consoleError: "TypeError: Cannot read properties of undefined (reading 'map')",
  expected: "My list of posts renders on the page",
  actual: "Blank screen, no error shown to user",
  whereTo:
    "Check where posts is initialized. It's undefined when the component first renders — your fetch hasn't resolved yet.",
  suggestedQuestion:
    "My posts array is undefined on first render. The fetch is async. How do I add a loading state so the .map() only runs after data exists?",
};

function CategoryBadge({ type, label }: { type: string; label: string }) {
  const colors: Record<string, string> = {
    state: "bg-accent/10 text-accent border border-accent/20",
    network: "bg-blue-500/10 text-blue-400 border border-blue-500/20",
    auth: "bg-warning/10 text-warning border border-warning/20",
    server: "bg-critical/10 text-critical border border-critical/20",
    silent: "bg-text-secondary-dark/10 text-text-secondary-dark border border-text-secondary-dark/20",
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-mono font-medium ${colors[type] ?? colors.silent}`}
    >
      {label}
    </span>
  );
}

export default function LandingPage() {
  const { theme, toggle } = useTheme();

  // Landing page is always light — remove dark class regardless of stored pref.
  // On unmount, restore the user's actual preference (ThemeProvider will re-apply it).
  useEffect(() => {
    document.documentElement.classList.remove("dark");
    return () => {
      const stored = localStorage.getItem("rootit-theme");
      document.documentElement.classList.toggle("dark", stored !== "light");
    };
  }, []);

  return (
    <div className="min-h-screen bg-bg-light text-text-primary-light">
      {/* Nav */}
      <nav className="border-b border-border-light px-6 py-4 flex items-center justify-between max-w-5xl mx-auto">
        <div className="flex items-center gap-2">
          {/* Logo mark — gradient allowed here */}
          <span className="w-6 h-6 rounded gradient-accent inline-block" />
          <span className="font-semibold text-text-primary-light">RootIt</span>
        </div>
        <div className="flex items-center gap-4">
          <Link
            href="/login"
            className="text-sm text-text-secondary-light hover:text-text-primary-light transition-colors"
          >
            Log in
          </Link>
          <Link
            href="/signup"
            className="text-sm bg-accent text-white px-4 py-1.5 rounded font-medium hover:bg-accent/90 transition-colors"
          >
            Sign up
          </Link>
          {/* Theme toggle — shown on landing so returning users can switch */}
          <button
            onClick={toggle}
            title={theme === "light" ? "Switch to dark mode" : "Switch to light mode"}
            className="text-text-secondary-light hover:text-text-primary-light transition-colors p-1 rounded"
            aria-label="Toggle theme"
          >
            {theme === "light" ? (
              // Moon — click to go dark
              <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M13.5 10A6 6 0 016 2.5a6 6 0 100 11 6 6 0 007.5-3.5z" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            ) : (
              // Sun — click to go light
              <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
                <circle cx="8" cy="8" r="3" />
                <path d="M8 1v1.5M8 13.5V15M1 8h1.5M13.5 8H15M3.05 3.05l1.06 1.06M11.89 11.89l1.06 1.06M3.05 12.95l1.06-1.06M11.89 4.11l1.06-1.06" strokeLinecap="round" />
              </svg>
            )}
          </button>
        </div>
      </nav>

      {/* Hero */}
      <section className="max-w-3xl mx-auto px-6 pt-24 pb-20 text-center">
        <h1 className="text-5xl font-bold tracking-tight text-text-primary-light leading-tight mb-5">
          Stop asking AI the
          <br />
          same question twice.
        </h1>
        <p className="text-lg text-text-secondary-light max-w-xl mx-auto mb-10">
          RootIt diagnoses what's actually broken before you open ChatGPT.
          You get a precise question — not a debugging session.
        </p>
        <div className="flex items-center justify-center gap-4">
          {/* Update this href to the Chrome Web Store URL once published */}
          <a
            href="#install"
            className="gradient-accent text-white px-6 py-3 rounded font-medium hover:opacity-90 transition-opacity"
          >
            Add to Chrome
          </a>
          <a
            href="#how"
            className="border border-border-light text-text-primary-light px-6 py-3 rounded font-medium hover:bg-border-light transition-colors"
          >
            See how it works
          </a>
        </div>
      </section>

      {/* Problem → Diagnosis → Question cards */}
      <section id="how" className="max-w-5xl mx-auto px-6 pb-20">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              step: "01",
              title: "You're stuck in a loop",
              body: "You paste vague context into AI. It gives generic advice. You try it. Still broken. You paste more context. Repeat.",
            },
            {
              step: "02",
              title: "RootIt reads what actually happened",
              body: "Console errors, network requests, what you expected, what broke. It runs a rule engine against known patterns — no AI guessing.",
            },
            {
              step: "03",
              title: "You get a precise question",
              body: "Copy one sentence into your AI agent. It has the context. You get a real answer. Loop broken.",
            },
          ].map((card) => (
            <div
              key={card.step}
              className="border border-border-light rounded p-6 bg-white"
            >
              <div className="text-xs font-mono text-text-secondary-light mb-3">
                {card.step}
              </div>
              <h3 className="font-semibold text-text-primary-light mb-2">
                {card.title}
              </h3>
              <p className="text-sm text-text-secondary-light leading-relaxed">
                {card.body}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Sample diagnosis card */}
      <section className="max-w-2xl mx-auto px-6 pb-24">
        <p className="text-xs font-mono text-text-secondary-light mb-4 text-center">
          SAMPLE OUTPUT
        </p>
        <div className="border border-border-light rounded overflow-hidden bg-white">
          {/* Card header */}
          <div className="border-b border-border-light px-5 py-4 flex items-center justify-between">
            <CategoryBadge type={SAMPLE_DIAGNOSIS.badge} label={SAMPLE_DIAGNOSIS.category} />
            <span className="text-xs font-mono text-text-secondary-light">2 min ago</span>
          </div>

          {/* Console error */}
          <div className="px-5 pt-4">
            <p className="text-xs text-text-secondary-light mb-1">Captured error</p>
            <div className="bg-critical/5 border border-critical/15 rounded px-3 py-2">
              <code className="text-xs font-mono text-critical">
                {SAMPLE_DIAGNOSIS.consoleError}
              </code>
            </div>
          </div>

          {/* Where to look */}
          <div className="px-5 pt-4">
            <p className="text-xs text-text-secondary-light mb-1">Where to look</p>
            <p className="text-sm text-text-primary-light">{SAMPLE_DIAGNOSIS.whereTo}</p>
          </div>

          {/* Copy box */}
          <div className="px-5 pt-4 pb-5">
            <p className="text-xs text-text-secondary-light mb-1">Paste this into your AI</p>
            <div className="bg-bg-light border border-border-light rounded px-3 py-3 flex items-start gap-3">
              <code className="text-xs font-mono text-text-primary-light flex-1 leading-relaxed">
                {SAMPLE_DIAGNOSIS.suggestedQuestion}
              </code>
              <button className="text-xs text-accent font-medium shrink-0 hover:text-accent/80 transition-colors">
                Copy
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Install section */}
      <section id="install" className="max-w-2xl mx-auto px-6 pb-24">
        <p className="text-xs font-mono text-text-secondary-light mb-4 text-center">
          INSTALL
        </p>
        <div className="border border-border-light rounded p-6 bg-white space-y-5">
          <p className="text-sm text-text-secondary-light">
            RootIt is not yet listed on the Chrome Web Store. You can install it
            directly from source in under two minutes:
          </p>
          <ol className="space-y-3">
            {[
              <>
                Clone the repo:{" "}
                <code className="font-mono text-xs bg-bg-light border border-border-light rounded px-1.5 py-0.5">
                  git clone https://github.com/h-aya1/RootIt.git
                </code>
              </>,
              <>Open Chrome and go to <code className="font-mono text-xs bg-bg-light border border-border-light rounded px-1.5 py-0.5">chrome://extensions</code></>,
              <>Toggle <strong>Developer mode</strong> on (top-right switch)</>,
              <>Click <strong>Load unpacked</strong> and select the <code className="font-mono text-xs bg-bg-light border border-border-light rounded px-1.5 py-0.5">/extension</code> folder</>,
              <>Pin RootIt from the extensions toolbar and open it on any page</>,
            ].map((step, i) => (
              <li key={i} className="flex items-start gap-3 text-sm text-text-primary-light">
                <span className="font-mono text-xs text-text-secondary-light mt-0.5 w-4 shrink-0">
                  {i + 1}.
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
          <a
            href="https://github.com/h-aya1/RootIt"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 text-sm text-accent font-medium hover:text-accent/80 transition-colors"
          >
            View on GitHub →
          </a>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border-light py-8 text-center">
        <a
          href="https://github.com/h-aya1/RootIt"
          className="text-sm text-text-secondary-light hover:text-text-primary-light transition-colors font-mono"
          target="_blank"
          rel="noopener noreferrer"
        >
          GitHub
        </a>
      </footer>
    </div>
  );
}
