import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

export interface LiquidEtherProps {
  colors?: string[];
  mouseForce?: number;
  cursorSize?: number;
  persistence?: number;
  isViscous?: boolean;
  viscous?: number;
  iterationsViscous?: number;
  iterationsPoisson?: number;
  dt?: number;
  BFECC?: boolean;
  resolution?: number;
  isBounce?: boolean;
  autoDemo?: boolean;
  autoSpeed?: number;
  autoIntensity?: number;
  takeoverDuration?: number;
  autoResumeDelay?: number;
  autoRampDuration?: number;
  opacity?: number;
  className?: string;
  style?: React.CSSProperties;
}

const DEFAULT_COLORS = ['#5227FF', '#FF9FFC', '#B497CF'];

const FULLSCREEN_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const ADVECTION_FRAGMENT = /* glsl */ `
  precision highp float;
  uniform sampler2D uVelocity;
  uniform vec2 uTexelSize;
  uniform float uDt;
  uniform float uDissipation;
  uniform int uUseBfecc;
  varying vec2 vUv;

  vec2 sampleVel(vec2 p) {
    return texture2D(uVelocity, clamp(p, uTexelSize * 0.5, 1.0 - uTexelSize * 0.5)).xy;
  }

  void main() {
    vec2 vel = sampleVel(vUv);
    vec2 backUv = vUv - vel * uDt * uTexelSize * 120.0;

    if (uUseBfecc == 1) {
      vec2 velBack = sampleVel(backUv);
      vec2 fwdUv = backUv + velBack * uDt * uTexelSize * 120.0;
      vec2 err = vUv - fwdUv;
      vec2 correctedUv = vUv - err * 0.5;
      vec2 correctedVel = sampleVel(correctedUv);
      vec2 finalBackUv = correctedUv - correctedVel * uDt * uTexelSize * 120.0;
      gl_FragColor = vec4(sampleVel(finalBackUv) * uDissipation, 0.0, 1.0);
    } else {
      gl_FragColor = vec4(sampleVel(backUv) * uDissipation, 0.0, 1.0);
    }
  }
`;

const IMPULSE_FRAGMENT = /* glsl */ `
  precision highp float;
  uniform sampler2D uVelocity;
  uniform vec2 uPoint;
  uniform vec2 uForce;
  uniform float uRadius;
  uniform float uAspect;
  varying vec2 vUv;

  void main() {
    vec2 base = texture2D(uVelocity, vUv).xy;
    vec2 diff = vUv - uPoint;
    diff.x *= uAspect;
    float falloff = exp(-dot(diff, diff) / max(uRadius * uRadius, 0.0001));
    vec2 updated = base + uForce * falloff;
    gl_FragColor = vec4(clamp(updated, -12.0, 12.0), 0.0, 1.0);
  }
`;

const VISCOUS_FRAGMENT = /* glsl */ `
  precision highp float;
  uniform sampler2D uVelocity;
  uniform sampler2D uBaseVelocity;
  uniform vec2 uTexelSize;
  uniform float uAlpha;
  uniform float uBeta;
  varying vec2 vUv;

  void main() {
    vec2 left  = texture2D(uVelocity, vUv - vec2(uTexelSize.x, 0.0)).xy;
    vec2 right = texture2D(uVelocity, vUv + vec2(uTexelSize.x, 0.0)).xy;
    vec2 down  = texture2D(uVelocity, vUv - vec2(0.0, uTexelSize.y)).xy;
    vec2 up    = texture2D(uVelocity, vUv + vec2(0.0, uTexelSize.y)).xy;
    vec2 b     = texture2D(uBaseVelocity, vUv).xy;
    vec2 nextV = (left + right + down + up + uAlpha * b) / uBeta;
    gl_FragColor = vec4(nextV, 0.0, 1.0);
  }
`;

const DIVERGENCE_FRAGMENT = /* glsl */ `
  precision highp float;
  uniform sampler2D uVelocity;
  uniform vec2 uTexelSize;
  varying vec2 vUv;

  void main() {
    float l = texture2D(uVelocity, vUv - vec2(uTexelSize.x, 0.0)).x;
    float r = texture2D(uVelocity, vUv + vec2(uTexelSize.x, 0.0)).x;
    float b = texture2D(uVelocity, vUv - vec2(0.0, uTexelSize.y)).y;
    float t = texture2D(uVelocity, vUv + vec2(0.0, uTexelSize.y)).y;
    float div = 0.5 * (r - l + t - b);
    gl_FragColor = vec4(div, 0.0, 0.0, 1.0);
  }
`;

const PRESSURE_FRAGMENT = /* glsl */ `
  precision highp float;
  uniform sampler2D uPressure;
  uniform sampler2D uDivergence;
  uniform vec2 uTexelSize;
  varying vec2 vUv;

  void main() {
    float l = texture2D(uPressure, vUv - vec2(uTexelSize.x, 0.0)).x;
    float r = texture2D(uPressure, vUv + vec2(uTexelSize.x, 0.0)).x;
    float b = texture2D(uPressure, vUv - vec2(0.0, uTexelSize.y)).x;
    float t = texture2D(uPressure, vUv + vec2(0.0, uTexelSize.y)).x;
    float d = texture2D(uDivergence, vUv).x;
    float p = (l + r + b + t - d) * 0.25;
    gl_FragColor = vec4(p, 0.0, 0.0, 1.0);
  }
`;

const GRADIENT_SUBTRACT_FRAGMENT = /* glsl */ `
  precision highp float;
  uniform sampler2D uPressure;
  uniform sampler2D uVelocity;
  uniform vec2 uTexelSize;
  uniform int uBounce;
  varying vec2 vUv;

  void main() {
    float l = texture2D(uPressure, vUv - vec2(uTexelSize.x, 0.0)).x;
    float r = texture2D(uPressure, vUv + vec2(uTexelSize.x, 0.0)).x;
    float b = texture2D(uPressure, vUv - vec2(0.0, uTexelSize.y)).x;
    float t = texture2D(uPressure, vUv + vec2(0.0, uTexelSize.y)).x;
    vec2 vel = texture2D(uVelocity, vUv).xy - 0.5 * vec2(r - l, t - b);

    if (uBounce == 1) {
      if (vUv.x < uTexelSize.x * 1.5 || vUv.x > 1.0 - uTexelSize.x * 1.5) vel.x *= -0.6;
      if (vUv.y < uTexelSize.y * 1.5 || vUv.y > 1.0 - uTexelSize.y * 1.5) vel.y *= -0.6;
    }

    gl_FragColor = vec4(vel, 0.0, 1.0);
  }
`;

const DISPLAY_FRAGMENT = /* glsl */ `
  precision highp float;
  uniform sampler2D uVelocity;
  uniform sampler2D uPalette;
  uniform float uOpacity;
  uniform float uTime;
  varying vec2 vUv;

  void main() {
    vec2 vel = texture2D(uVelocity, vUv).xy;
    float speed = length(vel);

    // Combine velocity magnitude with directional flow phase for silky fluid ribbons
    float dirPhase = atan(vel.y, vel.x) * 0.15915494 + 0.5;
    float swirl = 0.5 + 0.5 * sin(dirPhase * 6.283185 + vUv.x * 2.4 - vUv.y * 1.9 + uTime * 0.22);
    float palettePos = clamp(speed * 0.42 * 0.65 + swirl * 0.42, 0.0, 1.0);

    vec3 ribbonColor = texture2D(uPalette, vec2(palettePos, 0.5)).rgb;

    // Gentle ambient shimmer wave coupled to local velocity field
    float ambient = (0.5 + 0.5 * sin(vUv.x * 3.1 + uTime * 0.28 + vel.y * 1.6)) *
                    (0.5 + 0.5 * cos(vUv.y * 2.6 - uTime * 0.22 + vel.x * 1.6));
    float energy = clamp(speed * 0.58 + ambient * 0.26, 0.0, 1.0);
    float alpha = smoothstep(0.06, 0.88, energy) * uOpacity;

    // Edge vignette keeps fluid softly nestled inside hero boundaries
    float edgeX = smoothstep(0.0, 0.1, vUv.x) * smoothstep(1.0, 0.9, vUv.x);
    float edgeY = smoothstep(0.0, 0.14, vUv.y) * smoothstep(1.0, 0.88, vUv.y);
    alpha *= mix(0.65, 1.0, edgeX * edgeY);

    gl_FragColor = vec4(ribbonColor, alpha);
  }
`;

function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  const probeCanvas = document.createElement('canvas');
  const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
  if (!gl) return true;
  const debugExt = gl.getExtension('WEBGL_debug_renderer_info');
  const param = debugExt ? debugExt.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const rendererName = String(gl.getParameter(param) || '');
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererName);
}

function buildPaletteTexture(hexColors: string[]): THREE.DataTexture {
  const safeHexes = hexColors.length >= 2 ? hexColors : DEFAULT_COLORS;
  const width = 256;
  const data = new Uint8Array(width * 4);
  const parsed = safeHexes.map((hex) => new THREE.Color(hex));
  const lastIdx = parsed.length - 1;
  const temp = new THREE.Color();

  for (let i = 0; i < width; i++) {
    const t = i / (width - 1);
    const scaled = t * lastIdx;
    const i0 = Math.floor(scaled);
    const i1 = Math.min(lastIdx, i0 + 1);
    const f = scaled - i0;
    // Smoothstep interpolation between color stops for silkier ribbons
    const s = f * f * (3 - 2 * f);
    temp.copy(parsed[i0]).lerp(parsed[i1], s);

    const offset = i * 4;
    data[offset] = Math.round(temp.r * 255);
    data[offset + 1] = Math.round(temp.g * 255);
    data[offset + 2] = Math.round(temp.b * 255);
    data[offset + 3] = 255;
  }

  const texture = new THREE.DataTexture(data, width, 1, THREE.RGBAFormat);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}

class PingPongTarget {
  public read: THREE.WebGLRenderTarget;
  public write: THREE.WebGLRenderTarget;

  constructor(width: number, height: number, options: THREE.RenderTargetOptions) {
    this.read = new THREE.WebGLRenderTarget(width, height, options);
    this.write = new THREE.WebGLRenderTarget(width, height, options);
  }

  public swap() {
    const tmp = this.read;
    this.read = this.write;
    this.write = tmp;
  }

  public setSize(width: number, height: number) {
    this.read.setSize(width, height);
    this.write.setSize(width, height);
  }

  public dispose() {
    this.read.dispose();
    this.write.dispose();
  }
}

export const LiquidEther: React.FC<LiquidEtherProps> = ({
  colors = DEFAULT_COLORS,
  mouseForce = 20,
  cursorSize = 100,
  persistence = 0.75,
  isViscous = false,
  viscous = 30,
  iterationsViscous = 16,
  iterationsPoisson = 20,
  dt = 0.016,
  BFECC = true,
  resolution = 0.45,
  isBounce = false,
  autoDemo = true,
  autoSpeed = 0.5,
  autoIntensity = 2.2,
  takeoverDuration = 0.25,
  autoResumeDelay = 2400,
  autoRampDuration = 0.6,
  opacity = 0.9,
  className = '',
  style,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const displayUniformsRef = useRef<{
    uPalette: { value: THREE.DataTexture };
    uOpacity: { value: number };
  } | null>(null);
  const configRef = useRef({
    mouseForce,
    cursorSize,
    persistence,
    isViscous,
    viscous,
    iterationsViscous,
    iterationsPoisson,
    dt,
    BFECC,
    resolution,
    isBounce,
    autoDemo,
    autoSpeed,
    autoIntensity,
    takeoverDuration,
    autoResumeDelay,
    autoRampDuration,
  });

  configRef.current = {
    mouseForce,
    cursorSize,
    persistence,
    isViscous,
    viscous,
    iterationsViscous,
    iterationsPoisson,
    dt,
    BFECC,
    resolution,
    isBounce,
    autoDemo,
    autoSpeed,
    autoIntensity,
    takeoverDuration,
    autoResumeDelay,
    autoRampDuration,
  };

  const colorsKey = useMemo(() => colors.join('|'), [colors]);

  // Swap palette texture and opacity smoothly without tearing down the WebGL context
  useEffect(() => {
    const uniforms = displayUniformsRef.current;
    if (!uniforms) return;
    const prev = uniforms.uPalette.value;
    uniforms.uPalette.value = buildPaletteTexture(colors);
    uniforms.uOpacity.value = opacity;
    prev.dispose();
  }, [colorsKey, opacity]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isSoftwareGl = detectSoftwareWebGL();

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.setAttribute('aria-hidden', 'true');
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setClearColor(0x000000, 0);
    renderer.autoClear = false;
    container.appendChild(canvas);

    const isWebGL2 = renderer.capabilities.isWebGL2;
    const gl = renderer.getContext();
    const hasHalfFloat =
      isWebGL2 || !!gl.getExtension('OES_texture_half_float');
    const canFilterHalfFloat = isWebGL2
      ? !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))
      : !!gl.getExtension('OES_texture_half_float_linear');

    const rtType =
      hasHalfFloat && canFilterHalfFloat
        ? THREE.HalfFloatType
        : THREE.UnsignedByteType;

    const rtOptions: THREE.RenderTargetOptions = {
      type: rtType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      wrapS: THREE.ClampToEdgeWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
      depthBuffer: false,
      stencilBuffer: false,
    };

    const getSimDims = () => {
      const w = Math.max(container.clientWidth, 1);
      const h = Math.max(container.clientHeight, 1);
      const scale = Math.max(0.2, Math.min(configRef.current.resolution, isSoftwareGl ? 0.3 : 0.75));
      return {
        displayW: w,
        displayH: h,
        simW: Math.max(48, Math.min(384, Math.round(w * scale))),
        simH: Math.max(32, Math.min(256, Math.round(h * scale))),
      };
    };

    let dims = getSimDims();
    renderer.setSize(dims.displayW, dims.displayH, false);

    const texelSize = new THREE.Vector2(1 / dims.simW, 1 / dims.simH);
    const velocity = new PingPongTarget(dims.simW, dims.simH, rtOptions);
    const pressure = new PingPongTarget(dims.simW, dims.simH, rtOptions);
    const divergence = new THREE.WebGLRenderTarget(dims.simW, dims.simH, rtOptions);

    const quadGeo = new THREE.PlaneGeometry(2, 2);
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const simScene = new THREE.Scene();
    const quadMesh = new THREE.Mesh(quadGeo);
    simScene.add(quadMesh);

    const paletteTex = buildPaletteTexture(colors);

    const advectionMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: ADVECTION_FRAGMENT,
      uniforms: {
        uVelocity: { value: velocity.read.texture },
        uTexelSize: { value: texelSize },
        uDt: { value: configRef.current.dt },
        uDissipation: { value: 0.986 },
        uUseBfecc: { value: configRef.current.BFECC ? 1 : 0 },
      },
      depthTest: false,
      depthWrite: false,
    });

    const impulseMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: IMPULSE_FRAGMENT,
      uniforms: {
        uVelocity: { value: velocity.read.texture },
        uPoint: { value: new THREE.Vector2(0.5, 0.5) },
        uForce: { value: new THREE.Vector2(0, 0) },
        uRadius: { value: 0.14 },
        uAspect: { value: dims.displayW / Math.max(dims.displayH, 1) },
      },
      depthTest: false,
      depthWrite: false,
    });

    const viscousMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: VISCOUS_FRAGMENT,
      uniforms: {
        uVelocity: { value: velocity.read.texture },
        uBaseVelocity: { value: velocity.read.texture },
        uTexelSize: { value: texelSize },
        uAlpha: { value: 1.0 },
        uBeta: { value: 5.0 },
      },
      depthTest: false,
      depthWrite: false,
    });

    const divergenceMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: DIVERGENCE_FRAGMENT,
      uniforms: {
        uVelocity: { value: velocity.read.texture },
        uTexelSize: { value: texelSize },
      },
      depthTest: false,
      depthWrite: false,
    });

    const pressureMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: PRESSURE_FRAGMENT,
      uniforms: {
        uPressure: { value: pressure.read.texture },
        uDivergence: { value: divergence.texture },
        uTexelSize: { value: texelSize },
      },
      depthTest: false,
      depthWrite: false,
    });

    const gradSubtractMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: GRADIENT_SUBTRACT_FRAGMENT,
      uniforms: {
        uPressure: { value: pressure.read.texture },
        uVelocity: { value: velocity.read.texture },
        uTexelSize: { value: texelSize },
        uBounce: { value: configRef.current.isBounce ? 1 : 0 },
      },
      depthTest: false,
      depthWrite: false,
    });

    const displayMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: DISPLAY_FRAGMENT,
      uniforms: {
        uVelocity: { value: velocity.read.texture },
        uPalette: { value: paletteTex },
        uOpacity: { value: opacity },
        uTime: { value: 0 },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });

    displayUniformsRef.current = {
      uPalette: displayMat.uniforms.uPalette,
      uOpacity: displayMat.uniforms.uOpacity,
    };

    const runPass = (material: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null) => {
      quadMesh.material = material;
      renderer!.setRenderTarget(target);
      renderer!.render(simScene, camera);
    };

    // Seed initial gentle counter-currents so the hero looks lush on frame 1
    const seedCurrents = () => {
      const seeds = [
        { x: 0.24, y: 0.34, fx: 2.8, fy: 1.4, r: 0.22 },
        { x: 0.72, y: 0.62, fx: -3.2, fy: -1.1, r: 0.24 },
        { x: 0.56, y: 0.26, fx: 1.9, fy: 2.4, r: 0.20 },
        { x: 0.84, y: 0.36, fx: -2.1, fy: 2.2, r: 0.21 },
      ];
      for (const s of seeds) {
        impulseMat.uniforms.uVelocity.value = velocity.read.texture;
        impulseMat.uniforms.uPoint.value.set(s.x, s.y);
        impulseMat.uniforms.uForce.value.set(s.fx, s.fy);
        impulseMat.uniforms.uRadius.value = s.r;
        runPass(impulseMat, velocity.write);
        velocity.swap();
      }
    };
    seedCurrents();

    // Pointer tracking relative to the hero container (works even with pointer-events: none)
    const pointerPos = new THREE.Vector2(0.55, 0.5);
    const prevPointer = new THREE.Vector2(0.55, 0.5);
    const pointerDelta = new THREE.Vector2(0, 0);
    const autoPos = new THREE.Vector2(0.5, 0.5);
    const prevAutoPos = new THREE.Vector2(0.5, 0.5);
    let lastInteractMs = -Infinity;
    let pointerActive = false;

    const updatePointer = (clientX: number, clientY: number) => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = (clientX - rect.left) / rect.width;
      const ny = 1.0 - (clientY - rect.top) / rect.height;
      if (nx < -0.05 || nx > 1.05 || ny < -0.05 || ny > 1.05) {
        pointerActive = false;
        return;
      }
      const clampedX = Math.max(0, Math.min(1, nx));
      const clampedY = Math.max(0, Math.min(1, ny));
      if (!pointerActive) {
        prevPointer.set(clampedX, clampedY);
        pointerPos.set(clampedX, clampedY);
        pointerActive = true;
      } else {
        pointerPos.set(clampedX, clampedY);
      }
      lastInteractMs = performance.now();
    };

    const onPointerMove = (e: PointerEvent) => updatePointer(e.clientX, e.clientY);
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length > 0) {
        updatePointer(e.touches[0].clientX, e.touches[0].clientY);
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });

    const handleResize = () => {
      const next = getSimDims();
      if (next.displayW === dims.displayW && next.displayH === dims.displayH) return;
      dims = next;
      renderer!.setSize(dims.displayW, dims.displayH, false);
      texelSize.set(1 / dims.simW, 1 / dims.simH);
      impulseMat.uniforms.uAspect.value = dims.displayW / Math.max(dims.displayH, 1);
      velocity.setSize(dims.simW, dims.simH);
      pressure.setSize(dims.simW, dims.simH);
      divergence.setSize(dims.simW, dims.simH);
      seedCurrents();
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    let inViewport = true;
    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        inViewport = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.02 }
    );
    intersectionObserver.observe(container);

    let frameId = 0;
    let disposed = false;
    const startMs = performance.now();

    const stepSimulation = (nowMs: number) => {
      const cfg = configRef.current;
      const elapsed = (nowMs - startMs) * 0.001;

      // 1. Apply pointer or gentle autonomous fluid impulse
      const radiusNorm = Math.max(0.06, Math.min(0.28, (cfg.cursorSize / Math.max(dims.displayW, 420)) * 0.85));
      const idleMs = nowMs - lastInteractMs;
      const usingAuto = cfg.autoDemo && (!pointerActive || idleMs > cfg.autoResumeDelay);

      if (pointerActive && idleMs < cfg.autoResumeDelay) {
        pointerDelta.subVectors(pointerPos, prevPointer);
        prevPointer.copy(pointerPos);
        const speedMag = pointerDelta.length();
        if (speedMag > 0.0004) {
          const forceScale = cfg.mouseForce * 1.65;
          impulseMat.uniforms.uVelocity.value = velocity.read.texture;
          impulseMat.uniforms.uPoint.value.copy(pointerPos);
          impulseMat.uniforms.uForce.value.set(
            Math.max(-8, Math.min(8, pointerDelta.x * forceScale)),
            Math.max(-8, Math.min(8, pointerDelta.y * forceScale))
          );
          impulseMat.uniforms.uRadius.value = radiusNorm;
          runPass(impulseMat, velocity.write);
          velocity.swap();
        }
      }

      if (usingAuto) {
        const ramp = Math.min(1, Math.max(0.2, elapsed / Math.max(cfg.autoRampDuration, 0.1)));
        const t = elapsed * cfg.autoSpeed;
        const nextX = 0.5 + 0.34 * Math.sin(t * 0.9) + 0.11 * Math.cos(t * 1.7 + 1.2);
        const nextY = 0.5 + 0.28 * Math.cos(t * 0.72 + 0.6) + 0.09 * Math.sin(t * 1.4);
        prevAutoPos.copy(autoPos);
        autoPos.set(nextX, nextY);
        const dx = autoPos.x - prevAutoPos.x;
        const dy = autoPos.y - prevAutoPos.y;
        const strength = cfg.autoIntensity * 11.5 * ramp;

        impulseMat.uniforms.uVelocity.value = velocity.read.texture;
        impulseMat.uniforms.uPoint.value.copy(autoPos);
        impulseMat.uniforms.uForce.value.set(
          Math.max(-5.5, Math.min(5.5, dx * strength)),
          Math.max(-5.5, Math.min(5.5, dy * strength))
        );
        impulseMat.uniforms.uRadius.value = radiusNorm * 1.35;
        runPass(impulseMat, velocity.write);
        velocity.swap();

        // Subtle secondary counter-swirl ribbon for rich hero balance
        const secX = 0.5 - 0.30 * Math.cos(t * 0.65 + 2.1);
        const secY = 0.5 + 0.24 * Math.sin(t * 0.85 + 0.4);
        impulseMat.uniforms.uVelocity.value = velocity.read.texture;
        impulseMat.uniforms.uPoint.value.set(secX, secY);
        impulseMat.uniforms.uForce.value.set(
          Math.sin(t * 0.95) * cfg.autoIntensity * 0.32 * ramp,
          Math.cos(t * 0.8) * cfg.autoIntensity * 0.28 * ramp
        );
        impulseMat.uniforms.uRadius.value = radiusNorm * 1.45;
        runPass(impulseMat, velocity.write);
        velocity.swap();
      }

      // 2. Optional viscous diffusion pass
      if (cfg.isViscous) {
        const alpha = (1 / Math.max(cfg.viscous * cfg.dt, 0.001));
        viscousMat.uniforms.uBaseVelocity.value = velocity.read.texture;
        viscousMat.uniforms.uAlpha.value = alpha;
        viscousMat.uniforms.uBeta.value = 4 + alpha;
        const viscIters = Math.max(2, Math.min(isSoftwareGl ? 6 : 24, cfg.iterationsViscous));
        for (let i = 0; i < viscIters; i++) {
          viscousMat.uniforms.uVelocity.value = velocity.read.texture;
          runPass(viscousMat, velocity.write);
          velocity.swap();
        }
      }

      // 3. Divergence calculation
      divergenceMat.uniforms.uVelocity.value = velocity.read.texture;
      runPass(divergenceMat, divergence);

      // 4. Jacobi Poisson pressure projection
      const poissonIters = Math.max(4, Math.min(isSoftwareGl ? 8 : 24, cfg.iterationsPoisson));
      for (let i = 0; i < poissonIters; i++) {
        pressureMat.uniforms.uPressure.value = pressure.read.texture;
        pressureMat.uniforms.uDivergence.value = divergence.texture;
        runPass(pressureMat, pressure.write);
        pressure.swap();
      }

      // 5. Gradient subtraction for divergence-free velocity field
      gradSubtractMat.uniforms.uPressure.value = pressure.read.texture;
      gradSubtractMat.uniforms.uVelocity.value = velocity.read.texture;
      gradSubtractMat.uniforms.uBounce.value = cfg.isBounce ? 1 : 0;
      runPass(gradSubtractMat, velocity.write);
      velocity.swap();

      // 6. Advect velocity field (with persistence-mapped dissipation and optional BFECC)
      const clampedPersistence = Math.max(0, Math.min(1, cfg.persistence));
      advectionMat.uniforms.uVelocity.value = velocity.read.texture;
      advectionMat.uniforms.uDt.value = cfg.dt;
      advectionMat.uniforms.uDissipation.value = 0.935 + clampedPersistence * 0.06;
      advectionMat.uniforms.uUseBfecc.value = cfg.BFECC ? 1 : 0;
      runPass(advectionMat, velocity.write);
      velocity.swap();

      // 7. Render final colorized fluid layer to screen
      renderer!.setRenderTarget(null);
      renderer!.clear();
      displayMat.uniforms.uVelocity.value = velocity.read.texture;
      displayMat.uniforms.uTime.value = elapsed;
      runPass(displayMat, null);
    };

    const scheduleAfterSoftwareDraw = (cb: () => void) => {
      if (isWebGL2 && typeof (gl as WebGL2RenderingContext).fenceSync === 'function') {
        const gl2 = gl as WebGL2RenderingContext;
        const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl2.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl2.deleteSync(sync);
            return;
          }
          const status = sync && gl2.getSyncParameter(sync, gl2.SYNC_STATUS);
          if (status === gl2.UNSIGNALED) {
            frameId = window.setTimeout(poll, 6);
          } else {
            if (sync) gl2.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 6);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    };

    const tick = () => {
      if (disposed) return;
      if (document.visibilityState === 'visible' && inViewport) {
        stepSimulation(performance.now());
      }
      if (prefersReduced) return;
      if (isSoftwareGl) {
        scheduleAfterSoftwareDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    // Draw initial frame synchronously once so hero has instant fluid richness
    stepSimulation(performance.now());
    if (!prefersReduced) {
      if (isSoftwareGl) {
        scheduleAfterSoftwareDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    }

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('touchmove', onTouchMove);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      displayUniformsRef.current = null;

      quadGeo.dispose();
      advectionMat.dispose();
      impulseMat.dispose();
      viscousMat.dispose();
      divergenceMat.dispose();
      pressureMat.dispose();
      gradSubtractMat.dispose();
      displayMat.uniforms.uPalette.value.dispose();
      displayMat.dispose();
      velocity.dispose();
      pressure.dispose();
      divergence.dispose();
      renderer?.dispose();
      if (canvas.parentElement === container) {
        container.removeChild(canvas);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={`relative w-full h-full overflow-hidden pointer-events-none select-none ${className}`}
      style={{ touchAction: 'pan-y', ...style }}
    />
  );
};

export default LiquidEther;
