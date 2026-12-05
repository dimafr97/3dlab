import * as THREE from "three";

export const OUTLINE_MASK_GLSL = `
uniform sampler2D tN;
uniform sampler2D tDepth;
uniform vec2 uTexel;
uniform float uDepthK;
uniform float uNormK;

float outlineMask(vec2 uv) {
  vec2 right = uv + vec2(uTexel.x, 0.0);
  vec2 up = uv + vec2(0.0, uTexel.y);
  float d = texture2D(tDepth, uv).r;
  float depthEdge = max(
    abs(d - texture2D(tDepth, right).r),
    abs(d - texture2D(tDepth, up).r)
  );
  vec3 n = texture2D(tN, uv).xyz * 2.0 - 1.0;
  vec3 nR = texture2D(tN, right).xyz * 2.0 - 1.0;
  vec3 nU = texture2D(tN, up).xyz * 2.0 - 1.0;
  float normalEdge = max(length(n - nR), length(n - nU));
  return max(
    smoothstep(0.002, 0.01, depthEdge * uDepthK),
    smoothstep(0.10, 0.35, normalEdge * uNormK)
  );
}
`;

export function createOutlinePass() {
  const size = new THREE.Vector2();
  const normals = new THREE.MeshNormalMaterial();
  const target = new THREE.WebGLRenderTarget(1, 1, {
    depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedShortType)
  });
  const overlay = new THREE.Scene();
  const overlayCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const geometry = new THREE.PlaneGeometry(2, 2);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      tN: { value: target.texture },
      tDepth: { value: target.depthTexture },
      uTexel: { value: new THREE.Vector2() },
      uDepthK: { value: 1 },
      uNormK: { value: 1 }
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      ${OUTLINE_MASK_GLSL}
      void main() {
        gl_FragColor = vec4(vec3(1.0), outlineMask(vUv));
      }
    `,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false
  });
  const quad = new THREE.Mesh(geometry, material);
  quad.frustumCulled = false;
  overlay.add(quad);

  return {
    render(renderer, scene, camera) {
      renderer.getDrawingBufferSize(size);
      const width = Math.max(1, size.x);
      const height = Math.max(1, size.y);
      target.setSize(width, height);
      material.uniforms.uTexel.value.set(2 / width, 2 / height);

      const previousTarget = renderer.getRenderTarget();
      const previousAutoClear = renderer.autoClear;
      const previousOverride = scene.overrideMaterial;
      try {
        renderer.setRenderTarget(target);
        renderer.autoClear = true;
        scene.overrideMaterial = normals;
        renderer.render(scene, camera);

        renderer.setRenderTarget(previousTarget);
        renderer.autoClear = false;
        renderer.render(overlay, overlayCamera);
      } finally {
        scene.overrideMaterial = previousOverride;
        renderer.setRenderTarget(previousTarget);
        renderer.autoClear = previousAutoClear;
      }
    },
    dispose() {
      target.dispose();
      normals.dispose();
      geometry.dispose();
      material.dispose();
    }
  };
}
