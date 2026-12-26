/** @vitest-environment jsdom */

import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  heartbeatParty: vi.fn(async () => ({})),
  findExactHandle: vi.fn(),
  requestFriend: vi.fn(),
  decideFriendship: vi.fn(),
  createParty: vi.fn(),
  createPartyInvite: vi.fn(),
  openLiveRoom: vi.fn(),
  roomControllerAvailable: false,
}));
vi.mock("@/components/helix/ask-console/shared-live-room/SharedLiveRoomGuideProjection", () => ({
  requestOpenSharedLiveRoomDialog: mocks.openLiveRoom,
  useSharedLiveRoomGuideProjection: () => ({ controller_available: mocks.roomControllerAvailable }),
}));

vi.mock("../FriendsPartiesApi", () => ({
  friendsPartiesApi: {
    list: mocks.list,
    heartbeatParty: mocks.heartbeatParty,
    findExactHandle: mocks.findExactHandle,
    requestFriend: mocks.requestFriend,
    decideFriendship: mocks.decideFriendship,
    createParty: mocks.createParty,
    createPartyInvite: mocks.createPartyInvite,
  },
}));
vi.mock("../useVoicePartyMediaBridge", () => ({
  useVoicePartyMediaBridge: () => ({
    projection: {
      state: "idle",
      transport: "unknown",
      muted: false,
      deafened: false,
    },
    start: vi.fn(),
    stop: vi.fn(),
    setMuted: vi.fn(),
    setDeafened: vi.fn(),
    resumePlayback: vi.fn(),
  }),
}));

import { FriendsPartiesPanel } from "../FriendsPartiesPanel";
import { cacheAccountCapabilityPolicy } from "@/lib/workstation/accountCapabilityPolicy";
import { HELIX_SIGNED_OUT_ACCOUNT_POLICY, HELIX_USER_ACCOUNT_POLICY } from "@shared/helix-account-session";
import { SETTINGS_STORAGE_KEY } from "@/lib/i18n/interfaceLanguagePreference";
import type { InboxOwnerRequest, InboxOwnerSnapshot } from "@shared/helix-account-inbox";

describe("FriendsPartiesPanel", () => {
  it.each([
    ["guide", "en", "Browse jobs", false],
    ["clock", "es", "Ver trabajos", true],
  ] as const)("opens the same catalog for an ordinary %s user in %s", async (profile, language, label, withDiscover) => {
    cacheAccountCapabilityPolicy(HELIX_USER_ACCOUNT_POLICY, `profile:${profile}`);
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 404 })));
    const previous = localStorage.getItem(SETTINGS_STORAGE_KEY);
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({ interfaceLanguage: language }));
      render(<FriendsPartiesPanel discoverPreview={withDiscover ? <div>Discover preview</div> : undefined} />);
      const navigation = screen.getByRole("navigation", { name: "Friends sections" });
      const link = await within(navigation).findByRole("link", { name: label });
      expect(link).toBeVisible();
      expect(link).toHaveAttribute("href", "/remote-work/pilot");
      expect(mocks.requestFriend).not.toHaveBeenCalled();
    } finally {
      cleanup();
      if (previous === null) localStorage.removeItem(SETTINGS_STORAGE_KEY);
      else localStorage.setItem(SETTINGS_STORAGE_KEY, previous);
    }
  });
  it("keeps the invited Minecraft job view in the private EXE and offers the site separately",async()=>{
    const openRemoteWorkJobs=vi.fn(async()=>({opened:true}));
    const privateSpikePlan=vi.fn(async()=>({ok:false}));
    vi.stubGlobal("casimirDesktop",{openRemoteWorkJobs,privateSpikePlan});
    vi.stubGlobal("fetch",vi.fn(async()=>new Response("{}",{status:404})));
    render(<FriendsPartiesPanel/>);
    const navigation=await screen.findByRole("navigation",{name:"Friends sections"});
    fireEvent.click(within(navigation).getByRole("button",{name:"Browse jobs"}));
    expect(await screen.findByRole("heading",{name:"Minecraft"})).toBeTruthy();
    expect(privateSpikePlan).toHaveBeenCalledWith("read_latest",{operation:"spike_job_board",command:undefined});
    expect(openRemoteWorkJobs).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Open website job catalog"));
    expect(openRemoteWorkJobs).toHaveBeenCalledOnce();
  });
  it("opens the hosted Jobs page through the native bridge when available", async () => {
    const openRemoteWorkJobs = vi.fn(async () => ({ opened: true }));
    vi.stubGlobal("casimirDesktop", { openRemoteWorkJobs });
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 404 })));
    render(<FriendsPartiesPanel />);
    const navigation = await screen.findByRole("navigation", { name: "Friends sections" });
    fireEvent.click(within(navigation).getByRole("button", { name: "Browse jobs" }));
    expect(openRemoteWorkJobs).toHaveBeenCalledWith();
  });
  afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    mocks.roomControllerAvailable = false;
    cacheAccountCapabilityPolicy(HELIX_SIGNED_OUT_ACCOUNT_POLICY, "profile:self");
    mocks.list.mockResolvedValue({
      schema: "helix.friends_parties.response.v1",
      ok: true,
      error: null,
      message: "Friends and parties listed.",
      profile: {
        schema: "helix.social_profile.v1",
        profile_id: "profile:self",
        handle: "SelfHandle",
        display_name: "Self",
        picture_url: null,
        discovery_policy: "exact_handle",
        presence_visibility: "friends",
        updated_at: "2026-08-31T00:00:00.000Z",
      },
      profiles: [],
      friendships: [{
        schema: "helix.friendship.v1",
        friendship_id: "friendship:one",
        peer: {
          schema: "helix.social_profile.v1",
          profile_id: "profile:friend",
          handle: "FriendHandle",
          display_name: "Friendly User",
          picture_url: null,
          discovery_policy: "exact_handle",
          presence_visibility: "friends",
          updated_at: "2026-08-31T00:00:00.000Z",
        },
        state: "accepted",
        created_at: "2026-08-31T00:00:00.000Z",
        updated_at: "2026-08-31T00:00:00.000Z",
      }],
      presence: [{
        schema: "helix.social_presence.v1",
        profile_id: "profile:friend",
        state: "online",
        observed_at: "2026-08-31T00:00:00.000Z",
        expires_at: "2026-08-31T00:01:00.000Z",
      }],
      party: null,
      parties: [],
      invite_code: null,
      invite_expires_at: null,
    });
  });

  it("opens the private account inbox only when the domain exposes it", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const path = String(input);
      if (path.endsWith("/account-inbox/availability")) return new Response(JSON.stringify({ ok: true, result: { available: true } }));
      if (path.endsWith("/account-inbox")) return new Response(JSON.stringify({ ok: true, result: {
        version: 1, feed_key: null, public_origin: "https://casimirbot.com", public_reads_enabled: false,
        fields: { availability: "Evening", event_preferences: "", private_notes: "" }, public_enabled: false,
        items: [{ id: "tip", text: "A lead from Muse", sender: "Muse", verification: "unverified", saved: false }],
        grants: [], events: [], feed: [], discord: null,
      } }));
      return new Response("{}", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<FriendsPartiesPanel />);
    const inbox = await screen.findByRole("button", { name: "Inbox", exact: true });
    expect(fetchMock.mock.calls.some(([path]) => String(path).endsWith("/account-inbox"))).toBe(false);
    fireEvent.click(inbox);
    expect(await screen.findByText("A lead from Muse")).toBeVisible();
    expect(screen.getByText("Muse · Unverified")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Publish this text" })).toBeNull();
  });

  it("copies a fresh manual event checkpoint with only the selected leads and saved fields", async () => {
    const leadText = "Free open house on December 3 at 7 p.m. ET";
    const privateItem = { id: "private-tip", submitted_at: "2026-11-29T20:00:00Z", sender: "Other agent",
      verification: "unverified" as const, saved: false, text: "Private unrelated tip" };
    const current: InboxOwnerSnapshot = { version: 1, feed_key: null, public_origin: "https://casimirbot.com",
      public_reads_enabled: false, public_enabled: false, fields: { availability: "Thursday evenings",
        event_preferences: "Private preferences", private_notes: "Private notes" },
      items: [privateItem], grants: [], events: [], feed: [], discord: null };
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = String(input);
      const reply = (result: unknown) => new Response(JSON.stringify({ ok: true, result }));
      if (path.endsWith("/account-inbox/availability")) return reply({ available: true });
      if (!path.endsWith("/account-inbox")) return new Response("{}", { status: 404 });
      if (init?.method === "POST") {
        const { version, action } = JSON.parse(String(init.body)) as InboxOwnerRequest;
        expect(version).toBe(current.version);
        expect(action).toMatchObject({ operation: "owner_paste", attributed_to: "Muse", text: leadText });
        if (action.operation !== "owner_paste") throw Error("Expected a pasted lead");
        current.items.push({ ...privateItem, id: "selected-tip", sender: "Owner", text: action.text, source_url: action.source_url,
          provenance: { kind: "owner_paste", attributed_to: action.attributed_to } });
        current.version++;
        return reply({ applied: action.operation });
      }
      return reply(current);
    });
    const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined);
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    render(<FriendsPartiesPanel />);
    fireEvent.click(await screen.findByRole("button", { name: "Inbox", exact: true }));
    fireEvent.change(await screen.findByRole("textbox", { name: "Lead text" }), { target: { value: leadText } });
    fireEvent.change(screen.getByRole("textbox", { name: "Attributed to (optional)" }), { target: { value: "Muse" } });
    fireEvent.change(screen.getByRole("textbox", { name: "Organizer HTTPS link (optional)" }),
      { target: { value: "https://example.org/open-house" } });
    fireEvent.click(screen.getByRole("button", { name: "Add private lead" }));
    fireEvent.click(await screen.findByRole("checkbox", { name: "Pasted by owner · Attributed to Muse · Unverified" }));
    const availabilityInput = within(screen.getByRole("form", { name: "Account state" })).getByRole("textbox", { name: "Availability" });
    fireEvent.change(availabilityInput, { target: { value: "Unsaved availability" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "Availability", exact: true }));
    const copy = screen.getByRole("button", { name: "Copy selected checkpoint" });
    current.version++;
    current.fields.availability = "Thursday after 6";
    fireEvent.click(copy);
    expect(await screen.findByText("The inbox changed. Review your selection and copy again.")).toBeVisible();
    expect(writeText).not.toHaveBeenCalled();
    fireEvent.click(copy);
    expect(await screen.findByText("Checkpoint copied.")).toBeVisible();
    const packet = writeText.mock.calls[0][0];
    const { items, fields, ...metadata } = JSON.parse(packet);
    expect(metadata).toEqual({ schema: "helix.account_inbox.manual_checkpoint.v1", checkpoint: 3,
      purpose: "review_and_draft_only", execution_authority: false });
    expect(fields).toEqual({ availability: "Thursday after 6" });
    expect(items).toMatchObject([{ text: leadText, source_url: "https://example.org/open-house",
      provenance: { kind: "owner_paste", attributed_to: "Muse" }, verification: "unverified" }]);
    expect(packet).not.toMatch(/Private unrelated tip|Private preferences|Private notes|Unsaved availability/u);
    expect(availabilityInput).toHaveValue("Unsaved availability");
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === "POST")).toHaveLength(1);
  });

  it("issues a send-only connection for the chosen inbox and clears its token on revocation", async () => {
    const token = "cb_inbox_delivery_test_value";
    const current: InboxOwnerSnapshot = { version: 3, feed_key: null, public_origin: "https://pilot.example",
      public_reads_enabled: false, public_enabled: false, fields: { availability: "", event_preferences: "", private_notes: "" },
      items: [], grants: [], events: [], feed: [], discord: null, delivery_enabled: true, delivery_grants: [] };
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = String(input);
      const reply = (result: unknown) => new Response(JSON.stringify({ ok: true, result }));
      if (path.endsWith("/account-inbox/availability")) return reply({ available: true });
      if (!path.endsWith("/account-inbox")) return new Response("{}", { status: 404 });
      if (init?.method !== "POST") return reply(current);
      const { version, action } = JSON.parse(String(init.body)) as InboxOwnerRequest;
      expect(version).toBe(current.version++);
      if (action.operation === "delivery_grant") {
        expect(action).toEqual({ operation: "delivery_grant", recipient: "@Dan", label: "Muse", expires_in_hours: 168 });
        current.delivery_grants = [{ id: "e78e4e3f-36b7-44a1-b326-d264cb9d2d08", recipient: "dan", label: "Muse",
          expires_at: "2026-12-05T21:00:00.000Z" }];
        return reply({ result: { delivery_token: token } });
      }
      expect(action).toEqual({ operation: "delivery_revoke", grant_id: current.delivery_grants?.[0].id });
      current.delivery_grants = [];
      return reply({ result: { applied: action.operation } });
    }));
    render(<FriendsPartiesPanel />);
    fireEvent.click(await screen.findByRole("button", { name: "Inbox" }));
    const delivery = within(await screen.findByRole("region", { name: "Direct inbox delivery" }));
    expect(delivery.getByText(/https:\/\/pilot\.example\/mcp\/inbox-delivery/u)).toBeVisible();
    fireEvent.change(delivery.getByRole("textbox", { name: "Inbox recipient name" }), { target: { value: "@Dan" } });
    fireEvent.change(delivery.getByRole("textbox", { name: "Delivery agent label" }), { target: { value: "Muse" } });
    fireEvent.click(delivery.getByRole("button", { name: "Create send-only token" }));
    expect(await delivery.findByRole("button", { name: "Revoke delivery for Muse" })).toBeVisible();
    expect(delivery.queryByRole("textbox", { name: "Delivery token" })).toBeNull();
    fireEvent.click(delivery.getByRole("button", { name: "Show delivery token" }));
    expect(delivery.getByRole("textbox", { name: "Delivery token" })).toHaveValue(token);
    fireEvent.click(delivery.getByRole("button", { name: "Revoke delivery for Muse" }));
    await waitFor(() => expect(delivery.queryByRole("button", { name: "Revoke delivery for Muse" })).toBeNull());
    expect(delivery.queryByRole("textbox", { name: "Delivery token" })).toBeNull();
  });

  it("renders authenticated friend and honest no-party state", async () => {
    const { unmount } = render(<FriendsPartiesPanel />);
    expect(await screen.findByText("Friendly User")).toBeTruthy();
    expect(screen.getByText("online")).toBeTruthy();
    expect(screen.getByText("Start a two-person party")).toBeTruthy();
    await waitFor(() => expect(mocks.list).toHaveBeenCalled());
    unmount();
  });

  it("opens Discover beside the real Friends panel only when the desktop opts in", async () => {
    vi.stubGlobal("casimirDesktop", {});
    const fetchFixture = vi.fn(async (input: string) => {
      const data = input.endsWith("/availability") ? { enabled: true }
        : { cards: [], profiles: [], discoverable: false, card: null };
      return new Response(JSON.stringify(data));
    });
    vi.stubGlobal("fetch", fetchFixture);
    render(<FriendsPartiesPanel />);
    const discover = await screen.findByRole("button", { name: "Discover", exact: true });
    expect(screen.queryByRole("button", { name: "Inbox", exact: true })).toBeNull();
    expect(discover).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Workstation preview")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Friends", exact: true }));
    expect(await screen.findByLabelText("Exact friend handle")).toBeVisible();
    expect(fetchFixture).toHaveBeenCalledWith(expect.stringMatching(/discover-preview\/availability$/), expect.objectContaining({
      headers: expect.objectContaining({ "X-Helix-Discover-Preview": "1" }),
    }));
  });

  it("mounts synthetic-only Inbox in the desktop panel and clears state across profiles", async () => {
    vi.stubGlobal("casimirDesktop", {});
    vi.stubGlobal("fetch", vi.fn(async (input: string) => new Response(JSON.stringify(
      input.endsWith("/availability") ? { enabled: false, solarInboxPreview: true } :
        { cards: [], profiles: [], discoverable: false, card: null },
    ))));
    render(<FriendsPartiesPanel />);
    fireEvent.click(await screen.findByRole("button", { name: "Inbox", exact: true }));
    expect(screen.queryByRole("button", { name: "Discover", exact: true })).toBeNull();
    const inbox = await screen.findByLabelText("Synthetic Inbox preview");
    expect(within(inbox).queryByLabelText("Edition JSON file")).toBeNull();
    expect(within(inbox).queryByRole("button", { name: "Enable OS notification transport" })).toBeNull();
    fireEvent.click(within(inbox).getByText("December 3 Research Journal preview"));
    const journal = within(within(inbox).getByRole("article", { name: "What the Casimir coupon can resolve" }));
    expect(journal.getByText("research-frontier-2026-12-03")).toBeVisible();
    expect(journal.getByText("Subscriber delivery is disabled for this preview edition.")).toBeVisible();
    fireEvent.change(journal.getByRole("slider", { name: "Area redistribution t" }), { target: { value: "0.110" } });
    for (const value of ["92.2311 pF", "961.001 µN/V²", "-16.999 µPa", "1.491 ppm"]) {
      expect(journal.getByText(value)).toBeVisible();
    }
    expect(journal.queryByRole("button", { name: /approve and publish/i })).toBeNull();
    fireEvent.click(journal.getByRole("button", { name: "Reset coupon" }));
    expect(journal.getByText("0.000 µPa")).toBeVisible();
    fireEvent.click(within(inbox).getByRole("checkbox", { name: "Subscribe to Research Frontier" }));
    fireEvent.click(within(inbox).getByRole("button", { name: "Replay sample issue" }));
    expect(within(inbox).getByRole("button", { name: /unread.*open inbox issue/i })).toBeVisible();
    await act(async () => { cacheAccountCapabilityPolicy(HELIX_SIGNED_OUT_ACCOUNT_POLICY, "profile:other"); });
    fireEvent.click(await screen.findByRole("button", { name: "Inbox", exact: true }));
    const other = await screen.findByLabelText("Synthetic Inbox preview");
    expect(within(other).getByText("No issues in the test inbox.")).toBeVisible();
    expect(within(other).getByRole("checkbox", { name: "Subscribe to Research Frontier" })).not.toBeChecked();
  });

  it("keeps the read-only journal preview available beside the connected desktop inbox", async () => {
    vi.stubGlobal("casimirDesktop", {});
    const fetchFixture = vi.fn(async (input: string, options?: RequestInit) => {
      if (input.endsWith("/research-frontier/availability")) {
        return Response.json({ ok: true, result: { available: true } });
      }
      if (input.endsWith("/research-frontier")) {
        return Response.json({ ok: true, result: { canPublish: false, subscribed: false, entries: [], drafts: [] } });
      }
      if (input.endsWith("/discover-preview/availability")) {
        return Response.json({ enabled: false, solarInboxPreview: true });
      }
      expect(options?.method ?? "GET").toBe("GET");
      return Response.json({ ok: false }, { status: 404 });
    });
    vi.stubGlobal("fetch", fetchFixture);
    render(<FriendsPartiesPanel />);
    fireEvent.click(await screen.findByRole("button", { name: "Inbox", exact: true }));
    expect(await screen.findByText("No Research Frontier reports in your inbox.")).toBeVisible();
    fireEvent.click(screen.getByText("December 3 Research Journal preview"));
    const preview = within(screen.getByRole("article", { name: "What the Casimir coupon can resolve" }));
    fireEvent.change(preview.getByRole("slider", { name: "Area redistribution t" }), { target: { value: "0.110" } });
    expect(preview.getByText("-16.999 µPa")).toBeVisible();
    expect(preview.getByText("Subscriber delivery is disabled for this preview edition.")).toBeVisible();
    expect(screen.queryByRole("button", { name: /stage.*journal|approve and publish/i })).toBeNull();
    expect(fetchFixture.mock.calls.some(([, options]) => options?.method === "POST")).toBe(false);
  });

  it("surfaces expired Friends access on the next poll instead of leaving stale status cards", async () => {
    vi.useFakeTimers();
    render(<FriendsPartiesPanel />);
    await act(async () => {});
    expect(screen.getByText("Friendly User")).toBeTruthy();
    mocks.list.mockRejectedValueOnce(Object.assign(new Error("Connect Friends again"), { code: "friends_parties_connection_required" }));
    await act(async () => { await vi.advanceTimersByTimeAsync(4000); });
    expect(screen.queryByText("Friendly User")).toBeNull();
    expect(screen.getByRole("region", { name: "Friends connection" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await act(async () => {});
    expect(screen.getByText("Friendly User")).toBeTruthy();
    expect(mocks.createParty).not.toHaveBeenCalled();
    expect(mocks.requestFriend).not.toHaveBeenCalled();
  });

  it("searches an exact account before sending a pending request", async () => {
    const snapshot = await mocks.list();
    const peer = { ...snapshot.friendships[0].peer, profile_id: "profile:new", handle: "NewFriend" };
    mocks.findExactHandle.mockResolvedValue({ ...snapshot, profile: peer });
    mocks.requestFriend.mockImplementation(async () => {
      mocks.list.mockResolvedValue({ ...snapshot, friendships: [...snapshot.friendships,
        { ...snapshot.friendships[0], friendship_id: "friendship:new", peer, state: "outgoing" }] });
    });
    render(<FriendsPartiesPanel />);
    fireEvent.change(await screen.findByLabelText("Exact friend handle"), { target: { value: "NewFriend" } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    const result = await screen.findByRole("article", { name: "Account search result" });
    expect(mocks.findExactHandle).toHaveBeenCalledWith("NewFriend");
    expect(mocks.requestFriend).not.toHaveBeenCalled();
    fireEvent.click(within(result).getByRole("button", { name: "Send friend request" }));
    await waitFor(() => expect(mocks.requestFriend).toHaveBeenCalledWith("NewFriend"));
    expect(await screen.findByRole("region", { name: "Sent requests" })).toBeTruthy();
    expect(await screen.findByText("Sent requests · pending")).toBeTruthy();
  });

  it("keeps pending requests separate and moves an accepted request into the friend list", async () => {
    const snapshot = await mocks.list();
    const friendship = { ...snapshot.friendships[0], state: "incoming" };
    mocks.list.mockResolvedValue({ ...snapshot, friendships: [friendship], presence: [] });
    mocks.decideFriendship.mockImplementation(async () => {
      mocks.list.mockResolvedValue(snapshot);
    });
    render(<FriendsPartiesPanel />);
    fireEvent.click(await screen.findByRole("button", { name: "Accept" }));
    await waitFor(() => expect(mocks.decideFriendship).toHaveBeenCalledWith("friendship:one", "accept"));
    const friends = screen.getByRole("region", { name: "Friend list" });
    await waitFor(() => expect(within(friends).getByText("Friendly User")).toBeTruthy());
  });

  it("exposes a decline decision for a received request", async () => {
    const snapshot = await mocks.list();
    mocks.list.mockResolvedValue({ ...snapshot, friendships: [{ ...snapshot.friendships[0], state: "incoming" }] });
    mocks.decideFriendship.mockResolvedValue({});
    render(<FriendsPartiesPanel />);
    fireEvent.click(await screen.findByRole("button", { name: "Decline" }));
    await waitFor(() => expect(mocks.decideFriendship).toHaveBeenCalledWith("friendship:one", "decline"));
  });

  it("invites from the existing owner party without creating a second party", async () => {
    const snapshot = await mocks.list();
    const party = { party_id: "party:existing", state: "created", gpt_attachment_state: "detached",
      members: [{ participant_id: "participant:self", profile: snapshot.profile, role: "owner", state: "connected", media_state: "idle" }] };
    mocks.list.mockResolvedValue({ ...snapshot, party });
    mocks.createPartyInvite.mockResolvedValue({ party, inviteCode: "one-use-code", expiresAt: null });
    render(<FriendsPartiesPanel />);
    fireEvent.click(await screen.findByRole("button", { name: "Invite to party" }));
    await waitFor(() => expect(mocks.createPartyInvite).toHaveBeenCalledWith("party:existing", "profile:friend"));
    expect(mocks.createParty).not.toHaveBeenCalled();
    expect(await screen.findByText("one-use-code")).toBeTruthy();
  });

  it("shows and recovers an initial coordination failure", async () => {
    const snapshot = await mocks.list();
    mocks.list.mockRejectedValueOnce(new Error("Connect this profile to the domain."));
    render(<FriendsPartiesPanel />);
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Connect this profile to the domain.");
    mocks.list.mockResolvedValue(snapshot);
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Friendly User")).toBeTruthy();
  });

  it("opens the existing room controller for shared reasoning and program controls", async () => {
    mocks.roomControllerAvailable = true;
    render(<FriendsPartiesPanel />);
    fireEvent.click(await screen.findByRole("button", { name: "Open Live Room controls" }));
    expect(mocks.openLiveRoom).toHaveBeenCalledOnce();
    expect(screen.getByText(/Access to a guest’s programs from the host is not available here yet/)).toBeTruthy();
  });

  it("checks access without inviting a friend or starting voice", async () => {
    render(<FriendsPartiesPanel />);
    fireEvent.click(await screen.findByRole("button", {name:"Check room access"}));
    expect(screen.getByRole("switch", {name:"Shared Live Rooms"})).toBeTruthy();
    expect(mocks.openLiveRoom).not.toHaveBeenCalled();
  });

  it("shows room setup for an accepted friend when no room controller is mounted", async () => {
    render(<FriendsPartiesPanel />);
    fireEvent.click(await screen.findByRole("button", { name: "Invite to room" }));
    const setup = screen.getByRole("region", { name: "Hosted room setup" });
    expect(within(setup).getByText("Hosted room with @FriendHandle")).toBeTruthy();
    expect(within(setup).getByRole("switch", { name: "Shared Live Rooms" })).toBeTruthy();
    expect((within(setup).getByRole("button", { name: "Continue to Live Room controls" }) as HTMLButtonElement).disabled).toBe(true);
    expect(mocks.openLiveRoom).not.toHaveBeenCalled();
  });

  it("clears the previous profile immediately and ignores an old search after account switching", async () => {
    const snapshot = await mocks.list();
    let finishSearch!: (value: unknown) => void;
    mocks.findExactHandle.mockImplementation(() => new Promise((resolve) => { finishSearch = resolve; }));
    render(<FriendsPartiesPanel />);
    fireEvent.change(await screen.findByLabelText("Exact friend handle"), { target: { value: "FriendHandle" } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    mocks.list.mockImplementation(() => new Promise(() => {}));
    act(() => { cacheAccountCapabilityPolicy(HELIX_SIGNED_OUT_ACCOUNT_POLICY, "profile:other"); });
    expect(screen.queryByText("Friendly User")).toBeNull();
    await act(async () => { finishSearch({ ...snapshot, profile: snapshot.friendships[0].peer }); });
    expect(screen.queryByRole("article", { name: "Account search result" })).toBeNull();
  });
});
