import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  autoMatchColumns,
  buildRowsFromMapping,
  expandMergedCellsInMemory,
  extractWorksheetSnapshot,
  mapWorksheetValues,
  readActiveWorksheetRows,
} from './problemImport.ts';
import {
  selectedValidProblemImportRows,
  selectAllProblemImportRows,
  toggleProblemImportRow,
} from './problemImportSelection.ts';
import {
  confirmProblemImport,
  ImportValidationError,
  problemImportRowErrors,
  problemImportSummary,
  previewProblemImport,
} from './problemImportApi.ts';

const headers = ['ID', 'Problem Name', 'Category', 'Description', 'Frequency', 'Weight', 'Project ID'];
const rows = [{
  rowNumber: 8,
  problemName: 'Broken build',
  category: 'Quality',
  description: 'Build fails',
  frequency: '3',
  weight: '1.234567890123456789',
  projectId: 'PRJ-A',
}];
const report = {
  totalRows: 1,
  validRows: 1,
  failedRows: 0,
  skippedRows: 0,
  importedRows: 0,
  readyToImport: true,
  globalErrors: [],
  rows: [{ rowNumber: 8, status: 'VALID', issues: [] }],
};

test('selects all rows and supports selecting or deselecting individual rows', () => {
  const secondRow = { ...rows[0], rowNumber: 9 };
  const allSelected = selectAllProblemImportRows([...rows, secondRow]);
  assert.deepEqual([...allSelected], [8, 9]);

  const deselected = toggleProblemImportRow(allSelected, 8, false);
  assert.deepEqual([...deselected], [9]);
  const reselected = toggleProblemImportRow(deselected, 8, true);
  assert.deepEqual([...reselected], [9, 8]);
  assert.deepEqual([...allSelected], [8, 9]);
});

test('returns selected rows with VALID or IMPORTED status for confirmation and re-export', () => {
  const invalidRow = { ...rows[0], rowNumber: 9, problemName: 'Invalid row' };
  const unselectedValidRow = { ...rows[0], rowNumber: 10, problemName: 'Unselected row' };
  const importedRow = { ...rows[0], rowNumber: 11, problemName: 'Already exported row' };
  const reportWithInvalidRow = {
    ...report,
    totalRows: 4,
    rows: [
      { rowNumber: 8, status: 'VALID', issues: [] },
      { rowNumber: 9, status: 'INVALID', issues: [{ field: 'weight', message: 'Invalid weight' }] },
      { rowNumber: 10, status: 'VALID', issues: [] },
      { rowNumber: 11, status: 'IMPORTED', issues: [] },
    ],
  };
  const selected = new Set([8, 9, 11]);

  assert.deepEqual(
    selectedValidProblemImportRows([rows[0], invalidRow, unselectedValidRow, importedRow], selected, reportWithInvalidRow),
    [rows[0], importedRow]
  );
  assert.deepEqual(selectedValidProblemImportRows(rows, selected, null), []);
});

test('maps active worksheet values, skips Excel ID, and retains decimal text', () => {
  const parsed = mapWorksheetValues([
    headers,
    ['EXCEL-ID-9', 'Broken build', 'Quality', 'Build fails', 3, '1.234567890123456789', 'PRJ-A'],
  ], 'A7:G8');

  assert.equal(parsed.error, null);
  assert.deepEqual(parsed.rows, rows);
  assert.equal(Object.hasOwn(parsed.rows[0], 'id'), false);
});

test('reads displayed worksheet text, workbook/sheet name, and derives the real row number from its address', async () => {
  const loads = [];
  const text = [headers, ['EXCEL-ID-9', 'Broken build', 'Quality', 'Build fails', '3', '1.234567890123456789', 'PRJ-A']];
  const range = { address: 'A7:G8', rowCount: 2, columnCount: 7, text, load: (fields) => { loads.push(fields); } };
  const worksheet = { name: 'Sheet1', getUsedRange: () => range, load: () => {} };
  const workbook = { name: 'CAR_Data_2026.xlsx', worksheets: { getActiveWorksheet: () => worksheet }, load: () => {} };
  globalThis.Excel = {
    run: async (callback) => callback({
      workbook,
      sync: async () => {},
    }),
  };

  const result = await readActiveWorksheetRows();

  assert.deepEqual(loads, ['address, rowCount, columnCount, rowIndex, columnIndex', 'text']);
  assert.equal(result.rows[0].rowNumber, 8);
  assert.equal(result.rows[0].weight, '1.234567890123456789');
  assert.equal(result.rows[0].sourceFileName, 'CAR_Data_2026.xlsx');
  assert.equal(result.rows[0].sourceSheetName, 'Sheet1');
  assert.equal(result.sourceFileName, 'CAR_Data_2026.xlsx');
  assert.equal(result.sourceSheetName, 'Sheet1');
  delete globalThis.Excel;
});

test('auto-matches reordered columns and ignores extra columns cleanly', () => {
  const parsed = mapWorksheetValues([
    ['Reported Date', 'Weight', 'Project Code', 'Extra Remark', 'Problem Name', 'Frequency', 'Category', 'Description'],
    ['2026-01-15', '2.5', 'PRJ-A', 'ignore me', 'Broken build', '4', 'Quality', 'Build fails'],
  ], 'A1:H2');

  assert.equal(parsed.error, null);
  assert.deepEqual(parsed.ignoredHeaders, ['Reported Date', 'Extra Remark']);
  assert.deepEqual(parsed.rows, [{
    rowNumber: 2,
    problemName: 'Broken build',
    category: 'Quality',
    description: 'Build fails',
    frequency: '4',
    weight: '2.5',
    projectId: 'PRJ-A',
  }]);
});

test('auto-matches Metric Value, formats to 3 decimals, handles blank/non-numeric, and merges duplicate blank-Category rows', () => {
  const parsed = mapWorksheetValues([
    ['Problem Name', 'Category', 'Frequency', 'Weight', 'Metric Value', 'Project ID'],
    ['Slow API', '', '3', '2', '12.3456', 'PRJ-A'],
    ['Slow API', 'Performance', '3', '2', '', 'PRJ-A'],
    ['Bad Query', 'DB', '2', '4', 'not-a-number', 'PRJ-A'],
  ], 'A1:F4');

  assert.equal(parsed.error, null);
  assert.equal(parsed.rows.length, 2);
  assert.equal(parsed.rows[0].problemName, 'Slow API');
  assert.equal(parsed.rows[0].category, 'Performance');
  assert.equal(parsed.rows[0].metricValue, '12.346');
  assert.equal(parsed.rows[1].problemName, 'Bad Query');
  assert.equal(parsed.rows[1].metricValue, null);
});

test('supports custom manual column mapping for non-standard headers', () => {
  const snapshot = extractWorksheetSnapshot([
    ['หัวข้อ', 'จำนวน', 'คะแนน', 'หมายเหตุ'],
    ['Deploy fail', '5', '3', 'note'],
  ], 'A1:D2');
  assert.equal(snapshot.error, null);
  const auto = autoMatchColumns(snapshot.headers);
  const custom = { ...auto, problemName: 0, frequency: 1, weight: 2 };
  const built = buildRowsFromMapping(snapshot, custom);

  assert.equal(built.error, null);
  assert.deepEqual(built.ignoredHeaders, ['หมายเหตุ']);
  assert.equal(built.rows[0].problemName, 'Deploy fail');
  assert.equal(built.rows[0].frequency, '5');
  assert.equal(built.rows[0].weight, '3');
});

test('rejects oversized worksheet ranges before loading cell contents', async () => {
  const loads = [];
  const range = {
    address: 'A1:G10000',
    rowCount: 10000,
    columnCount: 7,
    load: (fields) => { loads.push(fields); },
  };
  globalThis.Excel = {
    run: async (callback) => callback({
      workbook: { worksheets: { getActiveWorksheet: () => ({ getUsedRange: () => range }) } },
      sync: async () => {},
    }),
  };

  const result = await readActiveWorksheetRows();

  assert.equal(result.error, 'The active worksheet must contain no more than 500 data rows and 50 columns.');
  assert.deepEqual(loads, ['address, rowCount, columnCount, rowIndex, columnIndex']);
  delete globalThis.Excel;
});

test('posts preview and confirmation to the shared API with same-origin CSRF and no Excel ID', async () => {
  const previousDocument = globalThis.document;
  const previousFetch = globalThis.fetch;
  const requests = [];
  globalThis.document = { cookie: 'XSRF-TOKEN=csrf%3Dtoken' };
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options });
    const body = url.endsWith('/preview') ? report : { report: { ...report, importedRows: 1 }, flow: { id: 'flow-1' } };
    return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };

  try {
    await previewProblemImport('flow-1', 4, rows);
    await confirmProblemImport('flow-1', 4, rows);
    assert.equal(requests[0].url, '/api/v1/flows/flow-1/problems/import/preview');
    assert.equal(requests[1].url, '/api/v1/flows/flow-1/problems/import');
    for (const request of requests) {
      assert.equal(request.options.credentials, 'same-origin');
      assert.equal(request.options.headers['X-XSRF-TOKEN'], 'csrf=token');
      assert.deepEqual(JSON.parse(request.options.body), { version: 4, rows });
      assert.equal('id' in JSON.parse(request.options.body).rows[0], false);
    }
  } finally {
    globalThis.document = previousDocument;
    globalThis.fetch = previousFetch;
  }
});

test('surfaces row-level validation details returned by the backend', async () => {
  const previousDocument = globalThis.document;
  const previousFetch = globalThis.fetch;
  globalThis.document = { cookie: 'XSRF-TOKEN=token' };
  globalThis.fetch = async () => new Response(JSON.stringify({
    report: {
      ...report,
      validRows: 0,
      failedRows: 1,
      readyToImport: false,
      rows: [{ rowNumber: 8, status: 'INVALID', issues: [{ field: 'weight', message: 'Invalid weight' }] }],
    },
    flow: null,
  }), { status: 422, headers: { 'Content-Type': 'application/json' } });

  try {
    await assert.rejects(confirmProblemImport('flow-1', 4, rows), (error) => {
      assert.ok(error instanceof ImportValidationError);
      assert.equal(error.report.rows[0].issues[0].message, 'Invalid weight');
      return true;
    });
  } finally {
    globalThis.document = previousDocument;
    globalThis.fetch = previousFetch;
  }
});

test('formats import totals and row-numbered errors for display', () => {
  const invalidReport = {
    ...report,
    importedRows: 1,
    failedRows: 1,
    rows: [{
      rowNumber: 8,
      status: 'INVALID',
      issues: [{ field: 'weight', message: 'Invalid weight' }],
    }],
  };

  assert.equal(problemImportSummary(invalidReport, true), '1 imported · 1 failed · 0 blank rows skipped');
  assert.deepEqual(problemImportRowErrors(invalidReport), ['Row 8 (weight): Invalid weight']);
});

test('explains authorization failures and preserves the actor/session guidance', async () => {
  const previousDocument = globalThis.document;
  const previousFetch = globalThis.fetch;
  globalThis.document = { cookie: 'XSRF-TOKEN=token' };
  globalThis.fetch = async () => new Response(JSON.stringify({ detail: 'Forbidden' }), {
    status: 403,
    headers: { 'Content-Type': 'application/json' },
  });

  try {
    await assert.rejects(previewProblemImport('flow-1', 4, rows), /Forbidden.*actor\/session/);
  } finally {
    globalThis.document = previousDocument;
    globalThis.fetch = previousFetch;
  }
});

test('expands vertically merged Category cells in memory while keeping genuinely blank cells empty', () => {
  const raw = [
    ['Problem Name', 'Category', 'Frequency', 'Weight', 'Metric Value', 'Project ID'],
    ['Issue 1', 'Quality', '2', '4', '0.25', 'PRJ-A'],
    ['Issue 2', '', '3', '5', '0.50', 'PRJ-A'],
    ['Issue 3', '', '1', '2', '0.75', 'PRJ-A'],
    ['Issue 4', '', '4', '3', '1.00', 'PRJ-A'], // unmerged blank category
  ];
  // Rows 1..3 (0-based within grid) in column 1 (Category) are merged (rowCount=3)
  const { grid, mergedHeaderOverflowCols } = expandMergedCellsInMemory(raw, 0, 0, [
    { rowIndex: 1, columnIndex: 1, rowCount: 3, columnCount: 1 },
  ]);
  const snap = extractWorksheetSnapshot(grid, 'A1:F5', mergedHeaderOverflowCols);
  const parsed = buildRowsFromMapping(snap, autoMatchColumns(snap.headers));

  assert.equal(parsed.error, null);
  assert.equal(parsed.rows.length, 4);
  assert.equal(parsed.rows[0].category, 'Quality');
  assert.equal(parsed.rows[1].category, 'Quality');
  assert.equal(parsed.rows[2].category, 'Quality');
  assert.equal(parsed.rows[3].category, '');
  // Original array is untouched
  assert.equal(raw[1][1], 'Quality');
  assert.equal(raw[2][1], '');
});

test('handles horizontally merged header spans and horizontally merged data cells without duplicate overflow', () => {
  const raw = [
    ['Problem Name', '', 'Category', 'Frequency', 'Weight', 'Project ID'],
    ['Merged Title', '', 'Testing', '5', '3', 'PRJ-B'],
  ];
  // Header A1:B1 merged (col 0..1) and Data A2:B2 merged (col 0..1)
  const { grid, mergedHeaderOverflowCols } = expandMergedCellsInMemory(raw, 0, 0, [
    { rowIndex: 0, columnIndex: 0, rowCount: 1, columnCount: 2 },
    { rowIndex: 1, columnIndex: 0, rowCount: 1, columnCount: 2 },
  ]);
  const snap = extractWorksheetSnapshot(grid, 'A1:F2', mergedHeaderOverflowCols);
  const parsed = buildRowsFromMapping(snap, autoMatchColumns(snap.headers));

  assert.equal(parsed.error, null);
  assert.deepEqual(parsed.ignoredHeaders, []);
  assert.equal(parsed.rows.length, 1);
  assert.equal(parsed.rows[0].problemName, 'Merged Title');
  assert.equal(parsed.rows[0].category, 'Testing');
});

test('readActiveWorksheetRows reads merged areas via Office.js and handles ItemNotFound gracefully', async () => {
  const text = [
    ['Problem Name', 'Category', 'Frequency', 'Weight', 'Project ID'],
    ['Row A', 'Backend', '2', '4', 'PRJ-A'],
    ['Row B', '', '3', '5', 'PRJ-A'],
  ];
  const range = {
    address: 'A1:E3',
    rowCount: 3,
    columnCount: 5,
    rowIndex: 0,
    columnIndex: 0,
    text,
    load: () => {},
    getMergedAreasOrNullObject: () => ({
      isNullObject: false,
      load: () => {},
      areas: {
        load: () => {},
        items: [{ rowIndex: 1, columnIndex: 1, rowCount: 2, columnCount: 1 }],
      },
    }),
  };
  globalThis.Excel = {
    run: async (cb) => cb({
      workbook: {
        name: 'MergedBook.xlsx',
        load: () => {},
        worksheets: { getActiveWorksheet: () => ({ name: 'Data', load: () => {}, getUsedRange: () => range }) },
      },
      sync: async () => {},
    }),
  };

  const withMerged = await readActiveWorksheetRows();
  assert.equal(withMerged.error, null);
  assert.equal(withMerged.rows[0].category, 'Backend');
  assert.equal(withMerged.rows[1].category, 'Backend');
  assert.equal(withMerged.rows[1].sourceFileName, 'MergedBook.xlsx');

  // Now simulate ItemNotFound thrown by getMergedAreas when no cells are merged
  const rangeNoMerged = {
    ...range,
    getMergedAreasOrNullObject: undefined,
    getMergedAreas: () => {
      throw new Error('ItemNotFound');
    },
  };
  globalThis.Excel = {
    run: async (cb) => cb({
      workbook: {
        name: 'PlainBook.xlsx',
        load: () => {},
        worksheets: { getActiveWorksheet: () => ({ name: 'Sheet1', load: () => {}, getUsedRange: () => rangeNoMerged }) },
      },
      sync: async () => {},
    }),
  };

  const withoutMerged = await readActiveWorksheetRows();
  assert.equal(withoutMerged.error, null);
  assert.equal(withoutMerged.rows[0].category, 'Backend');
  assert.equal(withoutMerged.rows[1].category, '');
  delete globalThis.Excel;
});
