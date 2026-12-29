// Thin WebGL2 layer: programs, targets, buffers.
export const QUALITY = [
  { name: 'Low', scale: 0.66, dpr: 1, web: 0, tracers: 1, galaxies: 6000, stars: 60000, vol: 14, oct: 4, march: 48, hole: 70, bloom: 3, plants: 120, herd: 14, mesh: 42, height: 512, brain: 128, cloud: 3, atmo: 6, shadow: 0 },
  { name: 'Medium', scale: 0.85, dpr: 1.25, web: 1, tracers: 4, galaxies: 14000, stars: 180000, vol: 30, oct: 6, march: 90, hole: 140, bloom: 5, plants: 420, herd: 30, mesh: 60, height: 1024, brain: 256, cloud: 5, atmo: 10, shadow: 12 },
  { name: 'High', scale: 1, dpr: 2, web: 2, tracers: 1, galaxies: 32000, stars: 600000, vol: 56, oct: 8, march: 160, hole: 280, bloom: 6, plants: 1400, herd: 60, mesh: 84, height: 2048, brain: 512, cloud: 6, atmo: 16, shadow: 28 },
];
export class GL {
  constructor(canvas) {
    const gl = (this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false }));
    if (!gl) throw new Error('WebGL2 is not available');
    this.canvas = canvas; this.floatRT = !!gl.getExtension('EXT_color_buffer_float'); this.halfRT = this.floatRT || !!gl.getExtension('EXT_color_buffer_half_float'); gl.getExtension('OES_texture_float_linear'); this.floatBlend = !!gl.getExtension('EXT_float_blend');
    this.vao0 = gl.createVertexArray(); this.progs = new Map();
  }
  program(name, vs, fs) {
    if (this.progs.has(name)) return this.progs.get(name);
    const gl = this.gl, mk = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;precision highp sampler3D;\n' + src); gl.compileShader(s); return s; };
    const p = gl.createProgram(), v = mk(gl.VERTEX_SHADER, vs), f = mk(gl.FRAGMENT_SHADER, fs); gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { const log = [gl.getShaderInfoLog(v), gl.getShaderInfoLog(f), gl.getProgramInfoLog(p)].filter(Boolean).join('\n'); throw new Error(`Shader ${name}: ${log}`); }
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i), nm = a.name.replace(/\[0\]$/, ''); u[nm] = { loc: gl.getUniformLocation(p, a.name), type: a.type, size: a.size }; }
    const o = { p, u, name }; this.progs.set(name, o); return o;
  }
  use(o, vals) {
    const gl = this.gl; gl.useProgram(o.p); let unit = 0;
    for (const k in vals) {
      const u = o.u[k], v = vals[k]; if (!u || v === undefined || v === null) continue;
      switch (u.type) {
        case gl.FLOAT: v.length !== undefined ? gl.uniform1fv(u.loc, v) : gl.uniform1f(u.loc, v); break;
        case gl.FLOAT_VEC2: gl.uniform2fv(u.loc, v); break; case gl.FLOAT_VEC3: gl.uniform3fv(u.loc, v); break; case gl.FLOAT_VEC4: gl.uniform4fv(u.loc, v); break;
        case gl.INT: case gl.BOOL: gl.uniform1i(u.loc, v); break; case gl.UNSIGNED_INT: gl.uniform1ui(u.loc, v >>> 0); break; case gl.FLOAT_MAT3: gl.uniformMatrix3fv(u.loc, false, v); break; case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u.loc, false, v); break;
        case gl.SAMPLER_2D: case gl.SAMPLER_3D: gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(v.target || gl.TEXTURE_2D, v.tex || v); gl.uniform1i(u.loc, unit++); break;
        default: throw new Error(`uniform type ${u.type} for ${k}`);
      }
    }
  }
  tri() { const gl = this.gl; gl.bindVertexArray(this.vao0); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  texture(w, h, { f = 'rgba16f', data = null, linear = true, wrapS = 'clamp', wrapT = 'clamp', mip = false } = {}) {
    const gl = this.gl, F = { rgba16f: [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT], rgba32f: [gl.RGBA32F, gl.RGBA, gl.FLOAT], r32f: [gl.R32F, gl.RED, gl.FLOAT], r16f: [gl.R16F, gl.RED, gl.FLOAT], rgba8: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], rgba16ff: [gl.RGBA16F, gl.RGBA, gl.FLOAT] }[f];
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, F[0], w, h, 0, F[1], F[2], data);
    const W = { clamp: gl.CLAMP_TO_EDGE, repeat: gl.REPEAT }; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, W[wrapS]); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, W[wrapT]); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, linear ? gl.LINEAR : gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : linear ? gl.LINEAR : gl.NEAREST);
    if (mip && data) gl.generateMipmap(gl.TEXTURE_2D); return { tex: t, w, h };
  }
  target(w, h, { f = 'rgba16f', depth = false, linear = true, ...o } = {}) {
    const gl = this.gl, t = this.texture(w, h, { f, linear, ...o }), fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0); let rb = null;
    if (depth) { rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT32F, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb); }
    return { ...t, fb, rb };
  }
  bind(t) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null); gl.viewport(0, 0, t ? t.w : this.canvas.width, t ? t.h : this.canvas.height); }
  free(t) { if (!t) return; const gl = this.gl; if (t.tex) gl.deleteTexture(t.tex); if (t.fb) gl.deleteFramebuffer(t.fb); if (t.rb) gl.deleteRenderbuffer(t.rb); }
  buffer(data, usage) { const gl = this.gl, b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, usage || gl.STATIC_DRAW); return b; }
  /** attributes: [[buffer, loc, size, type, normalized, stride, offset, divisor], ...] */
  vao(attrs, index) { const gl = this.gl, v = gl.createVertexArray(); gl.bindVertexArray(v); for (const [b, loc, size, type = gl.FLOAT, norm = false, stride = 0, off = 0, div = 0] of attrs) { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, type, norm, stride, off); if (div) gl.vertexAttribDivisor(loc, div); } if (index) { const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW); } gl.bindVertexArray(null); return v; }
  add() { const gl = this.gl; gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); }
  over() { const gl = this.gl; gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
  opaque() { this.gl.disable(this.gl.BLEND); }
}
