/** Which glop this is. */
import own from '#package.json' with { type: 'json' };

export const isOlder = (one: string, other: string) => one.localeCompare(other, 'en', { numeric: true }) < 0;

export const VERSION = own.version;
export const isNewerThan = (other: string): boolean => isOlder(other, VERSION);
