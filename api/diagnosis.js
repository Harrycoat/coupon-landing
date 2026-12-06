'use strict';
// Independent endpoint: no imports from encore-backend, no database or filesystem writes.
module.exports = require('../lib/diagnosis.cjs').createHandler();
