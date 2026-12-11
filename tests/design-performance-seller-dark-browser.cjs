'use strict';
require('../.github/scripts/design-qa-performance-browser.cjs').run('seller','dark').catch(e=>{console.error(e);process.exitCode=1;});
