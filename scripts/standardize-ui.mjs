import { standardizeLibrary, standardizeSavedContent } from '../lib/ui-standardization.mjs';

const library=await standardizeLibrary();
const updated=await standardizeSavedContent();
console.log(JSON.stringify({library,updated},null,2));
