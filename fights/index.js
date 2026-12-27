// Every encounter the trainer can run, with the strat its bots follow. The first one loads by default.
import m4s from './m4s/fight.js';
import m4sStrat from './m4s/strat-pf.js';
import ward from './dsr-strength/fight.js';
import wardStrat from './dsr-strength/strat-pf.js';

export const FIGHTS = [
  { fight: m4s, strat: m4sStrat },
  { fight: ward, strat: wardStrat },
];
