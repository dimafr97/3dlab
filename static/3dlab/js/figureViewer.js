import * as THREE from "three";

const CYLINDER = {
  length: 2,
  ratioDenominators: [6, 3, 2, 1.5, 1],
  initialDenominator: 2
};

export function createFigure(figureId) {
  if (figureId !== "cylinder") return null;

  const { length, ratioDenominators, initialDenominator } = CYLINDER;
  const initialIndex = ratioDenominators.indexOf(initialDenominator);
  const initialDiameter = length / initialDenominator;
  let dimensions = { diameter: initialDiameter, length };
  let presetIndex = initialIndex;

  const radius = initialDiameter / 2;
  const geometry = new THREE.CylinderGeometry(radius, radius, length, 64);
  const material = new THREE.MeshStandardMaterial({ color: 0x888888, roughness: 0.8 });
  const root = new THREE.Mesh(geometry, material);

  // Keep the cylinder horizontal and show one end from the initial camera angle.
  root.rotation.set(0, -Math.PI / 8, -Math.PI / 2);

  return {
    root,
    ratioDenominators,
    initialIndex,
    get presetIndex() {
      return presetIndex;
    },
    get dimensions() {
      return dimensions;
    },
    setPreset(index) {
      const denominator = ratioDenominators[index];
      if (!Number.isFinite(denominator) || denominator <= 0) return;

      const diameter = length / denominator;
      const radialScale = diameter / initialDiameter;
      root.scale.set(radialScale, 1, radialScale);
      dimensions = { diameter, length };
      presetIndex = index;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    }
  };
}
