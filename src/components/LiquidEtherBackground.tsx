import React, { useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext.tsx';

const VERTEX_SHADER = `
  attribute vec2 a_position;
  void main() {
    gl_Position = vec4(a_position, 0.0, 1.0);
  }
`;

// Domain-warped flowing pastel silk shader ("Liquid Ether") on a crisp white base
const FRAGMENT_SHADER = `
  precision mediump float;
  uniform vec2 u_resolution;
  uniform float u_time;
  uniform vec2 u_mouse;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = rot * p * 2.02;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 uv = gl_FragCoord.xy / u_resolution.xy;
    float aspect = u_resolution.x / max(u_resolution.y, 1.0);
    vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5) * 2.15;

    // Subtle pointer swirl influence
    vec2 m = vec2((u_mouse.x - 0.5) * aspect, (1.0 - u_mouse.y) - 0.5) * 2.15;
    float mDist = length(p - m);
    float mPull = exp(-mDist * mDist * 1.45) * 0.42;
    p += (p - m) * mPull * sin(u_time * 0.7 - mDist * 3.0);

    float t = u_time * 0.14;

    // Double domain warp for silky liquid ether ribbons
    vec2 q = vec2(
      fbm(p + vec2(0.0, 0.0) + t * vec2(0.65, 0.35)),
      fbm(p + vec2(5.2, 1.3) + t * vec2(-0.42, 0.58))
    );

    vec2 r = vec2(
      fbm(p + 2.35 * q + vec2(1.7, 9.2) + t * 0.48),
      fbm(p + 2.35 * q + vec2(8.3, 2.8) - t * 0.36)
    );

    float f = fbm(p + 2.1 * r);

    // Warm Ivory Emerald & Champagne Gold Liquid Ether palette
    vec3 ivory    = vec3(0.973, 0.961, 0.929); // #F8F5ED
    vec3 sand     = vec3(0.937, 0.914, 0.863); // #EFE9DC
    vec3 goldSoft = vec3(0.914, 0.851, 0.710); // #E9D9B5
    vec3 sage     = vec3(0.847, 0.910, 0.878); // soft emerald sage tint
    vec3 cream    = vec3(1.000, 0.996, 0.980); // #FFFEFA

    vec3 ether = mix(ivory, sand, smoothstep(0.24, 0.78, f));
    ether = mix(ether, goldSoft, smoothstep(0.35, 0.84, q.x) * 0.56);
    ether = mix(ether, sage, smoothstep(0.46, 0.90, r.y) * 0.42);
    ether = mix(ether, cream, smoothstep(0.52, 0.92, r.x * q.y * 1.45) * 0.48);

    // Soft warm champagne ripple crest around cursor
    float crest = smoothstep(0.0, 0.55, exp(-mDist * mDist * 2.2));
    ether = mix(ether, mix(goldSoft, sage, 0.4), crest * 0.16);

    vec3 finalCol = mix(ivory, ether, 0.72);
    gl_FragColor = vec4(finalCol, 1.0);
  }
`;

function compileShader(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export const LiquidEtherBackground: React.FC = () => {
  const { theme } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (theme !== 'light') return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const targetMouse = { x: 0.5, y: 0.42 };
    const currentMouse = { x: 0.5, y: 0.42 };

    const handlePointerMove = (e: PointerEvent) => {
      targetMouse.x = e.clientX / Math.max(window.innerWidth, 1);
      targetMouse.y = e.clientY / Math.max(window.innerHeight, 1);
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    let rafId = 0;
    let running = true;
    const startTime = performance.now();

    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: 'low-power',
    });

    if (gl) {
      const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
      const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
      if (vs && fs) {
        const program = gl.createProgram();
        if (program) {
          gl.attachShader(program, vs);
          gl.attachShader(program, fs);
          gl.linkProgram(program);

          if (gl.getProgramParameter(program, gl.LINK_STATUS)) {
            gl.useProgram(program);

            const buffer = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
            gl.bufferData(
              gl.ARRAY_BUFFER,
              new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
              gl.STATIC_DRAW
            );

            const posLoc = gl.getAttribLocation(program, 'a_position');
            gl.enableVertexAttribArray(posLoc);
            gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

            const resLoc = gl.getUniformLocation(program, 'u_resolution');
            const timeLoc = gl.getUniformLocation(program, 'u_time');
            const mouseLoc = gl.getUniformLocation(program, 'u_mouse');

            const resize = () => {
              const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
              // Render at slightly lower internal scale for silky 60fps liquid softness
              const scale = 0.65 * dpr;
              canvas.width = Math.max(1, Math.floor(window.innerWidth * scale));
              canvas.height = Math.max(1, Math.floor(window.innerHeight * scale));
              gl.viewport(0, 0, canvas.width, canvas.height);
            };
            resize();
            window.addEventListener('resize', resize);

            const drawFrame = (now: number) => {
              if (!running) return;
              if (document.visibilityState === 'hidden') {
                rafId = requestAnimationFrame(drawFrame);
                return;
              }
              currentMouse.x += (targetMouse.x - currentMouse.x) * 0.055;
              currentMouse.y += (targetMouse.y - currentMouse.y) * 0.055;

              const elapsed = prefersReduced ? 4.2 : (now - startTime) * 0.001;
              gl.uniform2f(resLoc, canvas.width, canvas.height);
              gl.uniform1f(timeLoc, elapsed);
              gl.uniform2f(mouseLoc, currentMouse.x, currentMouse.y);
              gl.drawArrays(gl.TRIANGLES, 0, 6);

              if (!prefersReduced) {
                rafId = requestAnimationFrame(drawFrame);
              }
            };
            rafId = requestAnimationFrame(drawFrame);

            return () => {
              running = false;
              cancelAnimationFrame(rafId);
              window.removeEventListener('pointermove', handlePointerMove);
              window.removeEventListener('resize', resize);
              gl.deleteBuffer(buffer);
              gl.deleteProgram(program);
              gl.deleteShader(vs);
              gl.deleteShader(fs);
            };
          }
        }
      }
    }

    // Smooth 2D canvas fallback if WebGL is unavailable
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      window.removeEventListener('pointermove', handlePointerMove);
      return;
    }

    const resize2d = () => {
      canvas.width = Math.max(1, Math.floor(window.innerWidth * 0.5));
      canvas.height = Math.max(1, Math.floor(window.innerHeight * 0.5));
    };
    resize2d();
    window.addEventListener('resize', resize2d);

    const draw2d = (now: number) => {
      if (!running) return;
      const t = prefersReduced ? 0 : (now - startTime) * 0.00035;
      const w = canvas.width;
      const h = canvas.height;
      ctx.fillStyle = '#F8F5ED';
      ctx.fillRect(0, 0, w, h);

      currentMouse.x += (targetMouse.x - currentMouse.x) * 0.05;
      currentMouse.y += (targetMouse.y - currentMouse.y) * 0.05;

      const blobs = [
        { x: 0.22 + Math.sin(t * 1.1) * 0.14, y: 0.24 + Math.cos(t * 0.9) * 0.12, r: 0.48, color: 'rgba(233, 217, 181, 0.34)' },
        { x: 0.78 + Math.cos(t * 0.8) * 0.14, y: 0.30 + Math.sin(t * 1.2) * 0.14, r: 0.50, color: 'rgba(39, 134, 106, 0.12)' },
        { x: 0.45 + Math.sin(t * 0.7 + 1.5) * 0.18, y: 0.78 + Math.cos(t * 1.0) * 0.12, r: 0.46, color: 'rgba(239, 233, 220, 0.52)' },
        { x: currentMouse.x, y: currentMouse.y, r: 0.32, color: 'rgba(196, 154, 69, 0.16)' },
      ];

      for (const b of blobs) {
        const cx = b.x * w;
        const cy = b.y * h;
        const radius = Math.max(w, h) * b.r;
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
        grad.addColorStop(0, b.color);
        grad.addColorStop(1, 'rgba(248,245,237,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      }

      if (!prefersReduced) rafId = requestAnimationFrame(draw2d);
    };
    rafId = requestAnimationFrame(draw2d);

    return () => {
      running = false;
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('resize', resize2d);
    };
  }, [theme]);

  if (theme !== 'light') return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 w-full h-full pointer-events-none z-0 bg-[#F8F5ED]"
    />
  );
};
