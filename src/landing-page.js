const { createElement: h } = require('react');

const chapters = [
  {
    id: 'mira', number: '01', title: 'A letter for Mira', image: 'homestead.webp',
    alt: 'The homestead’s crop beds and nearby floating islands in Skyhaven.',
    body: 'Plant a carrot and water it once. While it grows, visit a neighbour or pin the harvest clock in Farm. When it’s ready, take it to Mira to deliver your first letter.',
    location: 'The homestead',
  },
  {
    id: 'ferry', number: '02', title: 'Take the ferry out', image: 'neighbour.webp',
    alt: 'A visit to a neighbour on the floating island of Copperwick.',
    body: 'Pick fruit in Bramblebank and gather honey in Copperwick. Visit Nell and Sol along the way. Back home, try making Pop Berry Wine in the cellar.',
    location: 'Bramblebank and Copperwick',
  },
  {
    id: 'skywhale', number: '03', title: 'Bring the Skywhale home', image: 'skywhale.webp',
    alt: 'The player travelling over the floating islands on the Skywhale.',
    body: 'Deliver six letters to reopen the mail route. Pick a flight under Stories, then fish at the pier when you land. Follow all nine letters to finish the story.',
    location: 'The Skywhale route',
  },
];

const description = 'Grow a farm on floating islands, deliver nine letters, and bring the Skywhale home. A free, open-source farming RPG you can play in your browser.';

const postcardStops = [
  { id: 'mira', label: 'Homestead', note: 'First delivery: a carrot for Mira.' },
  { id: 'ferry', label: 'Ferry', note: 'Next stop: the orchards of Bramblebank.' },
  { id: 'skywhale', label: 'Skywhale', note: 'Last stop: the Skywhale mail route.' },
];

function PlayLink({ secondary = false } = {}) {
  return h('a', { className: secondary ? 'action action--end' : 'action play', href: './game/' },
    secondary ? 'Play Skyhaven' : 'Play free in browser',
    h('span', { 'aria-hidden': 'true' }, '↗'));
}

function Header({ source }) {
  return h('header', { className: 'mast wrap' },
    h('a', { className: 'brand', href: './' },
      h('img', { src: './berry.png', width: 28, height: 28, alt: '' }), 'Skyhaven'),
    h('nav', { 'aria-label': 'Main navigation' },
      h('a', { href: '#guide' }, 'Field guide'),
      h('a', { href: source }, 'GitHub')));
}

function Hero() {
  return h('section', { className: 'hero wrap', 'aria-labelledby': 'intro-heading' },
    h('div', { className: 'introduction' },
      h('p', { className: 'edition' }, 'The Lost Airship'),
      h('h1', { id: 'intro-heading' }, 'A farm above the clouds.'),
      h('p', { className: 'premise' }, 'Grow Pop Berries, meet your island neighbours, and deliver nine letters to bring the Skywhale home.'),
      h('div', { className: 'hero-actions' },
        h(PlayLink),
        h('a', { className: 'download', download: 'Skyhaven.html', href: './game/index.html' }, 'Download offline')),
      h('p', { className: 'play-note' }, 'No install. Your solo farm saves in this browser.')),
    h('figure', { className: 'cover' },
      h('div', { className: 'postcard-scene' },
        h('img', {
          className: 'cover-image', src: './cover-1080.webp',
          srcSet: './cover-560.webp 560w, ./cover-780.webp 780w, ./cover-1080.webp 1080w',
          sizes: '(max-width: 720px) calc(92vw - 16px), (max-width: 1332px) 46vw, 630px',
          fetchPriority: 'high', width: 1080, height: 900,
          alt: 'Illustration of a berry farm and cottage on a floating island, with the Skywhale overhead.',
        }),
        h('div', { className: 'postcard-parallax', 'aria-hidden': 'true' },
          h('span', { className: 'postcard-cloud cloud-a' }),
          h('span', { className: 'postcard-cloud cloud-b' })),
        h('span', { className: 'postcard-courier', 'aria-hidden': 'true' }),
        h('button', { className: 'postcard-motion', type: 'button', hidden: true }, 'Pause motion'),
        h('nav', { className: 'postcard-stops', 'aria-label': 'Postcard stops' },
          postcardStops.map((stop, i) => h('a', {
            key: stop.id, className: 'postcard-stop stop-' + (i + 1),
            href: '#' + stop.id, 'aria-label': stop.label + ' delivery', 'data-note': stop.note,
          }, String(i + 1)))),
        h('div', { className: 'postmark', 'aria-hidden': 'true' },
          h('span', { 'aria-hidden': 'true' }, '✦'),
          h('span', null, 'Skyhaven', h('small', null, 'Air post')))),
      h('figcaption', { className: 'postcard-status' },
        h('output', null, 'Pick a stop on the postcard.'),
        h('a', { className: 'postcard-guide', href: '#guide' }, 'Field guide'))));
}

function FieldChapter({ chapter }) {
  return h('li', { className: 'chapter', id: chapter.id },
    h('figure', { className: 'chapter-art' },
      h('img', {
        src: './' + chapter.image,
        srcSet: './' + chapter.image.replace('.webp', '-540.webp') + ' 540w, ./' + chapter.image + ' 1200w',
        sizes: '(max-width: 720px) calc(92vw - 16px), (max-width: 1332px) 45vw, 600px',
        width: 1200, height: 800, loading: 'lazy', decoding: 'async', alt: chapter.alt,
      }),
      h('figcaption', null, chapter.location)),
    h('div', { className: 'chapter-copy' },
      h('p', { className: 'chapter-number' }, 'Letter route · ', chapter.number),
      h('h3', null, chapter.title),
      h('p', null, chapter.body)));
}

function FieldGuide() {
  return h('section', { id: 'guide', className: 'field-guide wrap', 'aria-labelledby': 'guide-heading' },
    h('div', { className: 'field-header' },
      h('h2', { id: 'guide-heading' }, 'Field guide'),
      h('p', null, 'From your first seed to your first flight.')),
    h('ol', { className: 'route', role: 'list' },
      chapters.map(chapter => h(FieldChapter, { key: chapter.id, chapter }))));
}

function Footer({ repo, ref }) {
  const doc = name => repo + '/blob/' + ref + '/' + name;
  return h('footer', { className: 'footer' },
    h('div', { className: 'wrap footer-frame' },
      h('div', null,
        h('h2', null, 'The next delivery is yours.'),
        h(PlayLink, { secondary: true })),
      h('nav', { className: 'footer-links', 'aria-label': 'Player resources' },
        h('a', { href: './game/?playtest' }, 'Playtest on a separate farm'),
        h('a', { href: doc('docs/PLAYING.md') }, 'All controls'),
        h('a', { href: doc('docs/ROADMAP.md') }, 'Roadmap'),
        h('a', { href: doc('README.md#play-with-friends-on-a-lan') }, 'Host a LAN game')),
      h('p', { className: 'attribution' }, 'Skyhaven is a free, open-source game from the Open Pixel project.')));
}

function LandingPage({ repo, ref }) {
  const source = repo + '/tree/' + ref;
  return h('html', { lang: 'en' },
    h('head', null,
      h('meta', { charSet: 'utf-8' }),
      h('meta', { name: 'viewport', content: 'width=device-width, initial-scale=1' }),
      h('meta', { name: 'theme-color', content: '#f7eed9' }),
      h('title', null, 'Skyhaven — The Lost Airship'),
      h('meta', { name: 'description', content: description }),
      h('meta', { property: 'og:title', content: 'Skyhaven — The Lost Airship' }),
      h('meta', { property: 'og:description', content: description }),
      h('meta', { property: 'og:type', content: 'website' }),
      h('link', { rel: 'icon', href: './berry.png' }),
      h('link', { rel: 'preload', href: './pixelify-sans.woff2', as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' }),
      h('link', { rel: 'stylesheet', href: './sky.css' }),
      h('script', { src: './postcard.js', defer: true })),
    h('body', null,
      h('a', { className: 'skip', href: '#content' }, 'Skip to main content'),
      h(Header, { source }),
      h('main', { id: 'content', tabIndex: -1 },
        h(Hero),
        h(FieldGuide)),
      h(Footer, { repo, ref })));
}

module.exports = LandingPage;
