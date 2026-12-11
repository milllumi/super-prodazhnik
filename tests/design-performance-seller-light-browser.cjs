'use strict';
require('../.github/scripts/design-qa-performance-browser.cjs').run('seller','light').catch(e=>{console.error(e);process.exitCode=1;});
