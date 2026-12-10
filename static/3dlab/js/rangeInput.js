export function isolateRangeDrag(input) {
  const stop = (event) => event.stopPropagation();
  const options = { passive: true, capture: true };

  for (const type of ["pointerdown", "pointermove", "touchstart", "touchmove"]) {
    input.addEventListener(type, stop, options);
  }
}

export function updateRangeFill(input) {
  const min = Number(input.min);
  const span = Number(input.max) - min;
  input.style.setProperty("--range-progress", `${100 * (input.valueAsNumber - min) / span}%`);
}
