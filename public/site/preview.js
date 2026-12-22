// A single, optional video decoder. The game engine and player save never load here.
(() => {
  const preview = document.querySelector('.preview');
  if (!preview) return;
  const stage = preview.querySelector('.preview-stage');
  const image = stage.querySelector('.preview-poster');
  const film = stage.querySelector('video');
  const caption = preview.querySelector('.scene-caption');
  const controls = preview.querySelector('.motion-controls');
  const motion = preview.querySelector('[data-motion]');
  const explore = preview.querySelector('[data-explore]');
  const help = preview.querySelector('.explore-help');
  const backdrop = stage.querySelector('.explore-backdrop');
  const sprite = stage.querySelector('.sprite-position');
  const pixels = sprite.lastElementChild;
  const target = stage.querySelector('.walk-target');
  const buttons = [...preview.querySelectorAll('[data-scene]')];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const mediaDir = new URL('./footage/', document.baseURI);
  const asset = name => new URL(name, mediaDir).href;

  let index = 0;
  let pinned = false;
  let wantsVideo = !reduced.matches && !navigator.connection?.saveData;
  let inView = false;
  let ready = false;
  let exploring = false;
  let playRequest = 0;
  let x = .5;
  let y = .59;
  let goalX = x;
  let goalY = y;
  let facing = 1;
  let walked = 0;
  let frame = 0;
  let lastFrame = 0;

  function toggleText() {
    motion.textContent = wantsVideo ? 'Pause footage' : 'Play footage';
  }
  function showPoster() {
    const current = buttons[index];
    const url = asset(current.dataset.scene + '.webp');
    const thumbnail = asset(current.dataset.scene + '-thumb.webp');
    stage.style.backgroundImage = 'url("' + thumbnail + '")';
    stage.dataset.posterPending = '';
    image.src = url;
    image.decode().then(() => {
      if (image.src !== url) return;
      delete stage.dataset.posterPending;
      stage.style.removeProperty('background-image');
    }).catch(() => {});
    image.alt = current.dataset.alt;
    caption.textContent = current.dataset.caption;
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
  }
  function setSource(extension) {
    film.dataset.scene = buttons[index].dataset.scene;
    film.dataset.format = extension;
    film.src = asset(film.dataset.scene + '.' + extension);
  }
  function syncVideo(userInitiated = false) {
    const request = ++playRequest;
    if ((!ready && !userInitiated) || !inView || !wantsVideo || exploring || document.hidden) {
      film.pause();
      return;
    }
    if (film.dataset.scene !== buttons[index].dataset.scene) {
      setSource(film.canPlayType('video/mp4; codecs=avc1.42E01E') ? 'mp4' : 'webm');
    }
    film.play().catch(error => {
      if (request !== playRequest || error.name === 'AbortError' || error.name === 'NotSupportedError') return;
      wantsVideo = false;
      toggleText();
    });
  }
  function choose(next, userInitiated = false) {
    if (next !== index) {
      index = next;
      delete stage.dataset.frame;
      showPoster();
    }
    if (userInitiated) pinned = true;
    syncVideo(userInitiated);
  }

  film.muted = true;
  film.addEventListener('playing', () => {
    if (!exploring && film.dataset.scene === buttons[index].dataset.scene) stage.dataset.frame = '';
  });
  film.addEventListener('ended', () => {
    if (pinned) { film.currentTime = 0; syncVideo(); }
    else choose((index + 1) % buttons.length);
  });
  film.addEventListener('error', () => {
    if (film.dataset.scene !== buttons[index].dataset.scene) return;
    if (film.dataset.fallback !== film.dataset.scene) {
      film.dataset.fallback = film.dataset.scene;
      setSource(film.dataset.format === 'webm' ? 'mp4' : 'webm');
      syncVideo();
    }
    else {
      delete stage.dataset.frame;
      wantsVideo = false;
      toggleText();
    }
  });

  const place = pose => {
    sprite.style.transform = 'translate3d(' + (x * stage.clientWidth) + 'px,' + (y * stage.clientHeight) + 'px,0) translate(-50%,-92%)';
    pixels.style.transform = 'scaleX(' + facing + ')';
    pixels.style.backgroundPositionX = (pose / 12) * 100 + '%';
  };
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
  const seam = .645;
  const south = [.685, .75];
  function meadowPoint(nextX, nextY) {
    // Two joined grass patches in the actual capture; the lift sits above the south patch.
    const main = [clamp(nextX, .14, seam), clamp(nextY, .235, .745)];
    const lower = [clamp(nextX, seam, .945), clamp(nextY, ...south)];
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    const dist = point => Math.hypot((nextX - point[0]) * width, (nextY - point[1]) * height);
    return dist(main) <= dist(lower) ? main : lower;
  }
  function routePoint() {
    if ((x <= seam) === (goalX <= seam)) return [goalX, goalY];
    const crossing = (seam - x) / (goalX - x);
    const crossingY = y + (goalY - y) * crossing;
    if (crossingY >= south[0] && crossingY <= .745) return [goalX, goalY];
    return [seam, .713];
  }
  function cancelWalk() {
    cancelAnimationFrame(frame);
    frame = lastFrame = 0;
    goalX = x;
    goalY = y;
    target.hidden = true;
    place(0);
  }
  function stride(now) {
    const previous = lastFrame || now - 16;
    lastFrame = now;
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    const [nextX, nextY] = routePoint();
    const dx = (nextX - x) * width;
    const dy = (nextY - y) * height;
    const distance = Math.hypot(dx, dy);
    const step = Math.min(distance, Math.min(32, now - previous) * .25);
    if (distance < 1 || !width || !height) {
      x = nextX;
      y = nextY;
      if ((x !== goalX || y !== goalY) && width && height) {
        frame = requestAnimationFrame(stride);
        return;
      }
      frame = lastFrame = 0;
      target.hidden = true;
      place(0);
      return;
    }
    x += dx * step / distance / width;
    y += dy * step / distance / height;
    walked += step;
    if (Math.abs(dx) > 2) facing = dx < 0 ? -1 : 1;
    place(1 + Math.floor((walked / 48 % 1) * 12));
    frame = requestAnimationFrame(stride);
  }
  function walkTo(nextX, nextY) {
    [goalX, goalY] = meadowPoint(nextX, nextY);
    target.style.transform = 'translate3d(' + (goalX * stage.clientWidth) + 'px,' + (goalY * stage.clientHeight) + 'px,0) translate(-50%,-50%)';
    target.hidden = reduced.matches || !backdrop.naturalWidth;
    if (!backdrop.naturalWidth) return;
    if (reduced.matches) {
      x = goalX;
      y = goalY;
      place(0);
    } else if (!frame) {
      frame = requestAnimationFrame(stride);
    }
  }
  function enterExplore(on) {
    exploring = on;
    explore.setAttribute('aria-pressed', String(on));
    explore.textContent = on ? 'Back to footage' : 'Move the farmer';
    caption.textContent = on ? 'Cloudroot meadow · movement preview' : buttons[index].dataset.caption;
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(!on && i === index)));
    stage.toggleAttribute('data-exploring', on);
    motion.hidden = on;
    help.hidden = !on;
    backdrop.hidden = !on;
    sprite.hidden = !on || !backdrop.naturalWidth;
    stage.setAttribute('aria-label', on ? 'Cloudroot meadow movement demo' : 'Skyhaven game footage. Press Enter for a separate farmer movement demo.');
    if (on) {
      if (!backdrop.getAttribute('src')) backdrop.src = asset('deck.webp');
      stage.setAttribute('aria-describedby', 'explore-help');
      stage.focus({ preventScroll: true });
      backdrop.decode().then(() => {
        if (!exploring) return;
        sprite.hidden = false;
        place(0);
        if (goalX !== x || goalY !== y) walkTo(goalX, goalY);
      }).catch(() => {});
      place(0);
    } else {
      stage.removeAttribute('aria-describedby');
      cancelWalk();
    }
    syncVideo();
  }

  buttons.forEach((button, i) => {
    button.disabled = false;
    button.addEventListener('click', () => {
      if (exploring) enterExplore(false);
      choose(i, true);
    });
  });
  controls.hidden = false;
  stage.tabIndex = 0;
  stage.setAttribute('role', 'group');
  stage.setAttribute('aria-label', 'Skyhaven game footage. Press Enter for a separate farmer movement demo.');
  motion.addEventListener('click', () => {
    wantsVideo = !wantsVideo;
    toggleText();
    syncVideo(true);
  });
  explore.addEventListener('click', () => enterExplore(!exploring));
  stage.addEventListener('click', event => {
    if (window.getSelection()?.type === 'Range') return;
    if (!exploring) enterExplore(true);
    const rect = stage.getBoundingClientRect();
    walkTo((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height);
  });
  const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  stage.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (!event.repeat) enterExplore(!exploring);
      return;
    }
    if (!Object.hasOwn(arrows, event.key)) return;
    if (!exploring) enterExplore(true);
    event.preventDefault();
    const [dx, dy] = arrows[event.key];
    walkTo(goalX + dx * 33 / stage.clientWidth, goalY + dy * 33 / stage.clientHeight);
  });
  reduced.addEventListener('change', () => {
    if (reduced.matches) { wantsVideo = false; cancelWalk(); }
    toggleText();
    syncVideo();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && exploring) cancelWalk();
    syncVideo();
  });
  new ResizeObserver(() => { if (exploring) place(0); }).observe(stage);
  new IntersectionObserver(([entry]) => {
    inView = entry.intersectionRatio >= .2;
    if (!inView && exploring) cancelWalk();
    syncVideo();
  }, { threshold: .2 }).observe(stage);

  toggleText();
  // Allow the static gameplay poster to paint before requesting any movie bytes.
  const loaded = document.readyState === 'complete'
    ? Promise.resolve() : new Promise(resolve => window.addEventListener('load', resolve, { once: true }));
  loaded.then(() => image.decode().catch(() => {})).then(() => {
    requestAnimationFrame(() => requestAnimationFrame(() => { ready = true; syncVideo(); }));
  });
})();
