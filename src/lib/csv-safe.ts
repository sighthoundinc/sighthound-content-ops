// Spreadsheets run cells that start with = + - @ as formulas; a leading ' shows them as text.
export function neutralizeCsvFormula(value: string) {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}
