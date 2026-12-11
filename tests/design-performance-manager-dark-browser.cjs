'use strict';
require('../.github/scripts/design-qa-performance-browser.cjs').run('manager','dark').catch(e=>{console.error(e);process.exitCode=1;});
