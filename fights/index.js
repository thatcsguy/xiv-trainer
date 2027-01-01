// Every encounter the trainer can run, with the strat its bots follow. The first one loads by default.
import m4s from './m4s/fight.js';
import m4sStrat from './m4s/strat-pf.js';
import ward from './dsr-strength/fight.js';
import wardStrat from './dsr-strength/strat-pf.js';
import v1 from './vigil/v1.js';
import v1Strat from './vigil/v1-strat.js';
import v2 from './vigil/v2.js';
import v2Strat from './vigil/v2-strat.js';
import v3 from './vigil/v3.js';
import v3Strat from './vigil/v3-strat.js';
import v4 from './vigil/v4.js';
import v4Strat from './vigil/v4-strat.js';

export const FIGHTS = [
  { fight: m4s, strat: m4sStrat },
  { fight: ward, strat: wardStrat },
  { fight: v1, strat: v1Strat },
  { fight: v2, strat: v2Strat },
  { fight: v3, strat: v3Strat },
  { fight: v4, strat: v4Strat },
];
