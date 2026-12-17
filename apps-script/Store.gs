const SCHEMA = {
  Users: ['id', 'username', 'displayName', 'avatar', 'authProviderId', 'role', 'active', 'shareProgress', 'createdAt'],
  Challenges: ['id', 'name', 'description', 'startDate', 'duration', 'timezone', 'status', 'createdAt'],
  ChallengeParticipants: ['challengeId', 'userId', 'joinedAt', 'status'],
  ActivityTemplates: ['id', 'challengeId', 'category', 'title', 'type', 'target', 'unit', 'sortOrder', 'version', 'active', 'effectiveDate'],
  DailyProgress: ['id', 'userId', 'challengeId', 'date', 'activityId', 'activityVersion', 'targetSnapshot', 'value', 'status', 'createdAt', 'updatedAt', 'version', 'receipts'],
  DailyReflections: ['id', 'userId', 'challengeId', 'date', 'text', 'updatedAt', 'version', 'receipts'],
  Invitations: ['id', 'challengeId', 'codeHash', 'expiresAt', 'maxUses', 'usageCount', 'active'],
  Sessions: ['id', 'tokenHash', 'userId', 'expiresAt', 'active'],
};

function properties_() {
  return PropertiesService.getScriptProperties();
}

function settings_() {
  const values = properties_().getProperties();
  assert_(values.SPREADSHEET_ID && values.OAUTH_CLIENT_ID && values.OAUTH_CLIENT_SECRET &&
    /^[a-f0-9]{64,}$/i.test(values.APP_SECRET || '') &&
    /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(values.WEB_APP_URL || '') &&
    /^https:\/\/[a-z0-9.-]+(?::\d+)?(?:\/[a-z0-9._~/-]*)?\/$|^https:\/\/[a-z0-9.-]+\/$/i.test(values.FRONTEND_URL || ''),
    'CONFIG', 'خدمة زَاد بحاجة إلى إعداد.');
  return values;
}

function initializeSpreadsheet_() {
  const id = properties_().getProperty('SPREADSHEET_ID');
  if (!id) throw new Error('Configure SPREADSHEET_ID in Script Properties.');
  const book = SpreadsheetApp.openById(id);
  for (const [name, columns] of Object.entries(SCHEMA)) {
    const sheet = book.getSheetByName(name) || book.insertSheet(name);
    if (!sheet.getLastRow()) {
      sheet.getRange(1, 1, 1, columns.length).setValues([columns]);
      sheet.setFrozenRows(1);
    } else {
      const actual = sheet.getRange(1, 1, 1, columns.length).getValues()[0];
      if (actual.join('|') !== columns.join('|')) throw new Error('Unexpected headers in ' + name);
    }
  }
}

class SheetStore {
  constructor(spreadsheetId, readOnly = false) {
    this.readOnly = readOnly;
    this.id = spreadsheetId;
    this.book = SpreadsheetApp.openById(spreadsheetId);
    this.tables = {};
    this.sheets = {};
    this.changes = [];
    this.writeDays = new Map();
  }

  all(table) {
    if (!this.tables[table]) {
      const sheet = this.book.getSheetByName(table);
      assert_(sheet, 'CONFIG', 'جداول زَاد غير مهيّأة.');
      this.sheets[table] = sheet.getSheetId();
      const schema = SCHEMA[table];
      // Receipts are only needed for mutations and can dwarf the visible data.
      const columns = this.readOnly && schema[schema.length - 1] === 'receipts' ? schema.slice(0, -1) : schema;
      const last = sheet.getLastRow();
      const rows = last > 1 ? sheet.getRange(2, 1, last - 1, columns.length).getValues() : [];
      this.tables[table] = rows.map((row, index) => ({
        ...Object.fromEntries(columns.map((name, cell) => [name, row[cell]])), _row: index + 1,
      })).filter(row => row[columns[0]] !== '');
    }
    return this.tables[table];
  }

  put(table, value, previous) {
    invalid_(!this.readOnly);
    this.all(table);
    const rows = [{ values: SCHEMA[table].map(key => {
      const cell = value[key];
      if (typeof cell === 'number') return { userEnteredValue: { numberValue: cell } };
      if (typeof cell === 'boolean') return { userEnteredValue: { boolValue: cell } };
      return { userEnteredValue: { stringValue: String(cell ?? '') } };
    }) }];
    const sheetId = this.sheets[table];
    const fields = 'userEnteredValue';
    this.changes.push(previous
      ? { updateCells: { start: { sheetId, rowIndex: previous._row, columnIndex: 0 }, rows, fields } }
      : { appendCells: { sheetId, rows, fields } });
  }

  commit() {
    if (this.changes.length) Sheets.Spreadsheets.batchUpdate({ requests: this.changes }, this.id);
  }
}

function locked_(operation) {
  const lock = LockService.getScriptLock();
  assert_(lock.tryLock(8000), 'BUSY', 'الخدمة مشغولة. أعد المحاولة بعد قليل.');
  try { return operation(); }
  finally { lock.releaseLock(); }
}
