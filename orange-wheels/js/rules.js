// The rules for the content that is live now.
import * as live from '../live/data.js';
import { lang } from './say.js';
import { ruleset } from './ruleset.js';

export const { BRANCHES, PASS, PARTY, ITEMS, branch, partsOf, openFor, sayPart, passDays, partyDays, sellsPasses, hostsParties, priceOf, checkPass, checkParty, partyTotal, partyWords } = ruleset(lang === 'ar' ? { ...live, ...live.AR } : live);
export { aed, mobile, email, mostlyLatin } from './ruleset.js';
export * from './hours.js';
