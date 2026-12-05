/** Independent planar lifting-line wake quadrature; not a production force model.
 * Adjacent strips must be contiguous and ordered, with increasing y and +x wake.
 * The formula uses far-plane straight-filament velocity and half-weighted drag.
 */
export function planarWakeDrag(strips: readonly { spanStartM: number; spanEndM: number; circulationM2PerS: number }[], density: number): number {
  if (!strips.length || !Number.isFinite(density) || density <= 0) throw new RangeError('Positive density and at least one strip are required.');
  if (strips.some((s, i) => ![s.spanStartM, s.spanEndM, s.circulationM2PerS].every(Number.isFinite) || s.spanEndM <= s.spanStartM || (i > 0 && Math.abs(s.spanStartM - strips[i - 1].spanEndM) > 1e-10 * Math.max(1, Math.abs(s.spanStartM))))) throw new RangeError('Wake strips must be finite, contiguous and ordered.');
  const nodes = [strips[0].spanStartM, ...strips.map((s) => s.spanEndM)];
  const jumps = nodes.map((_, j) => (j === 0 ? 0 : strips[j - 1].circulationM2PerS) - (j === strips.length ? 0 : strips[j].circulationM2PerS));
  return -density / 2 * strips.reduce((sum, strip) => {
    const y = (strip.spanStartM + strip.spanEndM) / 2;
    const downwash = jumps.reduce((value, jump, j) => value + jump / (2 * Math.PI * (y - nodes[j])), 0);
    return sum + strip.circulationM2PerS * downwash * (strip.spanEndM - strip.spanStartM);
  }, 0);
}
