import React from "react";
import { z } from "zod";
import { companionResidentChestPlanSchema } from "@shared/helix-setup-contract-intent";
import { toast } from "@/hooks/use-toast";

const residentProfile = z.enum(["movement", "material_handoff", "construction", "chest_transfer"]);
const taskSchema = z.object({
  id: z.string(), objective: z.string(),
  profile: residentProfile,
  generation: z.number().int().positive(),
  revision: z.number().int().positive(),
  status: z.enum(["active", "waiting", "completed", "cancelled"]),
  clarification: z.object({ question: z.string(),
    task_revision: z.number().int().positive() }).nullable(),
}).passthrough();
const chestSteps = ["approach_source", "withdraw", "approach_destination", "deposit"] as const;
const chestStepLabels = {
  approach_source: { name: "Walk to A", working: "Walking to Chest A", done: "Reached Chest A",
    choice: "walk to Chest A" },
  withdraw: { name: "Pick up", working: "Picking up items", done: "Picked up items from Chest A",
    choice: "pick up items from Chest A" },
  approach_destination: { name: "Walk to B", working: "Carrying items to Chest B", done: "Reached Chest B",
    choice: "carry items to Chest B" },
  deposit: { name: "Deposit", working: "Depositing items", done: "Deposit confirmed",
    choice: "deposit items in Chest B" },
};

const residentSchema = z.object({
  session_id: z.string(), status: z.enum(["running", "paused", "stopped"]),
  world_id: z.string(), companion_id: z.string(),
  capabilities: z.array(z.string()), expires_at: z.string(),
  available_profiles: z.array(residentProfile).optional(),
  chest_transfer: companionResidentChestPlanSchema.optional(),
  chest_transfer_progress: z.array(z.object({
    step: z.enum(chestSteps), state: z.enum(["pending", "in_progress", "confirmed", "unconfirmed", "skipped"]),
  })).max(chestSteps.length).optional(),
  chest_responses_choice: z.enum(chestSteps).optional(),
  chest_responses_pending: z.boolean().optional(),
  chest_transfer_result: z.object({ item: z.string(), count: z.number(),
    sourceBefore: z.number(), sourceAfter: z.number(),
    destinationBefore: z.number(), destinationAfter: z.number() }).optional(),
  hold_reason: z.string().nullable(), active_task: taskSchema.nullable(),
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

/** Owner-facing task controls. Stop has its own request lane and invalidates
 * late ordinary responses, so a busy model or UI request cannot hide it. */
export function CompanionResidentControl({ requestId, reviewRevision, profileRef, preview = false,
  announceProgress = false }: {
  requestId: string; reviewRevision: string; profileRef?: string; preview?: boolean; announceProgress?: boolean;
}) {
  const base = `/api/desktop/setup-contract/requests/${
    encodeURIComponent(requestId)}/companion/resident`;
  const [resident, setResident] = React.useState<Resident | null>(null);
  const [readUnavailable, setReadUnavailable] = React.useState(false);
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
    const parsed = z.object({ ok: z.literal(true),
      companion_resident: residentSchema }).passthrough().safeParse(body);
    if (!response.ok || !parsed.success)
      throw new Error(response.status === 404
        ? "The companion controller is not connected in this EXE."
        : "The companion status could not be read.");
    setResident(parsed.data.companion_resident);
    setReadUnavailable(false);
    return parsed.data.companion_resident;
  }, [base]);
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
          if (!preview) setMessage(error instanceof Error ? error.message :
            "The companion status could not be read.");
        }
      } finally {
        if (preview && !lifetime.signal.aborted) timer = setTimeout(poll, 1_000);
      }
    }
    void poll();
    const interval = preview ? undefined : window.setInterval(poll, 3_000);
    return () => { lifetime.abort(); clearTimeout(timer); window.clearInterval(interval); };
  }, [preview, read]);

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
      const parsed = z.object({ ok: z.literal(true),
        companion_resident: residentSchema }).passthrough().safeParse(body);
      if (!response.ok || !parsed.success)
        throw new Error(`Companion ${operation} was not confirmed.`);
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
  const runChestTransfer = active && chestPlan && !task ?
        <button data-helix-control-id="workstation.panel.agent-access.companion-resident-control.run-chest-transfer"
          data-helix-interaction-kind="human_only" data-helix-authority-state="client_local"
          type="button" disabled={busy} onClick={() => void post("/task", {
            expected_revision: reviewRevision, expected_session_id: resident.session_id, task_id: `task:${crypto.randomUUID()}`,
            objective: `Move ${chestPlan.count} ${chestPlan.item} from Chest A to Chest B`,
            profile: "chest_transfer" }, "task start")}
          className="mt-3 rounded border border-cyan-300/40 px-3 py-1 disabled:opacity-50">
          Run reviewed chest transfer</button> : null;
  const inspectSpike = profileRef && active && !task && chestPlan && window.casimirDesktop?.privateSpikePlan ?
    <button type="button" disabled={busy} onClick={async () => {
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
        {resident?.status === "paused" ? <button data-helix-control-id="workstation.panel.agent-access.companion-resident-control.resume" data-helix-interaction-kind="human_only" data-helix-authority-state="client_local" type="button"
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
  if (preview) return <PreviewChestTransfer resident={resident} unavailable={readUnavailable}
    announceProgress={announceProgress} message={message}>
    {runChestTransfer}{executionControls}{stopButton}
  </PreviewChestTransfer>;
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
      {chestPlan && !resident.chest_transfer_result ? <p className="mt-1 text-sm">
        Move {chestPlan.count} {chestPlan.item} from Chest A to Chest B.
        {" "}Reviewed counts are {chestPlan.source_before} and {chestPlan.destination_before}.
      </p> : null}
      {resident.hold_reason ? <p className="mt-1 text-xs text-amber-200">
        {stopped && resident.hold_reason === "owner_stop"
          ? "Stopped by owner."
          : `Waiting: ${resident.hold_reason}`}</p> : null}
      {!stopped ? <div className="mt-2 flex flex-wrap gap-2">
        <button data-helix-control-id="workstation.panel.agent-access.companion-resident-control.prepare-companion-in-minecraft" data-helix-interaction-kind="human_only" data-helix-authority-state="client_local" type="button" disabled={busy}
          onClick={() => void prepareActor(false)}
          className="rounded border border-white/30 px-3 py-1 disabled:opacity-50">
          Prepare companion in Minecraft</button>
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
      {inspectSpike}{runChestTransfer}
      {active && !resident.chest_transfer && (!task || ["completed", "cancelled"].includes(task.status)) ?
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

/** Presents the actual reviewed task and its native effect receipts in the preview. */
function PreviewChestTransfer({ resident, unavailable, announceProgress, message, children }: {
  resident: Resident | null;
  unavailable: boolean;
  announceProgress: boolean;
  message: string | null;
  children: React.ReactNode;
}) {
  const plan = resident?.chest_transfer;
  const task = resident?.active_task;
  const result = task?.status === "completed" ? resident?.chest_transfer_result : undefined;
  const steps = chestSteps.map(step => ({ step, state:
    resident?.chest_transfer_progress?.find(row => row.step === step)?.state ?? "pending" }));
  const next = steps.find(row => row.state === "in_progress") ??
    steps.find(row => row.state === "unconfirmed");
  const last = steps.findLast(row => row.state === "confirmed");
  const choice = resident?.chest_responses_choice;
  const item = plan?.item.replace(/^minecraft:/u, "").replaceAll("_", " ");
  let status = "Connecting to Spike";
  if (unavailable) status = "Companion status unavailable";
  else if (resident?.status === "stopped") status = "Stopped";
  else if (task?.status === "cancelled") status = "Transfer cancelled";
  else if (result) status = "Verified · " + result.count + " " + item + " delivered";
  else if (resident?.status === "paused" || task?.status === "waiting")
    status = task ? "Transfer paused" : "Preparing Spike";
  else if (next?.state === "in_progress") status = chestStepLabels[next.step].working;
  else if (next?.state === "unconfirmed") status = "Checking the last action";
  else if (resident?.chest_responses_pending) status = "Responses is choosing the next action";
  else if (last) status = chestStepLabels[last.step].done;
  else if (task) status = "Starting transfer";
  else if (resident) status = "Ready for the transfer";

  const previous = React.useRef<{ sessionId: string; status: string } | null>(null);
  React.useEffect(() => {
    const lastSeen = previous.current;
    const sessionId = resident?.session_id;
    previous.current = sessionId ? { sessionId, status } : null;
    if (announceProgress && task && sessionId && lastSeen?.sessionId === sessionId &&
        lastSeen.status !== status) toast({ title: "Spike", description: status, duration: 4_000 });
  }, [announceProgress, resident?.session_id, status, task]);

  return <section aria-label="Companion tasks" className="mt-2 rounded-lg border border-cyan-900 bg-slate-900 p-2">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h3 className="text-sm font-medium">Spike’s chest transfer</h3>
        <p className="text-xs text-cyan-100" role="status">{status}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs">{children}</div>
    </div>
    {task && <ol aria-label="Transfer progress" className="mt-2 flex flex-wrap gap-1 text-xs">
      {steps.map(({ step, state }) => <li key={step} data-state={state}
        aria-current={state === "in_progress" ? "step" : undefined}
        className={state === "confirmed" ? "rounded bg-emerald-950 px-2 py-1 text-emerald-200"
          : state === "in_progress" ? "rounded bg-cyan-950 px-2 py-1 text-cyan-100"
            : "rounded bg-slate-800 px-2 py-1 text-slate-300"}>
        {chestStepLabels[step].name}{state === "confirmed" ? " ✓" : state === "skipped" ? " · Already in reach" : ""}
      </li>)}
    </ol>}
    {choice && <p className="mt-1 text-xs text-cyan-100">
      Responses chose to {chestStepLabels[choice].choice}.
      {last && ` Minecraft confirmed “${chestStepLabels[last.step].done}.”`}
    </p>}
    {result ? <p className="mt-1 text-xs text-emerald-200">
      Chest A {result.sourceBefore} → {result.sourceAfter} · Chest B {result.destinationBefore} → {result.destinationAfter}
    </p> : plan && <p className="mt-1 text-xs text-slate-300">
      {plan.count} {item} · Reviewed counts: Chest A {plan.source_before} · Chest B {plan.destination_before}
    </p>}
    {task && status === "Transfer paused" && resident?.hold_reason &&
      <p className="mt-1 break-words text-xs text-amber-200">{resident.hold_reason}</p>}
    {message && <p role="status" className="mt-1 text-xs text-slate-300">{message}</p>}
  </section>;
}
