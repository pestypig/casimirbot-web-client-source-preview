import { ArrowRight, Bot, Download, Layers3, ShieldCheck } from "lucide-react";
import { CodexFloatWalkthrough, MarketWorkflowGallery } from "./market-workflow-gallery";

const primaryLink =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-cyan-300 px-6 py-3 text-sm font-semibold text-slate-950 transition hover:bg-cyan-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200 focus-visible:ring-offset-4 focus-visible:ring-offset-slate-950";
const secondaryLink =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-white/25 bg-white/[0.055] px-6 py-3 text-sm font-semibold text-white transition hover:border-cyan-200/70 hover:bg-white/[0.09] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200 focus-visible:ring-offset-4 focus-visible:ring-offset-slate-950";

const capabilities = [
  { icon: Layers3, label: "Browse public context", status: "No account needed", description: "Read the research brief and badge catalog yourself, or share a link with an AI host that can open web pages." },
  { icon: Bot, label: "Connect public context tools", status: "Read-only MCP", description: "A compatible AI host can separately configure public research tools. They do not reach your account or programs." },
  { icon: ShieldCheck, label: "Choose account and tool access", status: "Authorization required", description: "Authorize each connection and operation. Reading state, proposing a step, and executing it have separate checks." },
] as const;

export default function MarketLandingPage() {
  return (
    <main className="relative min-h-screen overflow-hidden bg-[#050b18] text-slate-100">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_52%_20%,rgba(34,211,238,0.17),transparent_35%),radial-gradient(circle_at_85%_65%,rgba(99,102,241,0.13),transparent_38%)]" />
      <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-40 h-[31rem] w-[31rem] -translate-x-1/2 rounded-full border border-cyan-300/10 shadow-[0_0_100px_30px_rgba(34,211,238,0.05)]" />
      <div className="relative mx-auto w-full max-w-7xl px-5 sm:px-8">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 py-3 sm:gap-4 sm:py-5">
          <a href="/" className="inline-flex items-center gap-3 text-base font-semibold tracking-tight text-white" aria-label="CasimirBot home">
            <img src="/icons/helix-arrow.svg" alt="" className="h-9 w-9" />
            CasimirBot
          </a>
          <nav className="flex items-center gap-4 text-sm text-slate-300" aria-label="Main navigation">
            <a href="#app-in-action" className="hidden transition hover:text-white sm:inline">One task</a>
            <a href="/getting-started" className="hidden transition hover:text-white sm:inline">Get started</a>
            <a href="/llms.txt" className="hidden transition hover:text-white xl:inline">Public AI context</a>
            <a href="/context/badges" className="hidden transition hover:text-white xl:inline">Badge catalog</a>
            <a href="/download" className="hidden transition hover:text-white xl:inline">Download</a>
            <a href="https://github.com/pestypig/casimirbot-platform-overview#open-source-and-the-private-platform-repository" className="hidden transition hover:text-white xl:inline">Open source</a>
            <a href="/discord" className="hidden transition hover:text-white xl:inline">Discord bot</a>
            <a href="/account" className="rounded-full border border-white/20 px-4 py-2 font-medium text-white transition hover:border-cyan-300/60">Account</a>
          </nav>
        </header>

        <section id="spike-demo" aria-labelledby="home-title" className="grid items-center gap-5 py-6 sm:py-10 lg:grid-cols-[2fr_3fr] lg:gap-10">
          <div>
            <h1 id="home-title" className="max-w-xl text-3xl font-semibold leading-tight tracking-tight text-white sm:text-5xl">Watch Spike move items between two Minecraft chests.</h1>
            <p className="mt-3 max-w-xl leading-7 text-slate-300">Give your AI a job and check what changed. Follow the request from Ask Codex into Minecraft, then open both chests to verify the transfer.</p>
            <a className={primaryLink + " mt-4"} href="/download"><Download aria-hidden="true" className="h-4 w-4" /> Download for Windows</a>
          </div>
          <figure className="min-w-0">
            <video controls playsInline preload="none" poster="/media/spike-chest-transfer-poster.jpg" aria-labelledby="home-title" className="aspect-video w-full rounded-xl border border-white/15 bg-black" src="/media/spike-minecraft-chest-transfer.mp4" />
            <figcaption className="mt-2 text-sm leading-6 text-slate-300">1:57 · Spike’s work plays continuously. Waits before and after the transfer are shortened. <a className="text-cyan-300 underline" href="https://youtu.be/C0kX91aOPHc">Watch on YouTube</a></figcaption>
          </figure>
        </section>

        <section aria-labelledby="spike-sort-title" className="border-t border-white/10 py-8">
          <h2 id="spike-sort-title" className="text-2xl font-semibold text-white">Ask Spike to sort a chest from Minecraft chat</h2>
          <p className="my-3 max-w-3xl leading-7 text-slate-300">“Sort mud and leave the portal chest alone.” In private Windows build R537 with its matching Minecraft mod, a subscriber signed into CasimirBot and approved that job. Spike moved 16 mud in two batches. Both source chests emptied, the destination went from 62 to 78 mud, and the portal inventory stayed intact.</p>
          <p className="max-w-3xl leading-7 text-slate-300">The two AI decisions used $0.000044 of the subscriber’s included allowance. This private test required no Codex installation, Codex account, or personal OpenAI API key.</p>
        </section>

        <CodexFloatWalkthrough />

        <section className="border-t border-white/10 py-8" aria-labelledby="membership-title">
          <h2 id="membership-title" className="text-2xl font-semibold text-white">CasimirBot Personal Membership</h2>
          <p className="my-3 max-w-3xl text-slate-300">$5 USD per month including applicable tax, with a $5 total cap and overage off. Managed text, room voice and research briefs share $1 of provider usage each paid month. Enrollment requires a U.S. billing address. Separately connected Codex uses its own billing.</p>
          <a className="text-cyan-300 underline" href="/account">Review membership in Account</a>
        </section>

        <section aria-labelledby="robot-title" className="border-t border-white/10 py-8">
          <h2 id="robot-title" className="text-2xl font-semibold text-white">From Minecraft to robots</h2>
          <p className="my-4 max-w-3xl leading-7 text-slate-300">The next job we’re working toward is clearing your base and collecting the drops. You would choose the destination chest in its proposed plan, approve the job, and open the chest to see what landed inside.</p>

          <p className="mt-3 max-w-3xl leading-7 text-slate-300">A robot’s trained controller handles skills like walking or grasping. A reasoning agent needs a layer that tells it what the robot last observed, which skills it can request, and what the operator has authorized. Developers could use Codex to write and test an adapter for each robot. The adapter would expose those observations and permitted actions to CasimirBot.</p>
          <p className="mt-3 max-w-3xl leading-7 text-slate-300">The agent could try a plan in simulation first. On hardware, it would request an approved skill, then check a fresh observation before deciding what to do next. Physical robot integration is future work.</p>
          <a className={secondaryLink + " mt-5"} href="/remote-work">Explore Remote Work Sessions <ArrowRight aria-hidden="true" className="h-4 w-4" /></a>
        </section>

        <MarketWorkflowGallery />

        <section aria-labelledby="public-context-title" className="border-t border-white/10 pb-16 pt-12 sm:pt-16">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-200">Free public context</p>
          <h2 id="public-context-title" className="mt-3 text-3xl font-semibold tracking-tight text-white">Explore public research</h2>
          <p className="mt-4 max-w-3xl text-sm leading-6 text-slate-300">Open the research yourself or give an assistant a link it can retrieve. Its host remains responsible for the answer.</p>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            <article className="rounded-3xl border border-white/10 bg-white/[0.045] p-6">
              <h3 className="text-lg font-semibold text-white">Civilization Bounds</h3>
              <p className="mt-3 text-sm leading-6 text-slate-300">Map affected people, constraints, and evidence gaps. This does not prove feasibility or consent.</p>
            </article>
            <article className="rounded-3xl border border-white/10 bg-white/[0.045] p-6">
              <h3 className="text-lg font-semibold text-white">Theory Badge Graph</h3>
              <p className="mt-3 text-sm leading-6 text-slate-300">Follow equations to sources, assumptions, and where a model stops applying.</p>
            </article>
            <article className="rounded-3xl border border-white/10 bg-white/[0.045] p-6">
              <h3 className="text-lg font-semibold text-white">Moral Graph</h3>
              <p className="mt-3 text-sm leading-6 text-slate-300">See affected beings, evidence, and value judgments without claiming a final moral status.</p>
            </article>
          </div>
          <p className="mt-6 max-w-3xl text-sm leading-6 text-slate-300">Use the lenses that fit the question, and cite independent evidence for claims about the world. <a className="text-cyan-200 underline" href="/llms.txt">Read the public brief</a>, <a className="text-cyan-200 underline" href="/context/badges">browse badges</a>, or <a className="text-cyan-200 underline" href="/agent-access">check connection guidance</a>.</p>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-400">Earlier captures: <a className="text-cyan-200 underline" href="/images/homepage-workflows/codex-research.png">read-only theory lookup in Codex</a> and an <a className="text-cyan-200 underline" href="/images/homepage-workflows/solar-report.png">October 2026 HEK report in Discord</a>.</p>
        </section>

        <section id="how-it-works" className="border-t border-white/10 pb-20 pt-12 sm:pt-16">
          <div className="mb-8 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-200">Choose your path</p>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight text-white">Choose how to connect</h2>
            </div>
            <p className="max-w-md text-sm leading-6 text-slate-400">You decide what the AI can see and which supported actions it may take. A connection does not share someone else's AI subscription.</p>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {capabilities.map(({ icon: Icon, label, status, description }) => (
              <article key={label} className="rounded-3xl border border-white/10 bg-white/[0.045] p-6 shadow-2xl shadow-black/10">
                <div className="flex items-start justify-between gap-3">
                  <span className="rounded-xl border border-cyan-300/20 bg-cyan-300/10 p-3 text-cyan-200"><Icon className="h-5 w-5" /></span>
                  <span className="rounded-full border border-white/10 px-3 py-1 text-xs text-slate-300">{status}</span>
                </div>
                <h3 className="mt-7 text-xl font-semibold text-white">{label}</h3>
                <p className="mt-3 text-sm leading-6 text-slate-300">{description}</p>
              </article>
            ))}
          </div>
          <article className="mt-4 rounded-3xl border border-cyan-300/20 bg-cyan-300/[0.06] p-6">
            <h3 className="text-xl font-semibold text-white">Codex marketplace plugin</h3>
            <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-300">
              CasimirBot Desktop ships with <strong className="text-white">CasimirBot Device Check</strong> in its local Codex marketplace. The plugin is designed to let Codex check paired connector health and readiness with read-only access. Installation requires a supported desktop build and your approval in Codex.
            </p>
          </article>
        </section>

        <section aria-labelledby="open-source-title" className="border-t border-white/10 py-10">
          <h2 id="open-source-title" className="text-2xl font-semibold text-white">Explore the source</h2>
          <p className="mt-4 max-w-3xl text-sm leading-7 text-slate-300">Browse selected public source previews, including reviewed desktop, web client, and connector components. The historical full platform repository remains private, and a preview does not prove current installed behavior.</p>
          <a href="https://github.com/pestypig/casimirbot-platform-overview#open-source-and-the-private-platform-repository" className="mt-4 inline-flex items-center gap-2 text-sm text-cyan-200 underline underline-offset-4 hover:text-white">Browse the public repositories <ArrowRight className="h-4 w-4" /></a>
          <p className="mt-4 max-w-3xl text-sm leading-6 text-slate-300">Build a connection for a program you control: <a href="/developers" className="text-cyan-200 underline underline-offset-4 hover:text-white">read the connector guide</a> for contracts and review criteria. General third-party runtime admission remains in development.</p>
        </section>

        <section className="border-t border-white/10 py-10">
          <h2 className="text-2xl font-semibold text-white">Take a closer look.</h2>
          <div className="mt-5 flex flex-wrap gap-3">
            <a className={primaryLink} href="/getting-started">Get started <ArrowRight className="h-4 w-4" /></a>
            <a className={secondaryLink} href="/download"><Download className="h-4 w-4" /> Check download availability</a>
            <a className={secondaryLink} href="/agent-access">Connection guide</a>
          </div>
          <p className="mt-4 text-sm leading-6 text-slate-400">Check the download and setup pages for release availability. Model access and provider charges remain separate.</p>
        </section>

        <footer className="flex flex-col justify-between gap-4 border-t border-white/10 py-7 text-sm text-slate-400 sm:flex-row sm:items-center">
          <span className="inline-flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-cyan-200" /> Connections and actions require their own permissions.</span>
          <div className="flex gap-5"><a href="/getting-started" className="hover:text-white">Get started</a><a href="/account" className="hover:text-white">Account</a><a href="/download" className="hover:text-white">Download status</a></div>
        </footer>
      </div>
    </main>
  );
}
