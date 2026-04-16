// SQL Parser - Parses CREATE TABLE statements into structured table/column/relationship data

export interface Column {
  name: string;
  type: string;
  isPrimaryKey: boolean;
  isForeignKey: boolean;
  isNotNull: boolean;
  isUnique: boolean;
  isAutoIncrement: boolean;
  defaultValue: string | null;
  comment: string | null;
  references: {
    table: string;
    column: string;
  } | null;
}

export interface Table {
  name: string;
  comment: string | null;
  columns: Column[];
}

export interface Relationship {
  fromTable: string;
  fromColumn: string;
  toTable: string;
  toColumn: string;
  type: '1:1' | '1:N' | 'N:1' | 'N:M';
}

export interface ParseResult {
  tables: Table[];
  relationships: Relationship[];
  errors: string[];
}

export function parseSQL(sql: string): ParseResult {
  const tables: Table[] = [];
  const relationships: Relationship[] = [];
  const errors: string[] = [];

  // Remove single-line comments
  let cleaned = sql.replace(/--.*$/gm, '');
  // Remove multi-line comments
  cleaned = cleaned.replace(/\/\*[\s\S]*?\*\//g, '');

  // Extract CREATE TABLE statements using depth-aware bracket matching
  const tableHeaderRegex = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?[`"']?(\w+)[`"']?\s*\(/gi;
  let match;
  while ((match = tableHeaderRegex.exec(cleaned)) !== null) {
    const tableName = match[1];
    const bodyStart = match.index + match[0].length;

    // Find matching closing paren using depth tracking
    let depth = 1;
    let i = bodyStart;
    while (i < cleaned.length && depth > 0) {
      if (cleaned[i] === '(') depth++;
      else if (cleaned[i] === ')') depth--;
      i++;
    }
    const body = cleaned.slice(bodyStart, i - 1);
    const afterBody = cleaned.slice(i);

    // Extract table-level COMMENT from text after closing paren
    const tableCommentMatch = afterBody.match(/^\s*[^;]*?COMMENT\s*=?\s*['"]([^'"]*)['"]/i);
    const tableComment = tableCommentMatch ? tableCommentMatch[1] : null;

    try {
      const table = parseTableBody(tableName, body, tableComment);
      tables.push(table);

      for (const col of table.columns) {
        if (col.references) {
          relationships.push({
            fromTable: tableName,
            fromColumn: col.name,
            toTable: col.references.table,
            toColumn: col.references.column,
            type: '1:N',
          });
        }
      }
    } catch (e) {
      errors.push(`Error parsing table "${tableName}": ${(e as Error).message}`);
    }
  }

  // Parse standalone FOREIGN KEY / ALTER TABLE ADD FOREIGN KEY
  const alterFKRegex = /ALTER\s+TABLE\s+[`"']?(\w+)[`"']?\s+ADD\s+(?:CONSTRAINT\s+[`"']?\w+[`"']?\s+)?FOREIGN\s+KEY\s*\(\s*[`"']?(\w+)[`"']?\s*\)\s*REFERENCES\s+[`"']?(\w+)[`"']?\s*\(\s*[`"']?(\w+)[`"']?\s*\)/gi;

  while ((match = alterFKRegex.exec(cleaned)) !== null) {
    const fromTable = match[1];
    const fromColumn = match[2];
    const toTable = match[3];
    const toColumn = match[4];

    // Mark the column as FK
    const table = tables.find(t => t.name.toLowerCase() === fromTable.toLowerCase());
    if (table) {
      const col = table.columns.find(c => c.name.toLowerCase() === fromColumn.toLowerCase());
      if (col) {
        col.isForeignKey = true;
        col.references = { table: toTable, column: toColumn };
      }
    }

    // Avoid duplicates
    const exists = relationships.some(
      r => r.fromTable.toLowerCase() === fromTable.toLowerCase() &&
           r.fromColumn.toLowerCase() === fromColumn.toLowerCase() &&
           r.toTable.toLowerCase() === toTable.toLowerCase() &&
           r.toColumn.toLowerCase() === toColumn.toLowerCase()
    );
    if (!exists) {
      relationships.push({ fromTable, fromColumn, toTable, toColumn, type: '1:N' });
    }
  }

  if (tables.length === 0 && !errors.length) {
    errors.push('No valid CREATE TABLE statements found in the SQL input.');
  }

  return { tables, relationships, errors };
}

function parseTableBody(tableName: string, body: string, tableComment: string | null): Table {
  const columns: Column[] = [];
  const lines = splitColumnDefinitions(body);
  const primaryKeyColumns: string[] = [];
  const uniqueColumns: string[] = [];

  // Inline FOREIGN KEY definitions at table level
  const tableLevelFKs: { column: string; refTable: string; refColumn: string }[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    // PRIMARY KEY (col1, col2, ...)
    const pkMatch = trimmed.match(/^PRIMARY\s+KEY\s*\(\s*(.+?)\s*\)/i);
    if (pkMatch) {
      const cols = pkMatch[1].split(',').map(c => c.trim().replace(/[`"']/g, ''));
      primaryKeyColumns.push(...cols);
      continue;
    }

    // UNIQUE KEY / UNIQUE INDEX
    const ukMatch = trimmed.match(/^(?:UNIQUE\s+(?:KEY|INDEX)\s+[`"']?\w*[`"']?\s*\(\s*(.+?)\s*\))/i);
    if (ukMatch) {
      const cols = ukMatch[1].split(',').map(c => c.trim().replace(/[`"']/g, ''));
      uniqueColumns.push(...cols);
      continue;
    }

    // KEY / INDEX (skip)
    if (/^(?:KEY|INDEX|FULLTEXT|SPATIAL)\s+/i.test(trimmed)) continue;

    // CONSTRAINT ... FOREIGN KEY
    const fkMatch = trimmed.match(
      /^(?:CONSTRAINT\s+[`"']?\w+[`"']?\s+)?FOREIGN\s+KEY\s*\(\s*[`"']?(\w+)[`"']?\s*\)\s*REFERENCES\s+[`"']?(\w+)[`"']?\s*\(\s*[`"']?(\w+)[`"']?\s*\)/i
    );
    if (fkMatch) {
      tableLevelFKs.push({ column: fkMatch[1], refTable: fkMatch[2], refColumn: fkMatch[3] });
      continue;
    }

    // CHECK constraint (skip)
    if (/^(?:CONSTRAINT\s+[`"']?\w+[`"']?\s+)?CHECK\s*\(/i.test(trimmed)) continue;

    // Column definition
    const col = parseColumnDefinition(trimmed);
    if (col) {
      columns.push(col);
    }
  }

  // Apply table-level PRIMARY KEY
  for (const pkCol of primaryKeyColumns) {
    const col = columns.find(c => c.name.toLowerCase() === pkCol.toLowerCase());
    if (col) col.isPrimaryKey = true;
  }

  // Apply table-level UNIQUE
  for (const uCol of uniqueColumns) {
    const col = columns.find(c => c.name.toLowerCase() === uCol.toLowerCase());
    if (col) col.isUnique = true;
  }

  // Apply table-level FOREIGN KEYs
  for (const fk of tableLevelFKs) {
    const col = columns.find(c => c.name.toLowerCase() === fk.column.toLowerCase());
    if (col) {
      col.isForeignKey = true;
      col.references = { table: fk.refTable, column: fk.refColumn };
    }
  }

  return { name: tableName, comment: tableComment, columns };
}

function splitColumnDefinitions(body: string): string[] {
  const lines: string[] = [];
  let current = '';
  let depth = 0;

  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    else if (ch === ',' && depth === 0) {
      lines.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }

  if (current.trim()) lines.push(current.trim());
  return lines;
}

function parseColumnDefinition(line: string): Column | null {
  // Match: `column_name` TYPE(...) [constraints...]
  const colMatch = line.match(/^[`"']?(\w+)[`"']?\s+(\w+(?:\s*\([^)]*\))?(?:\s+(?:UNSIGNED|SIGNED|ZEROFILL))*)/i);
  if (!colMatch) return null;

  const name = colMatch[1];
  const type = colMatch[2].toUpperCase();
  const rest = line.slice(colMatch[0].length);

  const isPrimaryKey = /PRIMARY\s+KEY/i.test(rest);
  const isNotNull = /NOT\s+NULL/i.test(rest);
  const isUnique = /UNIQUE/i.test(rest);
  const isAutoIncrement = /AUTO_INCREMENT/i.test(rest);

  // DEFAULT value
  let defaultValue: string | null = null;
  const defaultMatch = rest.match(/DEFAULT\s+(?:'([^']*)'|"([^"]*)"|(\S+))/i);
  if (defaultMatch) {
    defaultValue = defaultMatch[1] ?? defaultMatch[2] ?? defaultMatch[3];
  }

  // COMMENT
  let comment: string | null = null;
  const commentMatch = rest.match(/COMMENT\s+['\"]([^'\"]*)['\"]/i);
  if (commentMatch) {
    comment = commentMatch[1];
  }

  // Inline REFERENCES
  let references: { table: string; column: string } | null = null;
  let isForeignKey = false;
  const refMatch = rest.match(/REFERENCES\s+[`"']?(\w+)[`"']?\s*\(\s*[`"']?(\w+)[`"']?\s*\)/i);
  if (refMatch) {
    isForeignKey = true;
    references = { table: refMatch[1], column: refMatch[2] };
  }

  return {
    name,
    type,
    isPrimaryKey,
    isForeignKey,
    isNotNull,
    isUnique,
    isAutoIncrement,
    defaultValue,
    comment,
    references,
  };
}
