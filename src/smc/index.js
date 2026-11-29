// รวมการวิเคราะห์ Smart Money Concepts
import { findSwings } from './swings.js';
import { analyzeStructure } from './structure.js';
import { findFVG } from './fvg.js';
import { findLiquidity, premiumDiscount } from './liquidity.js';

export function analyzeSMC(bars, atrValues, opts) {
  const swings = findSwings(bars, Math.max(2, opts.swingLength | 0));
  const { events, orderBlocks, trend } = analyzeStructure(bars, swings);
  const fvg = findFVG(bars, atrValues);
  const liquidity = findLiquidity(bars, swings, atrValues);
  const pd = premiumDiscount(bars);
  const max = Math.max(1, opts.maxZones | 0);

  const activeOB = orderBlocks.filter((o) => o.mitigated === null);
  const activeFVG = fvg.filter((g) => g.filled === null);
  const lastN = (arr, dir) => arr.filter((x) => x.dir === dir).slice(-max);

  return {
    swings,
    trend,
    events,
    lastEvent: events[events.length - 1] || null,
    orderBlocks: [...lastN(activeOB, 1), ...lastN(activeOB, -1)],
    fvg: [...lastN(activeFVG, 1), ...lastN(activeFVG, -1)],
    liquidity: liquidity.filter((l) => l.swept === null).slice(-max * 2),
    premiumDiscount: pd,
  };
}
