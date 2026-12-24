import React from "react";
import AgentAccessGuide from "@/components/agent-access/AgentAccessGuide";
import AgentConnectionSetup from "@/components/agent-access/AgentConnectionSetup";
import LocalPersonalConnectionSetup from "@/components/agent-access/LocalPersonalConnectionSetup";
import ConnectionHealthPanel from "@/components/agent-access/ConnectionHealthPanel";
import { SetupContractInbox } from "@/components/agent-access/SetupContractInbox";
import { MINECRAFT_COMPANION_SETUP_REQUEST } from "@shared/helix-agent-setup-procedure";
import { readCachedAccountProfileIdentity } from "@/lib/workstation/accountCapabilityPolicy";
import { requestWorkstationGuidance } from "@/lib/workstation/workstationGuidance";

export default function AgentAccessPanel() {
  const [companionMessage, setCompanionMessage] = React.useState("");
  async function startCompanionSetup() {
    const profile = readCachedAccountProfileIdentity().profileId;
    if (!profile) {
      requestWorkstationGuidance({
        kind: "user_attention", panelId: "account-session", targetId: "account-session-sign-in",
        label: "Sign in, then return to Minecraft Companion setup.",
      });
      return;
    }
    try {
      await navigator.clipboard.writeText(MINECRAFT_COMPANION_SETUP_REQUEST);
      setCompanionMessage("Setup request copied. Paste it into the CasimirBot-connected chat you want to use.");
    } catch {
      setCompanionMessage("Clipboard unavailable. Ask your CasimirBot-connected chat to set up Minecraft Companion.");
    }
  }
  return (
    <div className="min-h-full bg-[radial-gradient(circle_at_top,_rgba(8,145,178,0.12),_transparent_36%),#020617]">
      <div className="px-4 pt-4">
        {typeof window !== "undefined" && window.casimirDesktop?.openAuth0ProfileSignIn && <div className="mb-4">
          <button data-helix-control-id="workstation.panel.agent-access.agent-access-panel.start-companion-setup" data-helix-interaction-kind="human_only" data-helix-authority-state="blocked_pending_contract" type="button" className="rounded border border-cyan-300/40 px-3 py-2 text-sm font-medium text-cyan-100"
            onClick={() => void startCompanionSetup()}>Set up Minecraft Companion</button>
          {companionMessage && <p role="status" className="mt-2 text-xs text-slate-300">{companionMessage}</p>}
        </div>}
        <SetupContractInbox />
        <ConnectionHealthPanel />
        <LocalPersonalConnectionSetup />
        <AgentConnectionSetup />
      </div>
      <details className="mx-4 my-4 rounded-xl border border-white/10 bg-slate-950/70">
        <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-slate-200">Advanced manual setup</summary>
        <AgentAccessGuide compact />
      </details>
    </div>
  );
}
