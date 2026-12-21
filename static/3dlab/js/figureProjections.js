import * as THREE from "three";

export function createFigureProjections(canvas) {
  const toolbar = canvas.closest(".viewer-wrapper").querySelector(".viewer-toolbar");
  const layout = document.getElementById("figureSplitViews");
  const sidePane = document.getElementById("figureSideView");
  const secondPane = document.getElementById("figureSecondView");
  const up = new THREE.Vector3(0, 1, 0);

  const axonCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  const sideCamera = axonCamera.clone();
  const secondCamera = axonCamera.clone();

  const oldViewport = new THREE.Vector4();
  const oldScissor = new THREE.Vector4();
  let diameter = 1;
  let mode = "perspective";
  let zoomFactor = 1;

  function pointCamera(camera, direction, cameraUp = up) {
    camera.position.copy(direction).setLength(40);
    camera.up.copy(cameraUp);
    camera.lookAt(0, 0, 0);
  }

  function reset(root, splitFront) {
    if (root) {
      diameter = new THREE.Box3().setFromObject(root).getBoundingSphere(new THREE.Sphere()).radius * 2;
      pointCamera(axonCamera, new THREE.Vector3(-1, 1, 1).applyAxisAngle(up, root.rotation.y));

      const figureAxis = up.clone().applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion()));
      const horizontal = Math.abs(figureAxis.dot(up)) < 0.1;
      const side = horizontal
        ? figureAxis.clone().cross(up)
        : new THREE.Vector3(0, 0, 1).applyAxisAngle(up, root.rotation.y);
      pointCamera(sideCamera, side);
      if (splitFront) {
        pointCamera(secondCamera, figureAxis);
        secondPane.textContent = "Вид спереди";
      } else {
        pointCamera(secondCamera, up, side.clone().negate());
        secondPane.textContent = "Вид сверху";
      }
    }
    zoomFactor = 1;
    setMode("perspective");
  }

  function setMode(nextMode) {
    mode = nextMode;
    layout.hidden = mode !== "split";
  }

  function zoom(delta) {
    if (mode === "perspective") return false;
    zoomFactor = THREE.MathUtils.clamp(zoomFactor * Math.exp(delta * 0.4), 0.4, 8);
    return true;
  }

  function render(renderer, scene, outline) {
    if (mode === "perspective") return false;

    const canvasRect = canvas.getBoundingClientRect();
    const toolbarBottom = toolbar.offsetTop + toolbar.offsetHeight + 4;
    if (layout.style.top !== `${toolbarBottom}px`) layout.style.top = `${toolbarBottom}px`;

    const viewport = (rect, labelHeight = 0) => {
      const x = Math.round(rect.left - canvasRect.left);
      const y = Math.round(canvasRect.bottom - rect.bottom);
      return {
        x, y,
        width: Math.round(rect.right - canvasRect.left) - x,
        height: Math.round(canvasRect.bottom - rect.top - labelHeight) - y
      };
    };
    const views = mode === "split" ? [
      [sideCamera, viewport(sidePane.getBoundingClientRect(), 22)],
      [secondCamera, viewport(secondPane.getBoundingClientRect(), 22)],
    ] : [[axonCamera, {
      x: 0, y: 62,
      width: Math.round(canvasRect.width),
      height: Math.round(canvasRect.height) - toolbarBottom - 62,
    }]];
    // Equal viewports keep a common projection scale and reuse the same outline target.
    const width = Math.min(...views.map(([, pane]) => pane.width));
    const height = Math.min(...views.map(([, pane]) => pane.height));
    const availableSize = Math.min(width, height);
    if (availableSize < 2) return true;
    const unitsPerPixel = diameter * 1.15 * zoomFactor / availableSize;

    renderer.getViewport(oldViewport);
    renderer.getScissor(oldScissor);
    const oldScissorTest = renderer.getScissorTest();
    try {
      // Clear outside the panes once, then constrain both the models and their outlines.
      renderer.setScissorTest(false);
      renderer.clear();
      renderer.setScissorTest(true);
      for (const [viewCamera, { x, y }] of views) {
        viewCamera.right = width * unitsPerPixel / 2;
        viewCamera.left = -viewCamera.right;
        viewCamera.top = height * unitsPerPixel / 2;
        viewCamera.bottom = -viewCamera.top;
        viewCamera.updateProjectionMatrix();
        renderer.setViewport(x, y, width, height);
        renderer.setScissor(x, y, width, height);
        renderer.render(scene, viewCamera);
        outline?.render(renderer, scene, viewCamera);
      }
    } finally {
      renderer.setViewport(oldViewport);
      renderer.setScissor(oldScissor);
      renderer.setScissorTest(oldScissorTest);
    }
    return true;
  }

  return { reset, setMode, zoom, render, hasFixedCamera: () => mode !== "perspective" };
}
