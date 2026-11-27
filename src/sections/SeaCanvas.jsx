// The only WebGL context on the page: one full-screen triangle that makes the hero's painted sea move.
// It renders at reduced resolution and 30 fps, stops when the hero leaves the screen or the tab is hidden,
// and falls back to the painted still (always underneath) if WebGL is unavailable.
import { useEffect, useRef, useState } from "react";

const VERT = "attribute vec2 p; varying vec2 uv; void main(){ uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }";

const FRAG = `
precision mediump float;
varying vec2 uv;
uniform float uTime, uSun, uDusk, uWide;
float hash(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p){ return 0.54 * noise(p) + 0.30 * noise(p * 2.03 + 7.1) + 0.16 * noise(p * 4.1 + 3.7); }
void main(){
  float v = 1.0 - uv.y;                       // 0 at the horizon
  float depth = 1.0 / (v + 0.07);
  vec2 dab = vec2(noise(uv * vec2(260.0, 150.0)), noise(uv * vec2(210.0, 170.0) + 9.0)) - 0.5;   // brush wobble
  vec2 q = uv + dab * vec2(0.006, 0.010);
  float px = (q.x - 0.5) * uWide;
  float d2 = 1.0 / (max(0.0, 1.0 - q.y) + 0.07);
  vec2 w = vec2(px * d2 * 0.0090, d2 * 13.0);
  float n1 = fbm(w + vec2(uTime * 0.16, -uTime * 0.55));
  float n2 = fbm(w * vec2(2.3, 2.1) + vec2(-uTime * 0.25, -uTime * 0.8));
  float wave = (n1 - 0.5) * 1.5 + (n2 - 0.5) * 0.8;

  vec3 near = vec3(0.047, 0.172, 0.231), far = vec3(0.557, 0.494, 0.486);
  vec3 reflectC = mix(vec3(0.851, 0.612, 0.431), vec3(0.62, 0.34, 0.36), uDusk);
  vec3 glint = mix(vec3(1.0, 0.89, 0.627), vec3(1.0, 0.66, 0.40), uDusk);

  vec3 col = mix(far, far * 0.35 + near * 0.65 + 0.04, smoothstep(0.0, 0.22, v));
  col = mix(col, near, smoothstep(0.22, 0.65, v));
  col = mix(col, near * 0.62, smoothstep(0.65, 1.0, v));
  col = mix(col, reflectC, smoothstep(0.05, 0.30, wave) * (0.82 - 0.5 * v));
  col = mix(col, near * 0.5, smoothstep(0.04, 0.30, -wave) * 0.65);
  float column = exp(-pow((q.x - uSun) / (0.035 + 0.12 * v), 2.0));
  float spark = smoothstep(0.09, 0.27, wave) * column;
  col = mix(col, glint, clamp(spark * 1.3, 0.0, 1.0));
  col += pow(max(0.0, n2 - 0.62), 2.0) * 3.0 * column * glint;
  col = mix(col, reflectC, exp(-pow(v / 0.025, 2.0)) * 0.8);
  col *= 1.0 - uDusk * 0.28;
  col += (hash(gl_FragCoord.xy) - 0.5) * 0.035;
  float a = smoothstep(0.0, 0.012, v);
  gl_FragColor = vec4(col * a, a);
}`;

export default function SeaCanvas({ live, enabled, dusk }) {
  const canvas = useRef(null);
  const api = useRef(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!enabled || failed) return undefined;
    const el = canvas.current;
    const gl = el.getContext("webgl", { alpha: true, antialias: false, depth: false, stencil: false, powerPreference: "low-power" });
    if (!gl) {
      setFailed(true);
      return undefined;
    }
    const compile = (type, source) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
    };
    const vs = compile(gl.VERTEX_SHADER, VERT);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG);
    const program = gl.createProgram();
    if (!vs || !fs) {
      setFailed(true);
      return undefined;
    }
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      setFailed(true);
      return undefined;
    }
    gl.useProgram(program);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(program, "p");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const uTime = gl.getUniformLocation(program, "uTime");
    const uSun = gl.getUniformLocation(program, "uSun");
    const uDusk = gl.getUniformLocation(program, "uDusk");
    const uWide = gl.getUniformLocation(program, "uWide");

    const resize = () => {
      const scale = Math.min(window.devicePixelRatio || 1, 1.5) * 0.55;
      el.width = Math.max(2, Math.round(el.clientWidth * scale));
      el.height = Math.max(2, Math.round(el.clientHeight * scale));
      gl.viewport(0, 0, el.width, el.height);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    resize();

    api.current = {
      draw(seconds) {
        gl.uniform1f(uTime, seconds);
        gl.uniform1f(uSun, 0.17);
        gl.uniform1f(uDusk, dusk ? dusk.get() : 0);
        gl.uniform1f(uWide, Math.max(900, el.clientWidth * 1.4));
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
    };
    const lost = (e) => {
      e.preventDefault();
      setFailed(true);
    };
    el.addEventListener("webglcontextlost", lost);
    api.current.draw(0);
    setReady(true);
    return () => {
      observer.disconnect();
      el.removeEventListener("webglcontextlost", lost);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      api.current = null;
    };
  }, [enabled, failed, dusk]);

  useEffect(() => {
    if (!ready || !live || !enabled) return undefined;
    let frame = 0;
    let last = 0;
    let clock = 0;
    const tick = (time) => {
      frame = requestAnimationFrame(tick);
      if (time - last < 33) return;
      clock += last ? Math.min(time - last, 100) / 1000 : 0;
      last = time;
      api.current?.draw(clock);
    };
    const visibility = () => {
      cancelAnimationFrame(frame);
      last = 0;
      if (!document.hidden) frame = requestAnimationFrame(tick);
    };
    document.addEventListener("visibilitychange", visibility);
    visibility();
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [ready, live, enabled]);

  return (
    <div className="sea">
      <img src="/art/hero/sea.webp" alt="" />
      {enabled && !failed && <canvas ref={canvas} className={ready ? "is-ready" : ""} />}
    </div>
  );
}
