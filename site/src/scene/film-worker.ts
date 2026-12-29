let scene: ReturnType<typeof import('./scene').createScene>;
let lastWidth = 0,
  lastHeight = 0,
  lastTheme: boolean | undefined,
  lastTier = -1,
  lastRatio = -1;
let software = false;
self.onmessage = async ({ data }) => {
  try {
    if (data.canvas) {
      const canvas = data.canvas as OffscreenCanvas;
      canvas.addEventListener('webglcontextlost', () => self.postMessage('lost'));
      const gl = canvas.getContext('webgl2',{antialias:false,alpha:false});
      if (gl) {
        const info = gl.getExtension('WEBGL_debug_renderer_info');
        software = /swiftshader|llvmpipe|software|softpipe|basic render/i.test(
          String(gl.getParameter(info?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER)),
        );
      }
      if (!gl || (software && !data.allowSoftware)) {
        self.postMessage(gl ? 'software' : 'lost');
        return;
      }
      const { createScene, loadData } = await import('./scene');
      scene = createScene(canvas, await loadData(), software);
      self.postMessage('ready');
      return;
    }
    const detail = software ? Math.min(0.5, data.detail) : data.detail;
    const ratio = software ? Math.min(0.8, data.ratio) : data.ratio;
    if (detail !== lastTier || ratio !== lastRatio) {
      scene.setQuality({ pixelRatio: ratio, detail });
      lastTier = detail;
      lastRatio = ratio;
    }
    if (data.width !== lastWidth || data.height !== lastHeight) {
      scene.resize(data.width, data.height);
      lastWidth = data.width;
      lastHeight = data.height;
    }
    if (lastTheme !== data.dark) {
      scene.setTheme(data.dark);
      lastTheme = data.dark;
    }
    scene.seek(data.time);
    self.postMessage('drawn');
  } catch {
    self.postMessage('lost');
  }
};
