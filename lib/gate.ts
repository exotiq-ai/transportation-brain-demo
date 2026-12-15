// Courtesy gate for a simulated demo. This is not security.
export const GATE_COOKIE = "tb_gate";
/** Small non-cryptographic hash so the passcode itself is not stored in the cookie. */
export function gateToken(passcode: string): string {
  let h = 2166136261;
  for (let i = 0; i < passcode.length; i++) { h ^= passcode.charCodeAt(i); h = Math.imul(h, 16777619); }
  return `v1-${(h >>> 0).toString(36)}`;
}
