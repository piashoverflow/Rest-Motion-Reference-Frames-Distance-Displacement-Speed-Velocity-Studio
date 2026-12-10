import { Lang, PathPreset, copy } from '../i18n';

export interface Point2D {
  x: number; // 0 to 100 m (East)
  y: number; // 0 to 80 m (North)
}

export interface Module2Telemetry {
  start: Point2D;
  current: Point2D;
  end: Point2D;
  midpoint?: Point2D;
  headingRad: number; // math angle (0 = East, +PI/2 = North)
  distance: number; // meters
  totalPathLength: number; // meters
  dx: number;
  dy: number;
  displacement: number; // meters
  angleDeg: number; // 0 to 360 standard math angle from East (+x)
  ratio: number; // |s| / d (1 if d==0)
  circleAngleDeg: number;
  isReturningBackForth: boolean;
}

export function computeModule2State(
  preset: PathPreset,
  progress: number, // 0 to 1
  circleRadius: number,
  waypoints: [Point2D, Point2D, Point2D]
): Module2Telemetry {
  const p = Math.max(0, Math.min(1, progress));

  if (preset === 'lpath') {
    const start: Point2D = { x: 20, y: 20 };
    const mid: Point2D = { x: 60, y: 20 };
    const end: Point2D = { x: 60, y: 50 };
    const totalPathLength = 70;
    const distance = totalPathLength * p;

    let current: Point2D;
    let headingRad = 0;
    if (distance <= 40) {
      current = { x: 20 + distance, y: 20 };
      headingRad = 0;
    } else {
      current = { x: 60, y: 20 + (distance - 40) };
      headingRad = Math.PI / 2;
    }

    const dx = current.x - start.x;
    const dy = current.y - start.y;
    const displacement = Math.hypot(dx, dy);
    const angleDeg = displacement > 1e-4 ? ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360 : 0;
    const ratio = distance > 1e-4 ? displacement / distance : 1;

    return {
      start,
      midpoint: mid,
      current,
      end,
      headingRad,
      distance,
      totalPathLength,
      dx,
      dy,
      displacement,
      angleDeg,
      ratio,
      circleAngleDeg: 0,
      isReturningBackForth: false,
    };
  }

  if (preset === 'circle') {
    const center: Point2D = { x: 50, y: 40 };
    const R = circleRadius;
    const start: Point2D = { x: center.x + R, y: center.y };
    const phi = p * Math.PI * 2;
    const current: Point2D = {
      x: center.x + R * Math.cos(phi),
      y: center.y + R * Math.sin(phi),
    };
    const totalPathLength = 2 * Math.PI * R;
    const distance = R * phi;
    const headingRad = phi + Math.PI / 2;

    const dx = current.x - start.x;
    const dy = current.y - start.y;
    // Clamp exact 360 deg numerical epsilon to 0
    const rawDisp = Math.hypot(dx, dy);
    const displacement = p >= 0.9995 || rawDisp < 1e-3 ? 0 : rawDisp;
    const angleDeg = displacement > 1e-3 ? ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360 : 0;
    const ratio = distance > 1e-4 ? displacement / distance : 1;

    return {
      start,
      current,
      end: start,
      headingRad,
      distance,
      totalPathLength,
      dx: displacement === 0 ? 0 : dx,
      dy: displacement === 0 ? 0 : dy,
      displacement,
      angleDeg,
      ratio,
      circleAngleDeg: p * 360,
      isReturningBackForth: false,
    };
  }

  if (preset === 'backforth') {
    const start: Point2D = { x: 20, y: 40 };
    const mid: Point2D = { x: 80, y: 40 };
    const end: Point2D = { x: 55, y: 40 };
    const totalPathLength = 85; // +60 East then -25 West
    const distance = totalPathLength * p;

    let current: Point2D;
    let headingRad = 0;
    let isReturningBackForth = false;

    if (distance <= 60) {
      current = { x: 20 + distance, y: 40 };
      headingRad = 0;
    } else {
      current = { x: 80 - (distance - 60), y: 40 };
      headingRad = Math.PI;
      isReturningBackForth = true;
    }

    const dx = current.x - start.x;
    const dy = 0;
    const displacement = Math.abs(dx);
    const angleDeg = dx >= 0 ? 0 : 180;
    const ratio = distance > 1e-4 ? displacement / distance : 1;

    return {
      start,
      midpoint: mid,
      current,
      end,
      headingRad,
      distance,
      totalPathLength,
      dx,
      dy,
      displacement,
      angleDeg,
      ratio,
      circleAngleDeg: 0,
      isReturningBackForth,
    };
  }

  // freedrag: A -> B -> C
  const [A, B, C] = waypoints;
  const L1 = Math.hypot(B.x - A.x, B.y - A.y);
  const L2 = Math.hypot(C.x - B.x, C.y - B.y);
  const totalPathLength = L1 + L2;
  const distance = totalPathLength * p;

  let current: Point2D = { ...A };
  let headingRad = 0;
  if (totalPathLength > 1e-4) {
    if (distance <= L1 && L1 > 1e-4) {
      const t = distance / L1;
      current = { x: A.x + (B.x - A.x) * t, y: A.y + (B.y - A.y) * t };
      headingRad = Math.atan2(B.y - A.y, B.x - A.x);
    } else if (L2 > 1e-4) {
      const t = (distance - L1) / L2;
      current = { x: B.x + (C.x - B.x) * t, y: B.y + (C.y - B.y) * t };
      headingRad = Math.atan2(C.y - B.y, C.x - B.x);
    } else {
      current = { ...C };
    }
  }

  const dx = current.x - A.x;
  const dy = current.y - A.y;
  const displacement = Math.hypot(dx, dy);
  const angleDeg = displacement > 1e-3 ? ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360 : 0;
  const ratio = distance > 1e-4 ? displacement / distance : 1;

  return {
    start: A,
    midpoint: B,
    current,
    end: C,
    headingRad,
    distance,
    totalPathLength,
    dx,
    dy,
    displacement,
    angleDeg,
    ratio,
    circleAngleDeg: 0,
    isReturningBackForth: false,
  };
}

export function formatDirectionText(lang: Lang, displacement: number, angleDeg: number): string {
  if (displacement < 0.05) return '—';
  const d = copy[lang].mod2.directions;
  const a = ((angleDeg % 360) + 360) % 360;
  if (Math.abs(a) < 0.5 || Math.abs(a - 360) < 0.5) return `0.0° (${d.east})`;
  if (Math.abs(a - 90) < 0.5) return `90.0° (${d.north})`;
  if (Math.abs(a - 180) < 0.5) return `180.0° (${d.west})`;
  if (Math.abs(a - 270) < 0.5) return `270.0° (${d.south})`;
  if (a > 0 && a < 90) return `${a.toFixed(1)}° ${d.ne}`;
  if (a > 90 && a < 180) return `${(180 - a).toFixed(1)}° ${d.nw}`;
  if (a > 180 && a < 270) return `${(a - 180).toFixed(1)}° ${d.sw}`;
  return `${(360 - a).toFixed(1)}° ${d.se}`;
}
