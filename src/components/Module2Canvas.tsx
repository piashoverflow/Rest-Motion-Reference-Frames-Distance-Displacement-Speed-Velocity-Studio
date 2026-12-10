import React, { useEffect, useRef, useState } from 'react';
import { Lang, PathPreset } from '../i18n';
import { Point2D, computeModule2State } from '../utils/module2Math';

interface Module2CanvasProps {
  lang: Lang;
  preset: PathPreset;
  progress: number; // 0 to 1
  circleRadius: number; // 10 to 32 m
  waypoints: [Point2D, Point2D, Point2D];
  onWaypointsChange: (next: [Point2D, Point2D, Point2D]) => void;
}

const GRID_W = 100; // meters
const GRID_H = 80;  // meters

export const Module2Canvas: React.FC<Module2CanvasProps> = ({
  lang,
  preset,
  progress,
  circleRadius,
  waypoints,
  onWaypointsChange,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const layoutRef = useRef({ ox: 52, oy: 30, scale: 6, width: 800, height: 520 });
  const dragIdxRef = useRef<number | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const propsRef = useRef({ lang, preset, progress, circleRadius, waypoints });
  propsRef.current = { lang, preset, progress, circleRadius, waypoints };

  const worldToScreen = (pt: Point2D) => {
    const { ox, oy, scale } = layoutRef.current;
    return {
      sx: ox + pt.x * scale,
      sy: oy + (GRID_H - pt.y) * scale,
    };
  };

  const screenToWorld = (sx: number, sy: number): Point2D => {
    const { ox, oy, scale } = layoutRef.current;
    const x = Math.round(((sx - ox) / scale) * 2) / 2; // snap to 0.5m
    const y = Math.round((GRID_H - (sy - oy) / scale) * 2) / 2;
    return {
      x: Math.max(4, Math.min(96, x)),
      y: Math.max(4, Math.min(76, y)),
    };
  };

  // Continuous crisp 60 FPS high-DPI render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const drawFrame = () => {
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

        const padLeft = 50;
        const padRight = 28;
        const padTop = 32;
        const padBottom = 44;

        const availW = Math.max(200, width - padLeft - padRight);
        const availH = Math.max(180, height - padTop - padBottom);
        const scale = Math.min(availW / GRID_W, availH / GRID_H);
        const mapW = GRID_W * scale;
        const mapH = GRID_H * scale;
        const ox = padLeft + (availW - mapW) / 2;
        const oy = padTop + (availH - mapH) / 2;
        layoutRef.current = { ox, oy, scale, width, height };

        const toS = (pt: Point2D) => ({
          sx: ox + pt.x * scale,
          sy: oy + (GRID_H - pt.y) * scale,
        });

        const { lang: L, preset: P, progress: prog, circleRadius: R, waypoints: wps } = propsRef.current;
        const data = computeModule2State(P, prog, R, wps);

        // Background
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(0, 0, width, height);

        // Grid Area Panel
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#bae6fd';
        ctx.lineWidth = 1.5;
        ctx.fillRect(ox, oy, mapW, mapH);
        ctx.strokeRect(ox, oy, mapW, mapH);

        // Minor 5m Gridlines
        ctx.strokeStyle = '#f1f5f9';
        ctx.lineWidth = 1;
        for (let gx = 5; gx < GRID_W; gx += 5) {
          const sx = ox + gx * scale;
          ctx.beginPath();
          ctx.moveTo(sx, oy);
          ctx.lineTo(sx, oy + mapH);
          ctx.stroke();
        }
        for (let gy = 5; gy < GRID_H; gy += 5) {
          const sy = oy + (GRID_H - gy) * scale;
          ctx.beginPath();
          ctx.moveTo(ox, sy);
          ctx.lineTo(ox + mapW, sy);
          ctx.stroke();
        }

        // Major 10m Gridlines & Meter Labels
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 1.2;
        ctx.fillStyle = '#475569';
        ctx.font = '600 10.5px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        for (let gx = 0; gx <= GRID_W; gx += 10) {
          const sx = ox + gx * scale;
          ctx.beginPath();
          ctx.moveTo(sx, oy);
          ctx.lineTo(sx, oy + mapH);
          ctx.stroke();
          ctx.fillText(`${gx}m`, sx, oy + mapH + 8);
        }

        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        for (let gy = 0; gy <= GRID_H; gy += 10) {
          const sy = oy + (GRID_H - gy) * scale;
          ctx.beginPath();
          ctx.moveTo(ox, sy);
          ctx.lineTo(ox + mapW, sy);
          ctx.stroke();
          ctx.fillText(`${gy}m`, ox - 8, sy);
        }

        // Axis Title
        ctx.fillStyle = '#0369a1';
        ctx.font = '700 11px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(L === 'bn' ? 'পূর্ব দিক (+X মিটার) →' : 'East (+X meters) →', ox + mapW / 2, oy + mapH + 26);

        // Compass Rose
        const compX = ox + mapW - 34;
        const compY = oy + 34;
        ctx.save();
        ctx.fillStyle = 'rgba(240, 249, 255, 0.94)';
        ctx.strokeStyle = '#7dd3fc';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(compX, compY, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#0369a1';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(compX, compY - 12);
        ctx.lineTo(compX, compY + 12);
        ctx.moveTo(compX - 12, compY);
        ctx.lineTo(compX + 12, compY);
        ctx.stroke();
        ctx.fillStyle = '#e11d48';
        ctx.beginPath();
        ctx.moveTo(compX, compY - 14);
        ctx.lineTo(compX - 3.5, compY - 6);
        ctx.lineTo(compX + 3.5, compY - 6);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.font = '700 9px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(L === 'bn' ? 'উ' : 'N', compX, compY - 17);
        ctx.fillText(L === 'bn' ? 'পূ' : 'E', compX + 16, compY);
        ctx.restore();

        // Preview Full Track
        ctx.save();
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([5, 6]);
        if (P === 'circle') {
          const cS = toS({ x: 50, y: 40 });
          ctx.beginPath();
          ctx.arc(cS.sx, cS.sy, R * scale, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([3, 3]);
          ctx.strokeStyle = '#94a3b8';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(cS.sx, cS.sy);
          ctx.lineTo(cS.sx + R * scale, cS.sy);
          ctx.stroke();
          ctx.fillStyle = '#475569';
          ctx.beginPath();
          ctx.arc(cS.sx, cS.sy, 3.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#334155';
          ctx.font = '700 11px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillText(`R = ${R}m`, cS.sx + (R * scale) / 2, cS.sy + 14);
        } else if (P === 'lpath') {
          const sA = toS(data.start);
          const sB = toS(data.midpoint!);
          const sC = toS(data.end);
          ctx.beginPath();
          ctx.moveTo(sA.sx, sA.sy);
          ctx.lineTo(sB.sx, sB.sy);
          ctx.lineTo(sC.sx, sC.sy);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.strokeStyle = '#64748b';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(sB.sx - 12, sB.sy - 12, 12, 12);
          ctx.fillStyle = '#b45309';
          ctx.font = '700 11px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillText('40 m', (sA.sx + sB.sx) / 2, sA.sy + 18);
          ctx.textAlign = 'left';
          ctx.fillText('30 m', sB.sx + 10, (sB.sy + sC.sy) / 2);
        } else if (P === 'backforth') {
          const sA = toS(data.start);
          const sB = toS(data.midpoint!);
          ctx.beginPath();
          ctx.moveTo(sA.sx, sA.sy);
          ctx.lineTo(sB.sx, sB.sy);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = '#b45309';
          ctx.font = '700 11px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillText('+60 m →', (sA.sx + sB.sx) / 2, sA.sy - 18);
          ctx.fillText('← −25 m', (sB.sx + toS(data.end).sx) / 2, sA.sy + 24);
        } else {
          const [A, B, C] = wps;
          const sA = toS(A);
          const sB = toS(B);
          const sC = toS(C);
          ctx.beginPath();
          ctx.moveTo(sA.sx, sA.sy);
          ctx.lineTo(sB.sx, sB.sy);
          ctx.lineTo(sC.sx, sC.sy);
          ctx.stroke();
        }
        ctx.setLineDash([]);
        ctx.restore();

        // Active AMBER DASHED TRAIL (Distance d)
        ctx.save();
        ctx.strokeStyle = '#d97706';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.setLineDash([9, 6]);

        if (P === 'circle') {
          const cS = toS({ x: 50, y: 40 });
          const phi = prog * Math.PI * 2;
          if (phi > 0.005) {
            ctx.beginPath();
            ctx.arc(cS.sx, cS.sy, R * scale, 0, -phi, true);
            ctx.stroke();
          }
        } else if (P === 'lpath') {
          const sA = toS(data.start);
          const sB = toS(data.midpoint!);
          const sCur = toS(data.current);
          ctx.beginPath();
          ctx.moveTo(sA.sx, sA.sy);
          if (data.distance > 40) ctx.lineTo(sB.sx, sB.sy);
          ctx.lineTo(sCur.sx, sCur.sy);
          ctx.stroke();
        } else if (P === 'backforth') {
          const sA = toS(data.start);
          const sB = toS(data.midpoint!);
          const sCur = toS(data.current);
          ctx.beginPath();
          ctx.moveTo(sA.sx, sA.sy - 5);
          if (data.isReturningBackForth) {
            ctx.lineTo(sB.sx, sB.sy - 5);
            ctx.stroke();
            ctx.strokeStyle = '#f59e0b';
            ctx.beginPath();
            ctx.moveTo(sB.sx, sB.sy - 5);
            ctx.quadraticCurveTo(sB.sx + 10, sB.sy, sB.sx, sB.sy + 6);
            ctx.lineTo(sCur.sx, sCur.sy + 6);
            ctx.stroke();
          } else {
            ctx.lineTo(sCur.sx, sCur.sy - 5);
            ctx.stroke();
          }
        } else {
          const [A, B] = wps;
          const L1 = Math.hypot(B.x - A.x, B.y - A.y);
          const sA = toS(A);
          const sB = toS(B);
          const sCur = toS(data.current);
          ctx.beginPath();
          ctx.moveTo(sA.sx, sA.sy);
          if (data.distance > L1) ctx.lineTo(sB.sx, sB.sy);
          ctx.lineTo(sCur.sx, sCur.sy);
          ctx.stroke();
        }
        ctx.setLineDash([]);
        ctx.restore();

        // GLOWING EMERALD DISPLACEMENT VECTOR ARROW
        const sStart = toS(data.start);
        const sCur = toS(data.current);

        if (data.displacement > 0.15) {
          const dxS = sCur.sx - sStart.sx;
          const dyS = sCur.sy - sStart.sy;
          const angS = Math.atan2(dyS, dxS);
          const head = 13;

          ctx.save();
          ctx.strokeStyle = 'rgba(5, 150, 105, 0.22)';
          ctx.lineWidth = 11;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(sStart.sx, sStart.sy);
          ctx.lineTo(sCur.sx - Math.cos(angS) * 8, sCur.sy - Math.sin(angS) * 8);
          ctx.stroke();

          ctx.strokeStyle = '#059669';
          ctx.lineWidth = 3.8;
          ctx.beginPath();
          ctx.moveTo(sStart.sx, sStart.sy);
          ctx.lineTo(sCur.sx - Math.cos(angS) * (head * 0.7), sCur.sy - Math.sin(angS) * (head * 0.7));
          ctx.stroke();

          ctx.fillStyle = '#059669';
          ctx.beginPath();
          ctx.moveTo(sCur.sx, sCur.sy);
          ctx.lineTo(sCur.sx - head * Math.cos(angS - Math.PI / 6), sCur.sy - head * Math.sin(angS - Math.PI / 6));
          ctx.lineTo(sCur.sx - head * Math.cos(angS + Math.PI / 6), sCur.sy - head * Math.sin(angS + Math.PI / 6));
          ctx.closePath();
          ctx.fill();

          if (Math.abs(data.dy) > 1 && data.displacement > 6) {
            ctx.strokeStyle = 'rgba(5, 150, 105, 0.45)';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([3, 3]);
            ctx.beginPath();
            ctx.moveTo(sStart.sx, sStart.sy);
            ctx.lineTo(sStart.sx + 44, sStart.sy);
            ctx.stroke();
            ctx.setLineDash([]);

            ctx.strokeStyle = '#059669';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.arc(sStart.sx, sStart.sy, 26, 0, angS, angS < 0);
            ctx.stroke();
          }

          const midX = (sStart.sx + sCur.sx) / 2;
          const midY = (sStart.sy + sCur.sy) / 2;
          const perpX = -Math.sin(angS) * 24;
          const perpY = Math.cos(angS) * 24;
          const lx = Math.max(ox + 92, Math.min(ox + mapW - 92, midX + perpX));
          const ly = Math.max(oy + 22, Math.min(oy + mapH - 22, midY + perpY));

          const vecText = `|s⃗| = ${data.displacement.toFixed(1)} m (θ = ${data.angleDeg.toFixed(1)}°)`;
          ctx.font = '700 11.5px "JetBrains Mono", monospace';
          const tw = ctx.measureText(vecText).width;
          ctx.fillStyle = 'rgba(236, 253, 245, 0.96)';
          ctx.strokeStyle = '#059669';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.roundRect(lx - tw / 2 - 9, ly - 13, tw + 18, 26, 7);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#065f46';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(vecText, lx, ly + 0.5);
          ctx.restore();
        } else if (P === 'circle' && prog > 0.98) {
          ctx.save();
          ctx.strokeStyle = '#059669';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(sStart.sx, sStart.sy, 22, 0, Math.PI * 2);
          ctx.stroke();
          const zeroText = L === 'bn' ? 'পূর্ণ বৃত্ত (৩৬০°): নিট সরণ |s⃗| = 0 m!' : 'Full Circle (360°): Net Displacement |s⃗| = 0 m!';
          ctx.font = '700 12px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
          const tw = ctx.measureText(zeroText).width;
          const lx = Math.max(ox + tw / 2 + 12, Math.min(ox + mapW - tw / 2 - 12, sStart.sx));
          const ly = sStart.sy - 36;
          ctx.fillStyle = '#ecfdf5';
          ctx.strokeStyle = '#059669';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.roundRect(lx - tw / 2 - 10, ly - 14, tw + 20, 28, 7);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#065f46';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(zeroText, lx, ly);
          ctx.restore();
        }

        // Waypoint Flags
        const drawFlag = (pt: Point2D, label: string, color: string, draggable = false, active = false) => {
          const s = toS(pt);
          ctx.save();
          if (draggable) {
            ctx.fillStyle = active ? `${color}33` : `${color}16`;
            ctx.strokeStyle = color;
            ctx.lineWidth = active ? 2.5 : 1.5;
            ctx.beginPath();
            ctx.arc(s.sx, s.sy, active ? 18 : 14, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(s.sx, s.sy);
          ctx.lineTo(s.sx, s.sy - 24);
          ctx.stroke();
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.moveTo(s.sx, s.sy - 24);
          ctx.lineTo(s.sx + 18, s.sy - 18);
          ctx.lineTo(s.sx, s.sy - 12);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = color;
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(s.sx, s.sy, 5.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#0f172a';
          ctx.font = '700 11px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(label, s.sx, s.sy + 18);
          ctx.restore();
        };

        if (P === 'freedrag') {
          drawFlag(wps[0], L === 'bn' ? 'শুরু (A)' : 'Start (A)', '#0284c7', true, hoverIdx === 0 || dragIdxRef.current === 0);
          drawFlag(wps[1], L === 'bn' ? 'মধ্য (B)' : 'Mid (B)', '#d97706', true, hoverIdx === 1 || dragIdxRef.current === 1);
          drawFlag(wps[2], L === 'bn' ? 'শেষ (C)' : 'End (C)', '#e11d48', true, hoverIdx === 2 || dragIdxRef.current === 2);
        } else {
          drawFlag(data.start, L === 'bn' ? 'শুরু (A)' : 'Start (A)', '#0284c7');
          if (data.midpoint && P !== 'circle') {
            const sM = toS(data.midpoint);
            ctx.fillStyle = '#d97706';
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(sM.sx, sM.sy, 5.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
          if (P !== 'circle') {
            drawFlag(data.end, L === 'bn' ? 'শেষ (C)' : 'End (C)', '#e11d48');
          }
        }

        // Rover
        ctx.save();
        ctx.translate(sCur.sx, sCur.sy);
        ctx.rotate(-data.headingRad);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.2)';
        ctx.beginPath();
        ctx.ellipse(0, 2, 16, 11, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(-14, -9, 28, 18, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(-7, -6, 11, 12);
        ctx.fillStyle = '#10b981';
        ctx.beginPath();
        ctx.moveTo(14, 0);
        ctx.lineTo(6, -5);
        ctx.lineTo(6, 5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      rafId = requestAnimationFrame(drawFrame);
    };

    rafId = requestAnimationFrame(drawFrame);
    return () => cancelAnimationFrame(rafId);
  }, [hoverIdx]);

  // Pointer handlers for Free-Drag Waypoints mode
  const getPointerPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { sx: e.clientX - rect.left, sy: e.clientY - rect.top };
  };

  const hitTestWaypoint = (sx: number, sy: number): number | null => {
    if (preset !== 'freedrag') return null;
    for (let i = 0; i < 3; i++) {
      const s = worldToScreen(waypoints[i]);
      if (Math.hypot(sx - s.sx, sy - s.sy) <= 24) {
        return i;
      }
    }
    return null;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (preset !== 'freedrag') return;
    const { sx, sy } = getPointerPos(e);
    const hit = hitTestWaypoint(sx, sy);
    if (hit !== null) {
      dragIdxRef.current = hit;
      setHoverIdx(hit);
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (preset !== 'freedrag') {
      if (hoverIdx !== null) setHoverIdx(null);
      return;
    }
    const { sx, sy } = getPointerPos(e);
    if (dragIdxRef.current !== null) {
      const idx = dragIdxRef.current;
      const wpt = screenToWorld(sx, sy);
      const next: [Point2D, Point2D, Point2D] = [
        { ...waypoints[0] },
        { ...waypoints[1] },
        { ...waypoints[2] },
      ];
      next[idx] = wpt;
      onWaypointsChange(next);
    } else {
      const hit = hitTestWaypoint(sx, sy);
      if (hit !== hoverIdx) setHoverIdx(hit);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragIdxRef.current !== null) {
      dragIdxRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className={`block w-full h-full rounded-xl select-none touch-none ${
        preset === 'freedrag'
          ? dragIdxRef.current !== null
            ? 'cursor-grabbing'
            : hoverIdx !== null
            ? 'cursor-grab'
            : 'cursor-default'
          : 'cursor-default'
      }`}
      aria-label="Module 2 Distance vs Displacement Grid Canvas"
    />
  );
};
