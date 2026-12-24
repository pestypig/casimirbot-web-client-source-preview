import React from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Example = {
  label: string;
  command: string;
};

const examples: Example[] = [
  {
    label: "Process a folder",
    command: "python tools/remove_bg_edges.py --input ./input_pngs --output ./output_pngs",
  },
  {
    label: "Feather + stronger morphology",
    command: "python tools/remove_bg_edges.py --input ./input_pngs --output ./output_pngs --morph 9 --feather 2.0",
  },
  {
    label: "Manual Canny thresholds",
    command: "python tools/remove_bg_edges.py --input ./input_pngs --output ./output_pngs --canny-low 30 --canny-high 120",
  },
  {
    label: "Cleaner edges with GrabCut",
    command: "python tools/remove_bg_edges.py --input ./input_pngs --output ./output_pngs --method grabcut --feather 1.5",
  },
  {
    label: "Save debug masks",
    command: "python tools/remove_bg_edges.py --input ./input_pngs --output ./output_pngs --save-mask",
  },
];

function CodeBlock({ value }: { value: string }) {
  return (
    <pre className="mt-1 overflow-x-auto rounded-md bg-slate-900 px-3 py-2 font-mono text-xs text-slate-100 ring-1 ring-white/5">
      {value}
    </pre>
  );
}

import type {z} from "zod";
import {imageParameters,type imageSettings} from "@shared/panel-steps";
import {ImageParameterSummary} from "./ImageParameterSummary";

export default function RemoveBgEdgesPanel({initial,onLocalResult,expiresAt}:{expiresAt?:number;initial?:z.infer<typeof imageSettings>;onLocalResult?:(ready:boolean)=>void} = {}) {
  const compact=expiresAt!==undefined;
  const uploadId = React.useId();
  const [file, setFile] = React.useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  const [resultUrl, setResultUrl] = React.useState<string | null>(null);
  const [status, setStatus] = React.useState<string | null>(null);
  const [isLoading, setIsLoading] = React.useState(false);
  const [method, setMethod] = React.useState<"largest-contour" | "grabcut">(initial?.method ?? "largest-contour");
  const [morph, setMorph] = React.useState(initial?.morph ?? 15);
  const [feather, setFeather] = React.useState(initial?.feather ?? 1);
  const [blur, setBlur] = React.useState(initial?.blur ?? 3);
  const [sigma, setSigma] = React.useState(initial?.sigma ?? 0.2);
  const [cannyLow, setCannyLow] = React.useState<string>(initial ? String(initial.cannyLow ?? "") : "20");
  const [cannyHigh, setCannyHigh] = React.useState<string>(initial ? String(initial.cannyHigh ?? "") : "80");
  const [grabcutBorder, setGrabcutBorder] = React.useState(initial?.grabcutBorder ?? 12);
  const [invert, setInvert] = React.useState(initial?.invert ?? false);

  const active=React.useRef<AbortController | null>(null);
  React.useEffect(()=>()=>active.current?.abort(),[]);
  React.useEffect(()=>()=>{if(previewUrl) URL.revokeObjectURL(previewUrl);},[previewUrl]);
  React.useEffect(()=>()=>{if(resultUrl) URL.revokeObjectURL(resultUrl);},[resultUrl]);
  const effective=React.useMemo(()=>{
    try {
      return imageParameters({method,morph,feather,blur,sigma,grabcutBorder,invert,
        cannyLow:cannyLow===""?null:Number(cannyLow),cannyHigh:cannyHigh===""?null:Number(cannyHigh)});
    } catch {return null;}
  },[method,morph,feather,blur,sigma,grabcutBorder,invert,cannyLow,cannyHigh]);

  function clearResult(){
    setResultUrl(null);
    setStatus(null);
    onLocalResult?.(false);
  }
  function onFileSelect(incoming?:File|null) {
    setFile(incoming??null);
    setPreviewUrl(incoming ? URL.createObjectURL(incoming) : null);
  }

  async function handleProcess() {
    if (!file || !effective || active.current) return;
    if(expiresAt!==undefined && Date.now()>=expiresAt) {
      setStatus("Request expired. No image was sent.");
      return;
    }
    const request=new AbortController();
    active.current=request;
    setIsLoading(true);
    onLocalResult?.(false);
    setStatus("Processing…");
    setResultUrl(null);
    try {
      const form = new FormData();
      form.append("image", file);
      for(const [key,value] of Object.entries(effective.parameters)) {
        if(value!==null) form.append(key,typeof value==="boolean" ? (value?"1":"0") : String(value));
      }
      const res = await fetch("/api/tools/remove-bg-edges", {
        method: "POST",
        body: form,
        signal: request.signal,
      });
      if (!res.ok) {
        const payload = await res.json().catch(() => ({}));
        const message = typeof payload?.message === "string" ? payload.message : "Background removal failed.";
        throw new Error(message);
      }
      const blob = await res.blob();
      if(request.signal.aborted) return;
      if(blob.type!=="image/png" || !blob.size) throw Error("The service did not return a PNG.");
      const url = URL.createObjectURL(blob);
      setResultUrl(url);
      onLocalResult?.(true);
      setStatus("Done. Download or right-click → Save as PNG.");
    } catch (err: unknown) {
      if(request.signal.aborted) return;
      const message = err instanceof Error ? err.message : "Background removal failed.";
      setStatus(message);
    } finally {
      active.current=null;
      if(!request.signal.aborted) setIsLoading(false);
    }
  }

  function applyPreset(kind: "badge" | "grabcut") {
    clearResult();
    setMethod(kind==="badge"?"largest-contour":"grabcut");
    setBlur(3);
    setSigma(0.2);
    setMorph(15);
    setFeather(1);
    setCannyLow("20");
    setCannyHigh("80");
    setGrabcutBorder(12);
    setInvert(false);
  }

  return (
    <div className={compact?"w-full text-slate-50":"h-full w-full overflow-auto bg-slate-950/90 p-4 text-slate-50"}>
      {!compact && <div className="mb-4 flex flex-col gap-2">
        <div className="text-[11px] uppercase tracking-[0.18em] text-cyan-300">PNG edge cutter</div>
        <div className="flex flex-wrap items-baseline gap-2">
          <h1 className="text-xl font-semibold text-white">remove_bg_edges.py</h1>
          <Badge variant="secondary" className="bg-emerald-900/50 text-emerald-100">
            tools/remove_bg_edges.py
          </Badge>
        </div>
        <p className="max-w-3xl text-sm text-slate-300">
          Batch background removal for PNGs: edge mask ➜ filled contour ➜ transparent output. Switch between a fast
          largest-contour pass or a GrabCut refinement when hair/fur needs cleaner borders.
        </p>
        <div className="flex flex-wrap gap-2">
          <Badge variant="outline" className="border-slate-700 text-slate-200">
            Mode: largest-contour (default)
          </Badge>
          <Badge variant="outline" className="border-slate-700 text-slate-200">
            Mode: grabcut (refines edge mask)
          </Badge>
        </div>
      </div>}

      <div className={compact?"grid grid-cols-1 gap-2":"grid gap-3 lg:grid-cols-[1.1fr_0.9fr]"}>
        <Card className="border-slate-800/80 bg-slate-900/70">
          {!compact && <CardHeader>
            <CardTitle className="text-base text-white">Choose a PNG</CardTitle>
            <CardDescription className="text-slate-300">
              Choose a PNG. Remove background sends it to the server, which runs <code className="rounded bg-slate-800 px-1 py-[1px] text-[11px]">remove_bg_edges.py</code>, and returns a
              transparent PNG.
            </CardDescription>
          </CardHeader>}
          <CardContent className={compact?"space-y-3 p-2":"space-y-4"}>
            <fieldset disabled={isLoading} onChange={clearResult} className="min-w-0 space-y-4">
              <label
                htmlFor={uploadId}
                className="flex cursor-pointer focus-within:ring-2 focus-within:ring-cyan-400 flex-col items-center justify-center rounded-lg border border-dashed border-slate-700 bg-slate-900/60 px-4 py-6 text-center transition hover:border-cyan-500/60 hover:bg-slate-900"
              >
                <div className="text-sm font-semibold text-slate-100">Choose a PNG</div>
                <div className="mt-1 max-w-full break-all text-xs text-slate-400">{file ? file.name : "No file selected"}</div>
                <Input
                  id={uploadId}
                  type="file"
                  accept=".png,image/png"
                  className="sr-only"
                  onChange={(e) => onFileSelect(e.target.files?.[0] ?? null)}
                />
              </label>

              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-200">
                <span className="text-slate-400">Presets:</span>
                <Button
                  variant="secondary"
                  size="sm"
                  className="bg-slate-800 text-slate-100 hover:bg-slate-700"
                  type="button"
                  onClick={() => applyPreset("badge")}
                >
                  Badge (auto)
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  className="bg-slate-800 text-slate-100 hover:bg-slate-700"
                  type="button"
                  onClick={() => applyPreset("grabcut")}
                >
                  GrabCut refine
                </Button>
              </div>

              <div className="grid gap-3" style={{gridTemplateColumns:"repeat(auto-fit,minmax(min(100%, 9rem),1fr))"}}>
                <div className="space-y-1">
                  <Label className="text-xs text-slate-300" htmlFor={uploadId+"-method"}>
                    Mode
                  </Label>
                  <select
                    id={uploadId+"-method"}
                    className="w-full rounded-md border border-slate-700 bg-slate-900 px-2 py-2 text-sm text-slate-100 shadow-sm outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500"
                    value={method}
                    onChange={(e) => setMethod(e.target.value === "grabcut" ? "grabcut" : "largest-contour")}
                  >
                    <option value="largest-contour">Largest contour (fast)</option>
                    <option value="grabcut">GrabCut refine</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-slate-300" htmlFor={uploadId+"-morph"}>
                    Morph kernel
                  </Label>
                  <Input
                    id={uploadId+"-morph"}
                    type="number"
                    min={3}
                    max={255}
                    step={2}
                    value={morph}
                    onChange={(e) => setMorph(Number(e.target.value) || 0)}
                    className="w-full border-slate-700 bg-slate-900 text-sm text-slate-100"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-slate-300" htmlFor={uploadId+"-feather"}>
                    Feather (sigma)
                  </Label>
                  <Input
                    id={uploadId+"-feather"}
                    type="number"
                    min={0}
                    max={10}
                    step={0.5}
                    value={feather}
                    onChange={(e) => setFeather(Number(e.target.value) || 0)}
                    className="w-full border-slate-700 bg-slate-900 text-sm text-slate-100"
                  />
                </div>
              </div>

              <div className="grid gap-3" style={{gridTemplateColumns:"repeat(auto-fit,minmax(min(100%, 9rem),1fr))"}}>
                <div className="space-y-1">
                  <Label className="text-xs text-slate-300" htmlFor={uploadId+"-blur"}>
                    Blur (Gaussian k)
                  </Label>
                  <Input
                    id={uploadId+"-blur"}
                    type="number"
                    min={1}
                    max={25}
                    step={1}
                    value={blur}
                    onChange={(e) => setBlur(Number(e.target.value) || 0)}
                    className="w-full border-slate-700 bg-slate-900 text-sm text-slate-100"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-slate-300" htmlFor={uploadId+"-sigma"}>
                    Auto-Canny sigma
                  </Label>
                  <Input
                    id={uploadId+"-sigma"}
                    type="number"
                    min={0}
                    max={1}
                    step={0.05}
                    value={sigma}
                    onChange={(e) => setSigma(Number(e.target.value) || 0)}
                    className="w-full border-slate-700 bg-slate-900 text-sm text-slate-100"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-slate-300" htmlFor={uploadId+"-invert"}>
                    Mask polarity
                  </Label>
                  <div className="flex items-center gap-2 text-sm text-slate-200">
                    <input
                      id={uploadId+"-invert"}
                      type="checkbox"
                      className="h-4 w-4 rounded border-slate-600 bg-slate-900"
                      checked={invert}
                      onChange={(e) => setInvert(e.target.checked)}
                    />
                    <span>Invert (keep the other side)</span>
                  </div>
                </div>
              </div>

              <div className="grid gap-3" style={{gridTemplateColumns:"repeat(auto-fit,minmax(min(100%, 9rem),1fr))"}}>
                <div className="space-y-1">
                  <Label className="text-xs text-slate-300" htmlFor={uploadId+"-canny-low"}>
                    Canny low
                  </Label>
                  <Input
                    id={uploadId+"-canny-low"}
                    type="number"
                    min={0}
                    max={255}
                    step={5}
                    value={cannyLow}
                    onChange={(e) => setCannyLow(e.target.value)}
                    placeholder="auto"
                    className="w-full border-slate-700 bg-slate-900 text-sm text-slate-100"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-slate-300" htmlFor={uploadId+"-canny-high"}>
                    Canny high
                  </Label>
                  <Input
                    id={uploadId+"-canny-high"}
                    type="number"
                    min={0}
                    max={255}
                    step={5}
                    value={cannyHigh}
                    onChange={(e) => setCannyHigh(e.target.value)}
                    placeholder="auto"
                    className="w-full border-slate-700 bg-slate-900 text-sm text-slate-100"
                  />
                </div>
                {method === "grabcut" && (
                  <div className="space-y-1">
                    <Label className="text-xs text-slate-300" htmlFor={uploadId+"-border"}>
                      GrabCut border (px)
                    </Label>
                    <Input
                      id={uploadId+"-border"}
                      type="number"
                      min={0}
                      max={64}
                      step={1}
                      value={grabcutBorder}
                      onChange={(e) => setGrabcutBorder(Number(e.target.value) || 0)}
                      className="w-full border-slate-700 bg-slate-900 text-sm text-slate-100"
                    />
                  </div>
                )}
              </div>

            </fieldset>
            {effective ? <ImageParameterSummary result={effective}/> :
              <p role="alert">Check the number ranges. Set both Canny thresholds with low at or below high, or clear both for automatic detection.</p>}
            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={() => void handleProcess()} disabled={isLoading || !file || !effective} className="bg-cyan-600 hover:bg-cyan-500">
                {isLoading ? "Processing…" : "Remove background"}
              </Button>
              {status && <div className="text-sm text-slate-300">{status}</div>}
            </div>
            <div className="text-xs text-slate-400">
              Tip for your badge: try blur 3, sigma 0.2, morph 15, Canny 20/80, feather 1.0; if edges still bleed, switch to GrabCut and set border to 12.
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-800/80 bg-slate-900/70">
          {!compact && <CardHeader>
            <CardTitle className="text-base text-white">Preview</CardTitle>
            <CardDescription className="text-slate-300">
              Original on the left, output on the right. Right-click the result to save.
            </CardDescription>
          </CardHeader>}
          <CardContent className={compact?"grid grid-cols-2 gap-2 p-2":"grid grid-cols-2 gap-3"}>
            <div className="flex flex-col gap-2">
              <div className="text-xs uppercase tracking-wide text-slate-400">Input</div>
              <div className="flex h-48 items-center justify-center overflow-hidden rounded-md border border-slate-800 bg-slate-950">
                {previewUrl ? (
                  <img src={previewUrl} alt="input preview" className="max-h-full max-w-full object-contain" />
                ) : (
                  <div className="text-xs text-slate-500">Pick a PNG to preview</div>
                )}
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <div className="text-xs uppercase tracking-wide text-slate-400">Result</div>
              <div className="flex h-48 items-center justify-center overflow-hidden rounded-md border border-slate-800 bg-slate-950">
                {resultUrl ? (
                  <img src={resultUrl} alt="output preview" className="max-h-full max-w-full object-contain" />
                ) : (
                  <div className="text-xs text-slate-500">Process to see the cutout</div>
                )}
              </div>
              {resultUrl && (
                <div className="flex items-center justify-end">
                  <a
                    href={resultUrl}
                    download={file?.name ? `${file.name.replace(/\.png$/i, "")}_cutout.png` : "cutout.png"}
                    className="text-xs font-semibold text-cyan-300 hover:text-cyan-100"
                  >
                    Download PNG
                  </a>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {!compact && <>
      <div className="grid gap-3 md:grid-cols-2">
        <Card className="border-slate-800/80 bg-slate-900/70">
          <CardHeader>
            <CardTitle className="text-base text-white">Install deps</CardTitle>
            <CardDescription className="text-slate-300">
              Uses OpenCV + NumPy. Install once in your Python env.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <CodeBlock value="pip install opencv-python numpy" />
          </CardContent>
        </Card>

        <Card className="border-slate-800/80 bg-slate-900/70">
          <CardHeader>
            <CardTitle className="text-base text-white">Inputs & outputs</CardTitle>
            <CardDescription className="text-slate-300">
              Accepts a PNG file or directory; writes PNGs with alpha to the output folder. Use{" "}
              <code className="rounded bg-slate-800 px-1 py-[1px] text-[11px]">--glob</code> to filter when pointing at a
              directory.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm text-slate-200">
            <div>Edge flow: grayscale → blur → Canny → morphology → largest contour fill.</div>
            <div>GrabCut refines that mask (probable FG/BG, eroded sure-FG, border forced to BG).</div>
            <div>Alpha keeps any existing transparency instead of re-opaquing transparent pixels.</div>
          </CardContent>
        </Card>
      </div>

      <Card className="mt-3 border-slate-800/80 bg-slate-900/70">
        <CardHeader>
          <CardTitle className="text-base text-white">Quick commands</CardTitle>
          <CardDescription className="text-slate-300">
            Swap paths as needed; works on single files or batches.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {examples.map((example) => (
            <div key={example.label}>
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-300">{example.label}</div>
              <CodeBlock value={example.command} />
            </div>
          ))}
        </CardContent>
      </Card>

      <Card className="mt-3 border-slate-800/80 bg-slate-900/70">
        <CardHeader>
          <CardTitle className="text-base text-white">Notes</CardTitle>
          <CardDescription className="text-slate-300">
            Tweaks that usually fix haloing or edge gaps.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-slate-200">
          <ul className="space-y-1 list-disc pl-5 marker:text-cyan-300">
            <li>Boost <code className="rounded bg-slate-800 px-1 py-[1px] text-[11px]">--morph</code> when edges break.</li>
            <li>Feather with a small sigma (e.g., <code className="rounded bg-slate-800 px-1 py-[1px] text-[11px]">--feather 1.5</code>) to calm jaggies.</li>
            <li>Clamp Canny manually if the auto thresholds feel too timid or too loud.</li>
            <li>GrabCut + <code className="rounded bg-slate-800 px-1 py-[1px] text-[11px]">--grabcut-border</code> helps if subjects touch the frame edge.</li>
            <li>Flip the mask if you kept background by mistake with <code className="rounded bg-slate-800 px-1 py-[1px] text-[11px]">--invert</code>.</li>
          </ul>
        </CardContent>
      </Card>
      </>}
    </div>
  );
}
