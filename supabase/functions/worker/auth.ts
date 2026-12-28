async function digest(value: string) {
  return new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
  );
}
/** Compares bearer authentication without exposing the configured token. */
export async function hasWorkerAuthorization({
  authorization,
  secret,
}: {
  authorization: string;
  secret: string;
}) {
  if (!secret) return false;
  const supplied = await digest(authorization);
  const expected = await digest(`Bearer ${secret}`);
  let difference = 0;
  for (let index = 0; index < supplied.length; index++)
    difference |= supplied[index] ^ expected[index];
  return difference === 0;
}
