(() => {
  "use strict";

  const elements = {
    chart: document.querySelector("#starChart"),
    circle: document.querySelector("#circleTarget"),
    stage: document.querySelector("#chartStage"),
    viewer: document.querySelector("#viewer"),
    slider: document.querySelector("#rateSlider"),
    input: document.querySelector("#rateInput"),
    interval: document.querySelector("#intervalValue"),
    cycle: document.querySelector("#cycleValue"),
    polarity: document.querySelector("#polarityValue"),
    badge: document.querySelector("#rateBadge"),
    statusPill: document.querySelector("#statusPill"),
    statusText: document.querySelector("#statusText"),
    start: document.querySelector("#startButton"),
    reset: document.querySelector("#resetButton"),
    fullscreen: document.querySelector("#fullscreenButton"),
    warning: document.querySelector("#flashWarning"),
    confirmWarning: document.querySelector("#confirmWarning"),
    cancelWarning: document.querySelector("#cancelWarning"),
    presets: [...document.querySelectorAll(".preset")],
    scaleSlider: document.querySelector("#scaleSlider"),
    targetModes: [...document.querySelectorAll(".target-mode")],
    circleColor: document.querySelector("#circleColor"),
    circleColorValue: document.querySelector("#circleColorValue"),
    offsetX: document.querySelector("#offsetXSlider"),
    offsetY: document.querySelector("#offsetYSlider"),
    offsetValue: document.querySelector("#offsetValue"),
    resetOffset: document.querySelector("#resetOffset"),
    behaviorModes: [...document.querySelectorAll(".behavior-mode")],
  };

  let rate = 2;
  let running = false;
  let inverted = false;
  let warningAccepted = false;
  let timer = 0;
  let nextTransition = 0;
  let targetMode = "chart";
  let scale = 100;
  let offsetX = 0;
  let offsetY = 0;
  const behaviorByTarget = { chart: "invert", circle: "flash" };
  let outputOn = true;

  const clampRate = value => Math.min(30, Math.max(0.1, Number(value) || 0.1));

  function formatDuration(seconds) {
    if (seconds < 1) return `${Math.round(seconds * 1000)} ms`;
    return `${seconds.toFixed(seconds < 10 ? 2 : 1)} s`;
  }

  function updateRate(value) {
    rate = Math.round(clampRate(value) * 10) / 10;
    elements.input.value = String(rate);
    elements.slider.value = String(rate);
    const progress = ((rate - 0.1) / 29.9) * 100;
    elements.slider.style.setProperty("--range-progress", `${progress}%`);
    elements.interval.textContent = formatDuration(1 / rate);
    elements.cycle.textContent = formatDuration(2 / rate);
    elements.badge.textContent = `${rate.toFixed(1)} transitions/s`;
    elements.presets.forEach(button => {
      button.classList.toggle("active", Number(button.dataset.rate) === rate);
    });
    if (running) scheduleFromNow();
  }

  function scaleImage(value) {
    scale = Math.min(100, Math.max(1, Number(value) || 1));
    elements.chart.style.width = `${scale}%`;
    applyTargetTransform();
    elements.scaleSlider.value = String(scale);
    const progress = ((scale - 1) / 99) * 100;
    elements.scaleSlider.style.setProperty("--range-progress", `${progress}%`);
  }

  function applyTargetTransform() {
    const x = elements.stage.clientWidth * offsetX / 100;
    const y = elements.stage.clientHeight * offsetY / 100;
    const transform = `translate(${x}px, ${y}px) scale(${scale / 100})`;
    elements.chart.style.transform = transform;
    elements.circle.style.transform = transform;
    elements.offsetValue.textContent = `X ${offsetX > 0 ? "+" : ""}${offsetX}% · Y ${offsetY > 0 ? "+" : ""}${offsetY}%`;
  }

  function updateOffset(axis, value) {
    const offset = Math.min(100, Math.max(-100, Number(value) || 0));
    if (axis === "x") offsetX = offset;
    else offsetY = offset;
    const slider = axis === "x" ? elements.offsetX : elements.offsetY;
    slider.style.setProperty("--range-progress", `${(offset + 100) / 2}%`);
    applyTargetTransform();
  }

  function setPolarity(value) {
    inverted = value;
    elements.chart.classList.toggle("inverted", inverted);
    elements.circle.classList.toggle("inverted", inverted);
    elements.polarity.textContent = inverted ? "Inverted" : "Original";
  }

  function setFlash(value) {
    outputOn = value;
    elements.chart.classList.toggle("flashed", !outputOn);
    elements.circle.classList.toggle("flashed", !outputOn);
    elements.polarity.textContent = outputOn ? "On" : "Off";
  }

  function setBehavior(behavior) {
    behaviorByTarget[targetMode] = behavior;
    elements.behaviorModes.forEach(button => {
      button.classList.toggle("active", button.dataset.behavior === behavior);
    });
    setPolarity(false);
    setFlash(true);
  }

  function setTargetMode(mode) {
    targetMode = mode;
    const circleSelected = targetMode === "circle";
    elements.chart.hidden = circleSelected;
    elements.circle.hidden = !circleSelected;
    elements.targetModes.forEach(button => {
      button.classList.toggle("active", button.dataset.mode === targetMode);
    });
    setBehavior(behaviorByTarget[targetMode]);
  }

  function setCircleColor(color) {
    elements.circle.style.setProperty("--circle-color", color);
    elements.circleColorValue.textContent = color.toUpperCase();
  }

  function transition() {
    if (!running) return;
    const now = performance.now();
    const interval = 1000 / rate;
    if (now >= nextTransition) {
      const elapsedIntervals = Math.floor((now - nextTransition) / interval) + 1;
      if (elapsedIntervals % 2 === 1) {
        if (behaviorByTarget[targetMode] === "invert") setPolarity(!inverted);
        else setFlash(!outputOn);
      }
      nextTransition += elapsedIntervals * interval;
    }
    timer = window.setTimeout(transition, Math.max(0, nextTransition - performance.now()));
  }

  function scheduleFromNow() {
    window.clearTimeout(timer);
    nextTransition = performance.now() + 1000 / rate;
    timer = window.setTimeout(transition, 1000 / rate);
  }

  function setRunning(value) {
    running = value;
    elements.statusPill.classList.toggle("running", running);
    elements.statusText.textContent = running ? "Inverting" : "Paused";
    elements.start.classList.toggle("running", running);
    elements.start.querySelector("span:last-child").textContent = running ? "Pause inversion" : "Start inversion";
    if (running) scheduleFromNow();
    else window.clearTimeout(timer);
  }

  function requestToggle() {
    if (running) {
      setRunning(false);
    } else if (!warningAccepted) {
      elements.warning.hidden = false;
      elements.confirmWarning.focus();
    } else {
      setRunning(true);
    }
  }

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await elements.viewer.requestFullscreen();
    } catch (_) {
      // Fullscreen can be denied by browser or OS policy; the main app remains usable.
    }
  }

  elements.scaleSlider.addEventListener("input", event => scaleImage(event.target.value));
  elements.offsetX.addEventListener("input", event => updateOffset("x", event.target.value));
  elements.offsetY.addEventListener("input", event => updateOffset("y", event.target.value));
  elements.resetOffset.addEventListener("click", () => {
    elements.offsetX.value = "0";
    elements.offsetY.value = "0";
    updateOffset("x", 0);
    updateOffset("y", 0);
  });
  elements.slider.addEventListener("input", event => updateRate(event.target.value));
  elements.input.addEventListener("input", event => {
    if (event.target.value !== "") updateRate(event.target.value);
  });
  elements.input.addEventListener("change", event => updateRate(event.target.value));
  elements.presets.forEach(button => button.addEventListener("click", () => updateRate(button.dataset.rate)));
  elements.targetModes.forEach(button => button.addEventListener("click", () => setTargetMode(button.dataset.mode)));
  elements.behaviorModes.forEach(button => button.addEventListener("click", () => setBehavior(button.dataset.behavior)));
  elements.circleColor.addEventListener("input", event => setCircleColor(event.target.value));
  elements.start.addEventListener("click", requestToggle);
  elements.reset.addEventListener("click", () => {
    setRunning(false);
    setPolarity(false);
    setFlash(true);
  });
  elements.fullscreen.addEventListener("click", toggleFullscreen);
  elements.stage.addEventListener("dblclick", toggleFullscreen);
  elements.confirmWarning.addEventListener("click", () => {
    warningAccepted = true;
    elements.warning.hidden = true;
    setRunning(true);
  });
  elements.cancelWarning.addEventListener("click", () => {
    elements.warning.hidden = true;
    elements.start.focus();
  });

  document.addEventListener("keydown", event => {
    if (!elements.warning.hidden && event.key === "Escape") {
      elements.warning.hidden = true;
      return;
    }
    if (event.target.matches("input, button")) return;
    if (event.code === "Space") {
      event.preventDefault();
      requestToggle();
    } else if (event.key.toLowerCase() === "f") {
      toggleFullscreen();
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (running && !document.hidden) scheduleFromNow();
  });

  window.addEventListener("resize", applyTargetTransform);

  updateRate(rate);
  scaleImage(elements.scaleSlider.value || 100);
  setTargetMode(targetMode);
  setCircleColor(elements.circleColor.value);
  setPolarity(false);
  updateOffset("x", elements.offsetX.value);
  updateOffset("y", elements.offsetY.value);
  applyTargetTransform();
})();
