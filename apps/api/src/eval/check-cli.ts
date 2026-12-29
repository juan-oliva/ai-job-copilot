import { readLabels, readPools, SETS } from './eval-data.js';

let cvs = 0;
let labelled = 0;
let missing = 0;
for (const set of SETS) {
  const labels = readLabels(set);
  for (const [name, { offers }] of Object.entries(readPools(set))) {
    const done = offers.filter(({ id }) => labels[name]?.[id] !== undefined).length;
    cvs += 1;
    labelled += done;
    missing += offers.length - done;
  }
}
console.log(`${cvs} CVs, ${labelled} labels, ${missing} missing`);
if (cvs === 0 || missing > 0) process.exitCode = 1;
