import { GemSpecies, MINE_ZONES, RoughBoulder } from '../data/gems';
import { sfx } from '../audio/soundEngine';

export type BenchStage = 'inspect' | 'grind' | 'saw' | 'polish' | 'appraised';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

interface WaterDroplet {
  nx: number;
  ny: number;
  r: number;
  slideSpeed: number;
}

export interface PeekWindow {
  nx: number;
  ny: number;
  radius: number;
  rubProgress: number; // 0..1
}

export class OpalWorkbenchCanvas {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private boulder: RoughBoulder | null = null;
  private stage: BenchStage = 'inspect';
  private rafId = 0;
  private time = 0;

  // Interactive states
  public isWet = false;
  private wetWashAnim = 0; // 0..1 wash-off animation
  private sprayFlash = 0; // 0..1 mist flash
  private droplets: WaterDroplet[] = [];
  private pointerDown = false;
  private pointerInside = false;
  private pointerX = 0.52;
  private pointerY = 0.48;
  public windows: PeekWindow[] = [];
  public sawAngle = 0.15;
  public sawOffset = 0;
  private splitAnim = 0;
  public isSliced = false;
  public polishAmount = 0;
  public mountingId = 'loose';
  public hintText = '';
  private hasInteracted = false;
  private shakeTime = 0;
  private particles: Particle[] = [];

  // Callbacks
  public onWindowOpened?: (count: number) => void;
  public onPolishChanged?: (pct: number) => void;
  public onWetSprayed?: (hintLevel: 'strong' | 'faint' | 'none') => void;

  private rockPoly: Array<{ a: number; r: number }> = [];

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D unsupported');
    this.ctx = context;
    this.bindEvents();
    this.loop = this.loop.bind(this);
    this.rafId = requestAnimationFrame(this.loop);
  }

  public destroy() {
    cancelAnimationFrame(this.rafId);
  }

  public setBoulder(boulder: RoughBoulder | null, stage: BenchStage) {
    this.boulder = boulder;
    this.stage = stage;
    this.isWet = false;
    this.wetWashAnim = 0;
    this.sprayFlash = 0;
    this.droplets = [];
    this.windows = [];
    this.sawAngle = (boulder ? (boulder.seed % 100) / 100 - 0.5 : 0) * 0.9;
    this.sawOffset = 0;
    this.splitAnim = 0;
    this.isSliced = false;
    this.polishAmount = 0;
    this.mountingId = 'loose';
    this.particles = [];
    this.buildPolygon();
    // Polish & appraisal stages always show the already-sliced face
    if (stage === 'polish' || stage === 'appraised') {
      this.isSliced = true;
      this.splitAnim = 1;
      if (stage === 'appraised') this.polishAmount = 100;
    }
  }

  public sprayWater() {
    if (!this.boulder) return;
    this.isWet = true;
    this.sprayFlash = 1.0;
    sfx.playSpray();

    const { width, height } = this.getLogicalSize();
    const cx = width / 2;
    const cy = height / 2;

    // Big pressurized mist jet from bottom-right sprayer onto rock!
    for (let i = 0; i < 75; i++) {
      const startX = width * 0.88 + (Math.random() - 0.5) * 18;
      const startY = height * 0.86 + (Math.random() - 0.5) * 18;
      const targetX = cx + (Math.random() - 0.5) * 150;
      const targetY = cy + (Math.random() - 0.5) * 130;
      const frames = 14 + Math.random() * 14;
      this.particles.push({
        x: startX,
        y: startY,
        vx: (targetX - startX) / frames,
        vy: (targetY - startY) / frames,
        gravity: 0.09,
        life: 0,
        maxLife: frames + 14,
        color: i % 3 === 0 ? '#e0f2fe' : i % 3 === 1 ? '#38bdf8' : '#7dd3fc',
        size: 2.5 + Math.random() * 3.8
      });
    }

    // Wash off dusty brown clay particles!
    for (let i = 0; i < 26; i++) {
      this.particles.push({
        x: cx + (Math.random() - 0.5) * 110,
        y: cy + (Math.random() - 0.5) * 90,
        vx: (Math.random() - 0.5) * 3.2,
        vy: 1.2 + Math.random() * 2.5,
        gravity: 0.14,
        life: 0,
        maxLife: 28 + Math.random() * 16,
        color: '#a89078',
        size: 3 + Math.random() * 3
      });
    }

    // Populate glistening water beads clinging to the boulder surface
    this.droplets = [];
    for (let i = 0; i < 22; i++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = Math.sqrt(Math.random()) * 0.76;
      this.droplets.push({
        nx: Math.cos(angle) * dist,
        ny: Math.sin(angle) * dist,
        r: 2.5 + Math.random() * 4.2,
        slideSpeed: 0.0006 + Math.random() * 0.0012
      });
    }

    const strength = this.boulder.seamHintStrength;
    const hint: 'strong' | 'faint' | 'none' =
      strength >= 0.52 ? 'strong' : strength >= 0.24 ? 'faint' : 'none';
    this.onWetSprayed?.(hint);
  }

  public triggerSawSlice(onDone: () => void) {
    if (this.isSliced) return;
    sfx.playSawSlice();
    this.shakeTime = 36;
    const { width, height } = this.getLogicalSize();
    for (let i = 0; i < 65; i++) {
      const t = (Math.random() - 0.5) * 180;
      const cx = width / 2 + Math.cos(this.sawAngle) * t;
      const cy = height / 2 + Math.sin(this.sawAngle) * t;
      this.particles.push({
        x: cx,
        y: cy,
        vx: (Math.random() - 0.5) * 7.5,
        vy: (Math.random() - 0.5) * 7.5 - 1.5,
        gravity: 0.14,
        life: 0,
        maxLife: 32 + Math.random() * 25,
        color: Math.random() < 0.6 ? '#fbbf24' : '#f97316',
        size: 2 + Math.random() * 3.2
      });
    }

    let step = 0;
    const anim = () => {
      step++;
      this.splitAnim = Math.min(1, step / 28);
      if (step < 28) {
        requestAnimationFrame(anim);
      } else {
        this.isSliced = true;
        const spec = this.boulder?.trueSpecies;
        if (spec) {
          sfx.playSparkleChime(
            spec.rarity === 'SSS' || spec.rarity === 'S'
              ? 'jackpot'
              : spec.rarity === 'DUD'
              ? 'low'
              : 'high'
          );
        }
        onDone();
      }
    };
    requestAnimationFrame(anim);
  }

  public computeCutScore(sawLevel: number): { precision: number; hitFracture: boolean } {
    if (!this.boulder) return { precision: 1, hitFracture: false };
    const distFromCore = Math.abs(this.sawOffset - this.boulder.coreOffsetY);
    let angleDiff = Math.abs(this.sawAngle - this.boulder.fractureAngle);
    while (angleDiff > Math.PI) angleDiff = Math.abs(angleDiff - Math.PI);

    const hitFracture = this.boulder.hasFracture && angleDiff < 0.28 && sawLevel < 4;
    const basePrecision = Math.max(0.58, 1.06 - distFromCore * 0.95 + (sawLevel - 1) * 0.04);
    const precision = Math.min(1.18, hitFracture ? basePrecision * 0.72 : basePrecision);
    return { precision, hitFracture };
  }

  private buildPolygon() {
    this.rockPoly = [];
    const seed = this.boulder ? this.boulder.seed : 42;
    const rough = this.boulder ? this.boulder.crustRoughness : 0.5;
    const pts = 18;
    for (let i = 0; i < pts; i++) {
      const a = (i / pts) * Math.PI * 2;
      const pseudo = Math.sin(seed * 0.13 + i * 2.37) * 0.5 + Math.cos(seed * 0.07 + i * 4.1) * 0.5;
      const r = 0.84 + pseudo * 0.15 * rough;
      this.rockPoly.push({ a, r });
    }
  }

  private getLogicalSize() {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(260, rect.width || 340);
    const h = Math.max(200, rect.height || 235);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (this.canvas.width !== Math.round(w * dpr) || this.canvas.height !== Math.round(h * dpr)) {
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
    }
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { width: w, height: h };
  }

  private bindEvents() {
    const updatePos = (clientX: number, clientY: number) => {
      const rect = this.canvas.getBoundingClientRect();
      this.pointerX = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
      this.pointerY = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
    };

    this.canvas.addEventListener('pointerenter', () => {
      this.pointerInside = true;
    });
    this.canvas.addEventListener('pointerleave', () => {
      if (!this.pointerDown) this.pointerInside = false;
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      this.pointerInside = true;
      this.pointerDown = true;
      this.hasInteracted = true;
      this.canvas.setPointerCapture(e.pointerId);
      updatePos(e.clientX, e.clientY);
      this.handleInteract(true);
    });

    this.canvas.addEventListener('pointermove', (e) => {
      this.pointerInside = true;
      updatePos(e.clientX, e.clientY);
      if (this.pointerDown) this.handleInteract(false);
    });

    const onUp = () => {
      this.pointerDown = false;
    };
    this.canvas.addEventListener('pointerup', onUp);
    this.canvas.addEventListener('pointercancel', onUp);
  }

  private handleInteract(isInitialTap: boolean) {
    if (!this.boulder) return;
    const { width, height } = this.getLogicalSize();
    const cx = width / 2;
    const cy = height / 2;
    const radius = Math.min(width, height) * 0.35;
    const px = this.pointerX * width;
    const py = this.pointerY * height;
    const nx = (px - cx) / radius;
    const ny = (py - cy) / radius;
    const dist = Math.hypot(nx, ny);

    if (this.stage === 'grind' && dist < 0.88) {
      let target = this.windows.find((w) => Math.hypot(w.nx - nx, w.ny - ny) < 0.36);
      if (!target && this.windows.length < 3 && (isInitialTap || this.windows.every((w) => w.rubProgress >= 1))) {
        target = { nx, ny, radius: 0.25, rubProgress: 0.25 };
        this.windows.push(target);
      }
      if (target) {
        const prevComplete = target.rubProgress >= 1;
        target.rubProgress = Math.min(1, target.rubProgress + (isInitialTap ? 0.22 : 0.13));
        sfx.playGrindTick(1.2);
        this.spawnSparks(px, py, '#cbd5e1', '#fb923c', 5);
        if (!prevComplete && target.rubProgress >= 1) {
          const wSpec = this.boulder.windowSpecies;
          sfx.playSparkleChime(wSpec.rarity === 'DUD' ? 'low' : 'high');
          this.onWindowOpened?.(this.windows.filter((w) => w.rubProgress >= 0.95).length);
        }
      }
    } else if (this.stage === 'saw' && !this.isSliced) {
      this.sawAngle = Math.atan2(py - cy, px - cx);
      this.sawOffset = Math.max(-0.28, Math.min(0.28, (py - cy) / (radius * 2.2)));
    } else if (this.stage === 'polish' && dist < 0.95 && this.polishAmount < 100) {
      this.polishAmount = Math.min(100, this.polishAmount + (isInitialTap ? 8 : 3.2));
      sfx.playPolishTick();
      this.spawnSparks(px, py, '#fef08a', '#38bdf8', 3);
      this.onPolishChanged?.(Math.round(this.polishAmount));
    }
  }

  private spawnSparks(x: number, y: number, c1: string, c2: string, count: number) {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 4.5,
        vy: (Math.random() - 0.5) * 4.5 - 0.9,
        gravity: 0.12,
        life: 0,
        maxLife: 18 + Math.random() * 14,
        color: Math.random() < 0.5 ? c1 : c2,
        size: 1.8 + Math.random() * 2.4
      });
    }
  }

  private traceBoulderPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number) {
    ctx.beginPath();
    this.rockPoly.forEach((pt, idx) => {
      const x = cx + Math.cos(pt.a) * radius * pt.r;
      const y = cy + Math.sin(pt.a) * radius * pt.r;
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
  }

  private drawOpalOrGeodeInterior(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number,
    species: GemSpecies,
    glossPct: number
  ) {
    const bgGrad = ctx.createRadialGradient(cx - r * 0.2, cy - r * 0.2, r * 0.05, cx, cy, r);
    bgGrad.addColorStop(0, species.bodyColor);
    bgGrad.addColorStop(1, '#05070e');
    ctx.fillStyle = bgGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.96, 0, Math.PI * 2);
    ctx.clip();

    const t = this.time * 0.025;
    const [c0, c1, c2, c3] = species.palette;

    if (species.patternType === 'potch') {
      for (let i = 0; i < 24; i++) {
        ctx.fillStyle = i % 2 === 0 ? c0 : c1;
        ctx.globalAlpha = 0.24;
        const sx = cx + Math.sin(i * 3.1) * r * 0.65;
        const sy = cy + Math.cos(i * 2.7) * r * 0.65;
        ctx.beginPath();
        ctx.arc(sx, sy, r * (0.06 + (i % 4) * 0.03), 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (species.patternType === 'geode_crystal') {
      const bandColors = ['#cbd5e1', c1, '#f8fafc', c3];
      bandColors.forEach((bc, idx) => {
        ctx.strokeStyle = bc;
        ctx.lineWidth = r * 0.055;
        ctx.globalAlpha = 0.75;
        ctx.beginPath();
        ctx.arc(cx, cy, r * (0.92 - idx * 0.06), 0, Math.PI * 2);
        ctx.stroke();
      });

      ctx.globalAlpha = 1;
      ctx.fillStyle = '#090514';
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.66, 0, Math.PI * 2);
      ctx.fill();

      const teeth = 22;
      for (let i = 0; i < teeth; i++) {
        const a = (i / teeth) * Math.PI * 2;
        const outerR = r * 0.72;
        const tipR = r * (0.24 + (i % 3) * 0.09);
        const spread = 0.16;
        const x1 = cx + Math.cos(a - spread) * outerR;
        const y1 = cy + Math.sin(a - spread) * outerR;
        const x2 = cx + Math.cos(a + spread) * outerR;
        const y2 = cy + Math.sin(a + spread) * outerR;
        const tx = cx + Math.cos(a) * tipR;
        const ty = cy + Math.sin(a) * tipR;

        const shimmer = 0.55 + 0.45 * Math.sin(t * 2.4 + i * 1.3);
        ctx.fillStyle = i % 3 === 0 ? c0 : i % 3 === 1 ? c1 : c2;
        ctx.globalAlpha = 0.65 + shimmer * 0.32;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(tx, ty);
        ctx.lineTo(x2, y2);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = '#ffffff';
        ctx.globalAlpha = shimmer * 0.55;
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
    } else if (species.patternType === 'harlequin' || species.patternType === 'broadflash') {
      const cols = species.patternType === 'harlequin' ? 6 : 4;
      const cell = (r * 1.8) / cols;
      for (let gx = -cols; gx <= cols; gx++) {
        for (let gy = -cols; gy <= cols; gy++) {
          const px = cx + gx * cell * 0.75 + (gy % 2) * cell * 0.35;
          const py = cy + gy * cell * 0.75;
          if (Math.hypot(px - cx, py - cy) > r * 0.95) continue;
          const wave = Math.sin(t * 2.1 + gx * 0.9 + gy * 1.2);
          const paletteIdx = Math.abs(gx * 3 + gy * 5) % 4;
          ctx.fillStyle = [c0, c1, c2, c3][paletteIdx];
          ctx.globalAlpha = Math.max(0.18, 0.55 + wave * 0.42);
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(0.35 + (gx - gy) * 0.12);
          ctx.beginPath();
          ctx.moveTo(0, -cell * 0.48);
          ctx.lineTo(cell * 0.44, 0);
          ctx.lineTo(0, cell * 0.48);
          ctx.lineTo(-cell * 0.44, 0);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }
    } else if (species.patternType === 'galaxy' || species.patternType === 'ribbon') {
      for (let i = 0; i < 16; i++) {
        const a = t * 0.9 + (i / 16) * Math.PI * 2;
        ctx.strokeStyle = [c0, c1, c2, c3][i % 4];
        ctx.lineWidth = r * 0.13;
        ctx.globalAlpha = 0.52 + 0.3 * Math.sin(t * 2 + i);
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * r * 0.18, cy + Math.sin(a) * r * 0.18, r * (0.22 + (i % 5) * 0.13), a, a + 1.55);
        ctx.stroke();
      }
    } else {
      for (let i = 0; i < 48; i++) {
        const a = i * 2.39996;
        const rad = Math.sqrt(i / 48) * r * 0.88;
        const sx = cx + Math.cos(a) * rad;
        const sy = cy + Math.sin(a) * rad;
        const blink = 0.35 + 0.65 * Math.abs(Math.sin(t * 2.5 + i));
        ctx.fillStyle = [c0, c1, c2, c3][i % 4];
        ctx.globalAlpha = blink;
        ctx.beginPath();
        ctx.arc(sx, sy, r * 0.055, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (glossPct < 98) {
      const matteAlpha = ((100 - glossPct) / 100) * 0.62;
      ctx.fillStyle = `rgba(203, 213, 225, ${matteAlpha * 0.55})`;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
      ctx.strokeStyle = `rgba(241, 245, 249, ${matteAlpha})`;
      ctx.lineWidth = 1.4;
      for (let s = -r; s < r; s += 9) {
        ctx.beginPath();
        ctx.moveTo(cx - r, cy + s);
        ctx.lineTo(cx + r, cy + s + 14);
        ctx.stroke();
      }
    }

    if (glossPct > 25) {
      const shineAlpha = ((glossPct - 25) / 75) * 0.55;
      const specGrad = ctx.createLinearGradient(cx - r * 0.6, cy - r * 0.7, cx + r * 0.2, cy + r * 0.1);
      specGrad.addColorStop(0, `rgba(255,255,255,${shineAlpha})`);
      specGrad.addColorStop(0.5, 'rgba(255,255,255,0.05)');
      specGrad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = specGrad;
      ctx.beginPath();
      ctx.ellipse(cx - r * 0.22, cy - r * 0.28, r * 0.52, r * 0.28, -0.45, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private loop() {
    this.rafId = requestAnimationFrame(this.loop);
    this.time++;

    if (this.isWet && this.wetWashAnim < 1) {
      this.wetWashAnim = Math.min(1, this.wetWashAnim + 0.06);
    }
    if (this.sprayFlash > 0) {
      this.sprayFlash = Math.max(0, this.sprayFlash - 0.05);
    }

    const { width, height } = this.getLogicalSize();
    const ctx = this.ctx;
    ctx.clearRect(0, 0, width, height);

    // Velvet lapidary mat background
    const matGrad = ctx.createRadialGradient(width / 2, height / 2, 20, width / 2, height / 2, width * 0.75);
    matGrad.addColorStop(0, '#171d2e');
    matGrad.addColorStop(1, '#090c14');
    ctx.fillStyle = matGrad;
    ctx.fillRect(0, 0, width, height);

    if (!this.boulder) return;

    ctx.save();
    if (this.shakeTime > 0) {
      this.shakeTime--;
      ctx.translate((Math.random() - 0.5) * 7, (Math.random() - 0.5) * 7);
    }

    const cx = width / 2;
    const cy = height / 2;
    const radius = Math.min(width, height) * 0.36;
    const zone = MINE_ZONES.find((z) => z.id === this.boulder!.zoneId) || MINE_ZONES[0];

    if (this.isSliced || this.splitAnim > 0) {
      const sep = this.stage === 'saw' ? this.splitAnim * 16 : 0;
      this.traceBoulderPath(ctx, cx, cy + sep * 0.2, radius * 1.02);
      ctx.fillStyle = zone.crustPalette[0];
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = zone.crustPalette[1];
      ctx.stroke();

      if (this.stage === 'appraised' && this.mountingId !== 'loose') {
        ctx.save();
        ctx.strokeStyle =
          this.mountingId === 'royal_tiara'
            ? '#fde047'
            : this.mountingId === 'gold_pendant'
            ? '#f59e0b'
            : '#e2e8f0';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.arc(cx, cy, radius * this.boulder.coreRadiusRatio + 10, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      const coreR = radius * Math.max(0.42, this.boulder.coreRadiusRatio * 1.15);
      this.drawOpalOrGeodeInterior(
        ctx,
        cx + this.boulder.coreOffsetX * radius * 0.35,
        cy + this.boulder.coreOffsetY * radius * 0.35,
        coreR,
        this.boulder.trueSpecies,
        this.stage === 'saw' ? 38 : this.polishAmount
      );
    } else {
      // UNCUT ROUGH BOULDER
      ctx.save();
      this.traceBoulderPath(ctx, cx, cy, radius);

      // Dry state = dusty light desert clay; Wet state = washed deep obsidian/wet stone!
      const crustGrad = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
      if (this.isWet) {
        crustGrad.addColorStop(0, '#1e293b');
        crustGrad.addColorStop(0.55, '#0f172a');
        crustGrad.addColorStop(1, '#020617');
      } else {
        crustGrad.addColorStop(0, '#8c7a6b');
        crustGrad.addColorStop(0.6, zone.crustPalette[0]);
        crustGrad.addColorStop(1, zone.crustPalette[1]);
      }
      ctx.fillStyle = crustGrad;
      ctx.fill();
      ctx.lineWidth = this.isWet ? 3.5 : 2.5;
      ctx.strokeStyle = this.isWet ? 'rgba(125, 211, 252, 0.45)' : 'rgba(255,255,255,0.14)';
      ctx.stroke();
      ctx.clip();

      // Dry dusty chalk coat (washed away when sprayed!)
      if (this.wetWashAnim < 1) {
        const dustAlpha = (1 - this.wetWashAnim) * 0.42;
        ctx.fillStyle = `rgba(214, 199, 178, ${dustAlpha})`;
        ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
      }

      // Craggy surface texture lines
      ctx.strokeStyle = this.isWet ? 'rgba(148, 163, 184, 0.22)' : 'rgba(0,0,0,0.32)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 7; i++) {
        const yOff = (i - 3) * radius * 0.25;
        ctx.beginPath();
        ctx.moveTo(cx - radius, cy + yOff);
        ctx.quadraticCurveTo(cx, cy + yOff + (i % 2 ? 1 : -1) * 18, cx + radius, cy + yOff - 8);
        ctx.stroke();
      }

      // Wet color-bar mineral veins! Dramatically more vivid once wet!
      const wSpec = this.boulder.windowSpecies;
      const hintVis = this.isWet
        ? Math.max(0.22, this.boulder.seamHintStrength * 1.15)
        : this.boulder.seamHintStrength * 0.18;

      if (hintVis > 0.14) {
        ctx.save();
        const shimmer = 0.65 + 0.35 * Math.sin(this.time * 0.08);
        ctx.strokeStyle = wSpec.rarity === 'DUD' ? '#64748b' : wSpec.palette[0];
        ctx.shadowColor = wSpec.rarity === 'DUD' ? 'transparent' : wSpec.palette[1];
        ctx.shadowBlur = this.isWet ? 12 : 0;
        ctx.globalAlpha = Math.min(0.95, hintVis * shimmer);
        ctx.lineWidth = this.isWet ? 5.5 : 2;
        ctx.beginPath();
        ctx.moveTo(cx - radius * 0.62, cy + radius * 0.12);
        ctx.bezierCurveTo(cx - 14, cy - 22, cx + 20, cy + 18, cx + radius * 0.58, cy - radius * 0.18);
        ctx.stroke();

        if (this.isWet && this.boulder.seamHintStrength >= 0.45 && wSpec.rarity !== 'DUD') {
          ctx.strokeStyle = wSpec.palette[2];
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(cx - radius * 0.4, cy + radius * 0.32);
          ctx.quadraticCurveTo(cx + 8, cy + 16, cx + radius * 0.44, cy + radius * 0.08);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Wet glossy specular reflection + 3D water beads clinging to rock!
      if (this.isWet) {
        const sheenGrad = ctx.createLinearGradient(cx - radius * 0.7, cy - radius * 0.8, cx + radius * 0.2, cy);
        sheenGrad.addColorStop(0, `rgba(224, 242, 254, ${0.32 * this.wetWashAnim})`);
        sheenGrad.addColorStop(0.5, 'rgba(56, 189, 248, 0.06)');
        sheenGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = sheenGrad;
        ctx.beginPath();
        ctx.ellipse(cx - radius * 0.18, cy - radius * 0.28, radius * 0.62, radius * 0.3, -0.35, 0, Math.PI * 2);
        ctx.fill();

        for (const d of this.droplets) {
          d.ny += d.slideSpeed;
          if (d.ny > 0.75) d.ny = -0.68;
          const dx = cx + d.nx * radius;
          const dy = cy + d.ny * radius;
          ctx.fillStyle = 'rgba(125, 211, 252, 0.55)';
          ctx.beginPath();
          ctx.arc(dx, dy, d.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(dx - d.r * 0.3, dy - d.r * 0.3, d.r * 0.32, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Stage: INSPECT -> Interactive UV Jeweler's Torch spotlight!
      if (this.stage === 'inspect') {
        const autoSwayX = 0.5 + Math.cos(this.time * 0.03) * 0.16;
        const autoSwayY = 0.5 + Math.sin(this.time * 0.04) * 0.12;
        const tx = (this.pointerInside ? this.pointerX : autoSwayX) * width;
        const ty = (this.pointerInside ? this.pointerY : autoSwayY) * height;
        const beamR = radius * 0.54;

        // Subsurface fluorescence hotspot near boulder's hidden core!
        const sweetX = cx + this.boulder.coreOffsetX * radius * 0.9;
        const sweetY = cy + this.boulder.coreOffsetY * radius * 0.9;
        const proximity = Math.max(0, 1 - Math.hypot(tx - sweetX, ty - sweetY) / (radius * 0.85));

        const torchGrad = ctx.createRadialGradient(tx, ty, 3, tx, ty, beamR);
        const glowColor = wSpec.rarity === 'DUD' ? '#818cf8' : wSpec.palette[0];
        const reaction = Math.min(0.95, (0.2 + this.boulder.seamHintStrength * 0.75) * (0.45 + proximity * 0.75) * (this.isWet ? 1.25 : 0.85));
        torchGrad.addColorStop(0, glowColor);
        torchGrad.addColorStop(0.45, `rgba(139, 92, 246, ${reaction * 0.55})`);
        torchGrad.addColorStop(1, 'rgba(0,0,0,0)');

        ctx.globalCompositeOperation = 'screen';
        ctx.fillStyle = torchGrad;
        ctx.beginPath();
        ctx.arc(tx, ty, beamR, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      }

      // Rubbed Peek Windows
      for (const win of this.windows) {
        const wx = cx + win.nx * radius;
        const wy = cy + win.ny * radius;
        const wr = win.radius * radius * (0.45 + 0.55 * win.rubProgress);
        ctx.save();
        ctx.beginPath();
        ctx.arc(wx, wy, wr, 0, Math.PI * 2);
        ctx.clip();
        this.drawOpalOrGeodeInterior(ctx, wx, wy, wr * 1.15, this.boulder.windowSpecies, 85);
        ctx.restore();

        ctx.strokeStyle = win.rubProgress >= 1 ? '#fde047' : '#e2e8f0';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(wx, wy, wr, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (this.stage === 'saw' && this.boulder.hasFracture) {
        ctx.save();
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.72)';
        ctx.setLineDash([5, 5]);
        ctx.lineWidth = 2.6;
        const fa = this.boulder.fractureAngle;
        ctx.beginPath();
        ctx.moveTo(cx - Math.cos(fa) * radius * 0.78, cy - Math.sin(fa) * radius * 0.78);
        ctx.lineTo(cx + Math.cos(fa) * radius * 0.78, cy + Math.sin(fa) * radius * 0.78);
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore(); // end boulder clip

      // Visible UV Torch reticle ring outside clip so player sees the flashlight beam clearly!
      if (this.stage === 'inspect') {
        const autoSwayX = 0.5 + Math.cos(this.time * 0.03) * 0.16;
        const autoSwayY = 0.5 + Math.sin(this.time * 0.04) * 0.12;
        const tx = (this.pointerInside ? this.pointerX : autoSwayX) * width;
        const ty = (this.pointerInside ? this.pointerY : autoSwayY) * height;
        ctx.save();
        ctx.strokeStyle = 'rgba(192, 132, 252, 0.75)';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(tx, ty, radius * 0.42, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (this.stage === 'saw') {
        ctx.save();
        const offX = -Math.sin(this.sawAngle) * this.sawOffset * radius;
        const offY = Math.cos(this.sawAngle) * this.sawOffset * radius;
        ctx.strokeStyle = '#ef4444';
        ctx.shadowColor = '#ef4444';
        ctx.shadowBlur = 10;
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(
          cx + offX - Math.cos(this.sawAngle) * radius * 1.18,
          cy + offY - Math.sin(this.sawAngle) * radius * 1.18
        );
        ctx.lineTo(
          cx + offX + Math.cos(this.sawAngle) * radius * 1.18,
          cy + offY + Math.sin(this.sawAngle) * radius * 1.18
        );
        ctx.stroke();
        ctx.restore();
      }
    }

    // Blue mist flash overlay right on spray click
    if (this.sprayFlash > 0) {
      ctx.fillStyle = `rgba(125, 211, 252, ${this.sprayFlash * 0.22})`;
      ctx.fillRect(0, 0, width, height);
    }

    // Animated finger tutorial hint (until player first touches the rock)
    const needHint =
      this.hintText &&
      !this.pointerDown &&
      ((this.stage === 'grind' && this.windows.length === 0) ||
        (this.stage === 'saw' && !this.isSliced && !this.hasInteracted) ||
        (this.stage === 'polish' && this.polishAmount < 6));
    if (needHint) {
      const hx = cx + Math.sin(this.time * 0.07) * radius * 0.55;
      const hy = cy + radius * 0.22 + Math.abs(Math.cos(this.time * 0.07)) * 6;
      ctx.save();
      ctx.font = '34px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = 8;
      ctx.fillText('👆', hx, hy);
      ctx.font = 'bold 13px sans-serif';
      const tw = ctx.measureText(this.hintText).width + 20;
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(9, 13, 22, 0.86)';
      ctx.fillRect(cx - tw / 2, height - 34, tw, 24);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(cx - tw / 2, height - 34, tw, 24);
      ctx.fillStyle = '#fde047';
      ctx.fillText(this.hintText, cx, height - 22);
      ctx.restore();
    }

    // Update & render particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life++;
      p.x += p.vx;
      p.y += p.vy;
      p.vy += p.gravity;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = 1 - p.life / p.maxLife;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }
}
