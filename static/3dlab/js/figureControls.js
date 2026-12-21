import { isolateRangeDrag, updateRangeFill } from "./rangeInput.js";

export function initFigureControls(onViewChange) {
  const row = document.getElementById("figureProportionsRow");
  if (!row) return;

  const slider = row.querySelector("input");
  const presets = document.getElementById("figureScalePresets");
  const opacityRow = document.getElementById("figureOpacityRow");
  const opacitySlider = opacityRow?.querySelector("input");
  const viewRow = document.getElementById("figureViewRow");
  const viewButtons = Array.from(viewRow.querySelectorAll("button"));
  let figure = null;

  function selectView(mode) {
    for (const button of viewButtons) {
      const active = button.dataset.figureView === mode;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    }
    onViewChange(mode);
  }

  for (const button of viewButtons) {
    button.addEventListener("click", () => selectView(button.dataset.figureView));
  }

  function updateCurrentPreset() {
    const index = figure.presetIndex;
    slider.setAttribute("aria-valuetext", figure.presetLabels[index]);
    const lastIndex = Number(slider.max);
    presets.style.setProperty("--scale-thumb-position", `${lastIndex ? 100 * index / lastIndex : 50}%`);
    Array.from(presets.children).forEach((button, presetIndex) => {
      button.setAttribute("aria-pressed", String(index === presetIndex));
    });
  }

  isolateRangeDrag(slider);
  isolateRangeDrag(presets);
  slider.addEventListener("input", () => {
    if (!figure) return;
    figure.setPreset(slider.valueAsNumber);
    updateCurrentPreset();
  });

  if (opacitySlider) {
    isolateRangeDrag(opacitySlider);
    opacitySlider.addEventListener("input", () => {
      updateRangeFill(opacitySlider);
      figure?.setOpacity(opacitySlider.valueAsNumber / 100);
    });
  }

  return {
    show(nextFigure) {
      figure = nextFigure;
      slider.setAttribute("aria-label", `Масштаб: ${figure.ratioLabel.toLowerCase()}`);
      const lastIndex = figure.presetLabels.length - 1;
      slider.max = lastIndex;
      slider.value = figure.presetIndex;
      presets.style.setProperty("--scale-stop-width", `${100 / (lastIndex || 1)}%`);
      presets.replaceChildren(...figure.presetLabels.map((label, index) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "figure-scale-preset";
        button.textContent = label;
        button.style.left = `${lastIndex ? 100 * index / lastIndex : 50}%`;
        button.addEventListener("click", () => {
          slider.value = index;
          slider.dispatchEvent(new Event("input"));
        });
        return button;
      }));
      updateCurrentPreset();
      row.hidden = false;
      viewRow.hidden = false;
      selectView("perspective");
      if (opacitySlider) {
        opacitySlider.value = figure.opacity * 100;
        updateRangeFill(opacitySlider);
        opacityRow.hidden = false;
      }
    },
    hide() {
      row.hidden = true;
      viewRow.hidden = true;
      selectView("perspective");
      if (opacityRow) opacityRow.hidden = true;
      figure = null;
    }
  };
}
