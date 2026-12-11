'use strict';
require('../.github/scripts/design-qa-performance-browser.cjs').run('tm','dark').catch(e=>{console.error(e);process.exitCode=1;});
