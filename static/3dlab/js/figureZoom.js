import { MathUtils } from "three";

export const MAX_OVERVIEW_ZOOM = 1.45;

export function measureFigureScale(root, size) {
  root.geometry.boundingBox.getSize(size);
  const originalSize = size.length();
  return size.multiply(root.scale).length() / originalSize;
}

export function zoomWithinRange(current, delta, near, far) {
  // Changing proportions leaves the current framing in place. Zoom can bring it back into range.
  return MathUtils.clamp(current * Math.exp(delta * 0.65), Math.min(current, near), Math.max(current, far));
}
