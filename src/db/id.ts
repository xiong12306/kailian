/** A new primary key for a row created on this device. Random, so ids made on two devices never collide. */
export function newId(): string {
  return crypto.randomUUID();
}
