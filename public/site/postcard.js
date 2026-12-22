// Progressive enhancement: without JS, the stops link straight to the field guide.
(() => {
  const scene = document.querySelector('.postcard-scene');
  if (!scene) return;
  const figure = scene.closest('figure');
  const status = figure.querySelector('output');
  const guide = figure.querySelector('.postcard-guide');
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  const toggle = scene.querySelector('.postcard-motion');
  let paused = false;
  const stops = [...scene.querySelectorAll('.postcard-stop')];
  scene.addEventListener('click', event => {
    const stop = event.target.closest('.postcard-stop');
    if (!stop || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const chapter = document.getElementById(stop.hash.slice(1));
    if (!chapter) return;
    event.preventDefault();
    stops.forEach(link => link.toggleAttribute('data-active', link === stop));
    const coords = getComputedStyle(stop);
    scene.style.setProperty('--courier-x', coords.getPropertyValue('--stop-x'));
    scene.style.setProperty('--courier-y', coords.getPropertyValue('--stop-y'));
    status.value = stop.dataset.note;
    guide.setAttribute('href', stop.hash);
    guide.textContent = 'Read this stop';
  });
  let frame = 0;
  const reset = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    scene.style.removeProperty('--hover-x');
    scene.style.removeProperty('--hover-y');
    scene.style.removeProperty('--hover-rx');
    scene.style.removeProperty('--hover-ry');
  };
  scene.addEventListener('pointerleave', reset);
  const syncMotion = () => {
    const running = motion.matches && !paused;
    toggle.hidden = !motion.matches;
    toggle.textContent = running ? 'Pause motion' : 'Resume motion';
    scene.dataset.motion = running ? 'running' : 'still';
    if (!running) reset();
  };
  motion.addEventListener('change', syncMotion);
  toggle.addEventListener('click', () => { paused = !paused; syncMotion(); });
  syncMotion();
  scene.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || frame || scene.dataset.motion !== 'running') return;
    const { clientX, clientY } = event;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const bounds = scene.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      const x = (clientX - bounds.left) / bounds.width - .5;
      const y = (clientY - bounds.top) / bounds.height - .5;
      scene.style.setProperty('--hover-x', x * 26 + 'px');
      scene.style.setProperty('--hover-y', y * 18 + 'px');
      scene.style.setProperty('--hover-rx', -y * 8 + 'deg');
      scene.style.setProperty('--hover-ry', x * 10 + 'deg');
    });
  }, { passive: true });
})();
