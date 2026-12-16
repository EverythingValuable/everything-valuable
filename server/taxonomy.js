// The site's own category lists, shared with the website so the two never drift apart.
import { MAIN_CATEGORIES, SUBCATEGORIES, PERIODS, FINE_ART_STYLES } from '../src/lib/categoryConfig.js';

export { SUBCATEGORIES, PERIODS, FINE_ART_STYLES };
export const CATEGORY_VALUES = MAIN_CATEGORIES.map((c) => c.value);
