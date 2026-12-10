import React, { useEffect, useRef } from 'react';
import { Lang, Mod3SubView } from '../i18n';

export interface FrozenVectorSnapshot {
  posAngleRad: number; // position angle on circle (math angle, 0=East, CCW)
  velAngleDeg: number; // tangent velocity direction angle (deg)
  speed: number;
}

interface Module3CanvasProps {
  lang: Lang;
  subView: Mod3SubView;
  carSpeed: number; // 2 to 25 m/s
  trackRadius: number; // 15 to 50 m
  showAccel: boolean;
  isPlaying: boolean;
  frozenSnapshot: FrozenVectorSnapshot | null;
  liveAngleRef: React.MutableRefObject<number>; // math position angle (radians)
  onLiveAngleTick: (velAngleDeg: number, posAngleRad: number) => void;
  roundTripTime: number; // 0 to 2.0 hours
}

function drawVectorArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  lineWidth = 3.2,
  headSize = 11,
  glowColor?: string
) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 3) return;
  const ang = Math.atan2(dy, dx);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (glowColor) {
    ctx.strokeStyle = glowColor;
    ctx.lineWidth = lineWidth + 6;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2 - Math.cos(ang) * (headSize * 0.7), y2 - Math.sin(ang) * (headSize * 0.7));
    ctx.stroke();
  }

  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2 - Math.cos(ang) * (headSize * 0.65), y2 - Math.sin(ang) * (headSize * 0.65));
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - headSize * Math.cos(ang - Math.PI / 6), y2 - headSize * Math.sin(ang - Math.PI / 6));
  ctx.lineTo(x2 - headSize * Math.cos(ang + Math.PI / 6), y2 - headSize * Math.sin(ang + Math.PI / 6));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawTopDownCar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  headingCanvasRad: number,
  bodyColor: string,
  alpha = 1
) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.rotate(headingCanvasRad);

  // Soft shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 20, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  // Wheels
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(-13, -11, 8, 3.5);
  ctx.fillRect(6, -11, 8, 3.5);
  ctx.fillRect(-13, 7.5, 8, 3.5);
  ctx.fillRect(6, 7.5, 8, 3.5);

  // Sleek Sports Car Body
  ctx.fillStyle = bodyColor;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(-18, -9, 36, 18, [6, 9, 9, 6]);
  ctx.fill();
  ctx.stroke();

  // Windshield & Roof Cockpit
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.roundRect(-8, -6.2, 16, 12.4, 4);
  ctx.fill();
  ctx.fillStyle = '#bae6fd';
  ctx.beginPath();
  ctx.roundRect(1, -5.2, 6, 10.4, 2.5);
  ctx.fill();

  // Headlights
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(15, -6.5, 3, 3.5);
  ctx.fillRect(15, 3, 3, 3.5);

  ctx.restore();
}

export const Module3Canvas: React.FC<Module3CanvasProps> = ({
  lang,
  subView,
  carSpeed,
  trackRadius,
  showAccel,
  isPlaying,
  frozenSnapshot,
  liveAngleRef,
  onLiveAngleTick,
  roundTripTime,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef({
    lang,
    subView,
    carSpeed,
    trackRadius,
    showAccel,
    isPlaying,
    frozenSnapshot,
    roundTripTime,
    onLiveAngleTick,
  });
  propsRef.current = {
    lang,
    subView,
    carSpeed,
    trackRadius,
    showAccel,
    isPlaying,
    frozenSnapshot,
    roundTripTime,
    onLiveAngleTick,
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();
    let lastReportTime = 0;

    const drawCircularRig = (width: number, height: number, dt: number, now: number) => {
      const {
        lang: L,
        carSpeed: v,
        trackRadius: R,
        showAccel: showAc,
        isPlaying: playing,
        frozenSnapshot: snap,
        onLiveAngleTick: reportTick,
      } = propsRef.current;

      // Angular speed omega = v / R, slightly time-dilated so students clearly read rotating tangent
      const omegaVisual = (v / R) * 1.9;
      if (playing) {
        liveAngleRef.current = (liveAngleRef.current + omegaVisual * dt) % (Math.PI * 2);
      }

      const phi = liveAngleRef.current; // math angle (0=East, CCW positive)
      const velAngleRad = (phi + Math.PI / 2) % (Math.PI * 2);
      const velAngleDeg = ((velAngleRad * 180) / Math.PI + 360) % 360;

      // Throttled live readout sync (~20Hz) for ultra-smooth React telemetry without heavy re-renders
      if (now - lastReportTime > 50) {
        lastReportTime = now;
        reportTick(velAngleDeg, phi);
      }

      // Clean blueprint-tinted scientific studio canvas
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, width, height);

      // Subtle gridlines
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 1;
      for (let x = 0; x < width; x += 36) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = 0; y < height; y += 36) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      // Compute Track Geometry (slightly left of center to give roomy space for Top-Right Velocity Compass Inset)
      const compassSize = Math.min(156, Math.max(126, width * 0.22));
      const trackCenterX = width > 620 ? width * 0.41 : width * 0.5;
      const trackCenterY = height * 0.53;
      const maxPixR = Math.min(
        width > 620 ? width * 0.31 : width * 0.36,
        height * 0.36
      );
      // Scale pixel radius gently with trackRadius (15..50m -> 0.58..1.0 * maxPixR)
      const pixR = maxPixR * (0.58 + ((R - 15) / 35) * 0.42);

      // Circular Asphalt Track
      ctx.save();
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 40;
      ctx.beginPath();
      ctx.arc(trackCenterX, trackCenterY, pixR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 34;
      ctx.beginPath();
      ctx.arc(trackCenterX, trackCenterY, pixR, 0, Math.PI * 2);
      ctx.stroke();

      // White dashed lane centerline
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.72)';
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 10]);
      ctx.beginPath();
      ctx.arc(trackCenterX, trackCenterY, pixR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Degree compass marks around outer track rim
      ctx.fillStyle = '#475569';
      ctx.font = '700 10.5px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const cardinals = [
        { deg: 0, label: '0° (E)' },
        { deg: 90, label: '90° (N)' },
        { deg: 180, label: '180° (W)' },
        { deg: 270, label: '270° (S)' },
      ];
      cardinals.forEach((c) => {
        const rad = (c.deg * Math.PI) / 180;
        const lx = trackCenterX + Math.cos(rad) * (pixR + 30);
        const ly = trackCenterY - Math.sin(rad) * (pixR + 30);
        ctx.fillText(c.label, lx, ly);
      });

      // Center Hub O
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(trackCenterX, trackCenterY, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#334155';
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.fillText('O', trackCenterX, trackCenterY + 16);
      ctx.restore();

      // Helper to convert math circle angle -> canvas (x, y)
      const ptAt = (a: number) => ({
        x: trackCenterX + Math.cos(a) * pixR,
        y: trackCenterY - Math.sin(a) * pixR,
      });

      // Scale tangent velocity arrow length proportionally with speed v (42px to 108px)
      const vecLen = 42 + ((v - 2) / 23) * 66;

      // Draw Frozen Snapshot Ghost Car & v⃗₁ if captured
      if (snap) {
        const sPos = ptAt(snap.posAngleRad);
        const sTanRad = snap.posAngleRad + Math.PI / 2;
        const sVecLen = 42 + ((snap.speed - 2) / 23) * 66;
        const sTipX = sPos.x + Math.cos(sTanRad) * sVecLen;
        const sTipY = sPos.y - Math.sin(sTanRad) * sVecLen;

        // Radius line to frozen snapshot
        ctx.strokeStyle = 'rgba(217, 119, 6, 0.35)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(trackCenterX, trackCenterY);
        ctx.lineTo(sPos.x, sPos.y);
        ctx.stroke();
        ctx.setLineDash([]);

        drawTopDownCar(ctx, sPos.x, sPos.y, -sTanRad, '#d97706', 0.55);
        drawVectorArrow(ctx, sPos.x, sPos.y, sTipX, sTipY, '#d97706', 3.2, 10, 'rgba(217,119,6,0.18)');

        ctx.fillStyle = '#b45309';
        ctx.font = '700 12px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('v⃗₁', sTipX + Math.cos(sTanRad) * 14, sTipY - Math.sin(sTanRad) * 14);
      }

      // Live Car Position & Radius Line
      const carPos = ptAt(phi);
      ctx.save();
      ctx.strokeStyle = 'rgba(2, 132, 199, 0.45)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(trackCenterX, trackCenterY);
      ctx.lineTo(carPos.x, carPos.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Radius R label along radius line
      ctx.fillStyle = '#0369a1';
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        `R = ${R} m`,
        (trackCenterX + carPos.x) / 2,
        (trackCenterY + carPos.y) / 2 - 8
      );
      ctx.restore();

      // Glowing Emerald Trail arc behind car
      ctx.save();
      ctx.strokeStyle = 'rgba(5, 150, 105, 0.45)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      // Canvas arc uses clockwise positive angles; math CCW is negative canvas angle
      ctx.arc(trackCenterX, trackCenterY, pixR, -phi + 0.65, -phi, true);
      ctx.stroke();
      ctx.restore();

      // Centripetal Acceleration Vector (pointing inward toward O)
      if (showAc) {
        const ac = (v * v) / R;
        const acLen = Math.min(pixR - 14, Math.max(24, ac * 4.5));
        const inX = carPos.x - Math.cos(phi) * acLen;
        const inY = carPos.y + Math.sin(phi) * acLen;
        drawVectorArrow(ctx, carPos.x, carPos.y, inX, inY, '#e11d48', 2.8, 9, 'rgba(225, 29, 72, 0.16)');
        ctx.fillStyle = '#be123c';
        ctx.font = '700 11px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('a⃗_c', inX - Math.cos(phi) * 14, inY + Math.sin(phi) * 14);
      }

      // Draw Live Sports Car
      drawTopDownCar(ctx, carPos.x, carPos.y, -velAngleRad, '#0284c7', 1);

      // Bold EMERALD TANGENT VELOCITY VECTOR ARROW (v⃗)
      const tipX = carPos.x + Math.cos(velAngleRad) * vecLen;
      const tipY = carPos.y - Math.sin(velAngleRad) * vecLen;
      drawVectorArrow(ctx, carPos.x, carPos.y, tipX, tipY, '#059669', 3.8, 12, 'rgba(5, 150, 105, 0.24)');

      // Right-angle perpendicular symbol between radius and tangent velocity (v⃗ ⊥ R)
      ctx.save();
      const ux = -Math.cos(phi);
      const uy = Math.sin(phi);
      const tx = Math.cos(velAngleRad);
      const ty = -Math.sin(velAngleRad);
      const sq = 10;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(carPos.x + ux * sq, carPos.y + uy * sq);
      ctx.lineTo(carPos.x + ux * sq + tx * sq, carPos.y + uy * sq + ty * sq);
      ctx.lineTo(carPos.x + tx * sq, carPos.y + ty * sq);
      ctx.stroke();
      ctx.restore();

      // Label v⃗ (or v⃗₂ when comparing with frozen v⃗₁)
      ctx.fillStyle = '#065f46';
      ctx.font = '700 12.5px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        snap ? 'v⃗₂' : `v⃗ (${v.toFixed(0)} m/s)`,
        tipX + Math.cos(velAngleRad) * 18,
        tipY - Math.sin(velAngleRad) * 18
      );

      // --- LIVE VELOCITY COMPASS INSET (TOP-RIGHT OF CANVAS) ---
      const pad = 16;
      const boxW = compassSize + 24;
      const boxH = compassSize + 44;
      const bx = width - boxW - pad;
      const by = pad;
      const compCX = bx + boxW / 2;
      const compCY = by + 30 + compassSize / 2;
      const compR = compassSize * 0.43;

      ctx.save();
      // Glassmorphic inset card
      ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(bx, by, boxW, boxH, 14);
      ctx.fill();
      ctx.stroke();

      // Compass header
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 11px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        L === 'bn' ? 'বেগ দিকনির্দেশক কম্পাস' : 'Velocity Vector Compass',
        compCX,
        by + 16
      );

      // Concentric rings
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(compCX, compCY, compR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(compCX, compCY, compR * 0.55, 0, Math.PI * 2);
      ctx.stroke();

      // Crosshairs
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(compCX - compR - 4, compCY);
      ctx.lineTo(compCX + compR + 4, compCY);
      ctx.moveTo(compCX, compCY - compR - 4);
      ctx.lineTo(compCX, compCY + compR + 4);
      ctx.stroke();

      // N/E/S/W tiny labels
      ctx.fillStyle = '#64748b';
      ctx.font = '700 9.5px "JetBrains Mono", monospace';
      ctx.fillText('N', compCX, compCY - compR - 8);
      ctx.fillText('E', compCX + compR + 9, compCY);
      ctx.fillText('S', compCX, compCY + compR + 9);
      ctx.fillText('W', compCX - compR - 9, compCY);

      // Mirror constant magnitude circle
      const mirrorLen = Math.min(compR - 4, 24 + ((v - 2) / 23) * (compR - 28));
      ctx.strokeStyle = 'rgba(5, 150, 105, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.arc(compCX, compCY, mirrorLen, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      const liveTipX = compCX + Math.cos(velAngleRad) * mirrorLen;
      const liveTipY = compCY - Math.sin(velAngleRad) * mirrorLen;

      if (snap) {
        const sTanRad = snap.posAngleRad + Math.PI / 2;
        const snapLen = Math.min(compR - 4, 24 + ((snap.speed - 2) / 23) * (compR - 28));
        const sTipX = compCX + Math.cos(sTanRad) * snapLen;
        const sTipY = compCY - Math.sin(sTanRad) * snapLen;

        // Frozen v⃗₁ in amber
        drawVectorArrow(ctx, compCX, compCY, sTipX, sTipY, '#d97706', 2.8, 8);

        // Difference vector Δv⃗ = v⃗₂ − v⃗₁ in rose!
        if (Math.hypot(liveTipX - sTipX, liveTipY - sTipY) > 6) {
          drawVectorArrow(ctx, sTipX, sTipY, liveTipX, liveTipY, '#e11d48', 2.2, 7);
        }
      }

      // Live mirrored emerald v⃗ arrow
      drawVectorArrow(ctx, compCX, compCY, liveTipX, liveTipY, '#059669', 3.2, 9);

      // Origin pin
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(compCX, compCY, 3.2, 0, Math.PI * 2);
      ctx.fill();

      // Proof footer inside compass
      ctx.fillStyle = '#065f46';
      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.fillText(
        snap ? 'v⃗₁ ≠ v⃗₂ (Δv⃗ ≠ 0)' : `θ = ${velAngleDeg.toFixed(0)}°`,
        compCX,
        by + boxH - 12
      );
      ctx.restore();
    };

    const drawRoundTrip = (width: number, height: number) => {
      const { lang: L, roundTripTime: tHr } = propsRef.current;

      // Sky-tinted studio background
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, width, height);

      // Soft blueprint grid
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 1;
      for (let x = 0; x < width; x += 36) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = 0; y < height; y += 36) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      const t = Math.max(0, Math.min(2, tHr));
      const isReturn = t > 1.0;
      const distKm = t * 60; // 60 km/h constant speed -> 0 to 120 km
      const posKm = isReturn ? 60 - (t - 1.0) * 60 : t * 60; // 0 -> 60 -> 0 km
      const dispKm = Math.max(0, posKm);

      const leftX = Math.max(76, width * 0.13);
      const rightX = Math.min(width - 76, width * 0.87);
      const roadSpan = Math.max(200, rightX - leftX);
      const roadY = height * 0.45;
      const carX = leftX + (dispKm / 60) * roadSpan;

      // Draw City Skyline helper
      const drawCity = (cx: number, cy: number, title: string, accent: string) => {
        ctx.save();
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(cx - 26, cy - 52, 16, 40);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(cx - 8, cy - 70, 18, 58);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(cx + 12, cy - 44, 14, 32);
        // Windows
        ctx.fillStyle = '#f8fafc';
        for (let wy = cy - 62; wy < cy - 20; wy += 10) {
          ctx.fillRect(cx - 4, wy, 4, 5);
          ctx.fillRect(cx + 3, wy, 4, 5);
        }
        // Marker pin & label
        ctx.fillStyle = accent;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#0f172a';
        ctx.font = '700 13px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(title, cx, cy - 82);
        ctx.restore();
      };

      drawCity(leftX, roadY - 26, L === 'bn' ? 'শহর ক (০ কিমি)' : 'City A (0 km)', '#0284c7');
      drawCity(rightX, roadY - 26, L === 'bn' ? 'শহর খ (৬০ কিমি)' : 'City B (60 km)', '#e11d48');

      // Two-Lane Highway Corridor
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.roundRect(leftX - 24, roadY - 22, roadSpan + 48, 48, 12);
      ctx.fill();

      // Center lane divider
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2;
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.moveTo(leftX - 10, roadY + 2);
      ctx.lineTo(rightX + 10, roadY + 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Distance scale ticks below highway
      ctx.strokeStyle = '#64748b';
      ctx.fillStyle = '#475569';
      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      for (let km = 0; km <= 60; km += 15) {
        const tx = leftX + (km / 60) * roadSpan;
        ctx.beginPath();
        ctx.moveTo(tx, roadY + 28);
        ctx.lineTo(tx, roadY + 37);
        ctx.stroke();
        ctx.fillText(`${km} km`, tx, roadY + 51);
      }

      // AMBER Distance Trails (Upper lane outbound A->B, Lower lane return B->A)
      ctx.save();
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 4;
      ctx.setLineDash([8, 6]);
      // Outbound trail
      const outEndX = isReturn ? rightX : carX;
      if (outEndX > leftX + 2) {
        ctx.beginPath();
        ctx.moveTo(leftX, roadY - 10);
        ctx.lineTo(outEndX, roadY - 10);
        ctx.stroke();
      }
      // Return trail
      if (isReturn && rightX - carX > 2) {
        ctx.strokeStyle = '#d97706';
        ctx.beginPath();
        ctx.moveTo(rightX, roadY + 14);
        ctx.lineTo(carX, roadY + 14);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.restore();

      // EMERALD NET DISPLACEMENT VECTOR (s⃗ from City A to Car)
      const vecY = roadY + 76;
      ctx.save();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(leftX, roadY + 28);
      ctx.lineTo(leftX, vecY + 10);
      ctx.moveTo(carX, roadY + 28);
      ctx.lineTo(carX, vecY + 10);
      ctx.stroke();
      ctx.setLineDash([]);

      if (dispKm > 0.6) {
        drawVectorArrow(ctx, leftX, vecY, carX, vecY, '#059669', 4, 12, 'rgba(5,150,105,0.2)');
      } else {
        ctx.fillStyle = '#059669';
        ctx.beginPath();
        ctx.arc(leftX, vecY, 6, 0, Math.PI * 2);
        ctx.fill();
      }

      // Displacement Label
      ctx.fillStyle = '#065f46';
      ctx.font = '700 12px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        L === 'bn'
          ? `নিট সরণ s⃗ = ${dispKm.toFixed(1)} km ${dispKm > 0.2 ? '(পূর্ব)' : '(শূন্য!)'}`
          : `Net Displacement s⃗ = ${dispKm.toFixed(1)} km ${dispKm > 0.2 ? '(East)' : '(Zero!)'}`,
        (leftX + carX) / 2,
        vecY + 22
      );
      ctx.restore();

      // Car positioned on outbound (upper) or return (lower) lane
      const carY = isReturn ? roadY + 14 : roadY - 10;
      const carHeading = isReturn ? Math.PI : 0;
      drawTopDownCar(ctx, carX, carY, carHeading, '#0284c7', 1);

      // Instantaneous velocity arrow attached to car
      const vDir = isReturn ? -1 : 1;
      drawVectorArrow(ctx, carX + vDir * 20, carY, carX + vDir * 68, carY, '#059669', 3, 9);

      // Formula Proof Banner at Bottom of Canvas
      const avgSpeed = t > 0.01 ? distKm / t : 60;
      const avgVel = t > 0.01 ? dispKm / t : 0;

      const cardY = height - 92;
      const cardH = 74;
      const halfW = Math.min(260, (width - 56) / 2);

      // Left Card: Average Speed
      const c1X = width / 2 - halfW - 8;
      ctx.save();
      ctx.fillStyle = '#fffbeb';
      ctx.strokeStyle = '#fcd34d';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(c1X, cardY, halfW, cardH, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#92400e';
      ctx.font = '700 11.5px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        L === 'bn' ? 'গড় দ্রুতি = মোট দূরত্ব / সময়' : 'Average Speed = Distance / Time',
        c1X + halfW / 2,
        cardY + 22
      );
      ctx.fillStyle = '#b45309';
      ctx.font = '700 14px "JetBrains Mono", monospace';
      ctx.fillText(
        `${distKm.toFixed(1)} km / ${Math.max(0.01, t).toFixed(2)} hr = ${t > 0.01 ? avgSpeed.toFixed(1) : '0.0'} km/h`,
        c1X + halfW / 2,
        cardY + 48
      );

      // Right Card: Average Velocity
      const c2X = width / 2 + 8;
      ctx.fillStyle = '#ecfdf5';
      ctx.strokeStyle = '#6ee7b7';
      ctx.beginPath();
      ctx.roundRect(c2X, cardY, halfW, cardH, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#065f46';
      ctx.font = '700 11.5px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
      ctx.fillText(
        L === 'bn' ? 'গড় বেগ = নিট সরণ / সময়' : 'Average Velocity = Displacement / Time',
        c2X + halfW / 2,
        cardY + 22
      );
      ctx.fillStyle = '#047857';
      ctx.font = '700 14px "JetBrains Mono", monospace';
      ctx.fillText(
        `${dispKm.toFixed(1)} km / ${Math.max(0.01, t).toFixed(2)} hr = ${t > 0.01 ? avgVel.toFixed(1) : '0.0'} km/h`,
        c2X + halfW / 2,
        cardY + 48
      );
      ctx.restore();
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const parent = canvas.parentElement;
      if (parent) {
        const rect = parent.getBoundingClientRect();
        const width = Math.max(320, rect.width);
        const height = Math.max(380, rect.height);
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const targetW = Math.floor(width * dpr);
        const targetH = Math.floor(height * dpr);
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
          canvas.style.width = `${width}px`;
          canvas.style.height = `${height}px`;
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        if (propsRef.current.subView === 'circular') {
          drawCircularRig(width, height, dt, now);
        } else {
          drawRoundTrip(width, height);
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [liveAngleRef]);

  return (
    <canvas
      ref={canvasRef}
      className="block w-full h-full rounded-xl select-none"
      aria-label="Module 3 Speed vs Velocity Analysis Canvas"
    />
  );
};
