import React, { useEffect, useRef } from 'react';
import { Lang, Mod1SubView, MotionType, ReferenceFrame } from '../i18n';

interface Module1CanvasProps {
  lang: Lang;
  subView: Mod1SubView;
  frame: ReferenceFrame;
  trainSpeed: number; // 0 to 30 m/s
  showVectors: boolean;
  motionType: MotionType;
  simSpeed: number; // 0.25 to 2.5x
  isPlaying: boolean;
  resetToken: number;
}

// Crisp anti-aliased vector arrow helper
function drawArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  lineWidth = 2.5,
  headSize = 9
) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 2) return;
  const angle = Math.atan2(dy, dx);

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2 - Math.cos(angle) * (headSize * 0.65), y2 - Math.sin(angle) * (headSize * 0.65));
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - headSize * Math.cos(angle - Math.PI / 6), y2 - headSize * Math.sin(angle - Math.PI / 6));
  ctx.lineTo(x2 - headSize * Math.cos(angle + Math.PI / 6), y2 - headSize * Math.sin(angle + Math.PI / 6));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawTag(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  bgColor: string,
  borderColor: string,
  textColor: string,
  fontSize = 11
) {
  ctx.save();
  ctx.font = `600 ${fontSize}px "Hind Siliguri", "Plus Jakarta Sans", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const metrics = ctx.measureText(text);
  const padX = 11;
  const h = fontSize + 12;
  const w = Math.ceil(metrics.width) + padX * 2;
  const x = cx - w / 2;
  const y = cy - h / 2;

  ctx.fillStyle = bgColor;
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 7);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = textColor;
  ctx.fillText(text, cx, cy + 0.5);
  ctx.restore();
}

export const Module1Canvas: React.FC<Module1CanvasProps> = ({
  lang,
  subView,
  frame,
  trainSpeed,
  showVectors,
  motionType,
  simSpeed,
  isPlaying,
  resetToken,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({
    worldT: 0,
    trainWorldX: 0,
    wheelAngle: 0,
    motionT: 0,
    linearX: 0,
    rotAngle: 0,
    periodCount: 0,
    lastOrbitAngle: 0,
    orbitPulse: 0,
    shmWave: [] as number[],
  });

  // Reset internal simulation state on resetToken change
  useEffect(() => {
    stateRef.current = {
      worldT: 0,
      trainWorldX: 0,
      wheelAngle: 0,
      motionT: 0,
      linearX: 0,
      rotAngle: 0,
      periodCount: 0,
      lastOrbitAngle: 0,
      orbitPulse: 0,
      shmWave: [],
    };
  }, [resetToken, motionType, subView]);

  // Keep latest props in a ref for smooth 60fps rAF loop without recreating loop
  const propsRef = useRef({ lang, subView, frame, trainSpeed, showVectors, motionType, simSpeed, isPlaying });
  propsRef.current = { lang, subView, frame, trainSpeed, showVectors, motionType, simSpeed, isPlaying };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 800;
    let height = 520;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      width = Math.max(320, rect.width);
      height = Math.max(380, rect.height);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    let rafId = 0;
    let lastTime = performance.now();

    const drawTree = (x: number, groundY: number, scale = 1) => {
      ctx.save();
      ctx.translate(x, groundY);
      ctx.scale(scale, scale);
      // Trunk
      ctx.fillStyle = '#78350f';
      ctx.fillRect(-5, -42, 10, 42);
      // Foliage layers
      ctx.fillStyle = '#059669';
      ctx.beginPath();
      ctx.arc(0, -56, 25, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#10b981';
      ctx.beginPath();
      ctx.arc(-14, -44, 17, 0, Math.PI * 2);
      ctx.arc(14, -45, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#34d399';
      ctx.beginPath();
      ctx.arc(-4, -63, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    const drawLamppost = (x: number, groundY: number) => {
      ctx.save();
      ctx.translate(x, groundY);
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -92);
      ctx.lineTo(16, -92);
      ctx.stroke();
      // Lamp head
      ctx.fillStyle = '#fef08a';
      ctx.strokeStyle = '#ca8a04';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(16, -88, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };

    // Expressive, anatomically proportioned illustrated human child / student character
    const drawKid = (
      x: number,
      feetY: number,
      shirtColor: string,
      facing: 'left' | 'right' | 'front',
      seated = false,
      hairStyle: 'boy' | 'girl' = 'boy'
    ) => {
      ctx.save();
      ctx.translate(x, feetY);

      const skin = '#f7c59f';
      const skinOutline = '#9a6b4c';
      const hairColor = '#231f20';
      const pantsColor = hairStyle === 'girl' ? '#312e81' : '#1e3a5f';
      const outline = '#0f172a';

      if (!seated) {
        // --- STANDING KID (Observer C on platform) ---
        // Soft ground shadow
        ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
        ctx.beginPath();
        ctx.ellipse(0, 1, 13, 3.5, 0, 0, Math.PI * 2);
        ctx.fill();

        // Cute sky-blue backpack behind torso
        ctx.fillStyle = '#0284c7';
        ctx.strokeStyle = '#075985';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(-12.5, -44, 25, 21, 6);
        ctx.fill();
        ctx.stroke();

        // Legs (denim pants)
        ctx.fillStyle = pantsColor;
        ctx.strokeStyle = outline;
        ctx.lineWidth = 1.2;
        // Left leg
        ctx.beginPath();
        ctx.roundRect(-7.5, -24, 6.2, 20, 3);
        ctx.fill();
        ctx.stroke();
        // Right leg
        ctx.beginPath();
        ctx.roundRect(1.3, -24, 6.2, 20, 3);
        ctx.fill();
        ctx.stroke();

        // Sneakers with white soles
        const drawShoe = (sx: number, dir: number) => {
          ctx.fillStyle = '#1e293b';
          ctx.beginPath();
          ctx.roundRect(sx - 4, -5.5, 9.5, 5.5, [3, 4, 2, 2]);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(sx - 4, -1.8, 9.5, 2);
          ctx.fillStyle = '#f43f5e';
          ctx.fillRect(sx + (dir > 0 ? 1 : -2), -4.5, 2.5, 1.8);
        };
        drawShoe(-5.5, -1);
        drawShoe(4.2, 1);

        // Left arm relaxed by side
        ctx.strokeStyle = skin;
        ctx.lineWidth = 4.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-10, -40);
        ctx.quadraticCurveTo(-14, -33, -12, -26);
        ctx.stroke();
        // Left hand
        ctx.fillStyle = skin;
        ctx.strokeStyle = skinOutline;
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.arc(-12, -25, 2.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Right arm waving friendly hello
        ctx.strokeStyle = skin;
        ctx.lineWidth = 4.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(10, -40);
        ctx.quadraticCurveTo(16, -39, 18, -48);
        ctx.stroke();
        ctx.fillStyle = skin;
        ctx.strokeStyle = skinOutline;
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.arc(18.5, -49.5, 2.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Kid Torso (Collared T-shirt with soft rounded shoulders)
        ctx.fillStyle = shirtColor;
        ctx.strokeStyle = outline;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(-9, -45);
        ctx.quadraticCurveTo(0, -47, 9, -45);
        ctx.quadraticCurveTo(12, -43, 11.5, -36);
        ctx.lineTo(9.5, -22);
        ctx.quadraticCurveTo(0, -20.5, -9.5, -22);
        ctx.lineTo(-11.5, -36);
        ctx.quadraticCurveTo(-12, -43, -9, -45);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Sleeves
        ctx.fillStyle = shirtColor;
        ctx.beginPath();
        ctx.ellipse(-10.5, -41, 3.8, 4.8, 0.35, 0, Math.PI * 2);
        ctx.ellipse(10.5, -41.5, 3.8, 4.8, -0.55, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Backpack shoulder straps on shirt
        ctx.strokeStyle = '#0369a1';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-6.5, -45);
        ctx.lineTo(-7.2, -31);
        ctx.moveTo(6.5, -45);
        ctx.lineTo(7.2, -31);
        ctx.stroke();

        // Crisp White Polo Collar
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-4.5, -45.5);
        ctx.lineTo(0, -41.5);
        ctx.lineTo(4.5, -45.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Neck
        ctx.fillStyle = skin;
        ctx.fillRect(-3.2, -50, 6.4, 5.5);

        // Ears
        ctx.fillStyle = skin;
        ctx.strokeStyle = skinOutline;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(-10.5, -57, 2.6, 0, Math.PI * 2);
        ctx.arc(10.5, -57, 2.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Head (childlike warm oval)
        const headY = -58;
        ctx.fillStyle = skin;
        ctx.strokeStyle = skinOutline;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.ellipse(0, headY, 10.6, 11.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Soft rosy cheeks
        ctx.fillStyle = 'rgba(244, 63, 94, 0.22)';
        ctx.beginPath();
        ctx.ellipse(-6, headY + 2.5, 2.5, 1.5, 0, 0, Math.PI * 2);
        ctx.ellipse(6, headY + 2.5, 2.5, 1.5, 0, 0, Math.PI * 2);
        ctx.fill();

        // Expressive Kid Eyes (white sclera + dark iris + sparkle)
        [-3.8, 3.8].forEach((ex) => {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.ellipse(ex, headY - 0.5, 2.2, 2.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.arc(ex, headY - 0.3, 1.45, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(ex - 0.5, headY - 0.9, 0.55, 0, Math.PI * 2);
          ctx.fill();
        });

        // Eyebrows
        ctx.strokeStyle = hairColor;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(-5.8, headY - 4);
        ctx.quadraticCurveTo(-3.8, headY - 5, -1.8, headY - 4);
        ctx.moveTo(1.8, headY - 4);
        ctx.quadraticCurveTo(3.8, headY - 5, 5.8, headY - 4);
        ctx.stroke();

        // Tiny nose & cheerful smile
        ctx.strokeStyle = skinOutline;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(0, headY + 1.8, 1.1, 0.2, Math.PI - 0.2);
        ctx.stroke();

        ctx.strokeStyle = '#9f1239';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(0, headY + 3.5, 3.4, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();

        // Fluffy styled kid hair with side-swept bangs
        ctx.fillStyle = hairColor;
        ctx.beginPath();
        ctx.arc(0, headY - 2.2, 11.2, Math.PI * 0.96, Math.PI * 2.04);
        ctx.quadraticCurveTo(8, headY - 6.5, 4, headY - 4.5);
        ctx.quadraticCurveTo(0, headY - 7.5, -4.5, headY - 4.2);
        ctx.quadraticCurveTo(-9, headY - 6, -11, headY - 1.5);
        ctx.closePath();
        ctx.fill();
      } else {
        // --- SEATED KID INSIDE TRAIN (Passenger A facing right / Passenger B facing left) ---
        const dir = facing === 'right' ? 1 : -1;

        // Ponytail behind head for Passenger B ('girl' hairStyle)
        const headY = -50;
        if (hairStyle === 'girl') {
          ctx.fillStyle = hairColor;
          ctx.beginPath();
          ctx.moveTo(-dir * 8, headY - 3);
          ctx.quadraticCurveTo(-dir * 18, headY - 6, -dir * 17, headY + 7);
          ctx.quadraticCurveTo(-dir * 12, headY + 5, -dir * 9, headY + 1);
          ctx.closePath();
          ctx.fill();
          // Cute hair ribbon
          ctx.fillStyle = '#f43f5e';
          ctx.beginPath();
          ctx.arc(-dir * 10, headY - 3, 2.6, 0, Math.PI * 2);
          ctx.fill();
        }

        // Seated Legs (thigh horizontal on seat + knee bend + shin down + sneaker)
        ctx.strokeStyle = pantsColor;
        ctx.lineWidth = 6.5;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(-dir * 1, -18);
        ctx.lineTo(dir * 13, -18);
        ctx.lineTo(dir * 15, -3);
        ctx.stroke();

        // Sneaker at floor
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.roundRect(dir > 0 ? 11 : -22, -5.5, 11, 5.5, 3);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(dir > 0 ? 11 : -22, -1.8, 11, 2);

        // Torso (slightly leaning warmly toward table)
        ctx.fillStyle = shirtColor;
        ctx.strokeStyle = outline;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(-dir * 8, -38);
        ctx.quadraticCurveTo(0, -40, dir * 7.5, -37.5);
        ctx.lineTo(dir * 8.5, -17);
        ctx.quadraticCurveTo(0, -15, -dir * 8.5, -17);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Collar detail
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(dir * 1, -38.2, 4.5, 2, 0, 0, Math.PI * 2);
        ctx.fill();

        // Arm reaching forward comfortably toward the cabin table & book
        ctx.strokeStyle = shirtColor;
        ctx.lineWidth = 5.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(dir * 2, -34);
        ctx.lineTo(dir * 8, -26);
        ctx.stroke();

        ctx.strokeStyle = skin;
        ctx.lineWidth = 3.8;
        ctx.beginPath();
        ctx.moveTo(dir * 8, -26);
        ctx.lineTo(dir * 19, -24.5);
        ctx.stroke();

        // Small resting hand
        ctx.fillStyle = skin;
        ctx.strokeStyle = skinOutline;
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.arc(dir * 20.5, -24.5, 2.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Neck
        ctx.fillStyle = skin;
        ctx.fillRect(-3, -43, 6, 5.5);

        // Head (three-quarter kid profile)
        ctx.fillStyle = skin;
        ctx.strokeStyle = skinOutline;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(dir * 1, headY, 9.8, 10.6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Ear on back side of head
        ctx.fillStyle = skin;
        ctx.beginPath();
        ctx.arc(-dir * 8.2, headY + 0.5, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Subtle cute nose bump on facing side
        ctx.fillStyle = skin;
        ctx.beginPath();
        ctx.arc(dir * 10.6, headY + 1, 1.8, 0, Math.PI * 2);
        ctx.fill();

        // Soft rosy cheek
        ctx.fillStyle = 'rgba(244, 63, 94, 0.24)';
        ctx.beginPath();
        ctx.ellipse(dir * 5.2, headY + 2.8, 2.2, 1.3, 0, 0, Math.PI * 2);
        ctx.fill();

        // Expressive eye with white highlight
        const ex = dir * 5.2;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(ex, headY - 0.6, 2.1, 2.4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(ex + dir * 0.4, headY - 0.4, 1.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex + dir * 0.1, headY - 1.0, 0.55, 0, Math.PI * 2);
        ctx.fill();

        // Eyebrow
        ctx.strokeStyle = hairColor;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(ex - 2, headY - 4);
        ctx.quadraticCurveTo(ex, headY - 4.9, ex + 2, headY - 4);
        ctx.stroke();

        // Warm smile
        ctx.strokeStyle = '#9f1239';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.arc(dir * 6.4, headY + 3.2, 2.8, dir > 0 ? 0.25 * Math.PI : 0.15 * Math.PI, dir > 0 ? 0.85 * Math.PI : 0.75 * Math.PI);
        ctx.stroke();

        // Hair cap + neat bangs
        ctx.fillStyle = hairColor;
        ctx.beginPath();
        ctx.arc(dir * 0.6, headY - 2, 10.5, Math.PI * 0.85, Math.PI * 2.15);
        ctx.quadraticCurveTo(dir * 6, headY - 6.5, dir * 1, headY - 4.5);
        ctx.quadraticCurveTo(-dir * 5, headY - 5, -dir * 9.5, headY + 2);
        ctx.closePath();
        ctx.fill();
      }

      ctx.restore();
    };

    const drawRelativityScene = (dt: number) => {
      const { lang: L, frame: F, trainSpeed: vTrain, showVectors: vecOn, isPlaying: playing } = propsRef.current;
      const st = stateRef.current;

      // Pixel speed scaling: 1 m/s => 11 px/s for crisp visual legibility
      const pxSpeed = vTrain * 11;
      const trackSpan = Math.max(width + 540, 1320);

      if (playing) {
        st.worldT += dt;
        st.trainWorldX += pxSpeed * dt;
        st.wheelAngle += (pxSpeed * dt) / 14;
      }

      const relDelta = ((st.trainWorldX % trackSpan) + trackSpan) % trackSpan - trackSpan / 2;
      const cameraX = F === 'observerC' ? 0 : st.trainWorldX;

      const centerScreenX = width * 0.5;
      const observerScreenX = F === 'observerC' ? centerScreenX : centerScreenX - relDelta;
      const trainScreenX = F === 'passengerA' ? centerScreenX : centerScreenX + relDelta;

      const skyBottom = height * 0.68;
      const platformTop = height * 0.64;
      const trackY = height * 0.79;

      // 1. Sky Gradient
      const skyGrad = ctx.createLinearGradient(0, 0, 0, skyBottom);
      skyGrad.addColorStop(0, '#bae6fd');
      skyGrad.addColorStop(0.55, '#e0f2fe');
      skyGrad.addColorStop(1, '#f0f9ff');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, width, height);

      // Soft scrolling clouds
      const cloudParallax = (-cameraX * 0.15) % (width + 260);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (let i = -1; i <= 4; i++) {
        const cx = ((cloudParallax + i * 260) % (width + 260) + (width + 260)) % (width + 260) - 100;
        const cy = 62 + (i % 2) * 30;
        ctx.beginPath();
        ctx.arc(cx, cy, 22, 0, Math.PI * 2);
        ctx.arc(cx + 22, cy - 6, 26, 0, Math.PI * 2);
        ctx.arc(cx + 46, cy, 20, 0, Math.PI * 2);
        ctx.fill();
      }

      // Distant hills
      const hillShift = (-cameraX * 0.25) % 420;
      ctx.fillStyle = '#cbe7f6';
      ctx.beginPath();
      ctx.moveTo(0, platformTop);
      for (let x = -420; x <= width + 420; x += 210) {
        const hx = x + hillShift;
        ctx.quadraticCurveTo(hx + 105, platformTop - 70, hx + 210, platformTop);
      }
      ctx.lineTo(width, platformTop + 40);
      ctx.lineTo(0, platformTop + 40);
      ctx.closePath();
      ctx.fill();

      // Background repeating trees & lampposts (anchored to ground / Observer C frame)
      const propSpacing = 240;
      const groundShift = ((-cameraX % propSpacing) + propSpacing) % propSpacing;
      for (let x = groundShift - propSpacing; x < width + propSpacing; x += propSpacing) {
        // Avoid spawning background props directly behind the main station canopy
        if (Math.abs(x - observerScreenX) > 155) {
          drawTree(x, platformTop, 0.88);
        }
        if (Math.abs(x + 85 - observerScreenX) > 155) {
          drawLamppost(x + 85, platformTop);
        }
      }

      // 2. Station Platform Slab
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(0, platformTop, width, trackY - platformTop);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(0, platformTop + 2, width, 5);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(0, platformTop + 18, width, trackY - platformTop - 18);

      // Station Canopy & Signboard anchored to Observer C (generous vertical clearance!)
      const stationX = observerScreenX;
      ctx.save();
      // Canopy pillars
      ctx.fillStyle = '#64748b';
      ctx.fillRect(stationX - 134, platformTop - 144, 8, 144);
      ctx.fillRect(stationX + 126, platformTop - 144, 8, 144);

      // Station Canopy Roof with integrated Station Signboard fascia (zero overlap with labels below!)
      ctx.fillStyle = '#0369a1';
      ctx.strokeStyle = '#075985';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(stationX - 152, platformTop - 168, 304, 28, 8);
      ctx.fill();
      ctx.stroke();

      // Crisp Station Title centered inside Canopy Roof Banner
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 12.5px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        L === 'bn' ? 'বিজ্ঞান স্টেশন প্ল্যাটফর্ম' : 'SCIENCE STATION PLATFORM',
        stationX,
        platformTop - 153.5
      );

      // Key landmark Tree to the right of Observer C (plenty of horizontal separation!)
      const treeX = stationX + 78;
      drawTree(treeX, platformTop + 4, 0.96);

      // Observer C (Standing Human Kid) on platform
      const obsX = stationX - 30;
      drawKid(obsX, platformTop + 10, '#e11d48', 'front', false, 'boy');

      // Non-overlapping clean tags
      drawTag(
        ctx,
        L === 'bn' ? 'পর্যবেক্ষক C' : 'Observer C',
        obsX,
        platformTop - 78,
        '#fff1f2',
        '#fda4af',
        '#be123c',
        11
      );
      drawTag(
        ctx,
        L === 'bn' ? 'গাছ' : 'Tree',
        treeX,
        platformTop - 94,
        '#ecfdf5',
        '#6ee7b7',
        '#047857',
        10.5
      );
      ctx.restore();

      // 3. Railway Ballast & Sleepers
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(0, trackY, width, height - trackY);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(0, trackY + 14, width, height - trackY - 14);

      const tieSpacing = 28;
      const tieShift = ((-cameraX % tieSpacing) + tieSpacing) % tieSpacing;
      ctx.fillStyle = '#475569';
      for (let x = tieShift - tieSpacing; x < width + tieSpacing; x += tieSpacing) {
        ctx.fillRect(x, trackY + 2, 10, 14);
      }
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(0, trackY + 4, width, 4);
      ctx.fillStyle = '#334155';
      ctx.fillRect(0, trackY + 8, width, 2);

      // 4. Sleek Glass-Walled Express Train
      const trainW = 356;
      const trainH = 124;
      const trainLeft = trainScreenX - trainW / 2;
      const trainBottom = trackY - 12;
      const trainTop = trainBottom - trainH;

      ctx.save();
      // Drop shadow under train
      ctx.fillStyle = 'rgba(15, 23, 42, 0.18)';
      ctx.beginPath();
      ctx.ellipse(trainScreenX, trackY + 6, trainW * 0.5, 7, 0, 0, Math.PI * 2);
      ctx.fill();

      // Train Outer Body Shell (aerodynamic right nose)
      const bodyGrad = ctx.createLinearGradient(0, trainTop, 0, trainBottom);
      bodyGrad.addColorStop(0, '#0f172a');
      bodyGrad.addColorStop(0.16, '#1e293b');
      bodyGrad.addColorStop(0.18, '#f8fafc');
      bodyGrad.addColorStop(0.84, '#e2e8f0');
      bodyGrad.addColorStop(0.85, '#059669');
      bodyGrad.addColorStop(1, '#047857');

      ctx.fillStyle = bodyGrad;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(trainLeft + 14, trainTop);
      ctx.lineTo(trainLeft + trainW - 44, trainTop);
      ctx.quadraticCurveTo(trainLeft + trainW - 8, trainTop + 4, trainLeft + trainW + 16, trainBottom - 16);
      ctx.quadraticCurveTo(trainLeft + trainW + 18, trainBottom, trainLeft + trainW - 8, trainBottom);
      ctx.lineTo(trainLeft + 10, trainBottom);
      ctx.quadraticCurveTo(trainLeft, trainBottom, trainLeft, trainBottom - 12);
      ctx.lineTo(trainLeft, trainTop + 14);
      ctx.quadraticCurveTo(trainLeft, trainTop, trainLeft + 14, trainTop);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Headlight beam
      if (vTrain > 0) {
        const beamGrad = ctx.createLinearGradient(trainLeft + trainW + 10, 0, trainLeft + trainW + 90, 0);
        beamGrad.addColorStop(0, 'rgba(253, 224, 71, 0.45)');
        beamGrad.addColorStop(1, 'rgba(253, 224, 71, 0)');
        ctx.fillStyle = beamGrad;
        ctx.beginPath();
        ctx.moveTo(trainLeft + trainW + 12, trainBottom - 26);
        ctx.lineTo(trainLeft + trainW + 90, trainBottom - 44);
        ctx.lineTo(trainLeft + trainW + 90, trainBottom - 4);
        ctx.closePath();
        ctx.fill();
      }

      // Panoramic Glass Cabin Window
      const winX = trainLeft + 24;
      const winY = trainTop + 18;
      const winW = trainW - 82;
      const winH = trainH - 38;

      const winGrad = ctx.createLinearGradient(winX, winY, winX, winY + winH);
      winGrad.addColorStop(0, '#e0f2fe');
      winGrad.addColorStop(1, '#f8fafc');
      ctx.fillStyle = winGrad;
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(winX, winY, winW, winH, 10);
      ctx.fill();
      ctx.stroke();

      // Interior Cabin Seats
      const seatY = winY + winH - 2;
      ctx.fillStyle = '#475569';
      // Left cushioned seat
      ctx.beginPath();
      ctx.roundRect(winX + 20, seatY - 42, 10, 42, 4);
      ctx.roundRect(winX + 22, seatY - 17, 36, 9, 4);
      ctx.fill();
      // Right cushioned seat
      ctx.beginPath();
      ctx.roundRect(winX + winW - 30, seatY - 42, 10, 42, 4);
      ctx.roundRect(winX + winW - 58, seatY - 17, 36, 9, 4);
      ctx.fill();

      // Cabin Table in center
      const tableCenterX = winX + winW / 2;
      ctx.fillStyle = '#92400e';
      ctx.beginPath();
      ctx.roundRect(tableCenterX - 32, seatY - 27, 64, 6, 3);
      ctx.fill();
      ctx.fillStyle = '#78350f';
      ctx.fillRect(tableCenterX - 4, seatY - 21, 8, 21);

      // Open Book on Table
      ctx.fillStyle = '#2563eb';
      ctx.fillRect(tableCenterX - 16, seatY - 33, 32, 6);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(tableCenterX - 14, seatY - 32, 28, 3);

      // Passenger A (Left Seated Boy facing right)
      const passAX = winX + 46;
      drawKid(passAX, seatY - 1, '#0284c7', 'right', true, 'boy');

      // Passenger B (Right Seated Girl facing left)
      const passBX = winX + winW - 46;
      drawKid(passBX, seatY - 1, '#059669', 'left', true, 'girl');

      // Subtle Glass Reflection diagonal sheen
      ctx.fillStyle = 'rgba(255,255,255,0.26)';
      ctx.beginPath();
      ctx.moveTo(winX + 18, winY);
      ctx.lineTo(winX + 52, winY);
      ctx.lineTo(winX + 26, winY + winH);
      ctx.lineTo(winX - 2, winY + winH);
      ctx.closePath();
      ctx.fill();

      // Rotating Wheels
      const wheelOffsets = [trainLeft + 58, trainLeft + 108, trainLeft + trainW - 108, trainLeft + trainW - 58];
      wheelOffsets.forEach((wx) => {
        const wy = trackY - 6;
        ctx.save();
        ctx.translate(wx, wy);
        ctx.fillStyle = '#1e293b';
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.rotate(st.wheelAngle);
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 2;
        for (let k = 0; k < 4; k++) {
          const ang = (k * Math.PI) / 2;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(ang) * 11, Math.sin(ang) * 11);
          ctx.stroke();
        }
        ctx.fillStyle = '#059669';
        ctx.beginPath();
        ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      // Labels for Passenger A, Book, Passenger B (cleanly spaced above train roof)
      drawTag(
        ctx,
        L === 'bn' ? 'যাত্রী A' : 'Pass. A',
        passAX,
        trainTop - 18,
        '#e0f2fe',
        '#38bdf8',
        '#0369a1',
        11
      );
      drawTag(
        ctx,
        L === 'bn' ? 'বই' : 'Book',
        tableCenterX,
        trainTop - 18,
        '#eff6ff',
        '#93c5fd',
        '#1d4ed8',
        10.5
      );
      drawTag(
        ctx,
        L === 'bn' ? 'যাত্রী B' : 'Pass. B',
        passBX,
        trainTop - 18,
        '#ecfdf5',
        '#6ee7b7',
        '#047857',
        11
      );
      ctx.restore();

      // 5. Relative Velocity Vectors Overlay (zero collisions!)
      if (vecOn) {
        const vecLen = Math.min(84, vTrain * 2.8);
        if (F === 'observerC') {
          // Observer C at rest — placed cleanly at platformTop - 108 (30px above Observer C, 32px below canopy)
          drawTag(
            ctx,
            L === 'bn' ? 'v_rel = 0 m/s (স্থির)' : 'v_rel = 0 m/s (At Rest)',
            obsX,
            platformTop - 110,
            '#ffffff',
            '#cbd5e1',
            '#334155',
            10.5
          );
          if (vTrain > 0) {
            const vy = trainTop - 50;
            drawArrow(ctx, trainScreenX - vecLen / 2, vy, trainScreenX + vecLen / 2, vy, '#059669', 3.2, 10);
            drawTag(
              ctx,
              `v_rel = +${vTrain.toFixed(0)} m/s →`,
              trainScreenX,
              vy - 20,
              '#ecfdf5',
              '#059669',
              '#065f46',
              11
            );
          } else {
            drawTag(
              ctx,
              L === 'bn' ? 'v_rel = 0 m/s (স্থির)' : 'v_rel = 0 m/s (At Rest)',
              trainScreenX,
              trainTop - 50,
              '#ffffff',
              '#cbd5e1',
              '#334155',
              11
            );
          }
        } else {
          // Passenger A's Frame: Train, A, B, Book are AT REST!
          drawTag(
            ctx,
            L === 'bn' ? 'যাত্রী A, B ও বই: v_rel = 0 m/s (স্থির)' : 'Pass. A, B & Book: v_rel = 0 m/s (At Rest)',
            trainScreenX,
            trainTop - 50,
            '#ecfdf5',
            '#059669',
            '#065f46',
            11
          );
          if (vTrain > 0) {
            // Observer C & platform rushing leftward at -vTrain — cleanly ABOVE the canopy roof!
            const vy = platformTop - 184;
            drawArrow(ctx, stationX + vecLen / 2, vy, stationX - vecLen / 2, vy, '#e11d48', 3.2, 10);
            drawTag(
              ctx,
              `← v_rel = −${vTrain.toFixed(0)} m/s`,
              stationX,
              vy - 20,
              '#fff1f2',
              '#e11d48',
              '#9f1239',
              11
            );
          } else {
            drawTag(
              ctx,
              L === 'bn' ? 'v_rel = 0 m/s (স্থির)' : 'v_rel = 0 m/s (At Rest)',
              stationX,
              platformTop - 186,
              '#ffffff',
              '#cbd5e1',
              '#334155',
              11
            );
          }
        }
      }

      // 6. Camera Lock Frame Indicator (clean HUD inside top-left of canvas — explicitly left-aligned!)
      ctx.save();
      const camLabel =
        F === 'observerC'
          ? L === 'bn'
            ? 'ক্যামেরা লক: পর্যবেক্ষক C (প্ল্যাটফর্ম স্থির)'
            : 'Camera Locked: Observer C (Platform Fixed)'
          : L === 'bn'
          ? 'ক্যামেরা লক: যাত্রী A (ট্রেন স্থির, প্ল্যাটফর্ম গতিশীল)'
          : 'Camera Locked: Passenger A (Train Fixed, World Moving)';
      ctx.font = '600 12px "Hind Siliguri", "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const tw = Math.ceil(ctx.measureText(camLabel).width);
      const hudPadX = 14;
      const hudW = Math.min(width - 28, tw + hudPadX * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
      ctx.strokeStyle = F === 'observerC' ? '#0284c7' : '#059669';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(14, 14, hudW, 32, 9);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.fillText(camLabel, 14 + hudPadX, 30.5, hudW - hudPadX * 2);
      ctx.restore();
    };

    const drawMotionShowcase = (dt: number) => {
      const { lang: L, motionType: M, simSpeed: speed, isPlaying: playing } = propsRef.current;
      const st = stateRef.current;
      const effDt = playing ? dt * speed : 0;
      st.motionT += effDt;

      // Clean blueprint-tinted scientific studio canvas
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, width, height);

      // Subtle coordinate grid
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 1;
      for (let x = 0; x < width; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = 0; y < height; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      const cx = width * 0.5;
      const cy = height * 0.52;

      if (M === 'linear') {
        // 1. LINEAR MOTION — Straight calibrated highway + sleek car + glowing linear trail
        const trackLeft = 56;
        const trackRight = width - 56;
        const span = Math.max(200, trackRight - trackLeft);
        st.linearX = (st.linearX + effDt * 135) % (span + 40);
        const carX = trackLeft + Math.min(st.linearX, span);
        const roadY = cy + 28;

        // Highway strip
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.roundRect(trackLeft - 20, roadY - 18, span + 40, 44, 8);
        ctx.fill();

        // Center dashed markings
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 2;
        ctx.setLineDash([14, 12]);
        ctx.beginPath();
        ctx.moveTo(trackLeft, roadY + 4);
        ctx.lineTo(trackRight, roadY + 4);
        ctx.stroke();
        ctx.setLineDash([]);

        // Ruler ticks below road
        ctx.save();
        ctx.strokeStyle = '#64748b';
        ctx.fillStyle = '#475569';
        ctx.font = '600 11px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';
        for (let i = 0; i <= 10; i++) {
          const tx = trackLeft + (span * i) / 10;
          ctx.beginPath();
          ctx.moveTo(tx, roadY + 26);
          ctx.lineTo(tx, roadY + 36);
          ctx.stroke();
          ctx.fillText(`${i * 10}m`, tx, roadY + 50);
        }
        ctx.restore();

        // Glowing Emerald Linear Trail
        ctx.save();
        ctx.strokeStyle = 'rgba(5, 150, 105, 0.25)';
        ctx.lineWidth = 10;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(trackLeft, roadY - 2);
        ctx.lineTo(carX, roadY - 2);
        ctx.stroke();

        ctx.strokeStyle = '#059669';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(trackLeft, roadY - 2);
        ctx.lineTo(carX, roadY - 2);
        ctx.stroke();
        ctx.restore();

        // Sleek Car
        ctx.save();
        ctx.translate(carX, roadY - 10);
        ctx.fillStyle = '#0284c7';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.roundRect(-34, -14, 68, 22, 8);
        ctx.fill();
        ctx.stroke();
        // Cabin roof
        ctx.fillStyle = '#bae6fd';
        ctx.beginPath();
        ctx.moveTo(-18, -14);
        ctx.lineTo(-8, -28);
        ctx.lineTo(14, -28);
        ctx.lineTo(24, -14);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Wheels
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(-19, 8, 8, 0, Math.PI * 2);
        ctx.arc(19, 8, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.arc(-19, 8, 3.5, 0, Math.PI * 2);
        ctx.arc(19, 8, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Forward Velocity Vector
        drawArrow(ctx, carX + 38, roadY - 24, carX + 104, roadY - 24, '#059669', 3.2, 10);
        drawTag(
          ctx,
          L === 'bn' ? 'সোজা পথ বরাবর বেগ (v⃗)' : 'Constant Direction Velocity (v⃗)',
          Math.min(width - 110, carX + 70),
          roadY - 52,
          '#ecfdf5',
          '#059669',
          '#065f46',
          11
        );
      } else if (M === 'rotational') {
        // 2. ROTATIONAL MOTION — Precision 4-Blade Fan / Flywheel rotating about fixed axis O
        st.rotAngle += effDt * 2.2;
        const R = Math.min(width, height) * 0.31;
        const rInner = R * 0.55;

        // Concentric circular trails
        ctx.save();
        ctx.strokeStyle = 'rgba(5, 150, 105, 0.25)';
        ctx.lineWidth = 3;
        ctx.setLineDash([7, 7]);
        ctx.beginPath();
        ctx.arc(cx, cy, R, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(2, 132, 199, 0.3)';
        ctx.beginPath();
        ctx.arc(cx, cy, rInner, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Glowing trailing arc for outer tip
        ctx.strokeStyle = '#059669';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(cx, cy, R, st.rotAngle - 1.1, st.rotAngle);
        ctx.stroke();

        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx, cy, rInner, st.rotAngle - 1.1, st.rotAngle);
        ctx.stroke();

        // Fan / Rotor Assembly
        ctx.translate(cx, cy);
        ctx.rotate(st.rotAngle);
        for (let b = 0; b < 4; b++) {
          ctx.save();
          ctx.rotate((b * Math.PI) / 2);
          const bladeGrad = ctx.createLinearGradient(0, -14, R, 14);
          bladeGrad.addColorStop(0, '#0284c7');
          bladeGrad.addColorStop(1, '#38bdf8');
          ctx.fillStyle = bladeGrad;
          ctx.strokeStyle = '#0369a1';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.roundRect(14, -12, R - 18, 24, [4, 14, 14, 4]);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
        // Highlighted particle markers P1 (inner) and P2 (outer) on blade 0
        ctx.fillStyle = '#0284c7';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(rInner, 0, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#059669';
        ctx.beginPath();
        ctx.arc(R, 0, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Central Fixed Axis Hub O
        ctx.fillStyle = '#0f172a';
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#f43f5e';
        ctx.beginPath();
        ctx.arc(0, 0, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Tangent arrow at outer tip P2
        const px = cx + Math.cos(st.rotAngle) * R;
        const py = cy + Math.sin(st.rotAngle) * R;
        const tx = px - Math.sin(st.rotAngle) * 52;
        const ty = py + Math.cos(st.rotAngle) * 52;
        drawArrow(ctx, px, py, tx, ty, '#059669', 2.8, 9);

        drawTag(
          ctx,
          L === 'bn' ? 'স্থির ঘূর্ণন অক্ষ (O)' : 'Fixed Axis (O)',
          cx,
          cy + 34,
          '#fff1f2',
          '#fda4af',
          '#be123c',
          11
        );
      } else if (M === 'translational') {
        // 3. TRANSLATIONAL MOTION — Block moving along gentle curved track without rotating!
        // Every particle P1, P2, P3 traces identical parallel paths with identical displacement vectors!
        const tNorm = (Math.sin(st.motionT * 1.15 - Math.PI / 2) + 1) / 2; // 0 to 1 smooth back-and-forth
        const startX = width * 0.18;
        const endX = width * 0.78;
        const spanX = endX - startX;

        const pathFn = (u: number) => ({
          x: startX + u * spanX,
          y: cy + 20 - Math.sin(u * Math.PI) * 72,
        });

        // Draw 3 parallel particle trajectories (Top-Left P1, Top-Right P2, Bottom-Center P3)
        const offsets = [
          { dx: -34, dy: -22, color: '#059669', label: 'P₁' },
          { dx: 34, dy: -22, color: '#0284c7', label: 'P₂' },
          { dx: 0, dy: 22, color: '#d97706', label: 'P₃' },
        ];

        // Faint full parallel tracks
        offsets.forEach((o) => {
          ctx.strokeStyle = `${o.color}33`;
          ctx.lineWidth = 2.5;
          ctx.setLineDash([6, 6]);
          ctx.beginPath();
          for (let s = 0; s <= 40; s++) {
            const pt = pathFn(s / 40);
            if (s === 0) ctx.moveTo(pt.x + o.dx, pt.y + o.dy);
            else ctx.lineTo(pt.x + o.dx, pt.y + o.dy);
          }
          ctx.stroke();
          ctx.setLineDash([]);

          // Active glowing parallel trail up to tNorm
          ctx.strokeStyle = o.color;
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          const steps = Math.max(2, Math.floor(tNorm * 40));
          for (let s = 0; s <= steps; s++) {
            const u = (s / steps) * tNorm;
            const pt = pathFn(u);
            if (s === 0) ctx.moveTo(pt.x + o.dx, pt.y + o.dy);
            else ctx.lineTo(pt.x + o.dx, pt.y + o.dy);
          }
          ctx.stroke();
        });

        // Ghost Initial Position Outline
        const p0 = pathFn(0);
        ctx.save();
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 4]);
        ctx.strokeRect(p0.x - 46, p0.y - 32, 92, 64);
        ctx.setLineDash([]);
        ctx.restore();

        // Current Sliding Block (strictly non-rotating!)
        const cur = pathFn(tNorm);
        ctx.save();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.roundRect(cur.x - 46, cur.y - 32, 92, 64, 10);
        ctx.fill();
        ctx.stroke();

        // Draw horizontal orientation indicator bar inside block
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(cur.x - 36, cur.y);
        ctx.lineTo(cur.x + 36, cur.y);
        ctx.stroke();

        // Equal Parallel Displacement Arrows from initial to current for each particle
        offsets.forEach((o) => {
          if (tNorm > 0.06) {
            drawArrow(ctx, p0.x + o.dx, p0.y + o.dy, cur.x + o.dx, cur.y + o.dy, o.color, 2, 7);
          }
          // Particle dots
          ctx.fillStyle = o.color;
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(cur.x + o.dx, cur.y + o.dy, 6.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#0f172a';
          ctx.font = '700 11px "JetBrains Mono", monospace';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(o.label, cur.x + o.dx + 10, cur.y + o.dy);
        });
        ctx.restore();

        drawTag(
          ctx,
          L === 'bn'
            ? 'সব কণা সমান্তরালভাবে সমান দূরত্ব অতিক্রম করছে (Δr₁ = Δr₂ = Δr₃)'
            : 'All Particles Move Parallel & Equal Distance (Δr₁ = Δr₂ = Δr₃)',
          cx,
          height - 34,
          '#ecfdf5',
          '#059669',
          '#065f46',
          11.5
        );
      } else if (M === 'periodic') {
        // 4. PERIODIC MOTION — Planet orbiting glowing Sun with period T counter & checkpoint
        const periodSec = 4.0;
        const omega = (Math.PI * 2) / periodSec;
        const angle = (st.motionT * omega) % (Math.PI * 2);

        if (angle < st.lastOrbitAngle && effDt > 0) {
          st.periodCount += 1;
          st.orbitPulse = 1;
        }
        st.lastOrbitAngle = angle;
        st.orbitPulse = Math.max(0, st.orbitPulse - dt * 2.2);

        const rx = Math.min(width * 0.34, 195);
        const ry = Math.min(height * 0.31, 138);

        // Orbit Ellipse
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2;
        ctx.setLineDash([7, 7]);
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Swept Progress Arc
        ctx.strokeStyle = '#059669';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, angle);
        ctx.stroke();

        // Reference Checkpoint Gate at angle = 0 (rightmost point)
        const gateX = cx + rx;
        const gateY = cy;
        if (st.orbitPulse > 0) {
          ctx.strokeStyle = `rgba(5, 150, 105, ${st.orbitPulse})`;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(gateX, gateY, 12 + (1 - st.orbitPulse) * 26, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = '#059669';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(gateX, gateY, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        drawTag(
          ctx,
          L === 'bn' ? 'নির্দিষ্ট বিন্দু (t = nT)' : 'Fixed Point (t = nT)',
          gateX - 10,
          gateY + 30,
          '#ecfdf5',
          '#059669',
          '#065f46',
          10.5
        );

        // Glowing Golden Sun at center
        const sunGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, 42);
        sunGrad.addColorStop(0, '#fef08a');
        sunGrad.addColorStop(0.55, '#f59e0b');
        sunGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
        ctx.fillStyle = sunGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, 42, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#f59e0b';
        ctx.strokeStyle = '#b45309';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, 24, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Orbiting Planet
        const px = cx + Math.cos(angle) * rx;
        const py = cy + Math.sin(angle) * ry;

        // Radius vector line
        ctx.strokeStyle = 'rgba(2, 132, 199, 0.35)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(px, py);
        ctx.stroke();

        // Planet Sphere
        const pGrad = ctx.createRadialGradient(px - 4, py - 4, 2, px, py, 16);
        pGrad.addColorStop(0, '#7dd3fc');
        pGrad.addColorStop(0.6, '#0284c7');
        pGrad.addColorStop(1, '#0369a1');
        ctx.fillStyle = pGrad;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(px, py, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Tangent Direction Vector
        const tx = -Math.sin(angle) * rx;
        const ty = Math.cos(angle) * ry;
        const tLen = Math.hypot(tx, ty) || 1;
        drawArrow(ctx, px, py, px + (tx / tLen) * 52, py + (ty / tLen) * 52, '#0284c7', 2.8, 9);

        drawTag(
          ctx,
          L === 'bn'
            ? `পর্যায়কাল T = ${periodSec.toFixed(1)} s · পূর্ণ আবর্তন: ${st.periodCount}`
            : `Period T = ${periodSec.toFixed(1)} s · Completed Cycles: ${st.periodCount}`,
          cx,
          height - 34,
          '#ffffff',
          '#38bdf8',
          '#0369a1',
          11.5
        );
      } else if (M === 'shm') {
        // 5. SIMPLE HARMONIC MOTION — Left: Simple Pendulum, Right: Mass-Spring + Live Sine Wave
        const omega = 2.4;
        const phase = st.motionT * omega;
        const dispNorm = Math.sin(phase); // -1 to +1
        const velNorm = Math.cos(phase); // -1 to +1

        if (effDt > 0) {
          st.shmWave.unshift(dispNorm);
          if (st.shmWave.length > 150) st.shmWave.pop();
        }

        // --- LEFT HALF: SIMPLE PENDULUM ---
        const pivX = width * 0.27;
        const pivY = 66;
        const ropeLen = Math.min(height * 0.52, 225);
        const maxTheta = 0.56; // rad (~32 deg)
        const theta = dispNorm * maxTheta;
        const bobX = pivX + Math.sin(theta) * ropeLen;
        const bobY = pivY + Math.cos(theta) * ropeLen;

        // Ceiling Mount
        ctx.fillStyle = '#334155';
        ctx.fillRect(pivX - 58, pivY - 10, 116, 10);

        // Equilibrium vertical dashed line
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(pivX, pivY);
        ctx.lineTo(pivX, pivY + ropeLen + 36);
        ctx.stroke();
        ctx.setLineDash([]);

        // Swing arc trail
        ctx.strokeStyle = 'rgba(5, 150, 105, 0.28)';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(pivX, pivY, ropeLen, Math.PI / 2 - maxTheta, Math.PI / 2 + maxTheta);
        ctx.stroke();

        // Extreme markers -A, O, +A
        ctx.fillStyle = '#475569';
        ctx.font = '700 11px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('−A', pivX - Math.sin(maxTheta) * ropeLen, pivY + Math.cos(maxTheta) * ropeLen + 30);
        ctx.fillText('O', pivX, pivY + ropeLen + 34);
        ctx.fillText('+A', pivX + Math.sin(maxTheta) * ropeLen, pivY + Math.cos(maxTheta) * ropeLen + 30);

        // Pendulum Rod
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(pivX, pivY);
        ctx.lineTo(bobX, bobY);
        ctx.stroke();

        // Pendulum Bob
        const bobGrad = ctx.createRadialGradient(bobX - 5, bobY - 5, 2, bobX, bobY, 18);
        bobGrad.addColorStop(0, '#34d399');
        bobGrad.addColorStop(0.65, '#059669');
        bobGrad.addColorStop(1, '#065f46');
        ctx.fillStyle = bobGrad;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(bobX, bobY, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Restoring Force Vector (points back to equilibrium O!)
        if (Math.abs(dispNorm) > 0.08) {
          const fLen = -dispNorm * 58;
          drawArrow(ctx, bobX, bobY + 26, bobX + fLen, bobY + 26, '#e11d48', 2.8, 8);
        }
        // Velocity Vector (points in direction of motion)
        if (Math.abs(velNorm) > 0.08) {
          const vLen = velNorm * 58;
          drawArrow(ctx, bobX, bobY - 26, bobX + vLen, bobY - 26, '#0284c7', 2.8, 8);
        }

        drawTag(
          ctx,
          L === 'bn' ? 'সরল দোলক (Pendulum)' : 'Simple Pendulum',
          pivX,
          36,
          '#ffffff',
          '#cbd5e1',
          '#0f172a',
          11
        );

        // --- RIGHT HALF: VERTICAL MASS-SPRING + LIVE SINE WAVE ---
        const sprX = width * 0.56;
        const sprTop = 66;
        const eqY = height * 0.52;
        const ampY = Math.min(height * 0.21, 82);
        const massY = eqY - dispNorm * ampY;

        // Ceiling Mount
        ctx.fillStyle = '#334155';
        ctx.fillRect(sprX - 36, sprTop - 10, 72, 10);

        // Equilibrium Horizontal Line
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(sprX - 30, eqY);
        ctx.lineTo(width - 28, eqY);
        ctx.stroke();
        ctx.setLineDash([]);

        // Coil Spring
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2.4;
        ctx.lineJoin = 'round';
        const coils = 10;
        const springLen = massY - 20 - sprTop;
        ctx.beginPath();
        ctx.moveTo(sprX, sprTop);
        ctx.lineTo(sprX, sprTop + 10);
        for (let i = 0; i < coils; i++) {
          const y1 = sprTop + 10 + ((i + 0.25) / coils) * (springLen - 20);
          const y2 = sprTop + 10 + ((i + 0.75) / coils) * (springLen - 20);
          ctx.lineTo(sprX - 14, y1);
          ctx.lineTo(sprX + 14, y2);
        }
        ctx.lineTo(sprX, massY - 20);
        ctx.stroke();

        // Mass Block
        ctx.fillStyle = '#0284c7';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(sprX - 20, massY - 20, 40, 40, 7);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 13px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('m', sprX, massY);

        // Live Sine Wave Trace to the right of the mass
        const waveStartX = sprX + 34;
        const waveEndX = width - 28;
        const waveW = Math.max(80, waveEndX - waveStartX);
        if (st.shmWave.length > 1) {
          // Connector dash from mass to wave pen
          ctx.strokeStyle = '#059669';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.moveTo(sprX + 20, massY);
          ctx.lineTo(waveStartX, massY);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.strokeStyle = '#059669';
          ctx.lineWidth = 2.8;
          ctx.beginPath();
          for (let i = 0; i < st.shmWave.length; i++) {
            const wx = waveStartX + (i / 150) * waveW;
            const wy = eqY - st.shmWave[i] * ampY;
            if (i === 0) ctx.moveTo(wx, wy);
            else ctx.lineTo(wx, wy);
          }
          ctx.stroke();

          ctx.fillStyle = '#059669';
          ctx.beginPath();
          ctx.arc(waveStartX, massY, 5, 0, Math.PI * 2);
          ctx.fill();
        }

        drawTag(
          ctx,
          L === 'bn' ? 'স্প্রিং-ভর ও সাইন তরঙ্গ (x–t)' : 'Mass-Spring & Live Sine Wave',
          (sprX + waveEndX) / 2,
          36,
          '#ffffff',
          '#cbd5e1',
          '#0f172a',
          11
        );

        // Legend at bottom
        drawTag(
          ctx,
          L === 'bn' ? 'নীল: বেগ (v⃗) · লাল: প্রত্যয়নী বল (F⃗ ∝ −x)' : 'Blue: Velocity (v⃗) · Red: Restoring Force (F⃗ ∝ −x)',
          cx,
          height - 28,
          '#ffffff',
          '#bae6fd',
          '#0f172a',
          11
        );
      }
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (propsRef.current.subView === 'relativity') {
        drawRelativityScene(dt);
      } else {
        drawMotionShowcase(dt);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="block w-full h-full rounded-xl select-none"
      aria-label="Module 1 Physics Simulation Canvas"
    />
  );
};
