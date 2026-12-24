import { PanelDirectoryRows } from "../workstation/PanelReadout";
import { directoryEntries } from "@shared/panel-directory";
import { panelRegistry } from "@/lib/desktop/panelRegistry";
import { HELIX_PANELS } from "@/pages/helix-core.panels";

const helixPanelIds = new Set(HELIX_PANELS.map((panel) => panel.id));

export default function EndpointsPanel() {
  // Use the same declared entries as MCP, retaining local-only and feature-gated rows.
  const readRows=(rows:typeof HELIX_PANELS | typeof panelRegistry)=>rows.map(panel=>directoryEntries(panel.id)[0] ?? panel);
  const helixEndpoints = Array.from(
    new Set(HELIX_PANELS.flatMap((panel) => panel.endpoints ?? []))
  ).sort();
  const nonHelixPanels = panelRegistry.filter((panel) => !helixPanelIds.has(panel.id));

  return (
    <div className="w-full h-full overflow-auto p-5 space-y-6 bg-slate-950/40 text-slate-100">
      <section>
        <h2 className="font-semibold mb-2 text-cyan-300 tracking-wide uppercase text-xs">
          Helix Core Panels
        </h2>
        <PanelDirectoryRows rows={readRows(HELIX_PANELS)} />
      </section>

      {nonHelixPanels.length > 0 && (
        <section>
          <h2 className="font-semibold mb-2 text-cyan-300 tracking-wide uppercase text-xs">
            Desktop Shell Panels
          </h2>
          <PanelDirectoryRows rows={readRows(nonHelixPanels)} />
        </section>
      )}

      <section>
        <h2 className="font-semibold mb-2 text-cyan-300 tracking-wide uppercase text-xs">
          Helix API Endpoints
        </h2>
        <ul className="text-sm list-disc pl-5 space-y-1 marker:text-cyan-500">
          {helixEndpoints.map((endpoint) => (
            <li key={endpoint} className="text-slate-400 text-xs">
              {endpoint}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
