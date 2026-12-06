export const GRID_DIMENSION_MIN = 1;
export const GRID_DIMENSION_MAX = 30;

/**
 * Normaliza una dimensión editable de cuadrícula.
 *
 * El campo puede quedar vacío mientras se escribe; al confirmar, un valor
 * vacío o inválido conserva el número anterior. Los enteros se limitan al
 * rango visible del editor.
 */
export function normalizeGridDimension(
  value: unknown,
  previous: number,
  min = GRID_DIMENSION_MIN,
  max = GRID_DIMENSION_MAX,
): number {
  const fallback = clampDimension(previous, min, max);
  if (typeof value === "string" && value.trim() === "") {
    return fallback;
  }

  const parsed =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? Number(value.trim())
        : Number.NaN;

  if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) {
    return fallback;
  }

  return clampDimension(parsed, min, max);
}

function clampDimension(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
