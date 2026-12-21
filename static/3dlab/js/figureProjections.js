import * as THREE from "three";

export function createFigureProjections(canvas) {
  const wrapper = canvas.closest(".viewer-wrapper");
  const toolbar = wrapper.querySelector(".viewer-toolbar");
  const layout = document.getElementById("figureSplitViews");
  const sidePane = document.getElementById("figureSideView");
  const secondPane = document.getElementById("figureSecondView");
  const secondLabel = secondPane.querySelector("span");
  const up = new THREE.Vector3(0, 1, 0);

  const axonCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  const sideCamera = axonCamera.clone();
  const secondCamera = axonCamera.clone();

  const canvasSize = new THREE.Vector2();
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

  function reset(root, { splitFront, splitTopLarger } = {}) {
    layout.classList.toggle("figure-split-top-larger", Boolean(splitTopLarger));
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
        secondLabel.textContent = "Вид спереди";
      } else {
        pointCamera(secondCamera, up, side.clone().negate());
        secondLabel.textContent = "Вид сверху";
      }
    }
    zoomFactor = 1;
    setMode("perspective");
  }

  function setMode(nextMode) {
    mode = nextMode;
    layout.hidden = mode !== "split";
    wrapper.classList.toggle("figure-split-active", mode === "split");
  }

  function zoom(delta) {
    if (mode === "perspective") return false;
    zoomFactor = THREE.MathUtils.clamp(zoomFactor * Math.exp(delta * 0.4), 0.4, 8);
    return true;
  }

  function renderView(renderer, scene, outline, camera, width, height, unitsPerPixel, outlineSlot = 0) {
    camera.right = width * unitsPerPixel / 2;
    camera.left = -camera.right;
    camera.top = height * unitsPerPixel / 2;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    outline?.render(renderer, scene, camera, outlineSlot);
  }

  function render(renderer, scene, outline) {
    if (mode === "perspective") return false;

    const toolbarBottom = toolbar.offsetTop + toolbar.offsetHeight + 4;
    if (mode === "axonometry") {
      // Keep the existing zoom calibration while drawing behind the controls.
      renderer.getSize(canvasSize);
      const referenceSize = Math.min(canvasSize.x, canvasSize.y - toolbarBottom - 62);
      const unitsPerPixel = diameter * 1.15 * zoomFactor / Math.max(2, referenceSize);
      renderView(renderer, scene, outline, axonCamera, canvasSize.x, canvasSize.y, unitsPerPixel);
      return true;
    }

    const canvasRect = canvas.getBoundingClientRect();
    if (layout.style.top !== `${toolbarBottom}px`) layout.style.top = `${toolbarBottom}px`;

    const viewport = (rect) => {
      const x = Math.round(rect.left - canvasRect.left);
      const y = Math.round(canvasRect.bottom - rect.bottom);
      return {
        x, y,
        width: Math.round(rect.right - canvasRect.left) - x,
        height: Math.round(canvasRect.bottom - rect.top) - y
      };
    };
    const views = [
      [sideCamera, viewport(sidePane.getBoundingClientRect())],
      [secondCamera, viewport(secondPane.getBoundingClientRect())],
    ];
    const [, sideViewport] = views[0];
    const [, secondViewport] = views[1];
    if (views.some(([, pane]) => pane.width < 2 || pane.height < 2)) return true;

    // Base the shared scale on the average pane height, so shifting the divider
    // gives the larger pane room without shrinking the models.
    const referenceSize = Math.min(sideViewport.width, secondViewport.width,
      (sideViewport.height + secondViewport.height) / 2);
    const unitsPerPixel = diameter * 1.15 * zoomFactor / referenceSize;
    const differentSizes = sideViewport.width !== secondViewport.width || sideViewport.height !== secondViewport.height;

    renderer.getViewport(oldViewport);
    renderer.getScissor(oldScissor);
    const oldScissorTest = renderer.getScissorTest();
    try {
      // Clear outside the panes once, then constrain both the models and their outlines.
      renderer.setScissorTest(false);
      renderer.clear();
      renderer.setScissorTest(true);
      for (const [index, [viewCamera, { x, y, width, height }]] of views.entries()) {
        renderer.setViewport(x, y, width, height);
        renderer.setScissor(x, y, width, height);
        renderView(renderer, scene, outline, viewCamera, width, height, unitsPerPixel, differentSizes ? index : 0);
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
