import React from "react";
import { z } from "zod";
import { companionTacticalView } from "@shared/helix-companion-tactics";
import { companionResidentChestPlanSchema, companionResidentGuardPlanSchema,
  companionResidentStorageSearchSchema } from "@shared/helix-setup-contract-intent";
import { companionResidentChestDecisionSchema, companionResidentChestProgressSchema, companionResidentResponsesRouteDecisionSchema } from
  "@shared/helix-companion-resident-chest-decision";
import type { CodexMirrorTurn } from "@shared/helix-codex-conversation-mirror";
import { CompanionResponsesRoutePostcard, CompanionTacticalPostcard, PreviewDecision } from "../workstation/window-preview/SpikeTransferEvidence";

const residentProfile = z.enum(["movement", "material_handoff", "construction", "chest_transfer", "guard"]);
const taskSchema = z.object({
  id: z.string(), objective: z.string(),
  profile: residentProfile,
  generation: z.number().int().positive(),
  revision: z.number().int().positive(),
  status: z.enum(["active", "waiting", "completed", "cancelled"]),
  clarification: z.object({ question: z.string(),
    task_revision: z.number().int().positive() }).nullable(),
}).passthrough();
const chestStepLabels = {
  approach_source: { working: "Walking to Chest A", done: "Reached Chest A" },
  withdraw: { working: "Picking up items", done: "Picked up items from Chest A" },
  approach_destination: { working: "Carrying items to Chest B", done: "Reached Chest B" },
  deposit: { working: "Depositing items", done: "Deposit confirmed" },
  detour_source: { working: "Taking a detour to Chest A", done: "Source detour cleared" },
  detour_destination: { working: "Taking a detour to Chest B", done: "Destination detour cleared" },
};

const chestEvidenceMessages: Readonly<Record<string, string>> = {
  resident_task_association_not_current: "Reconnect this exact Codex chat in Agent Access, then retry the transfer.",
  resident_task_association_review_not_current: "Open the current setup review for this Codex chat.",
  resident_actor_owner_not_safe: "The reviewed Minecraft player needs to be alive and out of Spectator mode in a loaded area.",
  resident_actor_session_facts_changed: "Spike’s actor or world changed. Recheck the selected world and companion in Agent Access.",
  resident_actor_heartbeat_stale: "Waiting for a fresh update from Spike in the reviewed Minecraft world.",
  resident_source_binding_missing: "Reconnect the reviewed Fabric source in Agent Access.",
  resident_source_binding_pending: "Waiting for Minecraft to connect the reviewed Fabric source.",
  resident_source_epoch_not_current: "Waiting for fresh data from the reviewed Fabric source.",
  companion_source_observation_stale: "Waiting for fresh data from the reviewed Fabric source.",
  resident_responses_player_release_required: "Review permission to share Minecraft player observations with Responses.",
  resident_approach_outside_review: "The requested approach is outside the approved chest plan. Review the chest approach in Agent Access.",
};

const residentSchema = z.object({
  session_id: z.string(), status: z.enum(["running", "paused", "stopped"]),
  world_id: z.string(), companion_id: z.string(),
  capabilities: z.array(z.string()), expires_at: z.string(),
  available_profiles: z.array(residentProfile).optional(),
  chest_transfer: companionResidentChestPlanSchema.optional(),
  storage_search: companionResidentStorageSearchSchema.optional(),
  storage_play: z.object({
    thread_id: z.string().uuid().optional(),
    current_request: z.object({ id: z.string().uuid(), text: z.string().min(1).max(240),
      sort_item: z.string().min(1).max(128).nullable().optional() }).optional(),
    status: z.enum(["ready", "queued", "planning", "search_ready", "sort_ready", "sort_held", "needs_input"]),
    question: z.string().max(240).optional(),
    choosing_batch: z.boolean().optional(),
    sort_batch: z.object({ item: z.string(), count: z.number().int().min(1).max(64),
      source: z.string(), destination: z.string(), pickup_verified: z.boolean() }).optional(),
    waiting_for_codex: z.boolean().optional(),
    reporting_result: z.boolean().optional(),
    moved: z.number().int().nonnegative().optional(),
    latest_chat_reply: z.string().min(1).max(240).optional(),
    latest_verified_result: z.object({ text: z.string().min(1).max(8_192), posted_to_codex: z.boolean(),
      approach_summary: z.string().max(140).optional() }).optional(),
    turns_left: z.number().int().nonnegative(),
  }).nullable().optional(),
  storage_pending_deposit: z.object({
    item: z.string(), count: z.number().int().min(1).max(64),
    source: z.string(), destination: z.string(),
  }).optional(),
  guard: companionResidentGuardPlanSchema.optional(),
  repair_stage: z.enum(["pickup", "place", "verified", "unconfirmed"]).optional(),
  chest_transfer_progress: companionResidentChestProgressSchema.optional(),
  chest_decision: companionResidentChestDecisionSchema.optional().catch(undefined),
  tactical_decision: companionTacticalView.optional().catch(undefined),
  chest_responses_route: companionResidentResponsesRouteDecisionSchema.optional(),
  guard_post_status: z.enum(["pending", "lease_active"]).optional(),
  native_defense_activity: z.enum(["defending", "returning_to_post", "guarding"]).optional(),
  reflection: z.object({
    priority: z.enum(["stop", "protect", "preserve_items", "recover", "work", "ask", "standby"]),
    reason: z.string().max(160),
    suggested_next: z.enum(["none", "wait_for_local_defense", "reconcile", "reobserve", "ask_owner", "continue"]),
    evidence: z.enum(["session_state", "native_defense", "custody_receipt", "measured_obstruction", "reviewed_request"]),
    principles: z.array(z.string()),
  }).optional(),
  chest_responses_pending: z.boolean().optional(),
  chest_transfer_result: z.object({ item: z.string(), count: z.number(),
    sourceBefore: z.number(), sourceAfter: z.number(),
    destinationBefore: z.number(), destinationAfter: z.number() }).optional(),
  hold_reason: z.string().nullable(), active_task: taskSchema.nullable(),
  native_stop_confirmed_at: z.string().datetime({ offset: true }).optional(),
  completion_available: z.boolean().optional(),
  direct_follow_available: z.boolean().optional(),
  follow_distance_blocks: z.number().finite().nonnegative().optional(),
  loop: z.object({ model_in_flight: z.boolean(),
    local_in_flight: z.boolean(), closed: z.boolean(),
    ordered_events: z.number() }).nullable(),
  progress: z.object({ program_version: z.number().int().positive().nullable(),
    steps_completed: z.number().int().nonnegative(),
    revision_required: z.boolean(),
    revision_reason: z.string().nullable() }).nullable().optional(),
  performance: z.object({ model_revision_attempts: z.number().int().nonnegative(),
    latest_model_outcome: z.string().nullable().optional(),
    model_revision_latency_ms: z.array(z.number().nullable()),
    observed_actor_motion_during_model_wait_blocks:
      z.array(z.number().nullable()) }).nullable().optional(),
}).passthrough();
type Resident = z.infer<typeof residentSchema>;

function storagePlayStatus(play: Resident["storage_play"]): string {
  if (!play) return "Waiting for Spike to connect";
  if (play.reporting_result) return "Posting the verified result to Codex";
  if (play.status === "search_ready") return "Checking storage";
  if (play.status === "sort_held") return "Sorting paused · Check Spike";
  if (play.waiting_for_codex) return "Waiting for the Codex play chat to reconnect";
  if (play.choosing_batch) return "Responses is choosing the next batch";
  if (play.status === "sort_ready") return play.moved ? `Sorting · ${play.moved} items moved` : "Sorting storage";
  if (play.status === "needs_input") return "Waiting for your answer";
  if (play.status !== "ready") return "Waiting for Codex";
  return play.turns_left > 0 ? "Ready for instructions" : "Codex turn allowance used";
}

function storagePreviewDetail(play: Resident["storage_play"]) {
  const batch = play?.sort_batch;
  if (batch) {
    const item = batch.item.replace(/^minecraft:/u, "").replaceAll("_", " ");
    const from = batch.source.replaceAll("-", " ");
    const to = batch.destination.replaceAll("-", " ");
    return batch.pickup_verified
      ? `Picked up ${batch.count} ${item} · Next deposit: ${to}`
      : `Next pickup: ${batch.count} ${item} from ${from} → ${to}`;
  }
  if (play?.status === "ready") return play.latest_chat_reply
    ? `Spike replied · ${play.latest_chat_reply}`
    : play.latest_verified_result?.text.split("\n", 1)[0];
}

function PendingStorageDeposit({ deposit }: { deposit?: Resident["storage_pending_deposit"] }) {
  if (!deposit) return null;
  const item = deposit.item.replace(/^minecraft:/u, "").replaceAll("_", " ");
  return <p className="mt-1 text-xs text-amber-200">
    Pickup verified · {deposit.count} {item} from {deposit.source.replaceAll("-", " ")}.
    {" "}Deposit to {deposit.destination.replaceAll("-", " ")} is unconfirmed.
  </p>;
}

const playChatResultPrefix = "Spike's verified Minecraft result\n\n";

function playChatLines(turn: CodexMirrorTurn) {
  if (turn.user.startsWith(playChatResultPrefix))
    return { label: "Fabric result", text: turn.user.slice(playChatResultPrefix.length), answer: null };
  let text = turn.user;
  if (text.startsWith("This is Spike's Minecraft play chat.")) {
    try {
      const request = JSON.parse(text.split("\n").at(-1) ?? "");
      text = typeof request?.ownerRequest === "string" ? request.ownerRequest : "Storage request";
    } catch { text = "Storage request"; }
  }
  let answer = turn.assistant;
  if (answer) {
    try {
      const decision = JSON.parse(answer);
      if (typeof decision?.message === "string") answer = decision.message;
      if (decision?.kind === "clarify" && typeof decision.question === "string") answer = decision.question;
      if (decision?.kind === "find" && typeof decision.item === "string") answer = `Find ${decision.item}`;
      if (decision?.kind === "sort") answer = typeof decision.item === "string"
        ? `Sort ${decision.item}` : "Sort using the reviewed chest rules";
    } catch { /* Stored Codex messages can also be plain text. */ }
  }
  return { label: "Request", text, answer };
}

function SpikePlayChat({ requestId, sessionId, preview, result, currentRequest }: {
  requestId: string; sessionId: string; preview: boolean;
  result?: NonNullable<Resident["storage_play"]>["latest_verified_result"];
  currentRequest?: NonNullable<Resident["storage_play"]>["current_request"];
}) {
  const read = window.casimirDesktop?.readCodexPlayChat;
  const [expanded, setExpanded] = React.useState(false);
  const [turns, setTurns] = React.useState<CodexMirrorTurn[]>([]);
  const [unavailable, setUnavailable] = React.useState(false);
  const currentRequestId = currentRequest?.id;
  React.useEffect(() => {
    if (currentRequestId) setExpanded(true);
  }, [currentRequestId]);
  React.useEffect(() => {
    if (!expanded || !read || currentRequestId) return;
    let closed = false;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const recent = await read!(requestId, sessionId);
        if (!closed) { setTurns(recent); setUnavailable(false); }
      } catch {
        if (!closed) { setTurns([]); setUnavailable(true); }
      } finally {
        if (!closed) timer = setTimeout(poll, 3_000);
      }
    }
    void poll();
    return () => { closed = true; clearTimeout(timer); };
  }, [expanded, read, requestId, sessionId, currentRequestId]);
  if (!read && !result && !currentRequest) return null;
  const visibleTurns = turns.slice(preview ? -1 : -3);
  const visibleResult = !currentRequest && result && (preview || !result.posted_to_codex ||
    !visibleTurns.some(turn => turn.user === playChatResultPrefix + result.text)) ? result.text : undefined;
  const sortItem = currentRequest?.sort_item?.replace(/^minecraft:/u, "").replaceAll("_", " ");
  return <div className="mt-2 min-w-0 text-xs text-slate-200">
    <button data-helix-control-id="workstation.panel.agent-access.companion-resident-control.play-chat" data-helix-interaction-kind="navigate" data-helix-authority-state="client_local" type="button" aria-expanded={expanded} className="underline" onClick={() => {
      setTurns([]); setUnavailable(false); setExpanded(!expanded);
    }}>{expanded ? "Hide Spike’s play chat" : "Show Spike’s play chat"}</button>
    {expanded ? <div aria-label="Spike’s Codex play chat" className="mt-1 space-y-1 break-words">
      {currentRequest ? <div className="rounded bg-slate-800 px-2 py-1">
        <p className="line-clamp-2" title={currentRequest.text}><b>Request</b>{" · "}{currentRequest.text}</p>
        {currentRequest.sort_item !== undefined && <p className="line-clamp-2">
          <b>Codex plan</b>{" · "}{sortItem ? `Sort ${sortItem}` : "Sort using the reviewed chest rules"}
        </p>}
      </div> : unavailable && !visibleResult ? <p role="status">Play chat history is unavailable.</p> :
        !visibleTurns.length && !visibleResult ? <p role="status">Waiting for play chat messages.</p> :
        (preview && visibleResult ? [] : visibleTurns).map(turn => {
          const { label, text, answer } = playChatLines(turn);
          return <div key={turn.id} className="rounded bg-slate-800 px-2 py-1">
            {text ? <p className={preview ? "line-clamp-2" : undefined}><b>{label}</b>{" · "}{text}</p> : null}
            {answer ? <p className={preview ? "line-clamp-2" : undefined}><b>Codex</b>{" · "}{answer}</p> : null}
          </div>;
        })}
      {visibleResult ? <div className="rounded bg-slate-800 px-2 py-1">
        <p className={preview ? "line-clamp-2" : "whitespace-pre-line"}>
          <b>Fabric result</b>{" · "}{visibleResult}
        </p>
      </div> : null}
      {!currentRequest && result?.approach_summary && <p className="text-slate-300">{result.approach_summary}</p>}
    </div> : null}
  </div>;
}

const preparationStatus = z.object({ ok:z.literal(true), companion_preparation:z.enum([
  "resident_preparation_waiting", "resident_preparation_checking", "resident_preparation_stopped",
  "resident_preparation_room_unavailable",
]) });

/** Owner-facing task controls. Stop has its own request lane and invalidates
 * late ordinary responses, so a busy model or UI request cannot hide it. */
export function CompanionResidentControl({ requestId, reviewRevision, profileRef, preview = false,
  previewDefense = false }: {
  requestId: string; reviewRevision: string; profileRef?: string; preview?: boolean; previewDefense?: boolean;
}) {
  const previewPolling = preview || previewDefense;
  const base = `/api/desktop/setup-contract/requests/${
    encodeURIComponent(requestId)}/companion/resident`;
  const [resident, setResident] = React.useState<Resident | null>(null);
  const [readUnavailable, setReadUnavailable] = React.useState(false);
  const [preparation, setPreparation] = React.useState<z.infer<typeof preparationStatus>["companion_preparation"] | null>(null);
  const [objective, setObjective] = React.useState("");
  const [profile, setProfile] = React.useState<
    "movement" | "material_handoff" | "construction">("movement");
  const [answer, setAnswer] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState<string | null>(null);
  const [targetCheck, setTargetCheck] = React.useState<{
    taskId: string; generation: number; verified: boolean;
    offset?: number; checked?: number; total?: number;
    nextOffset?: number | null;
    reason: string | null; differences?: Array<{
      x: number; y: number; z: number; expected: string;
      actual: string }> } | null>(null);
  const stopEpoch = React.useRef(0);
  const stopPending = React.useRef(false);

  const lastRead = React.useRef(0);
  const read = React.useCallback(async (signal?: AbortSignal) => {
    const version = ++lastRead.current;
    const epoch = stopEpoch.current;
    const response = await fetch(base, { credentials: "same-origin",
      cache: "no-store", headers: { Accept: "application/json" }, signal });
    const body: unknown = await response.json().catch(() => null);
    if (signal?.aborted || version !== lastRead.current ||
        epoch !== stopEpoch.current || stopPending.current) return;
    const cold = preparationStatus.safeParse(body);
    if (response.ok && cold.success) {
      setPreparation(cold.data.companion_preparation);
      setResident(null);
      setReadUnavailable(false);
      return;
    }
    setPreparation(null);
    const parsed = z.object({ ok: z.literal(true),
      companion_resident: residentSchema }).passthrough().safeParse(body);
    if (!response.ok || !parsed.success) {
      if (previewPolling && response.status !== 429 && !(response.status >= 500)) setResident(null);
      throw new Error(response.status === 404
        ? "The companion controller is not connected in this EXE."
        : "The companion status could not be read.");
    }
    setResident(parsed.data.companion_resident);
    setReadUnavailable(false);
    return parsed.data.companion_resident;
  }, [base, previewPolling]);
  React.useEffect(() => {
    const lifetime = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      const epoch = stopEpoch.current;
      try {
        await read(AbortSignal.any([lifetime.signal, AbortSignal.timeout(5_000)]));
      } catch (error) {
        if (!lifetime.signal.aborted && epoch === stopEpoch.current && !stopPending.current) {
          setReadUnavailable(true);
          if (!previewPolling) setMessage(error instanceof Error ? error.message :
            "The companion status could not be read.");
        }
      } finally {
        if (previewPolling && !lifetime.signal.aborted) timer = setTimeout(poll, 1_000);
      }
    }
    void poll();
    const interval = previewPolling ? undefined : window.setInterval(poll, 3_000);
    return () => { lifetime.abort(); clearTimeout(timer); window.clearInterval(interval); };
  }, [previewPolling, read]);

  const post = async (path: string, payload: unknown,
    operation: string, stop = false) => {
    const epoch = stop ? ++stopEpoch.current : stopEpoch.current;
    if (stop) stopPending.current = true;
    if (!stop) setBusy(true);
    try {
      const response = await fetch(`${base}${path}`, {
        method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { Accept: "application/json",
          "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body: unknown = await response.json().catch(() => null);
      const cold = preparationStatus.safeParse(body);
      if (stop && response.ok && cold.success && cold.data.companion_preparation === "resident_preparation_stopped") {
        if (epoch !== stopEpoch.current) return;
        lastRead.current++;
        setResident(null);
        setMessage(null);
        setPreparation(cold.data.companion_preparation);
        return;
      }
      const parsed = z.object({ ok: z.literal(true),
        companion_resident: residentSchema }).passthrough().safeParse(body);
      if (!response.ok || !parsed.success) {
        const failure = z.object({ error: z.string() }).safeParse(body);
        const detail = failure.success && Object.hasOwn(chestEvidenceMessages, failure.data.error)
          ? chestEvidenceMessages[failure.data.error] : undefined;
        throw new Error(detail ?? `Companion ${operation} was not confirmed.`);
      }
      if (epoch !== stopEpoch.current) return;
      lastRead.current++;
      setResident(parsed.data.companion_resident);
      setReadUnavailable(false);
      if (["task start", "cancel", "Stop"].includes(operation))
        setTargetCheck(null);
      setMessage(`Companion ${operation} confirmed.`);
      if (operation === "task start") setObjective("");
      if (operation === "answer") setAnswer("");
    } catch (error) {
      if (epoch !== stopEpoch.current) return;
      if (operation === "resume") {
        const current = await read().catch(() => null);
        if (epoch !== stopEpoch.current) return;
        if (current?.status === "running" &&
            current.session_id === resident?.session_id) {
          setMessage("Companion session is running.");
          return;
        }
      }
      setMessage(error instanceof Error ? error.message :
        `Companion ${operation} was not confirmed.`);
    } finally {
      if (stop) {
        // Reads started during Stop may contain the earlier running state.
        stopEpoch.current++;
        stopPending.current = false;
      } else setBusy(false);
    }
  };
  const task = resident?.active_task;
  const measureTargets = async (offset = 0) => {
    const measuredTask = resident?.active_task;
    if (!measuredTask || measuredTask.profile !== "construction") return;
    const epoch = stopEpoch.current;
    setBusy(true);
    try {
      const response = await fetch(`${base}/measure?offset=${offset}`, {
        method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { Accept: "application/json" },
      });
      const body: unknown = await response.json().catch(() => null);
      const parsed = z.object({ ok: z.literal(true),
        build_targets: z.object({ verified: z.boolean(),
          reason: z.string().nullable(), taskId: z.string(),
          generation: z.number().int().positive(),
          offset: z.number().int().nonnegative().optional(),
          checked: z.number().int().positive().optional(),
          total: z.number().int().positive().optional(),
          nextOffset: z.number().int().nonnegative().nullable().optional(),
          differences: z.array(z.object({ x: z.number().int(),
            y: z.number().int(), z: z.number().int(),
            expected: z.string(), actual: z.string() }))
            .max(8).optional() }) })
        .passthrough().safeParse(body);
      if (!response.ok || !parsed.success ||
          parsed.data.build_targets.taskId !== measuredTask.id ||
          parsed.data.build_targets.generation !== measuredTask.generation)
        throw new Error("The placed blocks could not be checked right now.");
      if (epoch !== stopEpoch.current || stopPending.current) return;
      setTargetCheck(parsed.data.build_targets);
      setMessage(parsed.data.build_targets.reason === "resident_build_page_checked"
        ? "This area matches fresh block measurements. Continue checking the remaining areas; this is not a completion proof."
        : parsed.data.build_targets.verified
        ? "Recorded block targets match fresh world measurements. The full structure still needs a separate completion check."
        : `Recorded block targets need attention: ${
          parsed.data.build_targets.reason ?? "measurement unavailable"}.`);
    } catch (error) {
      if (epoch === stopEpoch.current && !stopPending.current)
        setMessage(error instanceof Error ? error.message :
          "The placed blocks could not be checked right now.");
    } finally { setBusy(false); }
  };
  const prepareActor = async (install: boolean) => {
    const epoch = stopEpoch.current;
    setBusy(true);
    try {
      const response = await fetch(`${base}/${install
        ? "native/install" : "actor/prepare"}`, {
        method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { Accept: "application/json",
          "Content-Type": "application/json" },
        body: JSON.stringify({ expected_revision: reviewRevision }),
      });
      const body: unknown = await response.json().catch(() => null);
      const result = z.object({ ok: z.literal(true),
        actor_prepare: z.object({ state: z.literal(
          "local_one_use_ticket_staged") }).optional(),
        native_install: z.object({ state: z.literal(
          "local_one_use_ticket_staged") }).optional(),
      }).passthrough().safeParse(body);
      if (!response.ok || !result.success || !(install
        ? result.data.native_install : result.data.actor_prepare)) {
        const denial = z.object({ error: z.string().regex(
          /^(?:(?:resident_(?:actor|source|desktop|session|handoff|install)|room_(?:connection|owner|source))_[a-z_]+|companion_source_observation_stale|companion_resident_(?:native_unavailable|review_changed|actor_prepare_not_staged|native_install_prepare_unconfirmed|native_install_not_staged))$/u) }).safeParse(body);
        if (denial.success && denial.data.error === "room_source_hosted_preflight_unavailable")
          throw new Error("The hosted room check failed. Check the selected room and world source before retrying.");
        if (denial.success)
          throw new Error(`Companion ${install ? "connection" : "preparation"} held: ${denial.data.error}.`);
        throw new Error(install
          ? "The companion could not be connected to this session."
          : "The companion could not be prepared in this world.");
      }
      if (epoch !== stopEpoch.current || stopPending.current) return;
      setMessage(install
        ? "Companion connection staged. Wait for Minecraft to confirm it."
        : "Companion preparation staged. Wait for it to appear in Minecraft, then connect it.");
    } catch (error) {
      if (epoch !== stopEpoch.current || stopPending.current) return;
      setMessage(error instanceof Error ? error.message :
        "The companion could not be prepared.");
    } finally { setBusy(false); }
  };
  const active = resident?.status === "running";
  const stopped = resident?.status === "stopped";
  const taskStatus = stopped && (task?.status === "active" || task?.status === "waiting")
    ? "stopped" : task?.status;
  const chestPlan = resident?.chest_transfer;
  const stopButton = <button data-helix-control-id="workstation.panel.agent-access.companion-resident-control.stop-now" data-helix-interaction-kind="human_only" data-helix-authority-state="client_local" type="button" className="rounded border border-rose-300/60 px-3 py-1 text-rose-100"
        onClick={() => void post("/stop", {}, "Stop", true)}>Stop now</button>;
  const prepareButton = <button data-helix-control-id="workstation.panel.agent-access.companion-resident-control.prepare-companion-in-minecraft" data-helix-interaction-kind="human_only" data-helix-authority-state="client_local" type="button"
    disabled={busy || preparation === "resident_preparation_checking"} onClick={() => void prepareActor(false)}
    className="rounded border border-white/30 px-3 py-1 disabled:opacity-50">Prepare companion in Minecraft</button>;
  if (preparation && !readUnavailable) {
    const ended = preparation === "resident_preparation_stopped";
    return <section aria-label="Companion tasks" className="flex min-w-0 items-center gap-2 overflow-hidden text-xs">
      <div className="min-w-0 flex-1">
        <p role="status" className="line-clamp-2">{ended ? "Stopped before Spike was prepared." :
          preparation === "resident_preparation_checking" ? "Checking the room before connecting Spike…" :
          preparation === "resident_preparation_room_unavailable" ? "Check the room and world source, then retry Spike’s setup." :
          "Spike is waiting for the room check."}</p>
        {preparation === "resident_preparation_waiting" && message && <p className="line-clamp-2">{message}</p>}
      </div>
      {!ended && !previewPolling && prepareButton}
      {!ended && stopButton}
    </section>;
  }
  const runChestTransfer = active && chestPlan && !task ?
        <button data-helix-control-id="workstation.panel.agent-access.companion-resident-control.run-chest-transfer"
          data-helix-interaction-kind="human_only" data-helix-authority-state="client_local"
          type="button" disabled={busy} onClick={() => void post("/task", {
            expected_revision: reviewRevision, expected_session_id: resident.session_id, task_id: `task:${crypto.randomUUID()}`,
            objective: `Move ${chestPlan.count} ${chestPlan.item} from Chest A to Chest B`,
            profile: "chest_transfer" }, "task start")}
          className="mt-3 rounded border border-cyan-300/40 px-3 py-1 disabled:opacity-50">
          Run reviewed chest transfer</button> : null;
  const guardObjective = resident?.guard?.repair ? "Patch the gap and guard the doorway" : "Guard the doorway";
  const runGuard = active && resident.guard && (!task || (task.status === "cancelled" && !resident.guard.repair)) ?
    <button data-helix-control-id="workstation.panel.agent-access.companion-resident-control.run-guard"
      data-helix-interaction-kind="human_only" data-helix-authority-state="client_local"
      type="button" disabled={busy} onClick={() => void post("/task", {
        expected_revision: reviewRevision, expected_session_id: resident.session_id,
        task_id: `task:${crypto.randomUUID()}`, objective: guardObjective, profile: "guard",
      }, "task start")}
      className="rounded border border-cyan-300/40 px-3 py-1 disabled:opacity-50">
      {guardObjective}</button> : null;
  const inspectSpike = profileRef && active && !task && chestPlan && window.casimirDesktop?.privateSpikePlan ?
    <button data-helix-control-id="workstation.panel.agent-access.companion-resident-control.review-subscriber-plan" data-helix-interaction-kind="human_only" data-helix-authority-state="blocked_pending_contract" type="button" disabled={busy} onClick={async () => {
      const epoch = stopEpoch.current;
      setBusy(true);
      try {
        const result = await window.casimirDesktop!.privateSpikePlan!("read_latest", { inspectResidentScope: true });
        const recovered = z.object({ ok: z.literal(true), receipt: z.object({ requestId: z.string(), proposalTurn: z.string(),
          expectedResident: z.object({ profileId: z.string(), worldId: z.string(),
            ownerPlayerRef: z.string().regex(/^minecraft_world_player:[a-f0-9]{64}$/u), plan: companionResidentChestPlanSchema }) }) }).parse(result);
        const expected = recovered.receipt.expectedResident;
        const now = await read();
        const match = now?.session_id === resident?.session_id && now?.status === "running" && !now.active_task &&
          Date.parse(now.expires_at) > Date.now() && profileRef === expected.profileId && now.world_id === expected.worldId &&
          now.owner_player_ref === expected.ownerPlayerRef &&
          now.capabilities.includes("navigate") && now.capabilities.includes("chest_transfer") &&
          JSON.stringify(now.chest_transfer) === JSON.stringify(expected.plan);
        if (epoch !== stopEpoch.current || stopPending.current) return;
        if (!match || !now) {
          setMessage("This companion session does not match the subscriber’s ready-to-run Spike transfer.");
          return;
        }
        const job = recovered.receipt.requestId;
        const answer = await window.casimirDesktop!.privateSpikePlan!("read_latest", {
          recheck: job, expectedTurn: recovered.receipt.proposalTurn, approveSession: now.session_id });
        if (epoch !== stopEpoch.current || stopPending.current) return;
        const approved = z.object({ ok: z.literal(true), receipt: z.object({ requestId: z.literal(job),
          inventoriesMatch: z.literal(true), moveApproval: z.object({ sessionId: z.literal(now.session_id),
            taskId: z.literal("task:" + job) }) }) }).safeParse(answer);
        if (!approved.success) {
          const result = z.object({ code: z.string() }).safeParse(answer);
          setMessage(result.success && result.data.code === "replanning" ?
            "Spike is revising the transfer. Review the new plan when it is ready." :
            "No transfer sent. Check the latest Spike receipt before trying again.");
          return;
        }
        await post("/task", { expected_revision: reviewRevision, expected_session_id: now.session_id,
          task_id: approved.data.receipt.moveApproval.taskId, profile: "chest_transfer",
          objective: `Move ${expected.plan.count} ${expected.plan.item} from Chest A to Chest B` }, "task start");
      } catch { if (epoch === stopEpoch.current) setMessage("Could not verify the subscriber’s Spike plan against this session."); }
      finally { setBusy(false); }
    }}>Review and run Spike’s subscription job</button> : null;
  const executionControls = <>
        {resident?.status === "paused" && !resident.storage_search ? <button data-helix-control-id="workstation.panel.agent-access.companion-resident-control.resume" data-helix-interaction-kind="human_only" data-helix-authority-state="client_local" type="button"
          disabled={busy} onClick={() => void post("/resume", {}, "resume")}
          className="rounded border border-white/30 px-3 py-1 disabled:opacity-50">
          Resume</button> : null}
        {active ? <button data-helix-control-id="workstation.panel.agent-access.companion-resident-control.pause" data-helix-interaction-kind="human_only" data-helix-authority-state="client_local" type="button" disabled={busy}
          onClick={() => void post("/pause", {}, "pause")}
          className="rounded border border-white/30 px-3 py-1 disabled:opacity-50">
          Pause</button> : null}
        {(taskStatus === "active" || taskStatus === "waiting") ? <button data-helix-control-id="workstation.panel.agent-access.companion-resident-control.cancel-task" data-helix-interaction-kind="human_only" data-helix-authority-state="client_local"
          type="button" disabled={busy} onClick={() => void post("/cancel", {}, "cancel")}
          className="rounded border border-white/30 px-3 py-1 disabled:opacity-50">
          Cancel task</button> : null}
  </>;
  const storagePlay = resident?.storage_play;
  const currentRequest = preview ? storagePlay?.current_request : undefined;
  const playChat = resident && storagePlay && (storagePlay.thread_id || currentRequest) && !stopped &&
    (preview ? Date.parse(resident.expires_at) > Date.now() : !readUnavailable)
    ? <SpikePlayChat key={resident.session_id} requestId={requestId} sessionId={resident.session_id}
        preview={preview} result={storagePlay.latest_verified_result} currentRequest={currentRequest} /> : null;
  if (preview || (previewDefense && resident?.native_defense_activity === "defending")) return <PreviewResidentJob resident={resident} unavailable={readUnavailable} message={message} playChat={playChat}>
    {!readUnavailable && <>{runChestTransfer}{runGuard}{executionControls}</>}{stopButton}
  </PreviewResidentJob>;
  return <section className="mt-3 rounded border border-cyan-300/30 p-3"
    aria-label="Companion tasks">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-semibold">Companion tasks</h3>
      {stopButton}
    </div>
    <p className="mt-1 text-xs text-slate-300">
      {resident ? `${resident.status} in ${resident.world_id}; actor ${resident.companion_id}. Session ends ${
        new Date(resident.expires_at).toLocaleString()}.` :
        "Waiting for the installed companion controller."}
    </p>
    {resident ? <>
      <p className="mt-1 text-xs text-slate-300">Selected: {resident.capabilities.join(", ")}.</p>
      {resident.storage_search && !stopped ? <div className="mt-2 text-sm" role="status">
        <p>{storagePlayStatus(resident.storage_play)}</p>
        {resident.storage_play?.question ? <p>{resident.storage_play.question}</p> : null}
        <p className="mt-1 text-xs text-slate-300">Use <code>/spike find iron ingots</code> in Minecraft.</p>
        {resident.storage_search.sort ? <p className="mt-1 text-xs text-slate-300">
          Use <code>/spike sort</code> to apply the reviewed chest rules.
        </p> : null}
        {resident.storage_play ? <p className="mt-1 text-xs text-slate-300">
          {resident.storage_play.turns_left} Codex turns remaining.
        </p> : null}
        {playChat}
      </div> : null}
      {chestPlan && !resident.chest_transfer_result ? <p className="mt-1 text-sm">
        Move {chestPlan.count} {chestPlan.item} from Chest A to Chest B.
        {" "}Reviewed counts are {chestPlan.source_before} and {chestPlan.destination_before}.
      </p> : null}
      {!readUnavailable && <PendingStorageDeposit deposit={resident.storage_pending_deposit} />}
      {resident.hold_reason && (!resident.storage_search || stopped) ? <p className="mt-1 text-xs text-amber-200">
        {stopped && resident.hold_reason === "owner_stop"
          ? (resident.native_stop_confirmed_at ? "Stopped in Minecraft." : "Stopped by owner.")
          : `Waiting: ${resident.hold_reason}`}</p> : null}
      {!stopped ? <div className="mt-2 flex flex-wrap gap-2">
        {prepareButton}
        <button data-helix-control-id="workstation.panel.agent-access.companion-resident-control.connect-prepared-companion" data-helix-interaction-kind="human_only" data-helix-authority-state="client_local" type="button" disabled={busy}
          onClick={() => void prepareActor(true)}
          className="rounded border border-white/30 px-3 py-1 disabled:opacity-50">
          Connect prepared companion</button>
      </div> : null}
      {task ? <p className="mt-2 text-sm">{task.objective} · {taskStatus}
        {!stopped && resident.loop?.model_in_flight ? " · deciding" : ""}
        {!stopped && resident.loop?.local_in_flight ? " · acting" : ""}</p> :
        <p className="mt-2 text-xs text-slate-300">No active task.</p>}
      {resident.follow_distance_blocks !== undefined && active && task?.status === "active" ?
        <p className="mt-1 text-xs text-slate-300">
          Companion distance from you · about {resident.follow_distance_blocks} {
            resident.follow_distance_blocks === 1 ? "block" : "blocks"}
        </p> : null}
      {resident.chest_transfer_result ? <p className="mt-1 text-xs text-emerald-200">
        Moved {resident.chest_transfer_result.count} {resident.chest_transfer_result.item}.
        {" "}Chest A {resident.chest_transfer_result.sourceBefore} → {resident.chest_transfer_result.sourceAfter}.
        {" "}Chest B {resident.chest_transfer_result.destinationBefore} → {resident.chest_transfer_result.destinationAfter}.
      </p> : null}
      {resident.progress ? <p className="mt-1 text-xs text-slate-300">
        Program {resident.progress.program_version ?? "pending"} · {
          resident.progress.steps_completed} completed step(s)
        {!stopped && resident.progress.revision_required ? ` · revising after ${
          resident.progress.revision_reason ?? "a change"}` : ""}
      </p> : null}
      {active && task?.status === "active" &&
        resident.performance?.latest_model_outcome === "resident_responses_player_release_required" ?
        <p className="mt-1 text-xs text-amber-200">
          The companion is waiting for you to approve sharing your nearby Minecraft scene with Responses.
        </p> : null}
      {resident.performance ? <p className="mt-1 text-xs text-slate-300">
        Decisions checked: {resident.performance.model_revision_attempts}
        {resident.performance.model_revision_latency_ms.at(-1) != null ?
          ` · latest wait ${Math.round(resident.performance
            .model_revision_latency_ms.at(-1)!)} ms` : ""}
        {resident.performance.observed_actor_motion_during_model_wait_blocks
          .at(-1) != null ?
          ` · companion moved ${resident.performance
            .observed_actor_motion_during_model_wait_blocks.at(-1)} blocks during that wait`
          : ""}
      </p> : null}
      {!stopped && task?.clarification ? <div className="mt-2 space-y-2">
        <label className="block text-sm">{task.clarification.question}
          <input data-helix-control-id="workstation.panel.agent-access.companion-resident-control.input" data-helix-interaction-kind="configure" data-helix-authority-state="client_local" value={answer} onChange={event => setAnswer(event.target.value)}
            maxLength={1_024} className="mt-1 w-full rounded border border-white/20 bg-slate-950 p-2" />
        </label>
        <button data-helix-control-id="workstation.panel.agent-access.companion-resident-control.send-answer" data-helix-interaction-kind="human_only" data-helix-authority-state="client_local" type="button" disabled={busy || !active || !answer.trim()}
          onClick={() => void post("/answer", {
            expected_revision: reviewRevision, task_id: task.id,
            task_generation: task.generation,
            task_revision: task.clarification!.task_revision,
            answer: answer.trim() }, "answer")}
          className="rounded border border-cyan-300/40 px-3 py-1 disabled:opacity-50">
          Send answer</button>
      </div> : null}
      <div className="mt-3 flex flex-wrap gap-2">
        {executionControls}
        {!stopped && task?.status === "active" && task.profile === "construction" ?
          <button data-helix-control-id="workstation.panel.agent-access.companion-resident-control.check-planned-blocks" data-helix-interaction-kind="human_only" data-helix-authority-state="client_local" type="button" disabled={busy}
            onClick={() => void measureTargets(0)}
            className="rounded border border-white/30 px-3 py-1 disabled:opacity-50">
            Check planned blocks</button> : null}
        {!stopped && task?.status === "active" &&
          resident.completion_available !== false ?
          <button data-helix-control-id="workstation.panel.agent-access.companion-resident-control.void-post-complete-completion-check" data-helix-interaction-kind="human_only" data-helix-authority-state="client_local" type="button" disabled={busy}
          onClick={() => void post("/complete", {}, "completion check")}
          className="rounded border border-white/30 px-3 py-1 disabled:opacity-50">
            {task.profile === "construction" ? "Verify planned build" :
              "Verify completion"}</button> : null}
      </div>
      {targetCheck && task?.profile === "construction" &&
        targetCheck.taskId === task.id &&
        targetCheck.generation === task.generation ?
        <div className="mt-1 text-xs text-slate-300">
          <p>Placed block check: {targetCheck.verified ? "matching" :
            targetCheck.reason === "resident_build_page_checked"
              ? "this area matches" : targetCheck.reason ?? "incomplete"}.
            {targetCheck.offset !== undefined && targetCheck.checked &&
              targetCheck.total ? ` Checked ${targetCheck.offset + 1}–${
                targetCheck.offset + targetCheck.checked} of ${
                targetCheck.total} recorded blocks.` : ""}</p>
          {targetCheck.differences?.map(row => <p key={`${row.x},${row.y},${row.z}`}>
            At {row.x}, {row.y}, {row.z}: expected {row.expected},
            found {row.actual}.
          </p>)}
          {!stopped && targetCheck.nextOffset !== undefined &&
            targetCheck.nextOffset !== null ? <button data-helix-control-id="workstation.panel.agent-access.companion-resident-control.check-next-area" data-helix-interaction-kind="human_only" data-helix-authority-state="client_local" type="button"
              disabled={busy} onClick={() => void measureTargets(
                targetCheck.nextOffset!)}
              className="mt-1 rounded border border-white/30 px-3 py-1 disabled:opacity-50">
              Check next area</button> : null}
        </div> : null}
      {inspectSpike}{runChestTransfer}{runGuard}
      {active && !resident.chest_transfer && !resident.guard && (!task || ["completed", "cancelled"].includes(task.status)) ?
        <div className="mt-3 space-y-2">
          {resident.direct_follow_available ?
            <button data-helix-control-id="workstation.panel.agent-access.companion-resident-control.follow"
              data-helix-interaction-kind="human_only" data-helix-authority-state="client_local"
              type="button" disabled={busy} onClick={() => void post("/task", {
                expected_revision: reviewRevision, task_id: `task:${crypto.randomUUID()}`,
                objective: "Follow me", profile: "movement" }, "task start")}
              className="rounded border border-cyan-300/40 px-3 py-1 disabled:opacity-50">
              Follow me</button> : null}
          <label className="block text-sm">What should the companion do?
            <textarea data-helix-control-id="workstation.panel.agent-access.companion-resident-control.textarea" data-helix-interaction-kind="configure" data-helix-authority-state="client_local" value={objective} onChange={event =>
              setObjective(event.target.value)} maxLength={4_096}
              className="mt-1 w-full rounded border border-white/20 bg-slate-950 p-2" />
          </label>
          <select data-helix-control-id="workstation.panel.agent-access.companion-resident-control.select" data-helix-interaction-kind="configure" data-helix-authority-state="client_local" value={profile} onChange={event => setProfile(event.target.value as
            typeof profile)} className="rounded border border-white/20 bg-slate-950 p-2">
            {(resident.available_profiles ?? ["movement", "material_handoff",
              "construction"]).includes("movement") ?
              <option value="movement">Movement</option> : null}
            {(resident.available_profiles ?? ["movement", "material_handoff",
              "construction"]).includes("material_handoff") ?
              <option value="material_handoff">Material handoff</option> : null}
            {(resident.available_profiles ?? ["movement", "material_handoff",
              "construction"]).includes("construction") ?
              <option value="construction">Construction</option> : null}
          </select>
          <button data-helix-control-id="workstation.panel.agent-access.companion-resident-control.start-task" data-helix-interaction-kind="human_only" data-helix-authority-state="client_local" type="button" disabled={busy || !objective.trim() ||
            resident.available_profiles?.length === 0}
            onClick={() => void post("/task", { expected_revision: reviewRevision,
              task_id: `task:${crypto.randomUUID()}`,
              objective: objective.trim(), profile }, "task start")}
            className="ml-2 rounded border border-cyan-300/40 px-3 py-1 disabled:opacity-50">
            Start task</button>
        </div> : null}
    </> : null}
    {message ? <p role="status" className="mt-2 text-xs text-amber-200">{message}</p> : null}
    <p className="mt-2 text-xs text-slate-400">F10 in Minecraft is the direct local Stop.</p>
  </section>;
}

const decisionActionLabels = {
  approach_source: "Walk to Chest A", approach_destination: "Walk to Chest B",
  detour_source: "Detour to Chest A", detour_destination: "Detour to Chest B",
  withdraw: "Pick up", deposit: "Deposit", pause: "Pause", approach_guard: "Go to guard post",
};

function PreviewResidentDecision({ resident }: { resident: Resident }) {
  if (resident.status === "stopped") return null;
  const tactics = resident.tactical_decision;
  if (tactics?.decision && resident.native_defense_activity === "defending")
    return <CompanionTacticalPostcard tactics={tactics} />;
  const menu = resident.chest_decision?.selected_by === "local_rules" ? undefined : resident.chest_decision;
  const route = resident.chest_responses_route;
  if (route && (!menu || menu.routes?.length === 2 ||
      (route.expires_at_ms ?? 0) >= menu.expires_at_ms)) return <CompanionResponsesRoutePostcard route={route} />;
  if (!menu) return null;
  const selected = menu.status === "selected" && menu.selected && menu.actions.includes(menu.selected)
    ? menu.selected : null;
  const title = menu.status === "choosing" ? "Next action" :
    selected ? "Responses chose " + decisionActionLabels[selected].toLowerCase() : "No action selected";
  return <PreviewDecision key={menu.expires_at_ms} title={title} optionsLabel="Available actions"
    expiresAt={menu.expires_at_ms} selected={selected}
    options={menu.actions.map(action => ({ id: action, label: decisionActionLabels[action] }))} />;
}

/** Presents the actual reviewed task and its native effect receipts in the preview. */
function PreviewResidentJob({ resident, unavailable, message, playChat, children }: {
  resident: Resident | null;
  unavailable: boolean;
  message: string | null;
  playChat: React.ReactNode;
  children: React.ReactNode;
}) {
  const plan = resident?.chest_transfer;
  const guard = resident?.guard;
  const task = resident?.active_task;
  const result = resident?.chest_transfer_result;
  const storageDetail = unavailable || resident?.status === "stopped"
    ? undefined : storagePreviewDetail(resident?.storage_play);
  const holdReason = resident?.status === "paused" ? resident.hold_reason : null;
  const holdDetail = !unavailable && holdReason && Object.hasOwn(chestEvidenceMessages, holdReason)
    ? chestEvidenceMessages[holdReason] : undefined;
  const approachSteps = [
    resident?.chest_transfer_progress?.some(row => row.step === "detour_source") ? "detour_source" : "approach_source",
    "withdraw",
    resident?.chest_transfer_progress?.some(row => row.step === "detour_destination") ? "detour_destination" : "approach_destination",
    "deposit",
  ] as const;
  const steps = approachSteps.map(step => ({ step, state:
    resident?.chest_transfer_progress?.find(row => row.step === step)?.state ?? "pending" }));
  const next = steps.find(row => row.state === "in_progress") ??
    steps.find(row => row.state === "unconfirmed");
  const last = steps.findLast(row => row.state === "confirmed");
  const item = plan?.item.replace(/^minecraft:/u, "").replaceAll("_", " ");
  let status = "Connecting to Spike";
  if (unavailable) status = playChat ? "Reconnecting · Last confirmed play chat" : "Companion status unavailable";
  else if (resident?.status === "stopped")
    status = resident.native_stop_confirmed_at ? "Stopped in Minecraft" : "Stopped";
  else if (resident?.native_defense_activity === "defending")
    status = resident.chest_responses_pending ? "Defending while Responses is deciding" : "Defending";
  else if (resident?.storage_search) status = storagePlayStatus(resident.storage_play);
  else if (task?.status === "cancelled") status = guard ? "Guard duty cancelled" : "Transfer cancelled";
  else if (resident?.status === "paused" || task?.status === "waiting") {
    if (guard?.repair && task) {
      status = resident.repair_stage === "unconfirmed" ? "Paused · Repair needs verification" : "Repair and guard paused";
    } else {
      status = task ? (guard || result && plan?.guard_post ? "Guard duty paused" : "Transfer paused") : "Preparing Spike";
    }
  }
  else if (resident?.native_defense_activity === "returning_to_post") status = "Returning to the doorway";
  else if (resident?.native_defense_activity === "guarding") status = "Guarding the doorway";
  else if (resident?.guard_post_status === "lease_active") status = "Waiting for Minecraft to confirm guard duty";
  else if (resident?.repair_stage === "pickup") status = "Collecting one cobblestone";
  else if (resident?.repair_stage === "place") status = "Patching the gap";
  else if (resident?.repair_stage === "unconfirmed") status = "Checking the repair in Minecraft";
  else if (resident?.repair_stage === "verified") status = "Repair verified · Moving to the doorway";
  else if (resident?.guard_post_status === "pending")
    status = guard ? "Moving to guard post" : "Transfer verified · Moving to guard post";
  else if (result) status = "Verified · " + result.count + " " + item + " delivered";
  else if (next?.state === "in_progress") status = chestStepLabels[next.step].working;
  else if (next?.state === "unconfirmed") status = "Checking the last action";
  else if (resident?.chest_responses_pending) status = "Responses is choosing the next action";
  else if (last) status = chestStepLabels[last.step].done;
  else if (task) status = guard ? "Starting guard duty" : "Starting transfer";
  else if (resident) status = guard ? "Ready to guard" : "Ready for the transfer";

  return <section aria-label="Companion tasks" className="window-preview-postcard min-w-0 rounded-lg border border-cyan-900 bg-slate-900">
    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
      <div className="min-w-0">
        <h3 className="text-sm font-medium">{resident?.storage_search ? "Spike’s play session" : guard?.repair ? "Spike’s repair and guard job" : guard ? "Spike’s doorway guard" :
          plan?.guard_post ? "Spike’s transfer and guard job" : plan ? "Spike’s chest transfer" : "Spike’s companion session"}</h3>
        <p className="text-xs text-cyan-100" role="status">{status}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs">{children}</div>
    </div>
    {storageDetail && <p className="mt-1 truncate text-xs text-slate-300" title={storageDetail}>{storageDetail}</p>}
    {holdDetail && <p className="mt-1 text-xs text-amber-200">{holdDetail}</p>}
    {!unavailable && resident?.reflection && <p className="mt-1 truncate text-xs text-cyan-200"
      title={resident.reflection.reason} aria-label="Spike current priority">
      Focus · {resident.reflection.reason}
    </p>}
    {!unavailable && resident && <PreviewResidentDecision resident={resident} />}
    {!unavailable && <PendingStorageDeposit deposit={resident?.storage_pending_deposit} />}
    {result ? <p className="mt-1 text-xs text-emerald-200">
      Chest A {result.sourceBefore} → {result.sourceAfter} · Chest B {result.destinationBefore} → {result.destinationAfter}
    </p> : plan && <p className="mt-1 text-xs text-slate-300">
      {plan.count} {item} · Reviewed counts: Chest A {plan.source_before} · Chest B {plan.destination_before}
    </p>}
    {guard && <p className="mt-1 text-xs text-slate-300">
      Post ({guard.position.x}, {guard.position.y}, {guard.position.z}) · {guard.radius}-block radius
    </p>}
    {playChat}
    {task && resident?.status === "paused" && resident.hold_reason &&
      <p className="mt-1 break-words text-xs text-amber-200">
        {guard && resident.hold_reason === "resident_guard_post_unconfirmed"
          ? "Minecraft could not confirm arrival at the guard post."
          : guard && resident.hold_reason === "resident_guard_detour_unconfirmed"
          ? "Minecraft could not confirm arrival at the reviewed detour."
          : "Open Agent Access for details."}
      </p>}
    {message && <p role="status" className="mt-1 text-xs text-slate-300">{message}</p>}
  </section>;
}
