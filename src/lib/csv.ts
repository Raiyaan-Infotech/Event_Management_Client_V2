/**
 * Every CSV export of the portal goes through here.
 *
 * - FORMULA GUARD: a spreadsheet runs a cell that starts with = + - or @, and
 *   guests type their own names, so such a cell gets a leading apostrophe.
 *   A plain number or phone number ("+91 90000 00000", "-5") is no formula and
 *   stays as it is.
 * - BOM: makes Excel read accents, Tamil and ₹ correctly.
 */

export type CsvValue = string | number | boolean | null | undefined;

const PLAIN_NUMBER = /^[+-]?\d[\d ]*(\.\d+)?$/;

export function csvCell(value: CsvValue): string {
    const raw = value === null || value === undefined ? "" : String(value);
    // Tabs, line breaks and spaces before the sign are skipped by a spreadsheet, so they count too.
    const risky = /^[\s\u0000-\u001f]*[=+\-@\uFF1D\uFF0B\uFF0D\uFF20]/.test(raw) || /^[\t\r\n]/.test(raw);
    const safe = risky && !PLAIN_NUMBER.test(raw) ? `'${raw}` : raw;
    return `"${safe.replace(/"/g, '""')}"`;
}

/** The whole file as text, first line = the headings. */
export const csvText = (rows: CsvValue[][]) => `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;

/** Saves `rows` as `<name>.csv`. The name keeps letters of every script ("ரவி-guests"). */
export function downloadCsv(name: string, rows: CsvValue[][]) {
    const url = URL.createObjectURL(new Blob([csvText(rows)], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${fileName(name)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Characters no file name may have become "-". */
const fileName = (name: string) =>
    name.replace(/[^\p{L}\p{M}\p{N}_-]+/gu, "-").replace(/-{2,}/g, "-").replace(/^-|-$/g, "") || "export";
