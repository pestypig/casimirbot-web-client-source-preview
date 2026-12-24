import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { SimResult } from "@shared/tsn-sim";
import { usePanelTelemetryPublisher } from "@/lib/desktop/panelTelemetryBus";

import { DEFAULT_PAYLOAD, tsnConfiguration, type RunPayload } from "@shared/tsn-panel";

async function runTsnSim(payload: RunPayload): Promise<SimResult> {
  const res = await fetch("/api/sim/tsn", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(tsnConfiguration(payload)),
  });
  if (!res.ok) {
    const message = await res.text();
    throw new Error(`TSN sim failed (${res.status}): ${message}`);
  }
  return (await res.json()) as SimResult;
}

const NumberInput = ({
  label,
  value,
  onChange,
  step,
}: {
  label: string;
  value: number;
  step?: string;
  onChange: (n: number) => void;
}) => (
  <div className="space-y-1">
    <Label className="text-xs text-slate-300">{label}</Label>
    <Input
      type="number"
      className="bg-slate-900/60 border-slate-700 text-sm"
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
    />
  </div>
);

export default function HelixTsnPanel({initial, observed, onLocalResult, singleRun}: {singleRun?:boolean; initial?:RunPayload; observed?:SimResult; onLocalResult?:(result?:SimResult|null)=>void} = {}) {
  const [form, setForm] = useState<RunPayload>(initial ?? DEFAULT_PAYLOAD);
  // Polls can deserialize the same observation repeatedly. Only a local
  // Run may publish to the desktop's telemetry bus.
  const [agentResult] = useState(observed);
  const [result, setResult] = useState<SimResult | null>(agentResult ?? null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  usePanelTelemetryPublisher(
    "tsn-sim",
    () => {
      if (!result || result === agentResult) return null;
      return {
        kind: "sim.tsn",
        metrics: {
          frames: result.summary.total,
          delivered: result.summary.delivered,
          windowMiss: result.summary.windowMiss,
          deadlineMiss: result.summary.deadlineMiss,
          dropped: result.summary.dropped,
          crcEscapes: result.summary.crcUndetected,
        },
        strings: { lastRun: new Date().toISOString() },
        sourceIds: ["client/src/components/HelixTsnPanel.tsx"],
      };
    },
    [result, agentResult],
  );

  const scrollArea=useRef<HTMLDivElement>(null);
  const output=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const area=scrollArea.current, card=output.current;
    if(!result || !area || !card) return;
    // Only move the form's own scroll area, never the board or the desktop.
    area.scrollTop+=card.getBoundingClientRect().top-area.getBoundingClientRect().top-8;
  },[result]);

  const topMisses = useMemo(() => {
    if (!result) return [];
    return result.frames
      .filter((f) => !f.fitsWindow || f.deadlineHit === false || f.dropped || f.crcUndetected)
      .slice(0, 12);
  }, [result]);

  const handleRun = async () => {
    setBusy(true);
    onLocalResult?.();
    setError(null);
    try {
      const sim = await runTsnSim(form);
      setResult(sim);
      onLocalResult?.(sim);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setResult(null);
      onLocalResult?.(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div ref={scrollArea} className="grid auto-rows-max gap-4 text-slate-100 bg-slate-950/60 h-full overflow-auto p-4"
      style={{gridTemplateColumns:"repeat(auto-fit,minmax(min(100%, 320px),1fr))"}}>
      {!(singleRun && result) && <Card className="bg-slate-900/70 border-slate-700">
        <CardHeader>
          <CardTitle className="text-lg">TSN / Qbv Inputs</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <NumberInput label="Cycles" value={form.cycles} onChange={(n) => setForm((f) => ({ ...f, cycles: n }))} />
            <NumberInput
              label="Cycle (ns)"
              value={form.cycleNs}
              onChange={(n) => setForm((f) => ({ ...f, cycleNs: n }))}
            />
            <NumberInput
              label="Control window (ns)"
              value={form.controlWindowNs}
              onChange={(n) => setForm((f) => ({ ...f, controlWindowNs: n }))}
            />
            <NumberInput
              label="Guard band (ns)"
              value={form.guardBandNs}
              onChange={(n) => setForm((f) => ({ ...f, guardBandNs: n }))}
            />
            <NumberInput
              label="Hop latency (ns)"
              value={form.hopLatencyNs}
              onChange={(n) => setForm((f) => ({ ...f, hopLatencyNs: n }))}
            />
            <NumberInput
              label="Frames limit"
              value={form.framesLimit}
              onChange={(n) => setForm((f) => ({ ...f, framesLimit: n }))}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <NumberInput
              label="Drop probability"
              step="0.001"
              value={form.dropProbability}
              onChange={(n) => setForm((f) => ({ ...f, dropProbability: n }))}
            />
            <NumberInput
              label="Late inject (ns)"
              value={form.lateInjectionNs}
              onChange={(n) => setForm((f) => ({ ...f, lateInjectionNs: n }))}
            />
            <NumberInput
              label="Late every N cycles"
              value={form.lateEveryNCycles}
              onChange={(n) => setForm((f) => ({ ...f, lateEveryNCycles: n }))}
            />
            <NumberInput
              label="BER"
              step="0.0000000001"
              value={form.ber}
              onChange={(n) => setForm((f) => ({ ...f, ber: n }))}
            />
            <NumberInput
              label="CRC detect (0-1)"
              step="0.000001"
              value={form.crcDetects}
              onChange={(n) => setForm((f) => ({ ...f, crcDetects: n }))}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <NumberInput
              label="Drift (ppm)"
              step="0.1"
              value={form.driftPpm}
              onChange={(n) => setForm((f) => ({ ...f, driftPpm: n }))}
            />
            <NumberInput
              label="Servo gain"
              step="0.05"
              value={form.servoGain}
              onChange={(n) => setForm((f) => ({ ...f, servoGain: n }))}
            />
            <NumberInput
              label="GM step (ns)"
              value={form.gmStepNs}
              onChange={(n) => setForm((f) => ({ ...f, gmStepNs: n }))}
            />
            <NumberInput
              label="GM step at cycle"
              value={form.gmStepAtCycle}
              onChange={(n) => setForm((f) => ({ ...f, gmStepAtCycle: n }))}
            />
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <Switch
                checked={form.preemptibleCtrl}
                onCheckedChange={(checked) => setForm((f) => ({ ...f, preemptibleCtrl: checked }))}
              />
              <span className="text-sm text-slate-200">Control preemptible</span>
            </div>
            <div className="flex items-center gap-2">
              <Switch
                checked={form.cutThroughCtrl}
                onCheckedChange={(checked) => setForm((f) => ({ ...f, cutThroughCtrl: checked }))}
              />
              <span className="text-sm text-slate-200">Cut-through ctrl</span>
            </div>
          </div>

          <div className="flex gap-2">
            <Button onClick={handleRun} disabled={busy} className="w-full">
              {busy ? "Simulating..." : "Run TSN Simulation"}
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setForm(DEFAULT_PAYLOAD);
                setError(null);
              }}
            >
              Reset
            </Button>
          </div>
          {error && <div className="text-sm text-red-400">{error}</div>}
        </CardContent>
      </Card>}

      <Card ref={output} className="min-w-0 bg-slate-900/60 border-slate-700">
        <CardHeader>
          <CardTitle className="text-lg">Results{singleRun && result ? " · "+form.cycles+" cycles" : ""}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {!result && <div className="text-slate-400 text-sm">Run the simulator to see summary and FM log.</div>}
          {result && (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
                <div>
                  <div className="text-slate-400 text-xs">Frames</div>
                  <div className="font-semibold">{result.summary.total} total</div>
                </div>
                <div>
                  <div className="text-slate-400 text-xs">Window miss</div>
                  <div className="font-semibold">{result.summary.windowMiss}</div>
                </div>
                <div>
                  <div className="text-slate-400 text-xs">Deadline miss</div>
                  <div className="font-semibold">{result.summary.deadlineMiss}</div>
                </div>
                <div>
                  <div className="text-slate-400 text-xs">Drops / CRC escape</div>
                  <div className="font-semibold">
                    {result.summary.dropped} / {result.summary.crcUndetected}
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <div className="text-xs text-slate-400">Fault management states</div>
                <div className="bg-slate-950/40 border border-slate-800 rounded p-2 max-h-32 overflow-auto text-xs space-y-1">
                  {result.fm.length === 0 && <div className="text-slate-500">No transitions</div>}
                  {result.fm.map((entry) => (
                    <div key={`${entry.cycle}-${entry.state}`}>
                      cycle {entry.cycle}: {entry.state}
                      {entry.reason ? ` (${entry.reason})` : ""}
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <div className="text-xs text-slate-400">First misses / drops</div>
                <div className="bg-slate-950/40 border border-slate-800 rounded p-2 max-h-48 overflow-auto text-xs space-y-1">
                  {topMisses.length === 0 && <div className="text-slate-500">All frames met schedule/deadlines</div>}
                  {topMisses.map((f, idx) => (
                    <div key={`${f.flow}-${f.cycle}-${idx}`} className="flex justify-between gap-2">
                      <span>
                        {f.flow} · cycle {f.cycle} · {f.window ?? "no window"}
                      </span>
                      <span className="text-right text-slate-400">
                        {f.dropped ? "dropped" : ""}
                        {!f.fitsWindow ? " window-miss" : ""}
                        {f.deadlineHit === false ? " deadline-miss" : ""}
                        {f.crcUndetected ? " crc-escape" : ""}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <div className="text-xs text-slate-400">Sample frames</div>
                <div className="bg-slate-950/40 border border-slate-800 rounded p-2 max-h-48 overflow-auto text-xs space-y-1">
                  {result.frames.slice(0, 10).map((f, idx) => (
                    <div key={`${f.flow}-${f.cycle}-sample-${idx}`} className="flex justify-between gap-2">
                      <span>
                        {f.flow} @ {f.sentAtNs.toFixed(0)} ns → {f.e2eLatencyNs ?? "—"} ns
                      </span>
                      <span className="text-slate-400">
                        window={f.window ?? "none"}, deadline={f.deadlineHit === false ? "miss" : "ok"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
