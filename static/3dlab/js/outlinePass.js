import * as THREE from "three";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import { LineSegments2 } from "three/addons/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/addons/lines/LineSegmentsGeometry.js";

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

function createHiddenEdges(figure, depthTexture, resolution, viewportOrigin) {
  // Keep the cylinder's rims and omit the shallow seams between its segments.
  const geometry = new THREE.EdgesGeometry(figure.geometry, 15);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      tDepth: { value: depthTexture },
      uResolution: { value: resolution },
      uViewportOrigin: { value: viewportOrigin },
      uOpacity: { value: 0 }
    },
    vertexShader: `
      void main() {
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D tDepth;
      uniform vec2 uResolution;
      uniform vec2 uViewportOrigin;
      uniform float uOpacity;

      void main() {
        vec2 uv = (gl_FragCoord.xy - uViewportOrigin) / uResolution;
        vec2 dx = vec2(1.0 / uResolution.x, 0.0);
        vec2 dy = vec2(0.0, 1.0 / uResolution.y);
        // Check adjacent samples too: a line and a filled face can cover different pixels.
        float depth = texture2D(tDepth, uv).r;
        depth = max(depth, texture2D(tDepth, uv + dx).r);
        depth = max(depth, texture2D(tDepth, uv - dx).r);
        depth = max(depth, texture2D(tDepth, uv + dy).r);
        depth = max(depth, texture2D(tDepth, uv - dy).r);
        if (gl_FragCoord.z <= depth + 2.0 / 65535.0) discard;
        gl_FragColor = vec4(vec3(1.0), uOpacity);
      }
    `,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false
  });
  const lines = new THREE.LineSegments(geometry, material);
  lines.matrixAutoUpdate = false;
  lines.renderOrder = -1;
  return lines;
}

function createConstructionLines(specs) {
  const group = new THREE.Group();
  group.matrixAutoUpdate = false;
  specs.forEach(({ color, positions, width = 1, updatePositions, axialOffset }, index) => {
    const geometry = new LineSegmentsGeometry().setPositions(positions);
    const material = new LineMaterial({
      color,
      linewidth: width * 1.3,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false
    });
    const lines = new LineSegments2(geometry, material);
    lines.renderOrder = -5 + index;
    lines.userData.axialOffset = axialOffset;
    if (updatePositions) {
      const buffer = geometry.getAttribute("instanceStart").data;
      buffer.setUsage(THREE.DynamicDrawUsage);
      lines.frustumCulled = false;
      lines.userData.updatePositions = (figureMatrix, camera) => {
        if (updatePositions(buffer.array, figureMatrix, camera)) buffer.needsUpdate = true;
      };
    }
    group.add(lines);
  });
  return group;
}

export function createOutlinePass(figure, construction) {
  const size = new THREE.Vector2();
  const viewport = new THREE.Vector4();
  const viewportOrigin = new THREE.Vector2();
  const normals = new THREE.MeshNormalMaterial();
  // Separate buffers for differently sized panes avoid reallocating on each pass.
  const targets = [];
  const overlay = new THREE.Scene();
  let hiddenEdges = null;
  let constructionLines = null;
  const geometry = new THREE.PlaneGeometry(2, 2);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      tN: { value: null },
      tDepth: { value: null },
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
    render(renderer, scene, camera, slot = 0) {
      const target = targets[slot] ??= new THREE.WebGLRenderTarget(1, 1, {
        depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedShortType)
      });
      renderer.getCurrentViewport(viewport);
      viewportOrigin.set(viewport.x, viewport.y);
      const width = Math.max(1, viewport.z);
      const height = Math.max(1, viewport.w);
      size.set(width, height);
      target.setSize(width, height);
      material.uniforms.tN.value = target.texture;
      material.uniforms.tDepth.value = target.depthTexture;
      material.uniforms.uTexel.value.set(2 / width, 2 / height);

      const previousTarget = renderer.getRenderTarget();
      const previousAutoClear = renderer.autoClear;
      const previousOverride = scene.overrideMaterial;
      try {
        renderer.setRenderTarget(target);
        renderer.autoClear = true;
        scene.overrideMaterial = normals;
        renderer.render(scene, camera);

        const hiddenEdgeOpacity = 1 - figure.material.opacity;
        if (hiddenEdgeOpacity > 0) {
          if (!hiddenEdges) {
            hiddenEdges = createHiddenEdges(figure, target.depthTexture, size, viewportOrigin);
            overlay.add(hiddenEdges);
          }
          hiddenEdges.material.uniforms.tDepth.value = target.depthTexture;
          hiddenEdges.matrix.copy(figure.matrixWorld);
          hiddenEdges.matrixWorldNeedsUpdate = true;
          hiddenEdges.material.uniforms.uOpacity.value = hiddenEdgeOpacity;
        }
        if (hiddenEdges) hiddenEdges.visible = hiddenEdgeOpacity > 0;

        if (construction && hiddenEdgeOpacity > 0) {
          if (!constructionLines) {
            constructionLines = createConstructionLines(construction);
            overlay.add(constructionLines);
          }
          const opacity = Math.min(1, hiddenEdgeOpacity / 0.3);
          constructionLines.matrix.copy(figure.matrixWorld);
          constructionLines.matrixWorldNeedsUpdate = true;
          const model = figure.matrixWorld.elements;
          const view = camera.matrixWorld.elements;
          // Project local Y onto the camera's backward axis to order cap guides per view.
          const axisDepth = view[8] * model[4] + view[9] * model[5] + view[10] * model[6];
          for (const line of constructionLines.children) {
            const { axialOffset } = line.userData;
            if (axialOffset !== undefined) line.renderOrder = -3 + Math.sign(axisDepth * axialOffset);
            line.material.resolution.copy(size);
            line.material.opacity = opacity;
            line.userData.updatePositions?.(figure.matrixWorld, camera);
          }
        }
        if (constructionLines) constructionLines.visible = hiddenEdgeOpacity > 0;

        renderer.setRenderTarget(previousTarget);
        renderer.autoClear = false;
        renderer.render(overlay, camera);
      } finally {
        scene.overrideMaterial = previousOverride;
        renderer.setRenderTarget(previousTarget);
        renderer.autoClear = previousAutoClear;
      }
    },
    dispose() {
      targets.forEach((target) => target.dispose());
      normals.dispose();
      geometry.dispose();
      material.dispose();
      hiddenEdges?.geometry.dispose();
      hiddenEdges?.material.dispose();
      constructionLines?.children.forEach(({ geometry, material }) => {
        geometry.dispose();
        material.dispose();
      });
    }
  };
}
