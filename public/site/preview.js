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
  const buttons = [...preview.querySelectorAll('[data-scene]')];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const mediaDir = new URL('./footage/', document.baseURI);
  const asset = name => new URL(name, mediaDir).href;

  let index = 0;
  let pinned = false;
  let wantsVideo = !reduced.matches && !navigator.connection?.saveData;
  let inView = false;
  let ready = false;
  let playRequest = 0;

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
    if ((!ready && !userInitiated) || !inView || !wantsVideo || document.hidden) {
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
    if (film.dataset.scene === buttons[index].dataset.scene) stage.dataset.frame = '';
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

  buttons.forEach((button, i) => {
    button.disabled = false;
    button.addEventListener('click', () => {
      choose(i, true);
    });
  });
  controls.hidden = false;
  motion.addEventListener('click', () => {
    wantsVideo = !wantsVideo;
    toggleText();
    syncVideo(true);
  });
  reduced.addEventListener('change', () => {
    if (reduced.matches) wantsVideo = false;
    toggleText();
    syncVideo();
  });
  document.addEventListener('visibilitychange', () => syncVideo());
  new IntersectionObserver(([entry]) => {
    inView = entry.intersectionRatio >= .2;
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

// Page roaming is an overlay, independent of the gameplay film and actual save data.
(() => {
  const starts = [...document.querySelectorAll('[data-roam-start]')];
  const layer = document.querySelector('.roam-layer');
  if (!starts.length || !layer) return;
  const actor = layer.querySelector('.roam-actor');
  const pixels = actor.firstElementChild;
  const marker = layer.querySelector('.roam-marker');
  const summons = [...document.querySelectorAll('[data-roam-summon]')];
  const announcement = document.querySelector('.roam-announcement');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const linksAndControls = 'a, button, input, select, textarea, label, summary, [role="button"], [role="link"], [contenteditable], audio[controls], video[controls]';
  let active = false;
  let x = 0;
  let y = 0;
  let goalX = 0;
  let goalY = 0;
  let bearing = 1;
  let walked = 0;
  let frame = 0;
  let last = 0;
  let pose = 0;
  let width = 0;
  let height = 0;
  let spriteWidth = 80;
  let down = null;

  const clamp = (value, low, high) => Math.min(Math.max(high, low), Math.max(low, value));
  function constrained(nextX, nextY) {
    return [
      clamp(nextX, spriteWidth * .37, document.documentElement.clientWidth - spriteWidth * .37),
      clamp(nextY, spriteWidth * .82, document.documentElement.scrollHeight - 8),
    ];
  }

  function render() {
    const viewX = x - scrollX;
    const viewY = y - scrollY;
    actor.style.transform = 'translate3d(' + viewX + 'px,' + viewY + 'px,0) translate(-50%,-92%)';
    pixels.style.transform = 'scaleX(' + bearing + ')';
    pixels.style.backgroundPositionX = (pose / 12) * 100 + '%';
    actor.style.visibility = viewY < 0 || viewY > innerHeight + spriteWidth ? 'hidden' : '';
    marker.style.transform = 'translate3d(' + (goalX - scrollX) + 'px,' + (goalY - scrollY) + 'px,0) translate(-50%,-50%)';
  }
  function rest() {
    pose = last = 0;
    marker.hidden = true;
    render();
  }
  function animate(now) {
    frame = 0;
    if (!active || document.hidden) return;
    const dx = goalX - x;
    const dy = goalY - y;
    const distance = Math.hypot(dx, dy);
    const speed = clamp(innerWidth * .59, 345, 670);
    const step = Math.min(distance, Math.min(32, now - (last || now - 16)) * speed / 1000);
    last = now;
    if (distance < 1) { x = goalX; y = goalY; rest(); return; }
    x += dx * step / distance;
    y += dy * step / distance;
    if (Math.abs(dx) > 1) bearing = dx < 0 ? -1 : 1;
    walked += step;
    pose = 1 + Math.floor((walked / (spriteWidth * 1.43) % 1) * 12);
    render();
    frame = requestAnimationFrame(animate);
  }
  function travel(nextX, nextY) {
    [goalX, goalY] = constrained(nextX, nextY);
    if (reduced.matches) {
      cancelAnimationFrame(frame);
      frame = 0;
      x = goalX;
      y = goalY;
      rest();
      return;
    }
    // After a fast scroll the sprite may be a viewport away. Have the same
    // actor run into view from that page edge, without scrolling the visitor.
    if (goalY >= scrollY && goalY <= scrollY + innerHeight) {
      if (y < scrollY - spriteWidth) y = scrollY + Math.min(goalY - scrollY, 7);
      else if (y > scrollY + innerHeight + spriteWidth) y = scrollY + innerHeight + 7;
    }
    marker.hidden = false;
    render();
    if (!frame && !document.hidden) frame = requestAnimationFrame(animate);
  }
  function bringHere(origin) {
    const box = origin.getBoundingClientRect();
    cancelAnimationFrame(frame);
    frame = 0;
    const offset = box.left > innerWidth / 2 ? -46 : 46;
    const nextX = box.left + box.width / 2 + offset + scrollX;
    const nextY = clamp(box.top - 14, spriteWidth, innerHeight - 35) + scrollY;
    [x, y] = constrained(nextX, nextY);
    goalX = x;
    goalY = y;
    rest();
  }
  function toggle(next, origin) {
    active = next;
    down = null;
    starts.forEach(control => {
      control.setAttribute('aria-pressed', String(next));
      control.textContent = next ? 'Stop roaming' : 'Roam with the farmer';
    });
    summons.forEach(control => { control.hidden = !next; });
    layer.hidden = !next;
    if (next) {
      width = document.documentElement.clientWidth;
      height = document.documentElement.scrollHeight;
      spriteWidth = actor.offsetWidth || 80;
      bringHere(origin);
      announcement.textContent = 'Farmer roaming is on. Click or tap a spot anywhere on the landing page. Arrow keys steer while a roaming control is focused.';
    } else {
      cancelAnimationFrame(frame);
      frame = last = 0;
      marker.hidden = true;
      if (summons.includes(origin)) origin.parentElement.firstElementChild.focus({ preventScroll: true });
      announcement.textContent = 'Farmer roaming stopped.';
    }
  }

  starts.forEach(control => {
    control.hidden = false;
    control.addEventListener('click', () => toggle(!active, control));
  });
  summons.forEach(control => control.addEventListener('click', () => { if (active) bringHere(control); }));
  window.addEventListener('pointerdown', event => {
    if (!active) return;
    down = event.isPrimary && event.button === 0
      ? { x: event.clientX, y: event.clientY, left: scrollX, top: scrollY } : null;
  }, { passive: true });
  window.addEventListener('pointercancel', () => { down = null; }, { passive: true });
  document.addEventListener('click', event => {
    if (!active || !down) return;
    const origin = down;
    down = null;
    if (event.defaultPrevented || event.detail === 0 || event.button || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || window.getSelection()?.type === 'Range') return;
    if (!(event.target instanceof Element) || event.target.closest(linksAndControls)) return;
    if (Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > 12 || Math.hypot(scrollX - origin.left, scrollY - origin.top) > 8) return;
    travel(event.clientX + scrollX, event.clientY + scrollY);
  });
  const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  window.addEventListener('keydown', event => {
    if (!active) return;
    if (event.key === 'Escape' && !event.defaultPrevented) {
      toggle(false, document.activeElement);
      return;
    }
    if (!starts.includes(event.target) && !summons.includes(event.target)) return;
    if (!Object.hasOwn(arrows, event.key)) return;
    event.preventDefault();
    const [dx, dy] = arrows[event.key];
    travel(goalX + dx * 38, goalY + dy * 38);
  });
  window.addEventListener('scroll', () => {
    if (active && !frame) render();
  }, { passive: true });
  const resize = () => {
    if (!active) return;
    const nextWidth = document.documentElement.clientWidth;
    const nextHeight = document.documentElement.scrollHeight;
    spriteWidth = actor.offsetWidth || 80;
    [x, y] = constrained(x * nextWidth / width, y * nextHeight / height);
    [goalX, goalY] = constrained(goalX * nextWidth / width, goalY * nextHeight / height);
    width = nextWidth;
    height = nextHeight;
    render();
  };
  new ResizeObserver(resize).observe(document.body);
  window.addEventListener('resize', resize, { passive: true });
  reduced.addEventListener('change', () => {
    if (active && reduced.matches) travel(goalX, goalY);
  });
  document.addEventListener('visibilitychange', () => {
    if (!active) return;
    if (document.hidden) { cancelAnimationFrame(frame); frame = last = 0; }
    else if (Math.hypot(goalX - x, goalY - y) > 1) travel(goalX, goalY);
  });
})();
