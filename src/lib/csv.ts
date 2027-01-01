/** A spreadsheet cell: quoted when needed, and never read as a formula (=, +, -, @ at the start). */
export const csvCell = (v: string | number) => {
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n]/.test(s) || s !== String(v) ? `"${s.replace(/"/g, '""')}"` : s;
};

export const toCsv = (head: string[], rows: (string | number)[][]): string =>
  [head, ...rows].map((r) => r.map(csvCell).join(",")).join("\n") + "\n";
