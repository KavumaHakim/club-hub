import React, { useEffect, useRef } from 'react';

// A globe whose land is written in code: the program below, repeated along the latitudes.
// It turns until Naggalama faces the visitor and stops; dragging turns it, letting go
// brings it home. Plain canvas, so the landing page doesn't have to load Three.js.

// Counts a student's longest run of days present, like the club's own challenge.
const PROGRAM =
  "days=readline().split('');best=run=0;days.forEach(d=>{run=d==='P'?run+1:0;best=Math.max(best,run)});console.log(best);";

// Land in 1.5 degree cells, 240 x 120, one bit each, from 90N 180W. Natural Earth 1:110m (public domain).
const LAND_COLS = 240;
const LAND_ROWS = 120;
const LAND = atob(
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB//8////44AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPx/n/////AAAA/AAYAAAAfAAAAAAAAAAAAAAAAEO3v4f////+AAAPgAAAAAAAAcAAAAAAAAAAAAAADAAAfgP////+AAAHAAAAAAAAAMAAAAAAAAAAAAAAA9jjCAAP///+AAAAAAAAHgAAP/8AAPAAAAAAAAAAcAAAAAAD///8AAAAAAAAYAAD//gAAAAAAAAAAAAAe6zs/AAB///4AAAAAAABgDA/////wGAAAAwAEAAAI/wM//AAf//4AAAAAAABwHf/////z/+AABAB//wPI/+sEP4A///wAAAAf8AACHf////////8B8wH/////ww3mB4Af/8AAAAD//xjf7v///////////7A////////+B/g//gAAAAH//4///f///////////GH////////0P5Af4AH4AAPx+H///////////////AAf///////Ng+AP4ADAAA/n////////////////+AD///////8COMAHwAAAAD/P///////////////v8AD/7/////4APwABgAAAAH/P//////////////wfAAA+AH////4APzAAAAAAAD/D/////////////JhgAAAFAAf///8AH/gAAAAAIAOD////////////4AHAAAAQAAP////wH/gAAAAAMBuP////////////wAPgAACAAAH////+f/8AAAAAWAhf////////////AAPAAAAAAAT////+f/+AAAAA3H//////////////+AOAAAAAAAB/////f/8AAAAAHn//////////////+AIAAAAAAAB//////8wAAAAAMf//////////////9AAAAAAAAAA//////2HAAAAAF///////////////4AAAAAAAAAAf/////+AgAAAAD///////////////4AAAAAAAAAAf//////wAAAAAB///yfx/////////wAAAAAAAAAAf/////yAAAAAAB/z/gPj/////////jAAAAAAAAAAf/////gAAAAAA/wY/gDx////////8HAAAAAAAAAAf/////AAAAAAA/gGfnn4////////wAAAAAAAAAAAf////+AAAAAAA/ACY//4///////1gGAAAAAAAAAAP////8AAAAAAA/ACM//4///////hwEAAAAAAAAAAH////4AAAAAAAOLgA//////////4wcAAAAAAAAAAH////4AAAAAAAN/gDC/////////wz8AAAAAAAAAAB////wAAAAAAAf/gAA/////////wDgAAAAAAAAAAA////AAAAAAAA//8YB/////////4EAAAAAAAAAAAAX///AAAAAAAA///f//////////4AAAAAAAAAAAAAX/5BAAAAAAAB//////z///////4AAAAAAAAAAAAAb/gBAAAAAAAH////8/5///////4AAAAAAAAAAAAAF/gBoAAAAAAP////+/4f//////wAAAAAAAAAAAAAE/gAAAAAAAAP////+f8wH/////gAAAAAAAAAAAAAAfgAAAAAAAAf/////P/4D/////IAAAAAAAAAAAAAAPgAQAAAAAAf/////v/8D/+f/4AAAAAAAAAAAAAAAPgwOAAAAAAf/////n/4Af8P+AAAAAAAAAAAAAAAAHxwAwAAAAAf/////n/wAfwH+wAAAAAAAAAAAAAAAB/gAAAAAAAf/////z/gAfgH+AMAAAAAAAAAAAAAAAT8AAAAAAAf/////z+AAfAF/AIAAAAAAAAAAAAAAAB+AAAAAAAf/////94AAOAB/gIAAAAAAAAAAAAAAAAMAAAAAAAf//////AAAOAA/gCAAAAAAAAAAAAAAAAEBQAAAAAP/////+MAAGAAHAFAAAAAAAAAAAAAAAACDfgAAAAH//////8AAGAACAAAAAAAAAAAAAAAAAABP/wAAAAH//////4AABABgADAAAAAAAAAAAAAAAAAP/4AAAAD//////4AABAAQABAAAAAAAAAAAAAAAAAP//gAAAA/H////wAAAACYBgAAAAAAAAAAAAAAAAAH//wAAAAAA////wAAAADYDAAAAAAAAAAAAAAAAAAP//wAAAAAA////gAAAABoPgAAAAAAAAAAAAAAAAAf//4AAAAAA///+AAAAAA4fuQAAAAAAAAAAAAAAAA///+AAAAAA///8AAAAAAYfASAAAAAAAAAAAAAAAA////AAAAAA///4AAAAAAcfYBYAAAAAAAAAAAAAAA////8AAAAAf//4AAAAAAOCEh/AAAAAAAAAAAAAAA/////AAAAAP//wAAAAAAGAAAPgAAAAAAAAAAAAAA/////gAAAAP//wAAAAAADIABPwIAAAAAAAAAAAAAf////gAAAAH//wAAAAAAAOAAPYCAAAAAAAAAAAAAP////AAAAAH//4AAAAAAAACAAMAAAAAAAAAAAAAAP///+AAAAAH//4AAAAAAAAAAAAAAAAAAAAAAAAAAH///+AAAAAH//4AAAAAAAAAHhAAAAAAAAAAAAAAAH///8AAAAAP//4IAAAAAAAAvjAAAAAAAAAAAAAAAD///8AAAAAP//4cAAAAAAAB/jgAAAAAAAAAAAAAAA///8AAAAAP//h4AAAAAAAD/7gAAAAAAAAAAAAAAAf//8AAAAAP//B4AAAAAAAH//wAAAAAAAAAAAAAAAf//4AAAAAH/+AwAAAAAAAf//4AQAAAAAAAAAAAAAf//4AAAAAH//BwAAAAAAB///8AIAAAAAAAAAAAAAf//gAAAAAD//BwAAAAAAD///+AAAAAAAAAAAAAAAf/8AAAAAAD/+BgAAAAAAD////AAAAAAAAAAAAAAAf/8AAAAAAD/8AAAAAAAAD////AAAAAAAAAAAAAAAf/8AAAAAAD/8AAAAAAAAD////AAAAAAAAAAAAAAA//4AAAAAAB/4AAAAAAAAB////AAAAAAAAAAAAAAA//wAAAAAAA/wAAAAAAAAB////AAAAAAAAAAAAAAA//gAAAAAAA/gAAAAAAAAB/h//AAAAAAAAAAAAAAA//AAAAAAAA+AAAAAAAAAB+Av+AAAAAAAAAAAAAAA/8AAAAAAAAAAAAAAAAAAAAAP8AAQAAAAAAAAAAAB/8AAAAAAAAAAAAAAAAAAAAAH8AAIAAAAAAAAAAAB/4AAAAAAAAAAAAAAAAAAAAADQAAOAAAAAAAAAAAB/gAAAAAAAAAAAAAAAAAAAAAAAAAMAAAAAAAAAAAB+AAAAAAAAAAAAAAAAAAAAAAAYAAIAAAAAAAAAAAB+AAAAAAAAAAAAAAAAAAAAAAAYAAwAAAAAAAAAAAD8AAAAAAAAAAAAAAAAAAAAAAAAADAAAAAAAAAAAAD4AAAAAAAAAAAAAAAAAAAAAAAAAHAAAAAAAAAAAAD8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA+AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
);

const RAD = Math.PI / 180;
const NAGGALAMA = { lat: 0.52, lon: 32.78 };
// Facing slightly north-west of the marker leaves Africa whole and Europe in view.
const HOME = { lat: 9, lon: 24 };
const EASE_MS = 1600;

const isLand = (lat: number, lon: number): boolean => {
  const col = Math.floor((((lon + 540) % 360) * LAND_COLS) / 360) % LAND_COLS;
  const bit = Math.min(LAND_ROWS - 1, Math.floor(((90 - lat) * LAND_ROWS) / 180)) * LAND_COLS + col;
  return ((LAND.charCodeAt(bit >> 3) >> (7 - (bit & 7))) & 1) === 1;
};

interface Glyph {
  sinLat: number;
  cosLat: number;
  lon: number;
  char: number;
}

/** Glyphs spaced `step` degrees apart along lines of latitude, on land only. */
const layGlyphs = (step: number): Glyph[] => {
  const glyphs: Glyph[] = [];
  for (let lat = 84; lat > -60; lat -= step) {
    const count = Math.round((360 * Math.cos(lat * RAD)) / step);
    for (let i = 0; i < count; i++) {
      const lon = -180 + (i * 360) / count;
      if (!isLand(lat, lon)) continue;
      glyphs.push({ sinLat: Math.sin(lat * RAD), cosLat: Math.cos(lat * RAD), lon: lon * RAD, char: glyphs.length % PROGRAM.length });
    }
  }
  return glyphs;
};

const CodeGlobe: React.FC<{ className?: string }> = ({ className = '' }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const styles = getComputedStyle(canvas);
    const token = (name: string) => styles.getPropertyValue(name).trim();
    const atlas = document.createElement('canvas');
    let glyphs: Glyph[] = [];
    let width = 0;
    let height = 0;
    let radius = 0;
    let cell = 0;
    let dpr = 1;
    let frame = 0;
    const view = still ? { ...HOME } : { lat: HOME.lat + 14, lon: HOME.lon - 130 };

    const draw = () => {
      const cx = width / 2;
      const cy = height / 2;
      const lat0 = view.lat * RAD;
      const lon0 = view.lon * RAD;
      const sin0 = Math.sin(lat0);
      const cos0 = Math.cos(lat0);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      const sea = ctx.createRadialGradient(cx - radius * 0.4, cy - radius * 0.45, 0, cx, cy, radius);
      // The lit side is the lighter of the two tones, which swap places between themes.
      const [lit, shade] = document.documentElement.classList.contains('dark') ? ['--ch-surface-2', '--ch-bg'] : ['--ch-bg', '--ch-surface-2'];
      sea.addColorStop(0, token(lit));
      sea.addColorStop(1, token(shade));
      ctx.fillStyle = sea;
      ctx.strokeStyle = token('--ch-divider');
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const box = atlas.height;
      for (const g of glyphs) {
        const sinL = Math.sin(g.lon - lon0);
        const cosL = Math.cos(g.lon - lon0);
        const z = sin0 * g.sinLat + cos0 * g.cosLat * cosL;
        if (z < 0.04) continue;
        const x = g.cosLat * sinL;
        const y = cos0 * g.sinLat - sin0 * g.cosLat * cosL;
        // Lit from the upper left, so the far side falls into shade.
        ctx.globalAlpha = Math.min(1, 0.16 + 0.95 * Math.max(0, -0.42 * x + 0.4 * y + 0.8 * z));
        // East and north on the sphere, so each character lies flat on the surface.
        ctx.setTransform(
          cosL * dpr,
          -sin0 * sinL * dpr,
          g.sinLat * sinL * dpr,
          (cos0 * g.cosLat + sin0 * g.sinLat * cosL) * dpr,
          (cx + x * radius) * dpr,
          (cy - y * radius) * dpr,
        );
        ctx.drawImage(atlas, g.char * box, 0, box, box, -cell / 2, -cell / 2, cell, cell);
      }
      ctx.globalAlpha = 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const homeLat = NAGGALAMA.lat * RAD;
      const homeLon = NAGGALAMA.lon * RAD - lon0;
      if (sin0 * Math.sin(homeLat) + cos0 * Math.cos(homeLat) * Math.cos(homeLon) < 0.15) return;
      const px = Math.round(cx + Math.cos(homeLat) * Math.sin(homeLon) * radius);
      const py = Math.round(cy - (cos0 * Math.sin(homeLat) - sin0 * Math.cos(homeLat) * Math.cos(homeLon)) * radius);
      const lift = Math.round(Math.max(28, radius * 0.13));
      ctx.font = '600 14px Archivo, system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      const label = 'Naggalama';
      const labelWidth = Math.ceil(ctx.measureText(label).width) + 20;
      ctx.fillStyle = ctx.strokeStyle = token('--ch-accent');
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + lift, py - lift);
      ctx.stroke();
      ctx.lineWidth = 1;
      ctx.fillRect(px - 5, py - 5, 10, 10);
      ctx.fillRect(px + lift - 1, py - lift - 14, labelWidth, 28);
      ctx.fillStyle = token('--ch-on-accent');
      ctx.fillText(label, px + lift + 9, py - lift + 1);
    };

    const goHome = (duration: number) => {
      cancelAnimationFrame(frame);
      const from = { ...view };
      const started = performance.now();
      const tick = (now: number) => {
        const t = still ? 1 : Math.min(1, Math.max(0, (now - started) / duration));
        const eased = 1 - (1 - t) ** 4;
        view.lat = from.lat + (HOME.lat - from.lat) * eased;
        view.lon = from.lon + (HOME.lon - from.lon) * eased;
        draw();
        if (t < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    };

    const layOut = () => {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      if (!width || !height) return;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      radius = Math.min(width, height) / 2 - 2;
      cell = radius < 300 ? 8 : 11;
      glyphs = layGlyphs(cell / radius / RAD);

      const box = Math.ceil(cell * dpr);
      atlas.width = box * PROGRAM.length;
      atlas.height = box;
      const pen = atlas.getContext('2d')!;
      pen.font = `700 ${box * 1.08}px "JetBrains Mono", ui-monospace, monospace`;
      pen.textAlign = 'center';
      pen.textBaseline = 'middle';
      pen.fillStyle = token('--ch-text');
      [...PROGRAM].forEach((char, i) => pen.fillText(char, (i + 0.5) * box, box / 2));
      draw();
    };

    let grab: { x: number; y: number; lat: number; lon: number } | null = null;
    const onDown = (e: PointerEvent) => {
      cancelAnimationFrame(frame);
      canvas.setPointerCapture(e.pointerId);
      grab = { x: e.clientX, y: e.clientY, ...view };
    };
    const onMove = (e: PointerEvent) => {
      if (!grab) return;
      view.lon = grab.lon - (e.clientX - grab.x) / radius / RAD;
      view.lat = Math.max(-60, Math.min(60, grab.lat + (e.clientY - grab.y) / radius / RAD));
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(draw);
    };
    const onUp = () => {
      if (!grab) return;
      grab = null;
      // Whole turns are dropped, so it takes the short way back.
      view.lon = HOME.lon + ((((view.lon - HOME.lon + 180) % 360) + 360) % 360) - 180;
      goHome(EASE_MS / 2);
    };

    const observer = new ResizeObserver(layOut);
    observer.observe(canvas);
    layOut();
    goHome(EASE_MS);
    let alive = true;
    Promise.all([document.fonts.load('700 11px "JetBrains Mono"'), document.fonts.load('600 14px Archivo')])
      .then(() => alive && layOut())
      .catch(() => {}); // offline: the fallback fonts stay
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    return () => {
      alive = false;
      cancelAnimationFrame(frame);
      observer.disconnect();
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label="A globe drawn in code, turned to Uganda, with Naggalama marked"
      className={`block cursor-grab touch-pan-y active:cursor-grabbing ${className}`}
    />
  );
};

export default CodeGlobe;
