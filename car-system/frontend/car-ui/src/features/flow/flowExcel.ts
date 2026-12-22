import { strToU8, zipSync } from 'fflate';
import { formatCarCode, type FlowDetail, type FlowProblem } from '../../api/flowTypes';

const MIME_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
type CellValue = string | number | boolean;

interface WorkbookSheet {
  name: string;
  rows: CellValue[][];
  headerRow: number;
}

export interface FlowWorkbook {
  sheets: WorkbookSheet[];
}

function addIdentity(sheet: WorkbookSheet, flow: FlowDetail, stage: string): void {
  sheet.rows.push(['CAR ID', formatCarCode(flow.code)]);
  sheet.rows.push(['CAR Name', flow.title]);
  sheet.rows.push(['Stage', stage]);
  sheet.rows.push([]);
}

function addTableHeader(sheet: WorkbookSheet, values: string[]): void {
  sheet.rows.push(values);
  sheet.headerRow = sheet.rows.length;
}

function value(value: string | number | boolean | null | undefined): CellValue {
  return value ?? '';
}

function problemValues(problem: FlowProblem): CellValue[] {
  return [
    problem.id,
    problem.name,
    problem.category,
    problem.description ?? '',
    problem.frequency,
    String(problem.weight),
    problem.projectId ?? problem.projectCode,
  ];
}

function addProblemSheet(sheets: WorkbookSheet[], flow: FlowDetail): void {
  const sheet: WorkbookSheet = { name: 'Step 2 Problem Table', rows: [], headerRow: 0 };
  addIdentity(sheet, flow, 'Step 2: Problem Table');
  addTableHeader(sheet, ['ID', 'Problem Name', 'Category', 'Description', 'Frequency', 'Weight', 'Project ID']);
  flow.problems.forEach((problem) => sheet.rows.push(problemValues(problem)));
  sheets.push(sheet);
}

function addCalculationSheet(sheets: WorkbookSheet[], flow: FlowDetail): void {
  const sheet: WorkbookSheet = { name: 'Step 4 Calculation & Analysis', rows: [], headerRow: 0 };
  const analysis = flow.analysis;
  addIdentity(sheet, flow, 'Step 4: Calculation and Analysis');
  sheet.rows.push(['Technique', value(analysis?.technique ?? flow.technique)]);
  sheet.rows.push(['Alpha', value(analysis?.chiSquare?.alpha ?? flow.alpha)]);
  sheet.rows.push(['Recommended Group ID', value(analysis?.recommendedGroupId)]);
  sheet.rows.push(['Recommendation', value(analysis?.recommendationReason)]);
  sheet.rows.push(['Pareto Total Score', value(analysis?.pareto?.totalScore)]);
  sheet.rows.push(['Pareto Threshold', value(analysis?.pareto?.threshold)]);
  sheet.rows.push(['Pareto Message', value(analysis?.pareto?.message)]);
  sheet.rows.push(['Chi-square', value(analysis?.chiSquare?.chiSquare)]);
  sheet.rows.push(['Degrees of Freedom', value(analysis?.chiSquare?.degreesOfFreedom)]);
  sheet.rows.push(['P-value', value(analysis?.chiSquare?.pValue)]);
  sheet.rows.push(['Reject H0', value(analysis?.chiSquare?.rejectH0)]);
  sheet.rows.push(['Testable', value(analysis?.chiSquare?.testable)]);
  sheet.rows.push(['Chi-square Conclusion', value(analysis?.chiSquare?.conclusion)]);
  sheet.rows.push(['Warnings', value(analysis?.chiSquare?.warnings.join('; '))]);
  sheet.rows.push([]);
  addTableHeader(sheet, [
    'Group ID',
    'Group Name',
    'Problem IDs',
    'Frequency',
    'Weight',
    'Score',
    'Pareto Percent',
    'Cumulative Percent',
    'Vital Few',
    'Observed',
    'Expected',
    'Residual',
    'Significant',
  ]);

  const groups = new Map(flow.groups.map((group) => [group.id, group]));
  const scores = new Map((analysis?.scores ?? []).map((score) => [score.groupId, score]));
  const pareto = new Map((analysis?.pareto?.points ?? []).map((point) => [point.groupId, point]));
  const chiSquare = new Map((analysis?.chiSquare?.rows ?? []).map((row) => [row.groupId, row]));
  const groupIds = [...new Set([...groups.keys(), ...scores.keys(), ...pareto.keys(), ...chiSquare.keys()])];

  groupIds.forEach((groupId) => {
    const group = groups.get(groupId);
    const score = scores.get(groupId);
    const paretoPoint = pareto.get(groupId);
    const chiSquareRow = chiSquare.get(groupId);
    sheet.rows.push([
      groupId,
      score?.name ?? group?.name ?? '',
      group?.problemIds.join(', ') ?? '',
      value(score?.frequency),
      value(score?.weight ?? flow.weights[groupId]),
      value(score?.score),
      value(paretoPoint?.percent),
      value(paretoPoint?.cumulativePercent),
      value(paretoPoint?.vitalFew),
      value(chiSquareRow?.observed),
      value(chiSquareRow?.expected),
      value(chiSquareRow?.residual),
      value(chiSquareRow?.significant),
    ]);
  });
  sheets.push(sheet);
}

function addRootCauseSheet(sheets: WorkbookSheet[], flow: FlowDetail): void {
  const sheet: WorkbookSheet = { name: 'Step 6 Root Cause Analysis', rows: [], headerRow: 0 };
  const rootCause = flow.rootCause;
  const current = rootCause?.current;
  addIdentity(sheet, flow, 'Step 6: Root Cause Analysis');
  sheet.rows.push(['Method', value(current?.method)]);
  sheet.rows.push(['Generator', value(rootCause?.generator)]);
  sheet.rows.push(['Generated At', value(rootCause?.generatedAt)]);
  sheet.rows.push(['Note', value(rootCause?.note)]);
  sheet.rows.push([]);
  addTableHeader(sheet, [
    'Item ID',
    'Source',
    'Category',
    'Cause',
    'Level',
    'Question',
    'Answer',
    'Failure Mode',
    'Effect',
    'Severity',
    'Occurrence',
    'Detection',
    'RPN',
  ]);
  current?.items.forEach((item) => {
    sheet.rows.push([
      item.id,
      value(item.source),
      value(item.category),
      value(item.cause),
      value(item.level),
      value(item.question),
      value(item.answer),
      value(item.failureMode),
      value(item.effect),
      value(item.severity),
      value(item.occurrence),
      value(item.detection),
      value(item.rpn),
    ]);
  });
  sheets.push(sheet);
}

function addEffectivenessSheet(sheets: WorkbookSheet[], flow: FlowDetail): void {
  const sheet: WorkbookSheet = { name: 'Step 9 Effectiveness Check', rows: [], headerRow: 0 };
  const effectiveness = flow.effectiveness;
  addIdentity(sheet, flow, 'Step 9: Effectiveness Check');
  sheet.rows.push(['Checked On', value(effectiveness?.checkedOn)]);
  sheet.rows.push(['Conclusion', value(effectiveness?.conclusion)]);
  sheet.rows.push(['Effective', value(effectiveness?.effective)]);
  sheet.rows.push([]);
  addTableHeader(sheet, ['Measure ID', 'Metric', 'Before', 'After', 'Lower Is Better', 'Improved', 'Change Percent']);
  effectiveness?.measures.forEach((measure) => {
    sheet.rows.push([
      measure.id,
      measure.metric,
      measure.before,
      measure.after,
      measure.lowerIsBetter,
      measure.improved,
      value(measure.changePercent),
    ]);
  });
  sheets.push(sheet);
}

export function createFlowWorkbook(flow: FlowDetail): FlowWorkbook {
  const sheets: WorkbookSheet[] = [];
  addProblemSheet(sheets, flow);
  addCalculationSheet(sheets, flow);
  addRootCauseSheet(sheets, flow);
  addEffectivenessSheet(sheets, flow);
  return { sheets };
}

function xmlEscape(text: string): string {
  const validText = Array.from(text).filter((character) => {
    const code = character.codePointAt(0) ?? 0;
    return code >= 32 && (code < 0xd800 || code > 0xdfff) && code !== 0xfffe && code !== 0xffff;
  }).join('');
  return validText.replace(/[<>&"']/g, (character) => {
    switch (character) {
      case '<': return '&lt;';
      case '>': return '&gt;';
      case '&': return '&amp;';
      case '"': return '&quot;';
      default: return '&apos;';
    }
  });
}

function columnName(index: number): string {
  let value = index + 1;
  let name = '';
  while (value > 0) {
    const remainder = (value - 1) % 26;
    name = String.fromCharCode(65 + remainder) + name;
    value = Math.floor((value - 1) / 26);
  }
  return name;
}

function cellXml(reference: string, value: CellValue): string {
  if (typeof value === 'boolean') {
    return `<c r="${reference}" t="b"><v>${value ? '1' : '0'}</v></c>`;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return `<c r="${reference}"><v>${String(value)}</v></c>`;
  }
  const text = xmlEscape(String(value));
  return `<c r="${reference}" t="inlineStr"><is><t xml:space="preserve">${text}</t></is></c>`;
}

function worksheetXml(sheet: WorkbookSheet): string {
  const lastColumn = Math.max(1, ...sheet.rows.map((row) => row.length));
  const lastRow = Math.max(sheet.headerRow, sheet.rows.length);
  const endCell = `${columnName(lastColumn - 1)}${String(lastRow)}`;
  const topLeft = `${columnName(0)}${String(sheet.headerRow + 1)}`;
  const rows = sheet.rows.map((cells, rowIndex) => {
    const rowNumber = rowIndex + 1;
    const cellValues = cells.map((cell, cellIndex) => cellXml(`${columnName(cellIndex)}${String(rowNumber)}`, cell)).join('');
    return `<row r="${String(rowNumber)}">${cellValues}</row>`;
  }).join('');
  const filterRange = `A${String(sheet.headerRow)}:${columnName(lastColumn - 1)}${String(lastRow)}`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
    + `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">`
    + `<dimension ref="A1:${endCell}"/>`
    + `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${String(sheet.headerRow)}" topLeftCell="${topLeft}" activePane="bottomLeft" state="frozen"/>`
    + `<selection pane="bottomLeft" activeCell="${topLeft}" sqref="${topLeft}"/></sheetView></sheetViews>`
    + `<sheetData>${rows}</sheetData><autoFilter ref="${filterRange}"/>`
    + `<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>`
    + `</worksheet>`;
}

function workbookFiles(workbook: FlowWorkbook): Record<string, Uint8Array> {
  const contentTypes = workbook.sheets.map((_, index) =>
    `<Override PartName="/xl/worksheets/sheet${String(index + 1)}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
  ).join('');
  const sheets = workbook.sheets.map((sheet, index) =>
    `<sheet name="${xmlEscape(sheet.name)}" sheetId="${String(index + 1)}" r:id="rId${String(index + 1)}"/>`,
  ).join('');
  const relationships = workbook.sheets.map((_, index) =>
    `<Relationship Id="rId${String(index + 1)}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${String(index + 1)}.xml"/>`,
  ).join('');
  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
      + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`
      + `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>`
      + `<Default Extension="xml" ContentType="application/xml"/>`
      + `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>`
      + contentTypes
      + `</Types>`,
    ),
    '_rels/.rels': strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
      + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
      + `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>`
      + `</Relationships>`,
    ),
    'xl/workbook.xml': strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
      + `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">`
      + `<bookViews><workbookView/></bookViews><sheets>${sheets}</sheets></workbook>`,
    ),
    'xl/_rels/workbook.xml.rels': strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
      + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relationships}</Relationships>`,
    ),
  };
  workbook.sheets.forEach((sheet, index) => {
    files[`xl/worksheets/sheet${String(index + 1)}.xml`] = strToU8(worksheetXml(sheet));
  });
  return files;
}

export function flowWorkbookBytes(flow: FlowDetail): Uint8Array {
  return zipSync(workbookFiles(createFlowWorkbook(flow)), { level: 6 });
}

export function flowWorkbookFilename(flow: FlowDetail): string {
  const name = Array.from(`${formatCarCode(flow.code)}-${flow.title}`)
    .map((character) => {
      const code = character.codePointAt(0) ?? 0;
      return '<>:"/\\|?*'.includes(character) || code < 32 ? '-' : character;
    })
    .join('')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[.-]+|[.-]+$/g, '');
  return `${name || flow.id}.xlsx`;
}

export function downloadFlowWorkbook(flow: FlowDetail): void {
  const bytes = flowWorkbookBytes(flow);
  const arrayBuffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(arrayBuffer).set(bytes);
  const blob = new Blob([arrayBuffer], { type: MIME_TYPE });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = flowWorkbookFilename(flow);
  anchor.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 0);
}
