/**
 * A translated count phrase whose one `%d` takes the count, so `sprintf()`
 * reads its argument as a number.
 *
 * Declared here because the JSDoc type parser eslint runs reads no template
 * literal type, and `_n()`'s own return type keeps no `%d` to type by.
 */
import type { _n } from '@wordpress/i18n';

type Counted = `${ string }%d${ string }`;

export type CountText = ReturnType< typeof _n< Counted, Counted > >;
