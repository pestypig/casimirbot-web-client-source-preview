// client/src/components/DeepMixingSolarView.tsx
import React, { useMemo } from "react";
import SolarMap from "./SolarMap";
import {SolarEvidenceStatus} from './SolarEvidenceStatus';

type Props = {
  ringSegments?: number;
  phasingMarkers?: number;
  routeIds?: string[];
};

import { solarRing } from "@shared/panel-solar-ring";

export function DeepMixingSolarView({
  ringSegments = 720,
  phasingMarkers = 12,
  routeIds = ["SUN"],
}: Props) {
  const poly = useMemo(() => solarRing(ringSegments, phasingMarkers), [ringSegments, phasingMarkers]);

  return (
    <div className="space-y-2">
    <SolarEvidenceStatus kind="Illustration" availability="Available"
      provenance="Local route controls and fixed 0.70 solar-radius tachocline convention; no observed frame or MESA run."
      quantity="Drawn route and tachocline ring, not a conservative hydrogen/helium transport field."
      coordinates="Solar-System AU display with magnified schematic ring; not a registered Carrington scene."
      processing="Local polyline and markers."
      uncertainty="No calibrated transport or positional uncertainty."
      reproduction="Regenerate from the component inputs; no retained model artifact."
      limitations="Mission schematic only. It neither measures a solar flow nor demonstrates feasible core refuelling." />
    <SolarMap
      fitToIds={["SUN", "MERCURY", "VENUS", "EARTH", "MARS"]}
      backgroundPolylineAU={poly}
      backgroundPolylineStyle={{ stroke: "#f8c15c", width: 1.5, dash: [6, 4] }}
      backgroundPolylineGain={180}
      routeIds={routeIds}
      height={320}
    />
    </div>
  );
}

export default DeepMixingSolarView;
