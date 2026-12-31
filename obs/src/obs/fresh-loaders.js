import {DefaultLoadingManager} from 'three';
import {fresh} from './fresh-assets.js';

// Pictures and models that three.js loads (fresh-assets.js). To be imported before anything else of a page.
DefaultLoadingManager.setURLModifier(url=>fresh(url));
