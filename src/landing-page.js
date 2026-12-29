const { createElement: h } = require('react');

const scenes = [
  { id: 'farm', label: 'The home island', chapter: 'Grow something', caption: 'Plant, tend, and harvest on your own floating homestead.', alt: 'Actual Skyhaven gameplay on the home island.' },
  { id: 'cloudroot', label: 'Cloudroot', chapter: 'Beyond the garden', caption: 'Ride the lift to Cloudroot, then forage for blue mushrooms between the cliffs.', alt: 'Actual Skyhaven gameplay around the Cloudroot lift and resource islands.' },
  { id: 'flight', label: 'Overhead', chapter: 'A new angle', caption: 'Rotate the camera to see the paths and gardens from above.', alt: 'Actual Skyhaven gameplay from an elevated camera.' },
];
const description = 'A free, open-source farming RPG in your browser. Grow a farm on floating islands, deliver nine letters, and bring the Skywhale home.';

function PlayLink({ compact = false } = {}) {
  return h('a', { className: 'action play', href: './game/', 'aria-label': 'Play free in browser' }, compact ? 'Play free' : 'Play free in browser', h('span', { 'aria-hidden': 'true' }, '↗'));
}

function Header({ source }) {
  return h('header', { className: 'mast wrap' },
    h('a', { className: 'brand', href: './' }, h('img', { src: './berry.png', width: 28, height: 28, alt: '' }), 'Skyhaven'),
    h('nav', { 'aria-label': 'Main navigation' },
      h('a', { href: '#guide' }, 'Field guide'), h('a', { className: 'source-link', href: source }, 'GitHub'), h(PlayLink, { compact: true })));
}

function SceneSelector({ scene, number }) {
  return h('button', {
    className: 'scene-selector', type: 'button', 'data-scene': scene.id, 'data-alt': scene.alt,
    'data-caption': scene.caption, 'aria-pressed': number === 1, disabled: true,
  }, h('img', { src: './footage/' + scene.id + '-thumb.webp', width: 160, height: 90, loading: 'lazy', decoding: 'async', alt: '' }),
  h('span', null, h('span', { className: 'scene-number', 'aria-hidden': 'true' }, String(number).padStart(2, '0')), scene.label));
}

function RoamControls() {
  return h('span', { className: 'roam-controls' },
    h('button', { type: 'button', className: 'motion-button roam-start', 'data-roam-start': '', 'aria-pressed': 'false', 'aria-describedby': 'roam-instructions', hidden: true }, 'Roam with the farmer'),
    h('button', { type: 'button', className: 'motion-button', 'data-roam-summon': '', hidden: true }, 'Bring farmer here'));
}

function Preview() {
  return h('figure', { className: 'preview', 'aria-label': 'Skyhaven gameplay previews' },
    h('div', { className: 'preview-overline' },
      h('h1', { id: 'intro-heading' }, 'A farm in the sky.'),
      h('span', { className: 'preview-overline-right' }, 'Three views · captured in-game')),
    h('div', { className: 'preview-stage', 'aria-label': 'Skyhaven gameplay scene' },
      h('img', { className: 'preview-poster', src: './footage/farm.webp', fetchPriority: 'high', width: 960, height: 540, alt: scenes[0].alt }),
      h('video', { className: 'preview-film', preload: 'none', muted: true, playsInline: true, 'aria-hidden': 'true' })),
    h('div', { className: 'preview-caption' },
      h('p', { className: 'scene-caption' }, scenes[0].caption),
      h('div', { className: 'motion-controls', hidden: true },
        h('button', { type: 'button', className: 'motion-button', 'data-motion': '' }, 'Play footage'),
        h(RoamControls))),
    h('nav', { className: 'scene-selector-row', 'aria-label': 'Choose a gameplay view' },
      scenes.map((scene, index) => h(SceneSelector, { key: scene.id, scene, number: index + 1 }))));
}

function Hero() {
  return h('section', { className: 'hero wrap', 'aria-labelledby': 'intro-heading' },
    h(Preview),
    h('div', { className: 'hero-intro' },
      h('p', { className: 'eyebrow' }, 'The Lost Airship'),
      h('div', { className: 'hero-aside' },
        h('p', { className: 'premise' }, 'Grow Pop Berries, visit your island neighbours, and carry nine letters to bring the Skywhale home.'),
        h('div', { className: 'hero-actions' },
          h(PlayLink), h('a', { className: 'download', download: 'Skyhaven.html', href: './game/index.html' }, 'Download offline')))));
}

function FieldGuide() {
  return h('section', { id: 'guide', className: 'field-guide wrap', 'aria-labelledby': 'guide-heading' },
    h('div', { className: 'field-header' }, h('p', { className: 'eyebrow' }, 'Field guide'), h('h2', { id: 'guide-heading' }, 'Your first season in the sky.')),
    h('ol', { className: 'guide-list', role: 'list' }, scenes.map((scene, index) =>
      h('li', { key: scene.id, className: 'guide-chapter' },
        h('span', { 'aria-hidden': 'true' }, String(index + 1).padStart(2, '0')),
        h('h3', null, scene.chapter), h('p', null, scene.caption)))));
}

function Footer({ repo, ref }) {
  const doc = name => repo + '/blob/' + ref + '/' + name;
  return h('footer', { className: 'footer' },
    h('div', { className: 'footer-frame wrap' },
      h('div', null, h('p', { className: 'eyebrow' }, 'Free · Open source'), h('h2', null, 'Start on your own island.'), h('div', { className: 'footer-actions' }, h(PlayLink), h(RoamControls))),
      h('nav', { className: 'footer-links', 'aria-label': 'Player resources' },
        h('a', { href: './game/?playtest' }, 'Playtest on a separate farm'),
        h('a', { href: doc('docs/PLAYING.md') }, 'All controls'), h('a', { href: doc('docs/ROADMAP.md') }, 'Roadmap'),
        h('a', { href: doc('README.md#play-with-friends-on-a-lan') }, 'Host a LAN game')),
      h('p', { className: 'attribution' }, 'Skyhaven is a free, open-source game from the Open Pixel project.')));
}

function LandingPage({ repo, ref }) {
  return h('html', { lang: 'en' },
    h('head', null,
      h('meta', { charSet: 'utf-8' }), h('meta', { name: 'viewport', content: 'width=device-width, initial-scale=1' }),
      h('meta', { name: 'theme-color', content: '#18251f' }), h('title', null, 'Skyhaven — The Lost Airship'),
      h('meta', { name: 'description', content: description }), h('meta', { property: 'og:title', content: 'Skyhaven — The Lost Airship' }),
      h('meta', { property: 'og:description', content: description }), h('meta', { property: 'og:type', content: 'website' }),
      h('link', { rel: 'icon', href: './berry.png' }),
      h('link', { rel: 'preload', href: './pixelify-sans.woff2', as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' }),
      h('link', { rel: 'stylesheet', href: './sky.css' }), h('script', { src: './preview.js', defer: true })),
    h('body', null,
      h('a', { className: 'skip', href: '#content' }, 'Skip to main content'),
      h(Header, { source: repo + '/tree/' + ref }),
      h('main', { id: 'content', tabIndex: -1 }, h(Hero), h(FieldGuide)), h(Footer, { repo, ref }),
      h('div', { className: 'roam-layer', 'aria-hidden': 'true', hidden: true },
        h('span', { className: 'roam-marker', hidden: true }),
        h('span', { className: 'roam-actor' }, h('span', { className: 'roam-pixels' }))),
      h('p', { id: 'roam-instructions', className: 'sr-only' }, 'Click or tap around the page. Arrow keys steer while a roaming control has focus. Escape stops roaming.'),
      h('p', { className: 'roam-announcement sr-only', role: 'status' })));
}
module.exports = LandingPage;
