import ExcelJS from 'exceljs';
import { istDay } from './fiscal.js';

/**
 * A report as a file the CA can open: Excel or CSV. `columns` is [key, heading, kind] with kind 'money' | 'number' | 'date' | undefined.
 */
const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const istTime = (d) => new Date(new Date(d).getTime() + 5.5 * 3600_000).toISOString().slice(11, 16);

/** A text a spreadsheet would run as a formula (=, +, -, @, tab, CR) is defused with a leading quote. Numbers are left alone. */
const safeText = (v) => { const s = v === null || v === undefined ? '' : String(v); return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; };
export const cellOf = (row, [key, , kind]) => {
    const v = row[key];
    if (v === null || v === undefined || v === '') return '';
    if (kind === 'date') return `${istDay(v)} ${istTime(v)}`;
    if (kind === 'money' || kind === 'number') return Number(v) || 0;
    return safeText(v);
};
const csvCell = (v) => { const s = String(v); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

/** The last line of the sheet: every money column added up. */
const totalRow = (columns, rows) => columns.map(([key, , kind], i) => (i === 0 ? 'Total' : kind === 'money' ? Math.round(rows.reduce((a, r) => a + (Number(r[key]) || 0), 0) * 100) / 100 : ''));

export const sendSheet = async (res, { format, filename, title, columns, rows }) => {
    const xlsx = format === 'xlsx';
    const head = columns.map(([, label]) => label);
    const lines = rows.map((r) => columns.map((c) => cellOf(r, c)));
    if (rows.length) lines.push(totalRow(columns, rows));
    res.status(200);
    res.setHeader('Content-Type', xlsx ? XLSX_TYPE : 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}.${xlsx ? 'xlsx' : 'csv'}"`);
    res.setHeader('Cache-Control', 'no-store');
    if (!xlsx) return res.send(`\ufeff${[head, ...lines].map((l) => l.map(csvCell).join(',')).join('\r\n')}\r\n`);

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet(title.slice(0, 31), { views: [{ state: 'frozen', ySplit: 1 }] });
    ws.columns = columns.map(([key, header, kind]) => ({ header, key, width: Math.max(12, Math.min(34, header.length + 4)), style: kind === 'money' ? { numFmt: '#,##0.00' } : {} }));
    ws.addRows(lines);
    ws.getRow(1).font = { bold: true };
    if (rows.length) ws.getRow(lines.length + 1).font = { bold: true };
    return res.send(Buffer.from(await wb.xlsx.writeBuffer()));
};
