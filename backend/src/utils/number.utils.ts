export const roundTo = (value: number, decimals = 2): number => {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
};

export const clamp = (
  value: number,
  minValue: number,
  maxValue: number
): number => {
  return Math.min(Math.max(value, minValue), maxValue);
};
