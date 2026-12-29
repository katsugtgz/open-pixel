const { chromium } = require('playwright');
const fs = require('node:fs');
module.exports = (options = {}) => chromium.launch({
  channel: process.env.CHROME_CHANNEL || (fs.existsSync('/Applications/Google Chrome.app') ? 'chrome' : undefined),
  args: ['--enable-unsafe-swiftshader'],
  ...options
});
