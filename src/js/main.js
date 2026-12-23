'use strict';

/**
 * @file Webpack entry point. Pulls in the global stylesheet and the
 * behavioural modules that wire up the page once it loads.
 */

require('../css/_index.scss');
require('./offer-switch.js');
require('./navigation.js');
require('./footer.js');
require('./gallery.js');
require('./testimonials.js');
