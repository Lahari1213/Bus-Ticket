import React, { useEffect, useRef } from 'react';

const VERTEX_SHADER = `
  attribute vec2 a_position;
  void main() {
    gl_Position = vec4(a_position, 0.0, 1.0);
  }
`;

// Procedural 3D radial fiber-optic LightTunnel shader (WebGL1, zero external deps)
const FRAGMENT_SHADER = `
  precision highp float;

  uniform vec2 u_resolution;
  uniform float u_time;
  uniform vec2 u_mouse;
  uniform float u_surge;
  uniform float u_intro;

  uniform vec3 u_cableColor;
  uniform vec3 u_pulseColor;
  uniform vec3 u_tunnelColor;
  uniform float u_tunnelOpacity;

  uniform float u_cableCount;
  uniform float u_pulseDensity;
  uniform float u_flowDir;
  uniform float u_speed;
  uniform float u_pulseSpeed;
  uniform float u_pulseLength;
  uniform float u_pulseBlend;
  uniform float u_pulseWidth;
  uniform float u_thickness;
  uniform float u_rimWidth;
  uniform float u_waviness;
  uniform float u_sway;
  uniform float u_bend;
  uniform float u_glow;
  uniform float u_size;
  uniform float u_fadeNear;
  uniform float u_fadeFar;
  uniform float u_brightness;
  uniform float u_colorVariance;
  uniform float u_grain;
  uniform float u_lightMode;

  const float PI = 3.14159265359;
  const float TAU = 6.28318530718;

  float hash11(float p) {
    p = fract(p * 0.1031);
    p *= p + 33.33;
    p *= p + p;
    return fract(p);
  }

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  vec3 hueShift(vec3 col, float amount) {
    vec3 k = vec3(0.57735);
    float cosA = cos(amount);
    return col * cosA + cross(k, col) * sin(amount) + k * dot(k, col) * (1.0 - cosA);
  }

  void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution.xy) / max(min(u_resolution.x, u_resolution.y), 1.0);

    // Subtle organic sway + mouse parallax vanishing point
    float swayX = sin(u_time * 0.35) * u_sway * 0.09;
    float swayY = cos(u_time * 0.27) * u_sway * 0.07;
    vec2 center = vec2(swayX, swayY) + u_mouse;

    vec2 p = (uv - center) / max(u_size, 0.25);

    float dist = length(p);
    float safeDist = max(dist, 0.004);

    // Tunnel depth coordinate (0 = near camera, increases toward center)
    float z = 0.52 / safeDist;

    // Gentle tunnel curve bend along depth
    float bendOffset = sin(z * 0.35 + u_time * 0.22) * u_bend * 0.075;
    vec2 bentP = p + vec2(bendOffset * min(dist * 2.0, 1.0), bendOffset * 0.55 * min(dist * 2.0, 1.0));
    float angle = atan(bentP.y, bentP.x);

    // Wavy fiber displacement along depth
    float wavePhase = z * 0.55 - u_time * u_speed * 2.2 * u_flowDir;
    float cableCount = max(u_cableCount, 8.0);
    float wave = sin(wavePhase + sin(angle * 3.0) * 1.4) * u_waviness * 0.085;
    float angleWarped = angle + wave;

    // Discrete radial cable coordinate
    float angNorm = (angleWarped + PI) / TAU;
    float cablePos = angNorm * cableCount;
    float cableIdx = floor(cablePos);
    float cableFrac = fract(cablePos) - 0.5;

    // Per-cable deterministic variance
    float seed = hash11(cableIdx + 17.3);
    float seed2 = hash11(cableIdx * 1.7 + 41.9);
    float seed3 = hash11(cableIdx * 2.9 + 7.1);

    // Cable thickness scales cleanly toward horizon
    float perspectiveScale = clamp(safeDist * 1.35, 0.32, 1.4);
    float halfThick = clamp(u_thickness * 0.19, 0.025, 0.42) * perspectiveScale;
    float distFromCable = abs(cableFrac);

    // Sharp core + soft optical rim
    float cableCore = 1.0 - smoothstep(halfThick * 0.25, halfThick, distFromCable);
    float rimSpan = max(u_rimWidth, 0.02) * perspectiveScale * 0.75;
    float cableRim = (1.0 - smoothstep(halfThick * 0.7, halfThick + rimSpan, distFromCable)) * 0.45;
    float cableHalo = exp(-distFromCable * (5.8 / max(u_glow, 0.2))) * 0.28 * u_glow;

    // Intro zoom-in reveal
    float introRadius = mix(0.05, 1.8, u_intro);
    float introMask = 1.0 - smoothstep(introRadius * 0.7, introRadius * 1.15, dist);

    // Depth fade near camera & deep inside vanishing core
    float nearFade = 1.0 - smoothstep(max(u_fadeNear, 0.05), max(u_fadeNear + 1.15, 0.45), dist);
    float farFade = smoothstep(0.015, 0.16 * max(u_fadeFar * 0.65, 0.25), safeDist);
    float depthFade = nearFade * farFade * introMask;

    // Traveling light pulses along each cable
    float effectiveSpeed = u_pulseSpeed * max(u_speed * 4.5, 0.18) * (1.0 + u_surge * 2.2);
    float pulseCoord = z * (0.48 + 0.55 * u_pulseDensity) - u_time * effectiveSpeed * u_flowDir + seed * 19.0;
    float pulseFreq = mix(0.16, 0.85, clamp(u_pulseDensity, 0.05, 1.0));
    float pulseWave = fract(pulseCoord * pulseFreq);

    // Pulse envelope width & tail length
    float pLen = clamp(u_pulseLength, 0.04, 0.85);
    float pulseMask = smoothstep(1.0 - pLen, 1.0 - pLen * 0.22, pulseWave) * (1.0 - smoothstep(0.95, 1.0, pulseWave));
    // Sparse random gating for organic density feel
    float activeGate = step(1.0 - clamp(u_pulseDensity + 0.35, 0.25, 1.0), fract(seed2 + floor(pulseCoord * pulseFreq) * 0.31));
    pulseMask *= mix(0.45, 1.0, activeGate);

    // Pulse radial width boost
    float pulseHalfWidth = halfThick * (1.0 + 0.9 * u_pulseWidth);
    float pulseCore = 1.0 - smoothstep(0.0, pulseHalfWidth, distFromCable);
    float pulseGlow = exp(-distFromCable * (4.2 / max(u_glow * u_pulseWidth, 0.25))) * u_pulseBlend * (0.85 + u_surge * 0.8);

    // Color variance across cables
    vec3 cCol = u_cableColor;
    vec3 pCol = u_pulseColor;
    if (u_colorVariance > 0.5) {
      float shift = (seed3 - 0.5) * (u_lightMode > 0.5 ? 0.65 : 0.22);
      cCol = clamp(hueShift(u_cableColor, shift), 0.0, 1.0);
      pCol = clamp(hueShift(u_pulseColor, shift * 0.7), 0.0, 1.0);
    }

    // Subtle secondary subtle tunnel shell if tunnelOpacity > 0
    float shell = u_tunnelOpacity * smoothstep(0.04, 0.45, dist) * (1.0 - smoothstep(0.5, 1.25, dist));

    float cableEnergy = (cableCore * 0.68 + cableRim * 0.45 + cableHalo) * depthFade;
    float pulseEnergy = pulseMask * (pulseCore * 1.15 + pulseGlow * 0.72) * depthFade * (1.0 + u_surge * 0.65);

    // Combine cable & pulse light
    vec3 rgb = cCol * cableEnergy + pCol * pulseEnergy;
    rgb += u_tunnelColor * shell;

    // Gentle vanishing-point core glow
    float coreBloom = exp(-safeDist * 6.5) * 0.28 * u_glow * introMask * (1.0 + u_surge * 0.5);
    rgb += mix(cCol, pCol, 0.5) * coreBloom;

    // Optional film grain
    if (u_grain > 0.5) {
      float n = (hash21(gl_FragCoord.xy + fract(u_time) * 100.0) - 0.5) * 0.05;
      rgb += n;
    }

    rgb *= u_brightness;

    // Alpha tailored for both Dark Mode additive look and crisp Light Mode visibility
    float rawAlpha = clamp(cableEnergy * 0.82 + pulseEnergy * 0.95 + coreBloom * 0.65 + shell, 0.0, 1.0);
    float alpha = u_lightMode > 0.5
      ? clamp(rawAlpha * 0.78, 0.0, 0.85)
      : clamp(rawAlpha * 0.92, 0.0, 0.96);

    gl_FragColor = vec4(clamp(rgb, 0.0, 1.0), alpha);
  }
`;

function hexToRgb(hex, fallback) {
  if (!hex || typeof hex !== 'string') return fallback;
  const clean = hex.trim().replace('#', '');
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16) / 255;
    const g = parseInt(clean[1] + clean[1], 16) / 255;
    const b = parseInt(clean[2] + clean[2], 16) / 255;
    return [r, g, b];
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) return [r, g, b];
  }
  return fallback;
}

function compileShader(gl, type, source) {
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

export default function LightTunnel({
  cableColor = '#ffffff',
  pulseColor = '#ffffff',
  cableCount = 56,
  pulseDensity = 0.5,
  flowDirection = 'inward',
  mouseInteraction = true,
  clickSurge = true,
  tunnelColor = '#ffffff',
  tunnelOpacity = 0,
  speed = 0.1,
  pulseSpeed = 2,
  pulseLength = 0.28,
  pulseBlend = 0.6,
  pulseWidth = 1,
  thickness = 0.35,
  rimWidth = 0.15,
  waviness = 0.3,
  sway = 0.5,
  bend = 0.4,
  glow = 1,
  size = 1,
  fadeNear = 0.5,
  fadeFar = 2,
  brightness = 1,
  colorVariance = true,
  grain = false,
  mouseStrength = 0.1,
  intro = true,
  lightMode = false,
  className = '',
  style = undefined,
}) {
  const canvasRef = useRef(null);
  const propsRef = useRef({});
  propsRef.current = {
    cableColor,
    pulseColor,
    cableCount,
    pulseDensity,
    flowDirection,
    mouseInteraction,
    clickSurge,
    tunnelColor,
    tunnelOpacity,
    speed,
    pulseSpeed,
    pulseLength,
    pulseBlend,
    pulseWidth,
    thickness,
    rimWidth,
    waviness,
    sway,
    bend,
    glow,
    size,
    fadeNear,
    fadeFar,
    brightness,
    colorVariance,
    grain,
    mouseStrength,
    intro,
    lightMode,
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const targetMouse = { x: 0, y: 0 };
    const currentMouse = { x: 0, y: 0 };
    let surge = 0;
    let inView = true;

    const onPointerMove = (e) => {
      if (!propsRef.current.mouseInteraction) {
        targetMouse.x = 0;
        targetMouse.y = 0;
        return;
      }
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      const ny = ((e.clientY - rect.top) / rect.height - 0.5) * -2;
      targetMouse.x = Math.max(-1, Math.min(1, nx));
      targetMouse.y = Math.max(-1, Math.min(1, ny));
    };

    const onPointerDown = () => {
      if (propsRef.current.clickSurge && !prefersReduced) {
        surge = Math.min(surge + 0.85, 1.35);
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });

    let observer = null;
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          inView = entries.some((entry) => entry.isIntersecting);
        },
        { threshold: 0.01 }
      );
      observer.observe(canvas);
    }

    let rafId = 0;
    let running = true;
    const startTime = performance.now();

    const gl = canvas.getContext('webgl', {
      alpha: true,
      premultipliedAlpha: false,
      antialias: true,
      depth: false,
      stencil: false,
      powerPreference: 'default',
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

            const u = (name) => gl.getUniformLocation(program, name);
            const loc = {
              resolution: u('u_resolution'),
              time: u('u_time'),
              mouse: u('u_mouse'),
              surge: u('u_surge'),
              intro: u('u_intro'),
              cableColor: u('u_cableColor'),
              pulseColor: u('u_pulseColor'),
              tunnelColor: u('u_tunnelColor'),
              tunnelOpacity: u('u_tunnelOpacity'),
              cableCount: u('u_cableCount'),
              pulseDensity: u('u_pulseDensity'),
              flowDir: u('u_flowDir'),
              speed: u('u_speed'),
              pulseSpeed: u('u_pulseSpeed'),
              pulseLength: u('u_pulseLength'),
              pulseBlend: u('u_pulseBlend'),
              pulseWidth: u('u_pulseWidth'),
              thickness: u('u_thickness'),
              rimWidth: u('u_rimWidth'),
              waviness: u('u_waviness'),
              sway: u('u_sway'),
              bend: u('u_bend'),
              glow: u('u_glow'),
              size: u('u_size'),
              fadeNear: u('u_fadeNear'),
              fadeFar: u('u_fadeFar'),
              brightness: u('u_brightness'),
              colorVariance: u('u_colorVariance'),
              grain: u('u_grain'),
              lightMode: u('u_lightMode'),
            };

            const resize = () => {
              const rect = canvas.getBoundingClientRect();
              const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
              canvas.width = Math.max(1, Math.floor(rect.width * dpr));
              canvas.height = Math.max(1, Math.floor(rect.height * dpr));
              gl.viewport(0, 0, canvas.width, canvas.height);
            };
            resize();
            window.addEventListener('resize', resize);

            let resizeObs = null;
            if (typeof ResizeObserver !== 'undefined') {
              resizeObs = new ResizeObserver(resize);
              resizeObs.observe(canvas);
            }

            gl.enable(gl.BLEND);
            gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

            let lastTime = startTime;
            let animTime = 0;

            const render = (now) => {
              if (!running) return;
              const dt = Math.min((now - lastTime) * 0.001, 0.05);
              lastTime = now;

              if (!inView || document.visibilityState === 'hidden') {
                rafId = requestAnimationFrame(render);
                return;
              }

              const p = propsRef.current;
              if (!prefersReduced) {
                animTime += dt;
              }
              surge *= Math.pow(0.08, dt);
              if (surge < 0.002) surge = 0;

              currentMouse.x += (targetMouse.x - currentMouse.x) * 0.06;
              currentMouse.y += (targetMouse.y - currentMouse.y) * 0.06;

              const introElapsed = p.intro && !prefersReduced
                ? Math.min((now - startTime) * 0.00078, 1)
                : 1;
              const introEased = 1 - Math.pow(1 - introElapsed, 3);

              const cRgb = hexToRgb(p.cableColor, [1, 1, 1]);
              const pRgb = hexToRgb(p.pulseColor, [1, 1, 1]);
              const tRgb = hexToRgb(p.tunnelColor, [1, 1, 1]);

              gl.clearColor(0, 0, 0, 0);
              gl.clear(gl.COLOR_BUFFER_BIT);

              gl.uniform2f(loc.resolution, canvas.width, canvas.height);
              gl.uniform1f(loc.time, prefersReduced ? 3.5 : animTime);
              gl.uniform2f(
                loc.mouse,
                currentMouse.x * p.mouseStrength * 0.45,
                currentMouse.y * p.mouseStrength * 0.45
              );
              gl.uniform1f(loc.surge, surge);
              gl.uniform1f(loc.intro, introEased);

              gl.uniform3f(loc.cableColor, cRgb[0], cRgb[1], cRgb[2]);
              gl.uniform3f(loc.pulseColor, pRgb[0], pRgb[1], pRgb[2]);
              gl.uniform3f(loc.tunnelColor, tRgb[0], tRgb[1], tRgb[2]);
              gl.uniform1f(loc.tunnelOpacity, Number(p.tunnelOpacity) || 0);

              gl.uniform1f(loc.cableCount, Number(p.cableCount) || 56);
              gl.uniform1f(loc.pulseDensity, Number(p.pulseDensity) ?? 0.5);
              gl.uniform1f(loc.flowDir, p.flowDirection === 'outward' ? -1.0 : 1.0);
              gl.uniform1f(loc.speed, Number(p.speed) ?? 0.1);
              gl.uniform1f(loc.pulseSpeed, Number(p.pulseSpeed) ?? 2);
              gl.uniform1f(loc.pulseLength, Number(p.pulseLength) ?? 0.28);
              gl.uniform1f(loc.pulseBlend, Number(p.pulseBlend) ?? 0.6);
              gl.uniform1f(loc.pulseWidth, Number(p.pulseWidth) ?? 1);
              gl.uniform1f(loc.thickness, Number(p.thickness) ?? 0.35);
              gl.uniform1f(loc.rimWidth, Number(p.rimWidth) ?? 0.15);
              gl.uniform1f(loc.waviness, Number(p.waviness) ?? 0.3);
              gl.uniform1f(loc.sway, Number(p.sway) ?? 0.5);
              gl.uniform1f(loc.bend, Number(p.bend) ?? 0.4);
              gl.uniform1f(loc.glow, Number(p.glow) ?? 1);
              gl.uniform1f(loc.size, Number(p.size) ?? 1);
              gl.uniform1f(loc.fadeNear, Number(p.fadeNear) ?? 0.5);
              gl.uniform1f(loc.fadeFar, Number(p.fadeFar) ?? 2);
              gl.uniform1f(loc.brightness, Number(p.brightness) ?? 1);
              gl.uniform1f(loc.colorVariance, p.colorVariance ? 1.0 : 0.0);
              gl.uniform1f(loc.grain, p.grain ? 1.0 : 0.0);
              gl.uniform1f(loc.lightMode, p.lightMode ? 1.0 : 0.0);

              gl.drawArrays(gl.TRIANGLES, 0, 6);

              if (!prefersReduced) {
                rafId = requestAnimationFrame(render);
              }
            };

            rafId = requestAnimationFrame(render);

            return () => {
              running = false;
              cancelAnimationFrame(rafId);
              observer?.disconnect();
              resizeObs?.disconnect();
              window.removeEventListener('pointermove', onPointerMove);
              window.removeEventListener('pointerdown', onPointerDown);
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

    // Smooth 2D canvas radial tunnel fallback when WebGL is unavailable
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      observer?.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      return undefined;
    }

    const resize2d = () => {
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.floor(rect.width));
      canvas.height = Math.max(1, Math.floor(rect.height));
    };
    resize2d();
    window.addEventListener('resize', resize2d);

    const draw2d = (now) => {
      if (!running) return;
      const p = propsRef.current;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      currentMouse.x += (targetMouse.x - currentMouse.x) * 0.05;
      currentMouse.y += (targetMouse.y - currentMouse.y) * 0.05;
      const cx = w * 0.5 + currentMouse.x * w * p.mouseStrength * 0.25;
      const cy = h * 0.5 - currentMouse.y * h * p.mouseStrength * 0.25;
      const maxR = Math.hypot(w, h) * 0.65 * p.size;
      const t = prefersReduced ? 0 : (now - startTime) * 0.001 * p.speed * 4;
      const count = Math.max(12, Math.min(80, Math.round(p.cableCount)));

      for (let i = 0; i < count; i += 1) {
        const a = (i / count) * Math.PI * 2 + Math.sin(t * 0.4 + i * 0.2) * p.waviness * 0.04;
        const grad = ctx.createLinearGradient(cx, cy, cx + Math.cos(a) * maxR, cy + Math.sin(a) * maxR);
        grad.addColorStop(0, p.lightMode ? 'rgba(56,189,248,0.12)' : 'rgba(255,255,255,0.18)');
        grad.addColorStop(0.5, p.cableColor);
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.strokeStyle = grad;
        ctx.globalAlpha = p.lightMode ? 0.34 : 0.28;
        ctx.lineWidth = Math.max(0.8, p.thickness * 3);
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a) * maxR, cy + Math.sin(a) * maxR);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      if (!prefersReduced) rafId = requestAnimationFrame(draw2d);
    };
    rafId = requestAnimationFrame(draw2d);

    return () => {
      running = false;
      cancelAnimationFrame(rafId);
      observer?.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('resize', resize2d);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={className}
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        display: 'block',
        ...style,
      }}
    />
  );
}
