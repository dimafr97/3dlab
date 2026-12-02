import * as THREE from "three";

const FIGURES = {
  cylinder: {
    length: 2,
    ratioDenominators: [6, 3, 2, 1.5, 1],
    initialDenominator: 2,
    ratioLabel: "Соотношение диаметра к длине",
    getDimensions: (diameter, length) => ({ diameter, length }),
    createGeometry: ({ diameter, length }) =>
      new THREE.CylinderGeometry(diameter / 2, diameter / 2, length, 64)
  },
  parallelepiped: {
    length: 2,
    ratioDenominators: [6, 3, 2, 1.5, 1],
    initialDenominator: 2,
    ratioLabel: "Соотношение ширины основания к длине",
    getDimensions: (width, length) => ({ width, height: width * 0.75, length }),
    // The shared horizontal pose places local X vertically and local Z across the base.
    createGeometry: ({ width, height, length }) => new THREE.BoxGeometry(height, length, width)
  }
};

export function createFigure(figureId) {
  if (!Object.hasOwn(FIGURES, figureId)) return null;

  const { length, ratioDenominators, initialDenominator, ratioLabel, getDimensions, createGeometry } =
    FIGURES[figureId];
  const initialIndex = ratioDenominators.indexOf(initialDenominator);
  const initialBaseSize = length / initialDenominator;
  let dimensions = getDimensions(initialBaseSize, length);
  let presetIndex = initialIndex;

  const geometry = createGeometry(dimensions);
  const material = new THREE.MeshStandardMaterial({ color: 0x888888, roughness: 0.8 });
  const root = new THREE.Mesh(geometry, material);

  // The mesh's local Y axis is its length. Tilt it horizontally so one end is visible.
  root.rotation.set(0, -Math.PI / 8, -Math.PI / 2);

  return {
    root,
    ratioDenominators,
    ratioLabel,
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

      const baseSize = length / denominator;
      const baseScale = baseSize / initialBaseSize;
      root.scale.set(baseScale, 1, baseScale);
      dimensions = getDimensions(baseSize, length);
      presetIndex = index;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    }
  };
}
