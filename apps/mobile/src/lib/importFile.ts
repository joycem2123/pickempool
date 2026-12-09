import * as DocumentPicker from 'expo-document-picker';

/** A spreadsheet or CSV the commissioner picked: its rows as text cells. */
export interface ImportedSheet {
  fileName: string;
  rows: string[][];
}

/** Columns we think hold the email and the name (index into each row; null = none). */
export interface ImportColumns {
  header: boolean;
  email: number | null;
  name: number | null;
  last: number | null;
}

const TYPES = [
  'text/csv',
  'text/comma-separated-values',
  'text/plain',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
];

/** Ask for a .csv or .xlsx file and read it. Null when the person cancels. */
export async function pickSheet(): Promise<ImportedSheet | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: TYPES, copyToCacheDirectory: true, multiple: false });
  if (res.canceled || !res.assets?.length) return null;
  const asset = res.assets[0]!;
  const fileName = asset.name ?? 'file';
  const bytes = asset.file ? await asset.file.arrayBuffer() : await (await fetch(asset.uri)).arrayBuffer();
  if (/\.xlsx$/i.test(fileName) || asset.mimeType?.includes('spreadsheetml')) {
    const { readSheet } = await import('read-excel-file/universal-single-thread');
    const data = await readSheet(bytes);
    return { fileName, rows: data.map((r) => r.map((c) => (c == null ? '' : String(c).trim()))) };
  }
  if (/\.xls$/i.test(fileName)) throw new Error('Old .xls files aren’t supported. In Excel, use File → Save As → .xlsx or .csv.');
  return { fileName, rows: parseCsv(new TextDecoder().decode(bytes)) };
}

/** A small CSV reader: commas, semicolons or tabs; quoted cells with "" escapes. */
export function parseCsv(text: string): string[][] {
  const clean = text.replace(/^﻿/, '');
  const firstLine = clean.split(/\r?\n/, 1)[0] ?? '';
  const sep = [',', ';', '\t'].sort((a, b) => firstLine.split(b).length - firstLine.split(a).length)[0]!;
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i]!;
    if (quoted) {
      if (ch === '"' && clean[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && clean[i + 1] === '\n') i++;
      row.push(cell.trim());
      if (row.some((c) => c)) rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  row.push(cell.trim());
  if (row.some((c) => c)) rows.push(row);
  return rows;
}

const hasEmail = (c: string) => /\S+@\S+\.\S+/.test(c);

/** Guess which columns hold the email, first (or full) name and last name. */
export function guessColumns(rows: string[][]): ImportColumns {
  const width = Math.max(0, ...rows.map((r) => r.length));
  const head = (rows[0] ?? []).map((c) => c.toLowerCase());
  const header = head.length > 0 && !head.some(hasEmail) && head.some((c) => /mail|name/.test(c));
  const body = header ? rows.slice(1) : rows;
  const find = (re: RegExp) => {
    const i = header ? head.findIndex((c) => re.test(c)) : -1;
    return i >= 0 ? i : null;
  };
  let email = find(/e-?mail/);
  if (email == null && width) {
    const counts = Array.from({ length: width }, (_, i) => body.filter((r) => hasEmail(r[i] ?? '')).length);
    const best = counts.indexOf(Math.max(...counts));
    email = counts[best]! > 0 ? best : null;
  }
  const name = find(/^first|first ?name|^name$|full ?name|^player/) ?? find(/name/);
  const last = find(/^last|last ?name|surname/);
  return { header, email, name: name === last ? null : name, last };
}

/** Turn the picked columns into "First Last <email>" lines for the invite review. */
export function sheetToInviteText(rows: string[][], cols: ImportColumns): string {
  if (cols.email == null) return '';
  return (cols.header ? rows.slice(1) : rows)
    .map((r) => {
      const email = (r[cols.email!] ?? '').trim();
      if (!email) return '';
      const name = [cols.name != null ? r[cols.name] : '', cols.last != null ? r[cols.last] : '']
        .filter(Boolean)
        .join(' ')
        .replace(/[<>,;]/g, ' ')
        .trim();
      return name ? `${name} <${email}>` : email;
    })
    .filter(Boolean)
    .join('\n');
}

/** Column labels for the pickers: the header text, or "Column A". */
export function columnLabels(rows: string[][], header: boolean): string[] {
  const width = Math.max(0, ...rows.map((r) => r.length));
  return Array.from({ length: width }, (_, i) => (header && rows[0]?.[i] ? rows[0][i]! : `Column ${String.fromCharCode(65 + (i % 26))}`));
}
