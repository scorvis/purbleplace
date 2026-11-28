import React, { useState } from 'react';
import { Compass, Maximize2, Minimize2 } from 'lucide-react';
import type { RemotePlayerInfo, VillageMapPoi } from '../game/types';

interface VillageMiniMapProps {
  playerPos: { x: number; z: number; yaw: number };
  pois: VillageMapPoi[];
  remotePlayers?: RemotePlayerInfo[];
  localPlayerId?: string | null;
}

export const VillageMiniMap: React.FC<VillageMiniMapProps> = ({
  playerPos,
  pois,
  remotePlayers = [],
  localPlayerId = null,
}) => {
  const [fullView, setFullView] = useState(false);
  const [hoveredPoi, setHoveredPoi] = useState<VillageMapPoi | null>(null);

  const size = 224;
  const half = size / 2;
  // Radar mode focuses around the player so every nearby house & building label stays legible.
  // Full Village mode zooms out to show the entire valley (farm, station, airfield, park, all 16 houses).
  const scale = fullView ? 1.48 : 2.65;
  const centerX = fullView ? -6 : playerPos.x;
  const centerZ = fullView ? -2 : playerPos.z;

  const toSvg = (wx: number, wz: number) => ({
    x: half + (wx - centerX) * scale,
    y: half + (wz - centerZ) * scale,
  });

  const playerSvg = toSvg(playerPos.x, playerPos.z);
  // Forward in 3D is (-sin(yaw), -cos(yaw)); SVG +X is +worldX, +Y is +worldZ
  const headingDeg = (-playerPos.yaw * 180) / Math.PI;

  const plaza = toSvg(0, 0);
  const farmPatch = toSvg(-55.5, 14.0);
  const parkPatch = toSvg(21.0, 20.6);
  const runway = toSvg(-23.5, -20.5);
  const railLeft = toSvg(-85, -44.0);
  const railRight = toSvg(85, -44.0);
  const nsTop = toSvg(0, -57);
  const nsBot = toSvg(0, 57);
  const ewLeft = toSvg(-69, 0);
  const ewRight = toSvg(69, 0);
  const farmLaneTop = toSvg(-51.5, 0);
  const farmLaneBot = toSvg(-51.5, 28);

  return (
    <div className="pointer-events-auto fixed right-4 bottom-4 z-10 flex flex-col items-center gap-1.5 select-none">
      {/* Top tiny caption / hovered POI readout */}
      <div className="flex items-center gap-1.5 rounded-lg bg-slate-900/90 px-2.5 py-1 text-[11px] font-semibold text-white shadow-lg border border-white/15">
        <Compass className="h-3.5 w-3.5 text-amber-300 shrink-0" />
        <span className="max-w-[165px] truncate">
          {hoveredPoi ? hoveredPoi.name : fullView ? 'Purble Valley Map' : 'Village Radar'}
        </span>
        <button
          type="button"
          onClick={() => setFullView((v) => !v)}
          className="ml-1 inline-flex items-center gap-0.5 rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-200 hover:bg-white/25 cursor-pointer"
          title={fullView ? 'Switch to Player Radar' : 'Zoom Out to Full Village'}
        >
          {fullView ? (
            <>
              <Minimize2 className="h-2.5 w-2.5" />
              Radar
            </>
          ) : (
            <>
              <Maximize2 className="h-2.5 w-2.5" />
              All
            </>
          )}
        </button>
      </div>

      {/* Circular 2D Mini-Map */}
      <div
        className="relative h-56 w-56 rounded-full border-4 border-slate-900/90 bg-[#dcfce7] shadow-2xl overflow-hidden ring-2 ring-white/80"
        aria-label="Village 2D Mini-Map"
      >
        <svg
          viewBox={`0 0 ${size} ${size}`}
          className="h-full w-full block"
          onMouseLeave={() => setHoveredPoi(null)}
        >
          <defs>
            <clipPath id="minimap-circle-clip">
              <circle cx={half} cy={half} r={half} />
            </clipPath>
          </defs>

          <g clipPath="url(#minimap-circle-clip)">
            {/* Grass Meadow Base */}
            <rect x={0} y={0} width={size} height={size} fill="#d9f99d" />

            {/* Farmland Soil Patch */}
            <rect
              x={farmPatch.x - 16 * scale}
              y={farmPatch.y - 16 * scale}
              width={32 * scale}
              height={32 * scale}
              rx={4 * scale}
              fill="#e7cba9"
              stroke="#b45309"
              strokeWidth={1}
              strokeOpacity={0.35}
            />

            {/* Children's Park Lawn */}
            <circle
              cx={parkPatch.x}
              cy={parkPatch.y}
              r={10.5 * scale}
              fill="#86efac"
              stroke="#16a34a"
              strokeWidth={1}
              strokeOpacity={0.4}
            />

            {/* Village Airfield Tarmac Runway */}
            <rect
              x={runway.x - 10.5 * scale}
              y={runway.y - 2.3 * scale}
              width={21 * scale}
              height={4.6 * scale}
              rx={1.5}
              fill="#475569"
            />
            <line
              x1={runway.x - 9 * scale}
              y1={runway.y}
              x2={runway.x + 9 * scale}
              y2={runway.y}
              stroke="#f8fafc"
              strokeWidth={1}
              strokeDasharray="3,2"
            />

            {/* North Railway Track */}
            <line
              x1={railLeft.x}
              y1={railLeft.y}
              x2={railRight.x}
              y2={railRight.y}
              stroke="#334155"
              strokeWidth={Math.max(2, 1.4 * scale)}
            />
            <line
              x1={railLeft.x}
              y1={railLeft.y}
              x2={railRight.x}
              y2={railRight.y}
              stroke="#cbd5e1"
              strokeWidth={Math.max(1, 0.7 * scale)}
              strokeDasharray="2,3"
            />

            {/* Outer & Inner Ring Roads */}
            <circle
              cx={plaza.x}
              cy={plaza.y}
              r={37.4 * scale}
              fill="none"
              stroke="#64748b"
              strokeWidth={Math.max(2.6, 3.4 * scale)}
            />
            <circle
              cx={plaza.x}
              cy={plaza.y}
              r={23.2 * scale}
              fill="none"
              stroke="#64748b"
              strokeWidth={Math.max(2.6, 3.4 * scale)}
            />

            {/* North-South & East-West Boulevards + Farm Lane */}
            <line
              x1={nsTop.x}
              y1={nsTop.y}
              x2={nsBot.x}
              y2={nsBot.y}
              stroke="#64748b"
              strokeWidth={Math.max(2.6, 3.4 * scale)}
            />
            <line
              x1={ewLeft.x}
              y1={ewLeft.y}
              x2={ewRight.x}
              y2={ewRight.y}
              stroke="#64748b"
              strokeWidth={Math.max(2.6, 3.4 * scale)}
            />
            <line
              x1={farmLaneTop.x}
              y1={farmLaneTop.y}
              x2={farmLaneBot.x}
              y2={farmLaneBot.y}
              stroke="#b68d5c"
              strokeWidth={Math.max(2.2, 3.0 * scale)}
            />

            {/* Central Cobblestone Plaza */}
            <circle
              cx={plaza.x}
              cy={plaza.y}
              r={15.2 * scale}
              fill="#f1f5f9"
              stroke="#94a3b8"
              strokeWidth={1.2}
            />
            {/* Plaza Fountain */}
            <circle cx={plaza.x} cy={plaza.y} r={Math.max(2, 1.8 * scale)} fill="#38bdf8" />

            {/* Buildings, Centers & Named Houses */}
            {pois.map((poi) => {
              const p = toSvg(poi.x, poi.z);
              const distFromCenter = Math.hypot(p.x - half, p.y - half);
              if (distFromCenter > half - 4) return null;

              const isHouse = poi.kind === 'house';
              const isExchange = poi.kind === 'exchange';
              const isMajor =
                poi.kind === 'bakery' ||
                poi.kind === 'bookshop' ||
                poi.kind === 'exchange' ||
                poi.kind === 'hospital' ||
                poi.kind === 'social' ||
                poi.kind === 'park' ||
                poi.kind === 'station' ||
                poi.kind === 'airfield' ||
                poi.kind === 'farm';

              const showLabel =
                hoveredPoi?.id === poi.id ||
                (!fullView && distFromCenter < half - 18) ||
                (fullView && isMajor);

              const r = isHouse ? 3.4 : 4.8;
              // Strip long suffixes only in tight Full View so labels stay clean
              const displayLabel =
                fullView && poi.name.length > 16
                  ? poi.name
                      .replace(' Bakery', '')
                      .replace(' Book Shop', '')
                      .replace(' Square', '')
                      .replace('Purble ', '')
                  : poi.name;

              return (
                <g
                  key={poi.id}
                  transform={`translate(${p.x}, ${p.y})`}
                  onMouseEnter={() => setHoveredPoi(poi)}
                  className="cursor-pointer"
                >
                  {isHouse ? (
                    <rect
                      x={-r}
                      y={-r}
                      width={r * 2}
                      height={r * 2}
                      rx={1.2}
                      fill={poi.color}
                      stroke="#0f172a"
                      strokeWidth={0.9}
                    />
                  ) : isExchange ? (
                    <>
                      <circle
                        cx={0}
                        cy={0}
                        r={r + 0.6}
                        fill="#f59e0b"
                        stroke="#0f172a"
                        strokeWidth={1.3}
                      />
                      <text
                        x={0}
                        y={2.4}
                        textAnchor="middle"
                        fontSize={6.8}
                        fontWeight={800}
                        fill="#0f172a"
                        style={{ pointerEvents: 'none' }}
                      >
                        $
                      </text>
                    </>
                  ) : (
                    <circle
                      cx={0}
                      cy={0}
                      r={r}
                      fill={poi.color}
                      stroke="#ffffff"
                      strokeWidth={1.3}
                    />
                  )}
                  {showLabel && (
                    <text
                      x={0}
                      y={-r - 2.5}
                      textAnchor="middle"
                      fontSize={isHouse ? 7.2 : 8}
                      fontWeight={isHouse ? 600 : 700}
                      fill="#0f172a"
                      stroke="#ffffff"
                      strokeWidth={2.2}
                      paintOrder="stroke"
                      style={{ pointerEvents: 'none' }}
                    >
                      {displayLabel}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Live Remote Room Friends in the Village */}
            {remotePlayers
              .filter((rp) => rp.id !== localPlayerId && rp.mode === 'town')
              .map((rp) => {
                const p = toSvg(rp.x, rp.z);
                const distFromCenter = Math.hypot(p.x - half, p.y - half);
                if (distFromCenter > half - 4) return null;
                const col = `#${rp.avatar.skinColor.toString(16).padStart(6, '0')}`;
                return (
                  <g key={rp.id} transform={`translate(${p.x}, ${p.y})`}>
                    <circle
                      cx={0}
                      cy={0}
                      r={4.2}
                      fill={col}
                      stroke="#ffffff"
                      strokeWidth={1.6}
                    />
                    <text
                      x={0}
                      y={-6.5}
                      textAnchor="middle"
                      fontSize={7.6}
                      fontWeight={700}
                      fill="#0f172a"
                      stroke="#ffffff"
                      strokeWidth={2.2}
                      paintOrder="stroke"
                      style={{ pointerEvents: 'none' }}
                    >
                      {rp.name}
                    </text>
                  </g>
                );
              })}

            {/* Live Player Arrow + View Cone */}
            <g transform={`translate(${playerSvg.x}, ${playerSvg.y}) rotate(${headingDeg})`}>
              <path
                d="M 0 0 L -11 -22 A 24 24 0 0 1 11 -22 Z"
                fill="rgba(37, 99, 235, 0.24)"
              />
              <polygon
                points="0,-7.5 5.2,5.5 0,2.8 -5.2,5.5"
                fill="#2563eb"
                stroke="#ffffff"
                strokeWidth={1.4}
              />
            </g>
          </g>
        </svg>

        {/* Compass Cardinal Letters inside bezel */}
        <span className="pointer-events-none absolute top-1 left-1/2 -translate-x-1/2 rounded bg-slate-900/75 px-1 text-[9px] font-bold text-amber-300">
          N
        </span>
        <span className="pointer-events-none absolute bottom-1 left-1/2 -translate-x-1/2 rounded bg-slate-900/65 px-1 text-[9px] font-bold text-white">
          S
        </span>
        <span className="pointer-events-none absolute left-1 top-1/2 -translate-y-1/2 rounded bg-slate-900/65 px-1 text-[9px] font-bold text-white">
          W
        </span>
        <span className="pointer-events-none absolute right-1 top-1/2 -translate-y-1/2 rounded bg-slate-900/65 px-1 text-[9px] font-bold text-white">
          E
        </span>
      </div>
    </div>
  );
};
