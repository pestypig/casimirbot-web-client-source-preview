import * as React from "react";

import { railSections } from "@shared/rail-sections";

export function ConformityLaunchRailPanel() {
  return (
    <div className="relative h-full overflow-hidden bg-slate-950 text-slate-100">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(56,189,248,0.18),_rgba(15,23,42,0.05)_45%,_rgba(2,6,23,0.9)_100%)]" />
      <div className="relative z-10 flex h-full flex-col">
        <header className="border-b border-white/10 px-6 py-5">
          <p className="text-xs font-mono uppercase tracking-[0.45em] text-cyan-300/70">{railSections.topic}</p>
          <h1 className="mt-2 text-3xl font-serif">{railSections.title}</h1>
          <p className="mt-2 max-w-3xl text-sm text-slate-300">{railSections.intro}</p>
        </header>
        <main className="flex-1 overflow-auto px-6 py-5">
          <div className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
            <section className="space-y-5">
              <div className="rounded-xl border border-white/10 bg-slate-950/60 p-5 shadow-[0_0_40px_rgba(15,23,42,0.45)]">
                <p className="text-xs font-mono uppercase tracking-[0.3em] text-slate-400">{railSections.thesis}</p>
                <p className="mt-3 text-base leading-relaxed text-slate-100">{railSections.expansion}</p>
                <p className="mt-3 text-base leading-relaxed text-slate-100">{railSections.leadership}</p>
                <p className="mt-3 text-base leading-relaxed text-slate-100">{railSections.invention}</p>
              </div>

              <div className="rounded-xl border border-white/10 bg-slate-950/60 p-5">
                <p className="text-xs font-mono uppercase tracking-[0.3em] text-slate-400">{railSections.decision}</p>
                <ol className="mt-3 space-y-2 text-sm text-slate-200">
                  <li>{railSections.rail}</li>
                  <li>{railSections.habit}</li>
                  <li>{railSections.frontier}</li>
                  <li>{railSections.alignment}</li>
                  <li>{railSections.patience}</li>
                </ol>
              </div>

              <div className="rounded-xl border border-white/10 bg-slate-950/60 p-5">
                <p className="text-xs font-mono uppercase tracking-[0.3em] text-slate-400">{railSections.signals}</p>
                <div className="mt-3 space-y-2 text-sm text-slate-200">
                  <p>{railSections.integrity}</p>
                  <p>{railSections.drift}</p>
                  <p>{railSections.pull}</p>
                  <p>{railSections.wellbeing}</p>
                </div>
              </div>
            </section>

            <aside className="space-y-5">
              <div className="rounded-xl border border-cyan-400/20 bg-cyan-500/10 p-5">
                <p className="text-xs font-mono uppercase tracking-[0.3em] text-cyan-200">{railSections.map}</p>
                <p className="mt-3 text-sm text-slate-100">{railSections.regions}</p>
              </div>

              <div className="rounded-xl border border-white/10 bg-slate-950/60 p-5">
                <p className="text-xs font-mono uppercase tracking-[0.3em] text-slate-400">{railSections.connections}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {railSections.links.map((item) => (
                    <span
                      key={item}
                      className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-slate-200"
                    >
                      {item}
                    </span>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-slate-950/60 p-5">
                <p className="text-xs font-mono uppercase tracking-[0.3em] text-slate-400">{railSections.artifact}</p>
                <p className="mt-3 text-sm text-slate-200">{railSections.brief}</p>
              </div>
            </aside>
          </div>
        </main>
      </div>
    </div>
  );
}

export default ConformityLaunchRailPanel;
