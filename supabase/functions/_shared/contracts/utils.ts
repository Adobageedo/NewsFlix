/** Narrows an error to the expected error class and rethrows unexpected values. */
export function assertInstanceOf<ERROR extends Error>(
  value: unknown,
  constructor: new (message?: string) => ERROR,
): asserts value is ERROR {
  if (!(value instanceof constructor)) throw value;
}
