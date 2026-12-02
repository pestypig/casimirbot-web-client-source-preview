// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HELIX_REASONING_BINDING_UPDATED_EVENT } from "@/lib/agent-access/reasoningTaskBinding";
import type { HelixOperatorActivityEvent } from "@shared/helix-operator-activity";
import type { MessageCodexFollowup, MessageCodexFollowupAction } from "@shared/message-codex-followup";
import { useAgiChatStore } from "@/store/useAgiChatStore";
import WindowPreviewPanel from "./WindowPreviewPanel";
import { CepheidGlyphView } from "./CepheidGlyphView";
import { GeneratedDrawing } from "./GeneratedDrawing";
import { ActivityReceiptTimeline } from "./ActivityReceiptTimeline";
import { WINDOW_PREVIEW_CEPHEID_EVIDENCE, WINDOW_PREVIEW_PANEL_SOURCE_PREFIX, WINDOW_PREVIEW_REFLECTION_SOURCE } from "@shared/window-preview-view";
import type { WindowPreviewPlan } from "@shared/window-preview-plan";
import { startReplay } from "./replay";
import * as notifications from "@/hooks/use-toast";

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 401 }));
});
afterEach(() => {
  cleanup();
  useAgiChatStore.setState({ activeId: undefined });
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function advance(milliseconds: number) {
  act(() => { vi.advanceTimersByTime(milliseconds); });
}

describe("Window Preview panel", () => {
  it.each(["chest", "responses chest", "movement"])("shows the active chat's reviewed %s controls next to live capture", async profile => {
    const chestJob = profile !== "movement";
    const responsesChest = profile === "responses chest";
    const task = { conversationId: "chest-chat", bindingId: "binding:chests",
      epoch: 1, runId: null, codexTaskId: "task:exact" };
    const reviewRevision = "a".repeat(64);
    const requestId = "10000000-0000-4000-8000-000000000001";
    const chest = {
      ...(responsesChest ? { decision_driver: "responses" } : {}),
      dimension_id: "minecraft:overworld", item: "minecraft:cobblestone", count: 5,
      source: { block: "minecraft:trapped_chest", anchor: { x: 113, y: 70, z: 107 },
        approach: { x: 113, y: 70, z: 109 } },
      destination: { block: "minecraft:trapped_chest", anchor: { x: 115, y: 70, z: 107 },
        approach: { x: 115, y: 70, z: 109 } },
      source_before: 128, destination_before: 0,
    };
    const scope = { branch: "companion_resident_session", world_ref: "world:chests",
      hosted_room_ref: "shared_realtime_room:79989989-5afb-4d92-9b27-01eb217992ac",
      local_room_ref: "shared_realtime_room:3577b91c-ee9a-44cd-a363-f58ad3b87dac",
      environment_binding_ref: "environment:chests", companion_ref: "companion:spike",
      incarnation_ref: "incarnation:spike", owner_player_ref: "player:owner",
      capabilities: chestJob ? ["navigate", "chest_transfer"] : ["follow", "native_place"],
      ...(chestJob ? { chest_transfer: chest } : {}),
      protected_box: { min: { x: 120, y: 70, z: 109 }, max: { x: 121, y: 72, z: 110 } },
      duration_seconds: 3600, player_control_enabled: false, force_load_enabled: false };
    const review = { request_id: requestId, status: "approved", task_ref: task.codexTaskId,
      review_revision: reviewRevision,
      scopes: [{ branch: "task_pairing", helix_chat_ref: task.conversationId }, scope],
      approval: { approvedAtMs: Date.now(), expiresAtMs: Date.now() + 30_000, reviewedRevision: reviewRevision } };
    const oldPlan: WindowPreviewPlan = {
      draft: { plan: { id: "2fd3257f-a878-4530-bd9b-002fa0a02b18", title: "Previous transfer", steps: [
        { id: "old", label: "Old transfer result", dependsOn: [] },
        { id: "report", label: "Report the old result", dependsOn: ["old"] },
      ] }, revision: 1, priorityStepId: null },
      view: { id: "38ebc54f-a766-4fe3-a74f-e4fee4eccb8d", title: "Old transfer result", script: "() => ({sections:[]})" },
    };
    let activated = false;
    let completed = false;
    const notify = vi.spyOn(notifications, "toast").mockReturnValue({
      id: "spike-toast", dismiss: vi.fn(), update: vi.fn(),
    });
    const reply = (body: unknown) => ({ ok: true, json: async () => body });
    const fetcher = vi.fn(async (url: string, options?: RequestInit) => {
      if (url.startsWith("/api/account/session/operator-activity/window-preview?"))
        return reply({ events: [], cursor: "chest-preview", has_more: false,
          task: url.includes("helix_conversation_id=") ? task : null, plan: chestJob ? oldPlan : null });
      if (url.endsWith("/reasoning-bindings/steering/current")) return reply({ binding: {
        helix_conversation_id: task.conversationId, reasoning_binding_id: task.bindingId,
        binding_epoch: task.epoch, run_id: null, status: "active",
      } });
      if (url === "/api/desktop/setup-contract/requests?preview_companion=1") return reply({ ok: true, requests: [
        { ...review, request_id: "10000000-0000-4000-8000-000000000002", task_ref: "task:other" },
        ...(activated && !completed && chestJob ? [
          { ...review, request_id: "10000000-0000-4000-8000-000000000005",
            approval: { ...review.approval, approvedAtMs: Date.now() } },
        ] : []),
        { ...review, companion_task_in_progress: activated && !completed },
        { ...review, request_id: "10000000-0000-4000-8000-000000000003", status: "pending_owner_review" },
        { ...review, request_id: "10000000-0000-4000-8000-000000000004",
          approval: { ...review.approval, approvedAtMs: Date.now() - 1_000 } },
      ] });
      const base = `/api/desktop/setup-contract/requests/${requestId}/companion/resident`;
      if (url === `${base}/task`) {
        expect(JSON.parse(String(options?.body))).toMatchObject({
          expected_revision: reviewRevision, profile: chestJob ? "chest_transfer" : "movement",
          ...(!chestJob ? { objective: "Follow me" } : {}),
        });
        activated = true;
      }
      if (url === base || url === `${base}/task`) return reply({ ok: true, companion_resident: {
        session_id: "session:chest", status: "running", world_id: scope.world_ref,
        companion_id: scope.companion_ref, capabilities: scope.capabilities,
        ...(chestJob ? { chest_transfer: chest } : { direct_follow_available: true }),
        expires_at: new Date(Date.now() + 30_000).toISOString(),
        hold_reason: null, loop: null, active_task: activated ? {
          id: "task:move", objective: chestJob ? "Move five" : "Follow me",
          profile: chestJob ? "chest_transfer" : "movement",
          status: chestJob && completed ? "completed" : "active", generation: 1, revision: 1, clarification: null,
        } : null,
        ...(activated && chestJob ? { chest_transfer_progress: [
          { step: "approach_source", state: responsesChest ? "skipped" : "confirmed" },
          { step: "withdraw", state: "confirmed" },
          { step: "approach_destination", state: completed ? "confirmed" : "in_progress" },
          { step: "deposit", state: completed ? "confirmed" : "pending" },
        ] } : {}),
        ...(activated && responsesChest ? {
          chest_responses_choice: completed ? "deposit" : "approach_destination",
        } : {}),
        ...(activated && chestJob && completed ? { chest_transfer_result: { item: chest.item, count: 5,
          sourceBefore: 128, sourceAfter: 123, destinationBefore: 0, destinationAfter: 5 } } : {}),
      } });
      return { ok: false, status: 404 };
    });
    vi.stubGlobal("fetch", fetcher);
    vi.stubGlobal("casimirDesktop", { windowPreview: vi.fn(async () =>
      "casimir-window-preview://capture/00000000-0000-4000-8000-000000000050") });
    useAgiChatStore.setState({ activeId: task.conversationId });
    render(<WindowPreviewPanel />);
    await act(() => vi.advanceTimersByTimeAsync(0));
    const run = screen.getByRole("button", { name: chestJob ? "Run reviewed chest transfer" : "Follow me" });
    expect(fetcher.mock.calls.some(([url]) => url.endsWith("/resident/task"))).toBe(false);
    expect(screen.getByTitle("Desktop window preview")).toBeTruthy();
    if (chestJob) {
      fireEvent.click(screen.getByRole("button", { name: "Monitor with Codex" }));
      await act(() => vi.advanceTimersByTimeAsync(0));
      expect(screen.getByText("Monitoring requested in Helix Ask")).toBeTruthy();
    }
    fireEvent.click(run);
    await act(() => vi.advanceTimersByTimeAsync(0));
    if (chestJob) {
      expect(screen.getByText("Carrying items to Chest B")).toBeTruthy();
      expect(screen.getByText("Walk to B").getAttribute("aria-current")).toBe("step");
      if (responsesChest) {
        expect(screen.getByText(/Responses chose to carry items to Chest B/u)).toBeTruthy();
        expect(screen.getByText(/Minecraft confirmed “Picked up items from Chest A/u)).toBeTruthy();
        expect(screen.getByText(/Walk to A · Already in reach/u)).toBeTruthy();
      }
      expect(screen.getByText("Saved Codex plan").closest("details")?.open).toBe(false);
      expect(screen.queryByText(/Verified.*delivered/u)).toBeNull();
      expect(notify).toHaveBeenCalledWith(expect.objectContaining({ description: "Carrying items to Chest B" }));
      await act(() => vi.advanceTimersByTimeAsync(4_000));
      expect(notify).toHaveBeenCalledTimes(1);
      expect(fetcher.mock.calls.some(([url]) => url.includes("000000000005/companion/resident"))).toBe(false);
      completed = true;
      await act(() => vi.advanceTimersByTimeAsync(1_000));
      expect(screen.getByText(/Chest A 128 → 123.*Chest B 0 → 5/u)).toBeTruthy();
      expect(notify).toHaveBeenCalledWith(expect.objectContaining({ description: "Verified · 5 cobblestone delivered" }));
    } else {
      expect(screen.getByText("Follow me · active")).toBeTruthy();
      expect((screen.getByRole("button", { name: "Stop now" }) as HTMLButtonElement).disabled).toBe(false);
    }
  });

  it.each([false, true])("renders the saved dependency map during a cold reopen with no binding (worker stalled: %s)", async (stalled) => {
    const plan: WindowPreviewPlan = {
      draft: { plan: { id: "00000000-0000-4000-8000-000000000041", title: "Saved test plan", steps: [
        { id: "pair", label: "Check the paired chat", dependsOn: [] },
        { id: "restore", label: "Test recovery", dependsOn: ["pair"] },
      ] }, revision: 7, priorityStepId: "restore" },
      view: { id: "00000000-0000-4000-8000-000000000042", title: "Saved dependency map", script: "cold startup fixture" },
    };
    const read = vi.fn(async (url: string) => {
      if (url.includes("/agent-connections/window-preview-plan?")) {
        await new Promise(resolve => setTimeout(resolve, 1_000));
        return { ok: true, json: async () => ({ ok: true, plan }) };
      }
      if (url.includes("/operator-activity/window-preview") && !url.includes("helix_conversation_id="))
        return { ok: true, json: async () => ({ events: [], cursor: "cursor", has_more: false, task: null }) };
      return { ok: false, status: 409 };
    });
    let starts = 0;
    let evaluations = 0;
    vi.stubGlobal("fetch", read);
    vi.stubGlobal("Worker", class {
      onmessage?: (event: { data: unknown }) => void;
      private readonly instance = ++starts;
      postMessage({ id, interaction }: { id: number; interaction: string | null }) {
        evaluations++;
        if (stalled && this.instance === 1) return;
        setTimeout(() => {
          this.onmessage?.({ data: { id, status: "initialized" } });
          this.onmessage?.({ data: { id, status: "ready", output: {
            summary: interaction ? "Test recovery requires Check the paired chat." : "Tap a prerequisite to inspect it.",
            sections: [{ kind: "drawing", label: "Clickable plan dependency map", width: 200, height: 100,
              items: [{ id: "restore", shape: "rect", x: 5, y: 5, width: 190, height: 90,
                actionLabel: "Inspect Test recovery", fill: "#38bdf8" }] },
            { kind: "plan_priority", stepIds: ["pair", "restore"] }],
          } } });
        }, interaction ? 0 : 6_000);
      }
      terminate() { /* The component clears event listeners on disposal. */ }
    });
    useAgiChatStore.setState({ activeId: "saved-plan-chat" });
    render(<WindowPreviewPanel />);
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(starts).toBe(1);
    expect(evaluations).toBe(0);
    expect(screen.queryByText("Saved dependency map")).toBeNull();
    await act(() => vi.advanceTimersByTimeAsync(1_000));
    await act(() => vi.advanceTimersByTimeAsync(5_000));
    expect(screen.getByText("Saved priority: Test recovery")).toBeTruthy();
    expect(screen.getByText("Starting the view…")).toBeTruthy();
    await act(() => vi.advanceTimersByTimeAsync(stalled ? 21_000 : 1_000));
    expect(starts).toBe(stalled ? 2 : 1);
    expect(screen.getByLabelText("Clickable plan dependency map")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Save Check the paired chat as priority" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Inspect Test recovery" }));
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(screen.getByText("Test recovery requires Check the paired chat.")).toBeTruthy();
    expect(read.mock.calls.some(([url]) => url.endsWith("/window-preview-plan/priority"))).toBe(false);
  });

  it("keeps the revised plan visible before pairing recovers on reopen and restores saving for the new binding", async () => {
    const task = { conversationId: "plan-chat", bindingId: "plan-task", epoch: 2, runId: null };
    const draft = { plan: { id: "00000000-0000-4000-8000-000000000021", title: "Tomorrow's tests",
      steps: [{ id: "pair", label: "Pair the chat", dependsOn: [] }, { id: "restore", label: "Test recovery", dependsOn: ["pair"] }] },
      revision: 1, priorityStepId: null };
    const firstView = { id: "00000000-0000-4000-8000-000000000022", title: "Test choices", script: "first view fixture" };
    let stored: WindowPreviewPlan = { draft, view: firstView };
    let binding = task;
    let pairedStatus = 200;
    let saveReply: "immediate" | "error-before-feed" | "error-after-feed" = "immediate";
    const fetchResult = vi.fn(async (url: string, _options?: RequestInit) => {
      if (url.endsWith("/window-preview-plan/priority")) {
        const { action } = JSON.parse(String(_options?.body));
        const commit = () => {
          stored = { ...stored, draft: { ...stored.draft, revision: stored.draft.revision + 1, priorityStepId: action.stepId } };
        };
        if (saveReply === "error-before-feed") {
          setTimeout(commit, 2_100);
          throw new DOMException("Save reply timed out", "TimeoutError");
        }
        commit();
        if (saveReply === "error-after-feed") {
          await new Promise(resolve => setTimeout(resolve, 5_000));
          throw new DOMException("Late error after durable save", "TimeoutError");
        }
        return { ok: true, json: async () => ({ ok: true, plan: stored }) };
      }
      if (url.includes("/agent-connections/window-preview-plan?"))
        return { ok: true, json: async () => ({ ok: true, plan: stored }) };
      if (!url.includes("/operator-activity/window-preview")) return { ok: false, status: 401 };
      const paired = url.includes("helix_conversation_id=");
      if (paired && pairedStatus !== 200) return { ok: false, status: pairedStatus };
      return { ok: true, json: async () => ({ events: [], cursor: "cursor", has_more: false,
        task: paired ? binding : null, plan: paired ? stored : null }) };
    });
    vi.stubGlobal("fetch", fetchResult);
    vi.stubGlobal("Worker", class {
      onmessage?: (event: { data: unknown }) => void;
      postMessage({ id, script, evidence }: { id: number; script: string; evidence: { draft: WindowPreviewPlan["draft"] } }) {
        const sections = script === firstView.script ? [{ kind: "plan_priority", stepIds: ["restore", "unregistered"] }]
          : [{ kind: "text", text: `Dependencies for ${evidence.draft.priorityStepId}` },
            { kind: "plan_priority", stepIds: ["pair", "restore"] }];
        this.onmessage?.({ data: { id, status: "ready", output: { summary: script, sections } } });
      }
      terminate() { /* The reply is delivered synchronously by this fixture. */ }
    });
    useAgiChatStore.setState({ activeId: task.conversationId });
    const { unmount } = render(<WindowPreviewPanel />);
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(screen.getByText("No priority saved")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /unregistered/i })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Save Test recovery as priority" }));
    await act(() => vi.advanceTimersByTimeAsync(0));
    const saves = fetchResult.mock.calls.filter(([url]) => url.endsWith("/window-preview-plan/priority"));
    expect(saves).toHaveLength(1);
    expect(JSON.parse(String(saves[0][1]?.body))).toEqual({ binding_epoch: 2, helix_conversation_id: "plan-chat",
      action: { planId: draft.plan.id, viewId: firstView.id, expectedRevision: 1, stepId: "restore" } });
    expect(screen.getByText("Saved priority: Test recovery")).toBeTruthy();

    stored = { draft: { ...stored.draft, revision: 3 }, view: { id: "00000000-0000-4000-8000-000000000023",
      title: "Dependency map", script: "second view fixture" } };
    await act(() => vi.advanceTimersByTimeAsync(2_000));
    expect(screen.queryByText(firstView.title)).toBeNull();
    expect(screen.getByText("Dependencies for restore")).toBeTruthy();
    pairedStatus = 503;
    await act(() => vi.advanceTimersByTimeAsync(2_000));
    expect(screen.getByText("Saved priority: Test recovery")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Save Pair the chat as priority" }) as HTMLButtonElement).disabled).toBe(true);

    unmount();
    pairedStatus = 409;
    render(<WindowPreviewPanel />);
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(screen.getByText("Saved priority: Test recovery")).toBeTruthy();
    expect(screen.getByText("Dependencies for restore")).toBeTruthy();
    const recoveredButton = screen.getByRole("button", { name: "Save Pair the chat as priority" }) as HTMLButtonElement;
    expect(recoveredButton.disabled).toBe(true);
    fireEvent.click(recoveredButton);
    expect(fetchResult.mock.calls.filter(([url]) => url.endsWith("/window-preview-plan/priority"))).toHaveLength(1);

    pairedStatus = 200;
    binding = { ...task, bindingId: "restored-plan-task", epoch: 3 };
    await act(() => vi.advanceTimersByTimeAsync(7_000));
    expect(recoveredButton.disabled).toBe(false);
    saveReply = "error-before-feed";
    fireEvent.click(recoveredButton);
    await act(() => vi.advanceTimersByTimeAsync(0));
    const restoredSave = fetchResult.mock.calls.filter(([url]) => url.endsWith("/window-preview-plan/priority"))[1];
    expect(restoredSave[0]).toContain("/reasoning-bindings/restored-plan-task/");
    expect(JSON.parse(String(restoredSave[1]?.body))).toMatchObject({ binding_epoch: 3,
      action: { expectedRevision: 3, stepId: "pair" } });
    expect(screen.getByText("Checking the saved priority…")).toBeTruthy();
    expect(screen.getByText("Saved priority: Test recovery")).toBeTruthy();
    await act(() => vi.advanceTimersByTimeAsync(4_000));
    expect(screen.getByText("Saved priority: Pair the chat")).toBeTruthy();
    expect(screen.queryByText(/Checking the saved priority|save hasn’t been confirmed|Could not confirm the save/)).toBeNull();
    expect(fetchResult.mock.calls.filter(([url]) => url.endsWith("/window-preview-plan/priority"))).toHaveLength(2);

    saveReply = "error-after-feed";
    fireEvent.click(screen.getByRole("button", { name: "Save Test recovery as priority" }));
    await act(() => vi.advanceTimersByTimeAsync(2_000));
    expect(screen.getByText("Saved priority: Test recovery")).toBeTruthy();
    expect(recoveredButton.disabled).toBe(false);
    await act(() => vi.advanceTimersByTimeAsync(18_000));
    expect(screen.queryByText(/Checking the saved priority|save hasn’t been confirmed|Could not confirm the save/)).toBeNull();
    expect(fetchResult.mock.calls.filter(([url]) => url.endsWith("/window-preview-plan/priority"))).toHaveLength(3);
  });

  it.each([
    { kind: "voice", sourceSessionId: "realtime:admitted:abcdef0123456789" },
    { kind: "typed", sourceSessionId: null },
  ])("sends the selected answer from a $kind follow-up postcard to the exact paired question", async ({ sourceSessionId }) => {
    const task = { conversationId: "preview-dialogue", bindingId: "preview-task", epoch: 2, runId: null };
    const question = { id: "00000000-0000-4000-8000-000000000012",
      sourceSessionId, question: "Check headroom or open space?",
      choices: ["Headroom", "Open space"], status: "pending", resolution: null,
      voiceExpiresAt: sourceSessionId ? Date.now() + 30_000 : null };
    const fetchResult = vi.fn(async (url: string, _options?: RequestInit) => {
      if (url.includes("/personal-followups/")) return { ok: true, json: async () => ({
        ok: true, followup: { ...question, status: "answered",
          resolution: { type: "answer", source: "card", text: "Headroom" } },
      }) };
      if (!url.includes("/operator-activity/window-preview")) return { ok: false, status: 401 };
      return { ok: true, json: async () => ({ events: [], cursor: "cursor", has_more: false,
        task: url.includes("helix_conversation_id=") ? task : null,
        followups: url.includes("helix_conversation_id=") ? [question] : [],
      }) };
    });
    vi.stubGlobal("fetch", fetchResult);
    useAgiChatStore.setState({ activeId: task.conversationId });
    render(<WindowPreviewPanel />);
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(Boolean(screen.queryByRole("button", { name: "Answer aloud" }))).toBe(sourceSessionId !== null);
    fireEvent.click(screen.getByRole("button", { name: "Headroom" }));
    await act(() => vi.advanceTimersByTimeAsync(0));
    const [url, options] = fetchResult.mock.calls.find(([path]) => path.includes("/personal-followups/"))!;
    expect(url).toContain(`/reasoning-bindings/${task.bindingId}/personal-followups/${question.id}`);
    expect(JSON.parse(String(options?.body))).toMatchObject({ binding_epoch: task.epoch,
      helix_conversation_id: task.conversationId,
      action: { type: "answer", source: "card", text: "Headroom" },
    });
    expect(screen.getByText("Answered · Headroom")).toBeTruthy();
  });

  it.each(["Approve plan", "Cancel"])("sends only the explicit Minecraft review action %s", async action => {
    const task = { conversationId: "preview-cleanup", bindingId: "preview-task", epoch: 2, runId: null };
    const question: MessageCodexFollowup = { id: "00000000-0000-4000-8000-000000000021", sourceSessionId: null,
      question: "Clear the hostile mobs inside the base and store their drops.", choices: [],
      status: "pending", resolution: null, voiceExpiresAt: null,
      minecraftCleanup: { worldRef: "world:base", dimension: "minecraft:overworld",
        actorId: "11111111-1111-4111-8111-111111111111", observationRef: "sample:base",
        area: { label: "Demo base", min: { x: 0, y: 64, z: 0 }, max: { x: 8, y: 68, z: 8 } },
        mobTypes: ["minecraft:zombie"],
        chests: [{ id: "west", label: "West chest", position: { x: 1, y: 64, z: 1 } },
          { id: "east", label: "East chest", position: { x: 7, y: 64, z: 1 } }],
      } };
    const approve = action === "Approve plan";
    const resolution: MessageCodexFollowupAction = approve
      ? { type: "approve_minecraft_cleanup", chestId: "east" } : { type: "dismiss" };
    let followups = [question];
    const gameReceipt = (id: string, summary: string, when: number): HelixOperatorActivityEvent => ({
      ...startReplay().events[0], activity_event_id: id, source_event_ref: id,
      source_kind: "adapter_action_result", source_ref: "fabric:cleanup-test",
      outcome: "succeeded", provenance: "measured", event_kind: "completion", lifecycle_stage: "result_validated",
      workflow_ref: question.id, world_ref: question.minecraftCleanup!.worldRef, helix_conversation_ref: task.conversationId,
      reasoning_binding_ref: task.bindingId, reasoning_binding_epoch: task.epoch, run_id: task.runId,
      summary, occurred_at: new Date(when).toISOString(), observed_at: new Date(when).toISOString(), evidence_refs: [`fixture:${id}`],
    });
    let events = [gameReceipt("too-early", "Receipt before approval", Date.now() - 1)];
    const fetchResult = vi.fn(async (url: string, _options?: RequestInit) => {
      if (url.includes("/personal-followups/")) {
        const followup: MessageCodexFollowup = { ...question, status: approve ? "answered" : "dismissed", resolution,
          ...(approve ? { cleanupApprovedAt: Date.now() } : {}) };
        followups = [followup];
        return { ok: true, json: async () => ({ followup }) };
      }
      if (!url.includes("/operator-activity/window-preview")) return { ok: false, status: 401 };
      const paired = url.includes("helix_conversation_id=");
      return { ok: true, json: async () => ({
        events: paired ? events : [], cursor: "cursor", has_more: false, task: paired ? task : null,
        followups: paired ? followups : [],
      }) };
    });
    vi.stubGlobal("fetch", fetchResult);
    useAgiChatStore.setState({ activeId: task.conversationId });
    render(<WindowPreviewPanel />);
    await act(() => vi.advanceTimersByTimeAsync(0));
    const review = screen.getByRole("article", { name: "Minecraft cleanup plan" });
    expect(within(review).queryByRole("region", { name: "Job progress" })).toBeNull();
    expect(screen.getByText("Demo base · minecraft:overworld")).toBeTruthy();
    expect(screen.getByText("minecraft:zombie")).toBeTruthy();
    const destinations = within(screen.getByRole("group", { name: "Destination chest" }));
    const eastChest = destinations.getByRole("radio", { name: "East chest" }) as HTMLInputElement;
    expect((destinations.getByRole("radio", { name: "West chest" }) as HTMLInputElement).checked).toBe(true);
    expect(eastChest.getAttribute("aria-describedby")).toBeTruthy();
    fireEvent.click(eastChest);
    expect(eastChest.checked).toBe(true);
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(fetchResult.mock.calls.filter(([url]) => url.includes("/personal-followups/"))).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: action }));
    await act(() => vi.advanceTimersByTimeAsync(0));
    const decisions = fetchResult.mock.calls.filter(([url]) => url.includes("/personal-followups/"));
    expect(decisions).toHaveLength(1);
    expect(decisions[0][0]).toContain(`/reasoning-bindings/${task.bindingId}/personal-followups/${question.id}`);
    expect(JSON.parse(String(decisions[0][1]?.body))).toMatchObject({
      binding_epoch: task.epoch, helix_conversation_id: task.conversationId, action: resolution,
    });
    expect(screen.getByText(approve ? "Approved for East chest · Waiting for game evidence" : "Cancelled")).toBeTruthy();
    if (!approve) return;

    events = [gameReceipt("cleared", "Verified clearing", Date.now()),
      { ...gameReceipt("other-job", "Unrelated job result", Date.now()), workflow_ref: "some-other-job" },
      { ...gameReceipt("unmeasured", "Reported chest transfer", Date.now()), provenance: "reported" }];
    await act(() => vi.advanceTimersByTimeAsync(2_000));
    expect(within(review).getByText("Verified clearing")).toBeTruthy();
    expect(within(review).queryByText(/Receipt before approval|Unrelated job result|Reported chest transfer/)).toBeNull();

    // The short follow-up feed retention ends while the approved job is still producing receipts.
    followups = [];
    events = [gameReceipt("pickup", "Verified pickup", Date.now()),
      gameReceipt("deposit", "East chest gained 4 drops; West chest unchanged", Date.now() + 1)];
    await act(() => vi.advanceTimersByTimeAsync(18_000));
    expect(screen.getByRole("article", { name: "Minecraft cleanup plan" })).toBe(review);
    expect(within(review).getByText("Approved for East chest")).toBeTruthy();
    expect(within(review).getByText("East chest gained 4 drops; West chest unchanged")).toBeTruthy();
    expect(within(review).getByText("fixture:deposit")).toBeTruthy();
    fireEvent.click(within(review).getByRole("button", { name: "Previous receipt" }));
    expect(within(review).getByText("Verified pickup")).toBeTruthy();
    expect(fetchResult.mock.calls.filter(([url]) => url.includes("/personal-followups/"))).toHaveLength(1);
  });

  it("renders the exact recorded outcomes and lets the viewer inspect an earlier Minecraft receipt", () => {
    render(<ActivityReceiptTimeline section={{ kind: "activity_timeline", eventIds: ["waiting", "failed"], theme: "minecraft" }}
      evidence={{ kind: "operator_activity", events: [
        { id: "failed", source: "fabric:chest", outcome: "failed", summary: "Chest B deposit was denied",
          observedAt: "2026-11-30T16:01:00Z", evidenceRefs: ["fabric:chest-check"] },
        { id: "waiting", source: "fabric:chest", outcome: "pending", summary: "Waiting for a chest observation",
          observedAt: "2026-11-30T16:00:00Z", evidenceRefs: [] },
      ] }} />);
    const buttons = screen.getAllByRole("button");
    expect(buttons.map(button => button.textContent)).toEqual(["Waiting", "Failed"]);
    expect(screen.getByText("Chest B deposit was denied")).toBeTruthy();
    expect(screen.getByText("fabric:chest-check")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Waiting: Waiting for a chest observation" }));
    expect(screen.getByText("Waiting for a chest observation")).toBeTruthy();
    expect(screen.queryByText("fabric:chest-check")).toBeNull();
  });

  it("uses the same postcard worker for one click during feed loss and one after recovery, and retries a stalled click", async () => {
    const task = { conversationId: "preview-chat", bindingId: "preview-binding", epoch: 1, runId: null };
    const binding = { helix_conversation_id: task.conversationId, reasoning_binding_id: task.bindingId,
      binding_epoch: task.epoch, run_id: null, status: "active" };
    const view = { id: "00000000-0000-4000-8000-000000000001", title: "Directions", footprint: "wide",
      script: "directions fixture", expiresAt: Date.now() + 30_000, evidence: { kind: "operator_activity", events: [{
        id: "terrain-observed", source: null, outcome: "succeeded", summary: "Terrain observed",
        observedAt: new Date().toISOString(), evidenceRefs: [],
      }] } };
    // These IDs hash to the same preferred position.
    const headroomView = { ...view, id: "00000000-0000-4000-8000-000000000007",
      title: "Headroom", script: "headroom fixture" };
    const plan: WindowPreviewPlan = {
      draft: { plan: { id: "00000000-0000-4000-8000-000000000081", title: "Retained draft", steps: [
        { id: "inspect", label: "Inspect the trail", dependsOn: [] },
        { id: "confirm", label: "Confirm the result", dependsOn: ["inspect"] },
      ] }, revision: 1, priorityStepId: "inspect" },
      view: { id: "00000000-0000-4000-8000-000000000082", title: "Retained plan", script: "retained plan fixture" },
    };
    const response = (paired: boolean) => ({ ok: true, json: async () => ({ events: [], cursor: "cursor",
      has_more: false, task: paired ? task : null, views: paired ? [view, headroomView] : [], plan: paired ? plan : null }) });
    let pairedStatus = 200;
    let stallNextClick = false;
    const directionWorkers = new Set<unknown>();
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (url.includes("/agent-connections/window-preview-plan?"))
        return { ok: true, json: async () => ({ ok: true, plan }) };
      if (!url.includes("/operator-activity/window-preview")) return { ok: false, status: 401 };
      const paired = url.includes("helix_conversation_id=");
      return paired && pairedStatus !== 200 ? { ok: false, status: pairedStatus } : response(paired);
    }));
    vi.stubGlobal("Worker", class {
      onmessage?: (event: { data: unknown }) => void;
      postMessage({ id, script, interaction }: { id: number; script: string; interaction: string | null }) {
        if (script === plan.view.script) {
          this.onmessage?.({ data: { id, status: "ready", output: { summary: script,
            sections: [{ kind: "plan_priority", stepIds: ["confirm"] }] } } });
          return;
        }
        if (script === view.script) {
          directionWorkers.add(this);
          if (interaction && stallNextClick) {
            stallNextClick = false;
            return;
          }
        }
        const items = script === "directions fixture" ? [{ id: "east", label: "East" }, { id: "west", label: "West" }] :
          [{ id: "above", label: "Above" }];
        this.onmessage?.({ data: { id, status: "ready", output: { summary: script,
          sections: [{ kind: "choices", items: items.map(item => ({ ...item, selected: interaction === item.id })) },
            ...(script === headroomView.script ? [{ kind: "text", text: "Inspect the headroom evidence" }] : [])],
        } } });
      }
      terminate() { /* The reply is delivered synchronously by this fixture. */ }
    });
    useAgiChatStore.setState({ activeId: task.conversationId });
    render(<WindowPreviewPanel />);
    const tick = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
    await tick(0);
    const postcards = screen.getByLabelText("Live postcards");
    const savedPlan = screen.getByRole("article", { name: "Planning draft" });
    expect(postcards.parentElement).toBe(savedPlan.parentElement);
    expect(postcards.contains(savedPlan)).toBe(false);
    expect(within(savedPlan).getByText("Saved priority: Inspect the trail")).toBeTruthy();
    const east = within(postcards).getByRole("button", { name: "East" });
    const west = within(postcards).getByRole("button", { name: "West" });
    const above = within(postcards).getByRole("button", { name: "Above" });
    expect(east.closest("article")?.dataset.position).not.toBe(above.closest("article")?.dataset.position);
    const headroom = within(above.closest("article")!);
    expect(headroom.queryByText("Inspect the headroom evidence")).toBeNull();
    fireEvent.click(headroom.getByRole("button", { name: "Next section" }));
    expect(headroom.getByText("Inspect the headroom evidence")).toBeTruthy();
    expect(headroom.queryByRole("button", { name: "Above" })).toBeNull();
    fireEvent.click(headroom.getByRole("button", { name: "Previous section" }));
    const restoredAbove = headroom.getByRole("button", { name: "Above" });
    fireEvent.click(east);
    expect(east.getAttribute("aria-pressed")).toBe("true");
    expect(restoredAbove.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(restoredAbove);
    expect(restoredAbove.getAttribute("aria-pressed")).toBe("true");

    act(() => { window.dispatchEvent(new CustomEvent(HELIX_REASONING_BINDING_UPDATED_EVENT, { detail: binding })); });
    expect(screen.getByRole("button", { name: "East" })).toBe(east);
    pairedStatus = 503;
    await tick(2_000);
    expect(screen.getByRole("button", { name: "East" })).toBe(east);
    expect(within(postcards).getAllByText(/Reconnecting/)).toHaveLength(2);
    pairedStatus = 409;
    await tick(2_000);
    expect(screen.getByRole("button", { name: "East" })).toBe(east);
    expect((screen.getByRole("button", { name: "Monitor with Codex" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Save Confirm the result as priority" }) as HTMLButtonElement).disabled).toBe(true);
    expect(restoredAbove.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(west);
    expect(west.getAttribute("aria-pressed")).toBe("true");
    pairedStatus = 200;
    await tick(7_000);
    expect(screen.getByRole("button", { name: "East" })).toBe(east);
    expect(west.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Above" })).toBe(restoredAbove);
    expect(restoredAbove.getAttribute("aria-pressed")).toBe("true");
    expect(within(postcards).queryByText(/Reconnecting/)).toBeNull();
    fireEvent.click(east);
    expect(east.getAttribute("aria-pressed")).toBe("true");
    expect(directionWorkers.size).toBe(1);

    stallNextClick = true;
    fireEvent.click(west);
    expect(west.getAttribute("aria-pressed")).toBe("false");
    await tick(5_000);
    expect(west.getAttribute("aria-pressed")).toBe("true");
    expect(directionWorkers.size).toBe(2);

    pairedStatus = 403;
    act(() => { window.dispatchEvent(new CustomEvent(HELIX_REASONING_BINDING_UPDATED_EVENT,
      { detail: { ...binding, status: "revoked" } })); });
    expect(east.isConnected).toBe(false);
    await tick(0);
    expect(screen.queryByRole("button", { name: "East" })).toBeNull();
  });

  it("makes a custom drawing hotspot available to both mouse and keyboard", () => {
    const onAction = vi.fn();
    render(<GeneratedDrawing disabled={false} onAction={onAction} drawing={{
      kind: "drawing", width: 200, height: 80, label: "Custom distance diagram",
      items: [{ id: "magnitude", shape: "rect", x: 10, y: 10, width: 160, height: 60, fill: "#0ea5e9",
        actionLabel: "Inspect magnitude" }],
    }} />);
    const hotspot = screen.getByRole("button", { name: "Inspect magnitude" });
    fireEvent.click(hotspot);
    fireEvent.keyDown(hotspot, { key: "Enter" });
    expect(onAction.mock.calls).toEqual([["magnitude"], ["magnitude"]]);
  });

  it("shows the live Cepheid receipt without taking focus and lets the viewer inspect the distance ladder", async () => {
    const template = startReplay().events[0];
    const receipt = { ...template, activity_event_id: "reflection:result", source_event_ref: "reflection:result",
      source_ref: WINDOW_PREVIEW_REFLECTION_SOURCE, summary: "MCP reflection found Cepheid Period-Luminosity",
      capability_call_ref: "reflection", outcome: "succeeded", evidence_refs: [WINDOW_PREVIEW_CEPHEID_EVIDENCE],
      observed_at: new Date().toISOString(), occurred_at: new Date().toISOString() };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true, json: async () => ({ events: [receipt], cursor: "cursor", has_more: false, task: null }),
    }));
    render(<WindowPreviewPanel />);
    const control = screen.getByRole("button", { name: "Connections" });
    control.focus();
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    const board = screen.getByLabelText("Live postcards");
    expect(within(board).getByText(receipt.summary).closest("article")?.dataset.position).toMatch(/^[0-5]$/);
    expect(document.activeElement).toBe(control);
    render(<CepheidGlyphView disabled={false} />);
    expect(screen.getByText("Illustrative input · 30-day Cepheid")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Magnitude → distance" }));
    expect(screen.getByText("Converts apparent and absolute magnitude into distance in parsecs.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Magnitude → distance" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("shows updates from background panels and shared receipt producers without a paired task", async () => {
    const template = startReplay().events[0];
    const observed = new Date().toISOString();
    const receipts = [
      { panel: "star-watcher", label: "Star Watcher", summary: "Received a solar browse image" },
      { panel: "physics-glyphs", label: "Physics Glyph Workspace", summary: "Calculation ready for scene revision 1" },
      { panel: "moral-graph", label: "Moral Badge Graph", summary: "Moral Graph reflect context · returned a result" },
      { panel: "workstation-workflow-timeline", label: "Workflow Timeline", summary: "Workstation job · reported completion" },
    ].map(({ panel, label, summary }, index) => ({ label, event: {
      ...template, activity_event_id: `background:${panel}`, source_event_ref: `background:${panel}`,
      source_ref: `${WINDOW_PREVIEW_PANEL_SOURCE_PREFIX}${panel}`, capability_call_ref: `background:${panel}`,
      event_kind: "observation", lifecycle_stage: "result_observed", outcome: "succeeded", summary,
      projection_sequence: index, observed_at: observed, occurred_at: observed,
    } }));
    const response = (events: unknown[]) => ({ ok: true, json: async () => ({
      events, cursor: "cursor", has_more: false, task: null,
    }) });
    const feed = vi.fn().mockResolvedValue(response([]))
      .mockResolvedValueOnce(response([])).mockResolvedValueOnce(response(receipts.map(item => item.event)));
    vi.stubGlobal("fetch", feed);
    render(<WindowPreviewPanel />);
    await act(() => vi.advanceTimersByTimeAsync(0));
    const board = within(screen.getByLabelText("Live postcards"));
    expect(board.queryByRole("article")).toBeNull();
    expect(screen.queryByRole("button", { name: "Read Starwatcher" })).toBeNull();
    const focused = screen.getByRole("button", { name: "Connections" });
    focused.focus();
    await act(() => vi.advanceTimersByTimeAsync(2_000));
    const positions = receipts.map(({ label, event }) => {
      const card = board.getByText(event.summary).closest("article")!;
      expect(within(card).getByText(label)).toBeTruthy();
      return card.dataset.position;
    });
    expect(new Set(positions).size).toBe(receipts.length);
    expect(document.activeElement).toBe(focused);
    expect(feed.mock.calls.every(([url]) => url.startsWith("/api/account/session/operator-activity/window-preview?"))).toBe(true);
    await act(() => vi.advanceTimersByTimeAsync(8_180));
    expect(board.queryAllByRole("article")).toHaveLength(0);
  });

  it("updates a live request in place and keeps its evidence in history after the card expires", async () => {
    const template = startReplay().events[0];
    const pending = { ...template, activity_event_id: "starwatcher:a:request",
      source_event_ref: "starwatcher:a:request", source_ref: "window_preview:starwatcher",
      summary: "Waiting for a Starwatcher browse image", capability_call_ref: "starwatcher:a",
      observed_at: new Date().toISOString(), occurred_at: new Date().toISOString() };
    const result = { ...pending, activity_event_id: "starwatcher:a:result", source_event_ref: "starwatcher:a:result",
      summary: "Starwatcher browse image received", outcome: "succeeded",
      evidence_refs: [`starwatcher:browse:sdo:${"a".repeat(64)}`] };
    const note = { ...result, activity_event_id: "note:b:result", source_event_ref: "note:b:result",
      source_ref: `${WINDOW_PREVIEW_PANEL_SOURCE_PREFIX}workstation-notes`, capability_call_ref: "note:b",
      summary: "Note created", evidence_refs: [] };
    const response = (events: unknown[]) => ({
      ok: true, json: async () => ({ events, cursor: "cursor", has_more: false, task: null }),
    });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response([]))
      .mockResolvedValueOnce(response([pending])).mockResolvedValueOnce(response([note])).mockResolvedValueOnce(response([result])));
    render(<WindowPreviewPanel />);
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    const cards = screen.getByLabelText("Live postcards");
    expect(within(cards).getByText(/Waiting for a Starwatcher/)).toBeTruthy();
    const card = cards.querySelector("article");
    await act(async () => { await vi.advanceTimersByTimeAsync(2_000); });
    expect(within(cards).getByText("Note created").closest("article")).not.toBe(card);
    expect(within(cards).getByText(/Waiting for a Starwatcher/).closest("article")).toBe(card);
    await act(async () => { await vi.advanceTimersByTimeAsync(2_000); });
    expect(within(cards).getByText(/Starwatcher browse image received/).closest("article")).toBe(card);
    fireEvent.click(within(card!).getByRole("button", { name: "Pin event" }));
    await act(async () => { await vi.advanceTimersByTimeAsync(6_180); });
    expect(card?.getAttribute("data-expiring")).toBeNull();
    fireEvent.click(within(card!).getByRole("button", { name: "Unpin event" }));
    expect(cards.querySelector("article")).toBeNull();
    const history = screen.getByText("History").closest("details")!;
    fireEvent.click(history.querySelector("summary")!);
    const entry = within(history).getByText(/Starwatcher browse image received/).closest("details")!;
    fireEvent.click(entry.querySelector("summary")!);
    const timeline = within(entry).getByRole("list", { name: "Request timeline" });
    expect(within(timeline).getByText(/Waiting for a Starwatcher/)).toBeTruthy();
    expect(within(timeline).getByText(/NASA\/SDO AIA 193 Å/)).toBeTruthy();
    expect(within(timeline).queryByText("Note created")).toBeNull();
  });

  it("unfolds a replay around the focused window without moving focus and retains the expired alert", () => {
    render(<WindowPreviewPanel />);
    expect(screen.queryByRole("heading", { name: "Helix Ask" })).toBeNull();
    expect(screen.getByRole("heading", { name: "Window Preview" })).toBeTruthy();
    expect(screen.queryByText("Live Activity")).toBeNull();
    expect(screen.queryByText("Waiting for Minecraft terrain")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Replay" }));
    expect(screen.getByText("Waiting for Minecraft terrain")).toBeTruthy();
    const preview = screen.getByRole("button", { name: "Focus Minecraft preview" });
    preview.focus();
    fireEvent.click(preview);
    advance(1_250);
    expect(document.activeElement).toBe(preview);
    expect(screen.getByRole("region", { name: "Starwatcher notification" })).toBeTruthy();
    fireEvent.keyDown(preview, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Open solar event" }));
    expect(screen.getByRole("region", { name: "Solar event evidence" })).toBeTruthy();
    advance(1_000);
    expect(screen.getByRole("region", { name: "Local terrain map" })).toBeTruthy();
    advance(9_000);
    advance(180);
    expect(screen.queryByRole("region", { name: "Starwatcher notification" })).toBeNull();
    expect(screen.getByText("Solar flare reported", { exact: true })).toBeTruthy();
  });

  it("continues showing observations during a pause and removes the generated card on unpair", () => {
    render(<WindowPreviewPanel />);
    fireEvent.click(screen.getByRole("button", { name: "Replay" }));
    fireEvent.click(screen.getByRole("button", { name: "Connections" }));
    fireEvent.click(screen.getByRole("button", { name: "Pause simulated goal" }));
    advance(2_250);
    expect(within(screen.getByRole("region", { name: "Terrain request" })).getByRole("status").textContent).toBe("Terrain sample received");
    expect(screen.queryByRole("region", { name: "Local terrain map" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Resume simulated goal" }));
    const map = screen.getByRole("region", { name: "Local terrain map" });
    expect(within(map).getByRole("heading", { name: "Local terrain map" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Unpair simulated goal" }));
    expect(screen.queryByRole("region", { name: "Local terrain map" })).toBeNull();
    expect(screen.getByRole("region", { name: "Starwatcher notification" })).toBeTruthy();
  });
});
