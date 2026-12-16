/**
 * Deterministic CPSC Product Registry CSV Upload V3 Linter, Sanitizer, and Re-Validator
 * Enforces every parser constraint from CPSC User Guide for CSV Upload V3:
 * - Zero internal commas across all fields (non-RFC-4180 comma splitter protection)
 * - Strict MM/CCYY Manufacture Date vs MM/DD/CCYY Last Test Date (with Excel corruption auto-repair)
 * - Exact character limits (19 / 50 / 100 / 250 / 10)
 * - Contingent Manufacturer Is New? and Lab {#} Is New? address validation
 * - Dynamic Lab 1..N expansion and NOL testing-exclusion row synthesis
 * - POC name, email, phone, and comma-free mailing address verification
 */

import {
  CPSC_ALLOWED_ENUMS,
  CPSC_CITATION_CODES,
  CPSC_FIELD_LIMITS,
  CPSC_V3_MANDATORY_CORE_HEADERS,
  buildCpscV3HeaderList,
  lookupHtsCpscFlag,
  matchCpscItlLab,
  normalizeCitationCodes
} from './cpscTables.mjs';

const MONTH_NAME_MAP = Object.freeze({
  JAN: '01',
  JANUARY: '01',
  FEB: '02',
  FEBRUARY: '02',
  MAR: '03',
  MARCH: '03',
  APR: '04',
  APRIL: '04',
  MAY: '05',
  JUN: '06',
  JUNE: '06',
  JUL: '07',
  JULY: '07',
  AUG: '08',
  AUGUST: '08',
  SEP: '09',
  SEPT: '09',
  SEPTEMBER: '09',
  OCT: '10',
  OCTOBER: '10',
  NOV: '11',
  NOVEMBER: '11',
  DEC: '12',
  DECEMBER: '12'
});

/**
 * Strips all internal commas and double-quotes from a cell value so CPSC's
 * non-RFC-4180 comma splitter never shifts columns.
 *
 * @param {unknown} rawValue
 * @param {string} fieldName
 * @param {Array<object>} [transformations]
 * @returns {string}
 */
export function sanitizeNoCommas(rawValue, fieldName = 'field', transformations = null) {
  if (rawValue === null || rawValue === undefined) return '';
  const before = String(rawValue).replace(/[\r\n\t]+/g, ' ').trim();
  if (!before) return '';

  const commaMatches = before.match(/,/g);
  const quoteMatches = before.match(/"/g);
  const after = before
    .replace(/"/g, '')
    .replace(/\s*,\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (transformations && (commaMatches || quoteMatches) && before !== after) {
    transformations.push({
      field: fieldName,
      rule: 'ZERO_INTERNAL_COMMAS',
      before,
      after,
      commasRemoved: commaMatches ? commaMatches.length : 0
    });
  }

  return after;
}

function expandTwoDigitYear(twoDigitStr) {
  const num = Number(twoDigitStr);
  return num >= 70 ? `19${String(num).padStart(2, '0')}` : `20${String(num).padStart(2, '0')}`;
}

function isValidCalendarDay(mm, dd, yyyy) {
  const m = Number(mm);
  const d = Number(dd);
  const y = Number(yyyy);
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1970 || y > 2099) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function excelSerialToUtcDate(serialNum) {
  // Excel 1900 date system epoch (accounting for Excel's 1900 leap year offset)
  const utcMs = Date.UTC(1899, 11, 30) + Math.round(serialNum) * 86400000;
  return new Date(utcMs);
}

/**
 * Validates and auto-repairs Manufacture Date into strict CPSC MM/CCYY format.
 * Repairs Excel YYYY-MM-DD, MM/DD/YYYY, Mon-YY, Month YYYY, M/YYYY, and Excel serial dates.
 *
 * @param {unknown} rawInput
 * @returns {{ valid: boolean, value: string, repaired: boolean, before: string }}
 */
export function repairManufactureDate(rawInput) {
  const before = String(rawInput ?? '').trim();
  if (!before) {
    return { valid: false, value: '', repaired: false, before };
  }

  // 1. Exact MM/CCYY already
  const exactMatch = before.match(/^(0[1-9]|1[0-2])\/(19\d\d|20\d\d)$/);
  if (exactMatch) {
    return { valid: true, value: before, repaired: false, before };
  }

  // 2. Unpadded M/CCYY or MM-CCYY
  const mYyyyMatch = before.match(/^(0?[1-9]|1[0-2])[-\/.](19\d\d|20\d\d)$/);
  if (mYyyyMatch) {
    const value = `${mYyyyMatch[1].padStart(2, '0')}/${mYyyyMatch[2]}`;
    return { valid: true, value, repaired: value !== before, before };
  }

  // 3. ISO YYYY-MM-DD or YYYY/MM/DD or YYYY-MM
  const isoMatch = before.match(/^(19\d\d|20\d\d)[-\/.](0?[1-9]|1[0-2])(?:[-\/.](0?[1-9]|[12]\d|3[01]))?$/);
  if (isoMatch) {
    const value = `${isoMatch[2].padStart(2, '0')}/${isoMatch[1]}`;
    return { valid: true, value, repaired: true, before };
  }

  // 4. US MM/DD/YYYY or M/D/YY
  const usFullMatch = before.match(/^(0?[1-9]|1[0-2])[-\/.](0?[1-9]|[12]\d|3[01])[-\/.](19\d\d|20\d\d|\d\d)$/);
  if (usFullMatch) {
    const yyyy = usFullMatch[3].length === 2 ? expandTwoDigitYear(usFullMatch[3]) : usFullMatch[3];
    const value = `${usFullMatch[1].padStart(2, '0')}/${yyyy}`;
    return { valid: true, value, repaired: true, before };
  }

  // 5. Mon-YY, Month YYYY, Mon/YYYY (e.g. Nov-26, October 2026)
  const monFirstMatch = before.replace(/,/g, ' ').match(/^([A-Za-z]{3,9})[\s\-\/]+(19\d\d|20\d\d|\d\d)$/);
  if (monFirstMatch) {
    const mm = MONTH_NAME_MAP[monFirstMatch[1].toUpperCase()];
    if (mm) {
      const yyyy = monFirstMatch[2].length === 2 ? expandTwoDigitYear(monFirstMatch[2]) : monFirstMatch[2];
      return { valid: true, value: `${mm}/${yyyy}`, repaired: true, before };
    }
  }

  // 6. YY-Mon or YYYY-Mon (e.g. 26-Nov, 2026-Oct)
  const yearFirstMonMatch = before.match(/^(19\d\d|20\d\d|\d\d)[\s\-\/]+([A-Za-z]{3,9})$/);
  if (yearFirstMonMatch) {
    const mm = MONTH_NAME_MAP[yearFirstMonMatch[2].toUpperCase()];
    if (mm) {
      const yyyy = yearFirstMonMatch[1].length === 2 ? expandTwoDigitYear(yearFirstMonMatch[1]) : yearFirstMonMatch[1];
      return { valid: true, value: `${mm}/${yyyy}`, repaired: true, before };
    }
  }

  // 7. Excel serial date integer (e.g. 46327)
  if (/^\d{5}$/.test(before)) {
    const serial = Number(before);
    if (serial >= 36526 && serial <= 55153) {
      const dt = excelSerialToUtcDate(serial);
      const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
      const yyyy = String(dt.getUTCFullYear());
      return { valid: true, value: `${mm}/${yyyy}`, repaired: true, before };
    }
  }

  return { valid: false, value: before.replace(/,/g, ''), repaired: false, before };
}

/**
 * Validates and auto-repairs Last Test Date / Lab Test Date into strict CPSC MM/DD/CCYY format.
 * Supports N/A when NOL testing exclusion applies.
 *
 * @param {unknown} rawInput
 * @param {boolean} [allowNotApplicable=false]
 * @returns {{ valid: boolean, value: string, repaired: boolean, before: string }}
 */
export function repairTestDate(rawInput, allowNotApplicable = false) {
  const before = String(rawInput ?? '').trim();

  if (allowNotApplicable && (!before || /^(n\/?a|none|exempt|nol|-)$/i.test(before))) {
    return {
      valid: true,
      value: 'N/A',
      repaired: before !== 'N/A',
      before
    };
  }

  if (!before) {
    return { valid: false, value: '', repaired: false, before };
  }

  // 1. Exact MM/DD/CCYY
  const exactMatch = before.match(/^(0[1-9]|1[0-2])\/(0[1-9]|[12]\d|3[01])\/(19\d\d|20\d\d)$/);
  if (exactMatch && isValidCalendarDay(exactMatch[1], exactMatch[2], exactMatch[3])) {
    return { valid: true, value: before, repaired: false, before };
  }

  // 2. US M/D/YYYY, MM-DD-YYYY, or M/D/YY
  const usMatch = before.match(/^(0?[1-9]|1[0-2])[-\/.](0?[1-9]|[12]\d|3[01])[-\/.](19\d\d|20\d\d|\d\d)$/);
  if (usMatch) {
    const mm = usMatch[1].padStart(2, '0');
    const dd = usMatch[2].padStart(2, '0');
    const yyyy = usMatch[3].length === 2 ? expandTwoDigitYear(usMatch[3]) : usMatch[3];
    if (isValidCalendarDay(mm, dd, yyyy)) {
      const value = `${mm}/${dd}/${yyyy}`;
      return { valid: true, value, repaired: value !== before, before };
    }
  }

  // 3. ISO YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = before.match(/^(19\d\d|20\d\d)[-\/.](0?[1-9]|1[0-2])[-\/.](0?[1-9]|[12]\d|3[01])$/);
  if (isoMatch) {
    const yyyy = isoMatch[1];
    const mm = isoMatch[2].padStart(2, '0');
    const dd = isoMatch[3].padStart(2, '0');
    if (isValidCalendarDay(mm, dd, yyyy)) {
      return { valid: true, value: `${mm}/${dd}/${yyyy}`, repaired: true, before };
    }
  }

  // 4. DD-Mon-YYYY or DD Mon YY (e.g. 18-Nov-2026)
  const dMonYMatch = before.replace(/,/g, ' ').match(/^(0?[1-9]|[12]\d|3[01])[\s\-\/]+([A-Za-z]{3,9})[\s\-\/]+(19\d\d|20\d\d|\d\d)$/);
  if (dMonYMatch) {
    const mm = MONTH_NAME_MAP[dMonYMatch[2].toUpperCase()];
    const dd = dMonYMatch[1].padStart(2, '0');
    const yyyy = dMonYMatch[3].length === 2 ? expandTwoDigitYear(dMonYMatch[3]) : dMonYMatch[3];
    if (mm && isValidCalendarDay(mm, dd, yyyy)) {
      return { valid: true, value: `${mm}/${dd}/${yyyy}`, repaired: true, before };
    }
  }

  // 5. Mon DD, YYYY (e.g. Nov 18, 2026)
  const monDYMatch = before.replace(/,/g, ' ').match(/^([A-Za-z]{3,9})\s+(0?[1-9]|[12]\d|3[01])\s+(19\d\d|20\d\d|\d\d)$/);
  if (monDYMatch) {
    const mm = MONTH_NAME_MAP[monDYMatch[1].toUpperCase()];
    const dd = monDYMatch[2].padStart(2, '0');
    const yyyy = monDYMatch[3].length === 2 ? expandTwoDigitYear(monDYMatch[3]) : monDYMatch[3];
    if (mm && isValidCalendarDay(mm, dd, yyyy)) {
      return { valid: true, value: `${mm}/${dd}/${yyyy}`, repaired: true, before };
    }
  }

  // 6. Excel serial integer
  if (/^\d{5}$/.test(before)) {
    const serial = Number(before);
    if (serial >= 36526 && serial <= 55153) {
      const dt = excelSerialToUtcDate(serial);
      const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
      const dd = String(dt.getUTCDate()).padStart(2, '0');
      const yyyy = String(dt.getUTCFullYear());
      return { valid: true, value: `${mm}/${dd}/${yyyy}`, repaired: true, before };
    }
  }

  return { valid: false, value: before.replace(/,/g, ''), repaired: false, before };
}

/**
 * Deterministically compacts an over-length SKU or Version ID into <= maxLen chars
 * while keeping human readability and collision-resistant checksum characters.
 *
 * @param {string} idValue
 * @param {number} [maxLen=19]
 * @returns {string}
 */
export function compactRegistryId(idValue, maxLen = 19) {
  const cleaned = sanitizeNoCommas(idValue).replace(/[^A-Za-z0-9\-_]/g, '').toUpperCase();
  if (cleaned.length <= maxLen) return cleaned;

  let hash = 2166136261;
  for (let i = 0; i < cleaned.length; i += 1) {
    hash ^= cleaned.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  const suffix = hash.toString(36).toUpperCase().slice(0, 4).padStart(4, '0');
  const prefixLen = maxLen - 5; // prefix + '-' + 4-char hash = maxLen
  return `${cleaned.slice(0, prefixLen)}-${suffix}`;
}

/**
 * Parses a single RFC-4180 CSV line (used strictly on messy incoming user spreadsheets
 * before CertifyACE converts them to zero-comma CPSC CSV v3).
 *
 * @param {string} line
 * @returns {string[]}
 */
export function parseRfc4180Line(line) {
  const cells = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current);
  return cells;
}

/**
 * Parses a draft spreadsheet CSV (including UTF-8 BOM, RFC-4180 quoted commas, and CPSC example rows)
 * into raw record objects for pre-flight linting.
 *
 * @param {string} rawCsvText
 * @returns {{ records: object[], intakeTransformations: object[] }}
 */
export function parseDraftCsvToRecords(rawCsvText) {
  const intakeTransformations = [];
  let text = String(rawCsvText ?? '');

  if (text.charCodeAt(0) === 0xfeff) {
    text = text.slice(1);
    intakeTransformations.push({
      field: 'FILE_HEADER',
      rule: 'STRIPPED_UTF8_BOM',
      before: 'UTF-8 BOM (0xFEFF)',
      after: 'UTF-8 (No BOM)'
    });
  }

  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return { records: [], intakeTransformations };
  }

  const headers = parseRfc4180Line(lines[0]).map((h) => h.trim());
  const records = [];

  for (let r = 1; r < lines.length; r += 1) {
    const cells = parseRfc4180Line(lines[r]);
    const joined = cells.join(' ');
    // Strip CPSC template example / instruction rows automatically
    if (
      /example company/i.test(joined) ||
      /sample product|do not include commas|delete example row/i.test(joined)
    ) {
      intakeTransformations.push({
        field: `ROW_${r}`,
        rule: 'STRIPPED_TEMPLATE_EXAMPLE_ROW',
        before: lines[r].slice(0, 80),
        after: '[REMOVED]'
      });
      continue;
    }

    const rowObj = {};
    for (let c = 0; c < headers.length; c += 1) {
      rowObj[headers[c]] = cells[c] ?? '';
    }
    records.push(rowObj);
  }

  return { records, intakeTransformations };
}

function parsePocInput(record, transformations) {
  if (record.poc && typeof record.poc === 'object') {
    return {
      name: sanitizeNoCommas(record.poc.name, 'POC Name', transformations),
      email: sanitizeNoCommas(record.poc.email, 'POC Email', transformations),
      phone: sanitizeNoCommas(record.poc.phone, 'POC Phone', transformations),
      address: sanitizeNoCommas(record.poc.address, 'POC Address', transformations)
    };
  }

  if (record.pocName || record.pocEmail || record.pocPhone || record.pocAddress) {
    return {
      name: sanitizeNoCommas(record.pocName, 'POC Name', transformations),
      email: sanitizeNoCommas(record.pocEmail, 'POC Email', transformations),
      phone: sanitizeNoCommas(record.pocPhone, 'POC Phone', transformations),
      address: sanitizeNoCommas(record.pocAddress, 'POC Address', transformations)
    };
  }

  const combinedRaw =
    record['Point of Contact (POC) for Test Result Records'] ??
    record.pointOfContact ??
    '';
  const combinedStr = String(combinedRaw).trim();
  if (!combinedStr) {
    return { name: '', email: '', phone: '', address: '' };
  }

  // Split by pipe or semicolon if structured, else extract email & phone from comma/space string
  if (combinedStr.includes('|')) {
    const parts = combinedStr.split('|').map((p) => p.trim());
    return {
      name: sanitizeNoCommas(parts[0] || '', 'POC Name', transformations),
      email: sanitizeNoCommas(parts[1] || '', 'POC Email', transformations),
      phone: sanitizeNoCommas(parts[2] || '', 'POC Phone', transformations),
      address: sanitizeNoCommas(parts.slice(3).join(' '), 'POC Address', transformations)
    };
  }

  const sanitizedFull = sanitizeNoCommas(combinedStr, 'Point of Contact (POC) for Test Result Records', transformations);
  const emailMatch = sanitizedFull.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
  const phoneMatch = sanitizedFull.match(/(?:\+?\d[\d\-().\s]{6,}\d)/);
  const email = emailMatch ? emailMatch[0] : '';
  const phone = phoneMatch ? phoneMatch[0].trim() : '';

  let remainder = sanitizedFull;
  if (email) remainder = remainder.replace(email, ' ').trim();
  if (phone) remainder = remainder.replace(phone, ' ').trim();
  remainder = remainder.replace(/\s+/g, ' ').trim();

  const tokens = remainder.split(' ').filter(Boolean);
  const name = tokens.slice(0, 2).join(' ');
  const address = tokens.slice(2).join(' ') || remainder;

  return { name, email, phone, address };
}

function extractLabsFromRecord(record) {
  if (Array.isArray(record.labs) && record.labs.length > 0) {
    return record.labs;
  }

  const extracted = [];
  for (let i = 1; i <= 10; i += 1) {
    const typeVal = record[`Lab ${i} Type`];
    const idVal = record[`Lab ${i} ID`];
    const citVal = record[`Lab ${i} Citation Codes`];
    const nameVal = record[`Lab ${i} Legal Name`];
    if (typeVal || idVal || citVal || nameVal) {
      extracted.push({
        type: typeVal,
        id: idVal,
        isNew: record[`Lab ${i} Is New?`],
        legalName: nameVal,
        streetAddress1: record[`Lab ${i} Street Address 1`],
        city: record[`Lab ${i} City`],
        stateProvince: record[`Lab ${i} State / Province`],
        postalCode: record[`Lab ${i} Postal / Zip Code`],
        countryCode: record[`Lab ${i} Country Code`],
        phone: record[`Lab ${i} Phone`],
        citationCodes: citVal,
        testDate: record[`Lab ${i} Test Date`] || (i === 1 ? record['Last Test Date'] : '')
      });
    }
  }

  if (extracted.length === 0 && (record.citations || record.citationCodes)) {
    extracted.push({
      type: record.labType || '',
      id: record.labId || '',
      legalName: record.labName || '',
      citationCodes: record.citations || record.citationCodes,
      testDate: record.lastTestDate || record['Last Test Date'] || ''
    });
  }

  return extracted;
}

/**
 * Lints, sanitizes, and normalizes a single product certificate record against
 * CPSC CSV Upload V3 rules.
 *
 * @param {object} rawRecord
 * @param {object} [options]
 * @param {boolean} [options.applySuggestedIdCompaction=false]
 * @returns {{
 *   valid: boolean,
 *   errors: Array<{ code: string, field: string, message: string, suggestedValue?: string }>,
 *   warnings: Array<{ code: string, field: string, message: string }>,
 *   transformations: Array<object>,
 *   htsLookup: object | null,
 *   normalized: object
 * }}
 */
export function lintCpscRecord(rawRecord, options = {}) {
  const { applySuggestedIdCompaction = false } = options;
  const errors = [];
  const warnings = [];
  const transformations = [];

  const getField = (...keys) => {
    for (const k of keys) {
      if (rawRecord[k] !== undefined && rawRecord[k] !== null && String(rawRecord[k]).trim() !== '') {
        return rawRecord[k];
      }
    }
    return '';
  };

  // 1. Product Update & New Version ID
  const rawUpdate = sanitizeNoCommas(
    getField('Product Update', 'productUpdate') || 'N',
    'Product Update',
    transformations
  ).toUpperCase();
  const productUpdate = CPSC_ALLOWED_ENUMS.PRODUCT_UPDATE.includes(rawUpdate) ? rawUpdate : rawUpdate;
  if (!CPSC_ALLOWED_ENUMS.PRODUCT_UPDATE.includes(productUpdate)) {
    errors.push({
      code: 'INVALID_PRODUCT_UPDATE',
      field: 'Product Update',
      message: `Product Update must be 'N' or 'Y' (received '${productUpdate}').`
    });
  }

  let newVersionId = sanitizeNoCommas(
    getField('New Version ID', 'newVersionId', 'versionId') || 'V1',
    'New Version ID',
    transformations
  );
  if (newVersionId.length > CPSC_FIELD_LIMITS.NEW_VERSION_ID) {
    const compacted = compactRegistryId(newVersionId, CPSC_FIELD_LIMITS.NEW_VERSION_ID);
    if (applySuggestedIdCompaction) {
      transformations.push({
        field: 'New Version ID',
        rule: 'COMPACTED_OVERLENGTH_VERSION_ID',
        before: newVersionId,
        after: compacted
      });
      newVersionId = compacted;
    } else {
      errors.push({
        code: 'NEW_VERSION_ID_TOO_LONG',
        field: 'New Version ID',
        message: `New Version ID '${newVersionId}' (${newVersionId.length} chars) exceeds CPSC max of 19 characters.`,
        suggestedValue: compacted
      });
    }
  }

  // 2. Primary Product ID & Type
  let primaryProductId = sanitizeNoCommas(
    getField('Primary Product ID', 'primaryProductId', 'sku'),
    'Primary Product ID',
    transformations
  );
  if (!primaryProductId) {
    errors.push({
      code: 'MISSING_PRIMARY_PRODUCT_ID',
      field: 'Primary Product ID',
      message: 'Primary Product ID is mandatory.'
    });
  } else if (primaryProductId.length > CPSC_FIELD_LIMITS.PRIMARY_PRODUCT_ID) {
    const compacted = compactRegistryId(primaryProductId, CPSC_FIELD_LIMITS.PRIMARY_PRODUCT_ID);
    if (applySuggestedIdCompaction) {
      transformations.push({
        field: 'Primary Product ID',
        rule: 'COMPACTED_OVERLENGTH_PRIMARY_ID',
        before: primaryProductId,
        after: compacted
      });
      primaryProductId = compacted;
    } else {
      errors.push({
        code: 'PRIMARY_PRODUCT_ID_TOO_LONG',
        field: 'Primary Product ID',
        message: `Primary Product ID '${primaryProductId}' (${primaryProductId.length} chars) exceeds CPSC max of 19 characters.`,
        suggestedValue: compacted
      });
    }
  }

  const primaryProductIdType = sanitizeNoCommas(
    getField('Primary Product ID Type', 'primaryProductIdType') || 'SKU',
    'Primary Product ID Type',
    transformations
  ).toUpperCase();
  if (!CPSC_ALLOWED_ENUMS.PRIMARY_PRODUCT_ID_TYPE.includes(primaryProductIdType)) {
    errors.push({
      code: 'INVALID_PRIMARY_ID_TYPE',
      field: 'Primary Product ID Type',
      message: `Primary Product ID Type must be one of ${CPSC_ALLOWED_ENUMS.PRIMARY_PRODUCT_ID_TYPE.join('/')} (received '${primaryProductIdType}').`
    });
  }

  // 3. HTS Lookup (optional enrichment for customs broker sheet & scope check)
  const rawHts = sanitizeNoCommas(getField('htsCode', 'HTS_Code', 'hts'), 'HTS Code', transformations);
  const htsLookup = rawHts ? lookupHtsCpscFlag(rawHts) : null;

  // 4. Product Name (Model)
  const productName = sanitizeNoCommas(
    getField('Product Name (Model)', 'productName', 'modelName'),
    'Product Name (Model)',
    transformations
  );
  if (!productName) {
    errors.push({
      code: 'MISSING_PRODUCT_NAME',
      field: 'Product Name (Model)',
      message: 'Product Name (Model) is mandatory.'
    });
  } else if (productName.length > CPSC_FIELD_LIMITS.PRODUCT_NAME) {
    errors.push({
      code: 'PRODUCT_NAME_TOO_LONG',
      field: 'Product Name (Model)',
      message: `Product Name (${productName.length} chars) exceeds CPSC max of 250 characters.`
    });
  }

  // 5. Manufacturer & Contingent Trade-Party Columns
  const manufacturerId = sanitizeNoCommas(
    getField('Manufacturer GLN --or-- Manufacturer Alternate ID', 'manufacturerId', 'manufacturerAltId'),
    'Manufacturer GLN --or-- Manufacturer Alternate ID',
    transformations
  );
  if (!manufacturerId) {
    errors.push({
      code: 'MISSING_MANUFACTURER_ID',
      field: 'Manufacturer GLN --or-- Manufacturer Alternate ID',
      message: 'Manufacturer GLN or Manufacturer Alternate ID is mandatory.'
    });
  } else if (manufacturerId.length > CPSC_FIELD_LIMITS.MANUFACTURER_ID) {
    errors.push({
      code: 'MANUFACTURER_ID_TOO_LONG',
      field: 'Manufacturer GLN --or-- Manufacturer Alternate ID',
      message: `Manufacturer ID (${manufacturerId.length} chars) exceeds CPSC max of 50 characters.`
    });
  }

  const manufacturerIsNew = sanitizeNoCommas(
    getField('Manufacturer Is New?', 'manufacturerIsNew') || 'N',
    'Manufacturer Is New?',
    transformations
  ).toUpperCase();
  const manufacturerLegalName = sanitizeNoCommas(
    getField('Manufacturer Legal Name', 'manufacturerLegalName', 'manufacturerName'),
    'Manufacturer Legal Name',
    transformations
  );
  const manufacturerStreet1 = sanitizeNoCommas(
    getField('Manufacturer Street Address 1', 'manufacturerStreet1', 'manufacturerAddress'),
    'Manufacturer Street Address 1',
    transformations
  );
  const manufacturerStreet2 = sanitizeNoCommas(
    getField('Manufacturer Street Address 2', 'manufacturerStreet2'),
    'Manufacturer Street Address 2',
    transformations
  );
  const manufacturerCity = sanitizeNoCommas(
    getField('Manufacturer City', 'manufacturerCity'),
    'Manufacturer City',
    transformations
  );
  const manufacturerState = sanitizeNoCommas(
    getField('Manufacturer State / Province', 'manufacturerState'),
    'Manufacturer State / Province',
    transformations
  );
  const manufacturerZip = sanitizeNoCommas(
    getField('Manufacturer Postal / Zip Code', 'manufacturerZip', 'manufacturerPostalCode'),
    'Manufacturer Postal / Zip Code',
    transformations
  );
  const manufacturerCountry = sanitizeNoCommas(
    getField('Manufacturer Country Code', 'manufacturerCountryCode', 'manufacturerCountry'),
    'Manufacturer Country Code',
    transformations
  ).toUpperCase();
  const manufacturerEmail = sanitizeNoCommas(
    getField('Manufacturer Email', 'manufacturerEmail'),
    'Manufacturer Email',
    transformations
  );
  const manufacturerPhone = sanitizeNoCommas(
    getField('Manufacturer Phone', 'manufacturerPhone'),
    'Manufacturer Phone',
    transformations
  );

  if (!CPSC_ALLOWED_ENUMS.YES_NO.includes(manufacturerIsNew)) {
    errors.push({
      code: 'INVALID_MANUFACTURER_IS_NEW',
      field: 'Manufacturer Is New?',
      message: "Manufacturer Is New? must be 'Y' or 'N'."
    });
  }

  if (manufacturerIsNew === 'Y') {
    if (!manufacturerLegalName) {
      errors.push({
        code: 'MISSING_NEW_MANUFACTURER_NAME',
        field: 'Manufacturer Legal Name',
        message: 'Manufacturer Legal Name is required when Manufacturer Is New? = Y.'
      });
    }
    if (!manufacturerStreet1) {
      errors.push({
        code: 'MISSING_NEW_MANUFACTURER_ADDRESS',
        field: 'Manufacturer Street Address 1',
        message: 'Manufacturer Street Address 1 is required when Manufacturer Is New? = Y.'
      });
    }
    if (!manufacturerCity) {
      errors.push({
        code: 'MISSING_NEW_MANUFACTURER_CITY',
        field: 'Manufacturer City',
        message: 'Manufacturer City is required when Manufacturer Is New? = Y.'
      });
    }
    if (!manufacturerCountry || manufacturerCountry.length !== 2) {
      errors.push({
        code: 'INVALID_NEW_MANUFACTURER_COUNTRY',
        field: 'Manufacturer Country Code',
        message: '2-letter ISO Manufacturer Country Code is required when Manufacturer Is New? = Y.'
      });
    }
  }

  if (manufacturerLegalName.length > CPSC_FIELD_LIMITS.LEGAL_NAME) {
    errors.push({
      code: 'MANUFACTURER_NAME_TOO_LONG',
      field: 'Manufacturer Legal Name',
      message: 'Manufacturer Legal Name exceeds 100 characters.'
    });
  }
  if (manufacturerStreet1.length > CPSC_FIELD_LIMITS.ADDRESS_LINE || manufacturerStreet2.length > CPSC_FIELD_LIMITS.ADDRESS_LINE) {
    errors.push({
      code: 'MANUFACTURER_ADDRESS_TOO_LONG',
      field: 'Manufacturer Street Address 1',
      message: 'Manufacturer street address line exceeds 100 characters.'
    });
  }
  if (manufacturerZip.length > CPSC_FIELD_LIMITS.ZIP) {
    errors.push({
      code: 'MANUFACTURER_ZIP_TOO_LONG',
      field: 'Manufacturer Postal / Zip Code',
      message: `Manufacturer Postal / Zip Code '${manufacturerZip}' exceeds 10 characters.`
    });
  }

  // 6. Manufacture Date (Strict MM/CCYY) & Place
  const rawMfgDate = getField('Manufacture Date', 'manufactureDate');
  const mfgDateRepair = repairManufactureDate(rawMfgDate);
  if (!mfgDateRepair.valid) {
    errors.push({
      code: 'INVALID_MANUFACTURE_DATE',
      field: 'Manufacture Date',
      message: `Manufacture Date '${rawMfgDate}' must be formatted as MM/CCYY.`
    });
  } else if (mfgDateRepair.repaired) {
    transformations.push({
      field: 'Manufacture Date',
      rule: 'REPAIRED_MANUFACTURE_DATE_MM_CCYY',
      before: mfgDateRepair.before,
      after: mfgDateRepair.value
    });
  }

  const manufactureCity = sanitizeNoCommas(
    getField('Manufacture City', 'manufactureCity') || manufacturerCity || 'Shenzhen',
    'Manufacture City',
    transformations
  );
  const manufactureCountry = sanitizeNoCommas(
    getField('Manufacture Country Code', 'manufactureCountryCode', 'manufactureCountry') || manufacturerCountry || 'CN',
    'Manufacture Country Code',
    transformations
  ).toUpperCase();

  // 7. Labs (Dynamic Lab 1..N + NOL Synthesis + ITL Auto-Match)
  const rawLabs = extractLabsFromRecord(rawRecord);
  const normalizedLabs = [];
  let anyCitationRequiresCpc = false;

  if (rawLabs.length === 0) {
    errors.push({
      code: 'MISSING_LAB_BLOCKS',
      field: 'Lab 1 Type',
      message: 'At least one Lab block (ITL, LAB, or NOL testing exclusion) is required.'
    });
  }

  for (let idx = 0; idx < rawLabs.length; idx += 1) {
    const labNum = idx + 1;
    const rawLab = rawLabs[idx];
    const citationResult = normalizeCitationCodes(rawLab.citationCodes || rawLab.citations);
    if (citationResult.requiresCPC) anyCitationRequiresCpc = true;

    if (
      rawLab.citationCodes &&
      String(rawLab.citationCodes).trim() !== citationResult.formatted &&
      citationResult.codes.length > 0
    ) {
      transformations.push({
        field: `Lab ${labNum} Citation Codes`,
        rule: 'NORMALIZED_CFR_CITATION_CODES',
        before: String(rawLab.citationCodes).trim(),
        after: citationResult.formatted
      });
    }

    if (citationResult.codes.length === 0) {
      errors.push({
        code: 'MISSING_OR_UNKNOWN_CITATION_CODES',
        field: `Lab ${labNum} Citation Codes`,
        message: `Lab ${labNum} Citation Codes could not be mapped to valid CPSC CFR codes.`
      });
    } else if (citationResult.unknownTokens.length > 0) {
      warnings.push({
        code: 'UNRECOGNIZED_EXTRA_CITATION_TOKEN',
        field: `Lab ${labNum} Citation Codes`,
        message: `Ignored or unverified citation token(s): ${citationResult.unknownTokens.join(' ')}`
      });
    }

    // Determine Lab Type (auto-synthesize NOL when testing exclusion applies and no ITL/LAB specified)
    let labType = sanitizeNoCommas(rawLab.type, `Lab ${labNum} Type`, transformations).toUpperCase();
    const allCodesAreExclusions =
      citationResult.codes.length > 0 &&
      citationResult.codes.every((c) => CPSC_CITATION_CODES[c]?.isTestingExclusion);

    const matchedItl =
      matchCpscItlLab(rawLab.id) ||
      matchCpscItlLab(rawLab.legalName) ||
      matchCpscItlLab(rawLab.name);

    if (allCodesAreExclusions && (!labType || labType === 'NOL')) {
      if (labType !== 'NOL') {
        transformations.push({
          field: `Lab ${labNum} Type`,
          rule: 'SYNTHESIZED_NOL_EXCLUSION_ROW',
          before: labType || '(blank)',
          after: 'NOL'
        });
      }
      labType = 'NOL';
    } else if (!labType && matchedItl) {
      labType = 'ITL';
      transformations.push({
        field: `Lab ${labNum} Type`,
        rule: 'AUTO_MATCHED_CPSC_ITL_LAB',
        before: '(blank)',
        after: `ITL (${matchedItl.itlId} - ${matchedItl.legalName})`
      });
    }

    if (!CPSC_ALLOWED_ENUMS.LAB_TYPE.includes(labType)) {
      errors.push({
        code: 'INVALID_LAB_TYPE',
        field: `Lab ${labNum} Type`,
        message: `Lab ${labNum} Type must be ITL, LAB, or NOL (received '${labType}').`
      });
    }

    let labId = sanitizeNoCommas(rawLab.id, `Lab ${labNum} ID`, transformations);
    let labIsNew = sanitizeNoCommas(rawLab.isNew || 'N', `Lab ${labNum} Is New?`, transformations).toUpperCase();
    let labLegalName = sanitizeNoCommas(rawLab.legalName || rawLab.name, `Lab ${labNum} Legal Name`, transformations);
    const labStreet1 = sanitizeNoCommas(rawLab.streetAddress1 || rawLab.address, `Lab ${labNum} Street Address 1`, transformations);
    let labCity = sanitizeNoCommas(rawLab.city, `Lab ${labNum} City`, transformations);
    const labState = sanitizeNoCommas(rawLab.stateProvince || rawLab.state, `Lab ${labNum} State / Province`, transformations);
    const labZip = sanitizeNoCommas(rawLab.postalCode || rawLab.zip, `Lab ${labNum} Postal / Zip Code`, transformations);
    let labCountry = sanitizeNoCommas(rawLab.countryCode || rawLab.country, `Lab ${labNum} Country Code`, transformations).toUpperCase();
    let labPhone = sanitizeNoCommas(rawLab.phone, `Lab ${labNum} Phone`, transformations);

    if (labType === 'NOL') {
      labId = 'N/A';
      labIsNew = 'N';
      labLegalName = labLegalName || 'Testing Exclusion Per CPSC Rule';
    } else if (labType === 'ITL') {
      if (matchedItl && (!labId || !/^\d{4}$/.test(labId))) {
        transformations.push({
          field: `Lab ${labNum} ID`,
          rule: 'RESOLVED_CPSC_ITL_4DIGIT_ID',
          before: labId || '(blank)',
          after: matchedItl.itlId
        });
        labId = matchedItl.itlId;
      }
      if (matchedItl) {
        labLegalName = labLegalName || matchedItl.legalName;
        labCity = labCity || matchedItl.city;
        labCountry = labCountry || matchedItl.countryCode;
        labPhone = labPhone || matchedItl.phone;
      }
      if (!labId) {
        errors.push({
          code: 'MISSING_ITL_LAB_ID',
          field: `Lab ${labNum} ID`,
          message: `Lab ${labNum} ID is required when Lab ${labNum} Type = ITL.`
        });
      }
    } else if (labType === 'LAB') {
      if (!labId) {
        errors.push({
          code: 'MISSING_GENERAL_LAB_ID',
          field: `Lab ${labNum} ID`,
          message: `Lab ${labNum} ID is required when Lab ${labNum} Type = LAB.`
        });
      }
    }

    if (labId.length > CPSC_FIELD_LIMITS.LAB_ID) {
      errors.push({
        code: 'LAB_ID_TOO_LONG',
        field: `Lab ${labNum} ID`,
        message: `Lab ${labNum} ID exceeds 50 characters.`
      });
    }

    if (labIsNew === 'Y' && labType !== 'NOL') {
      if (!labLegalName || !labStreet1 || !labCity || labCountry.length !== 2) {
        errors.push({
          code: 'INCOMPLETE_NEW_LAB_ADDRESS',
          field: `Lab ${labNum} Street Address 1`,
          message: `Lab ${labNum} Legal Name, Street Address 1, City, and 2-char Country Code are required when Lab ${labNum} Is New? = Y.`
        });
      }
    }
    if (labZip.length > CPSC_FIELD_LIMITS.ZIP) {
      errors.push({
        code: 'LAB_ZIP_TOO_LONG',
        field: `Lab ${labNum} Postal / Zip Code`,
        message: `Lab ${labNum} Postal / Zip Code exceeds 10 characters.`
      });
    }

    const labDateRepair = repairTestDate(
      rawLab.testDate || (idx === 0 ? getField('Last Test Date', 'lastTestDate') : ''),
      labType === 'NOL'
    );
    if (!labDateRepair.valid) {
      errors.push({
        code: 'INVALID_LAB_TEST_DATE',
        field: `Lab ${labNum} Test Date`,
        message: `Lab ${labNum} Test Date must be strict MM/DD/CCYY (or N/A when NOL).`
      });
    } else if (labDateRepair.repaired && rawLab.testDate) {
      transformations.push({
        field: `Lab ${labNum} Test Date`,
        rule: 'REPAIRED_TEST_DATE_MM_DD_CCYY',
        before: labDateRepair.before,
        after: labDateRepair.value
      });
    }

    normalizedLabs.push({
      type: labType,
      id: labId,
      isNew: labIsNew,
      legalName: labLegalName,
      streetAddress1: labStreet1,
      city: labCity,
      stateProvince: labState,
      postalCode: labZip,
      countryCode: labCountry,
      phone: labPhone,
      citationCodes: citationResult.formatted,
      citationList: citationResult.codes,
      testDate: labDateRepair.value
    });
  }

  // 8. Certificate Type (GCC vs CPC) & Children's ITL Enforcement
  let certificateType = sanitizeNoCommas(
    getField('Certificate Type', 'certificateType') || (anyCitationRequiresCpc ? 'CPC' : 'GCC'),
    'Certificate Type',
    transformations
  ).toUpperCase();

  if (!CPSC_ALLOWED_ENUMS.CERTIFICATE_TYPE.includes(certificateType)) {
    errors.push({
      code: 'INVALID_CERTIFICATE_TYPE',
      field: 'Certificate Type',
      message: `Certificate Type must be 'GCC' or 'CPC' (received '${certificateType}').`
    });
  } else if (anyCitationRequiresCpc && certificateType !== 'CPC') {
    errors.push({
      code: 'CPC_REQUIRED_FOR_CHILDREN_CITATION',
      field: 'Certificate Type',
      message: 'Children product safety citation requires Certificate Type = CPC rather than GCC.'
    });
  }

  if (certificateType === 'CPC') {
    for (let idx = 0; idx < normalizedLabs.length; idx += 1) {
      if (normalizedLabs[idx].type === 'LAB') {
        errors.push({
          code: 'CPC_REQUIRES_ITL_OR_NOL',
          field: `Lab ${idx + 1} Type`,
          message: `Children Product Certificate (CPC) cannot rely on non-CPSC-accepted general LAB in Lab ${idx + 1}; must be ITL or statutory NOL.`
        });
      }
    }
  }

  // 9. Last Test Date (Strict MM/DD/CCYY, or N/A if every lab is NOL)
  const allLabsAreNol = normalizedLabs.length > 0 && normalizedLabs.every((l) => l.type === 'NOL');
  const rawLastTestDate =
    getField('Last Test Date', 'lastTestDate') ||
    normalizedLabs.find((l) => l.testDate && l.testDate !== 'N/A')?.testDate ||
    (allLabsAreNol ? 'N/A' : '');
  const lastTestRepair = repairTestDate(rawLastTestDate, allLabsAreNol);

  if (!lastTestRepair.valid) {
    errors.push({
      code: 'INVALID_LAST_TEST_DATE',
      field: 'Last Test Date',
      message: `Last Test Date '${rawLastTestDate}' must be strict MM/DD/CCYY (or N/A when all rules use NOL exclusion).`
    });
  } else if (lastTestRepair.repaired) {
    transformations.push({
      field: 'Last Test Date',
      rule: 'REPAIRED_LAST_TEST_DATE_MM_DD_CCYY',
      before: lastTestRepair.before,
      after: lastTestRepair.value
    });
  }

  // 10. Point of Contact (POC) for Test Result Records (name, email, phone, address without commas)
  const poc = parsePocInput(rawRecord, transformations);
  if (!poc.name) {
    errors.push({
      code: 'MISSING_POC_NAME',
      field: 'Point of Contact (POC) for Test Result Records',
      message: 'Point of Contact (POC) Name is mandatory.'
    });
  }
  if (!poc.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(poc.email)) {
    errors.push({
      code: 'MISSING_POC_EMAIL',
      field: 'Point of Contact (POC) for Test Result Records',
      message: 'Valid Point of Contact (POC) Email is mandatory.'
    });
  }
  const phoneDigits = poc.phone.replace(/\D/g, '');
  if (!poc.phone || phoneDigits.length < 7) {
    errors.push({
      code: 'MISSING_POC_PHONE',
      field: 'Point of Contact (POC) for Test Result Records',
      message: 'Point of Contact (POC) Phone number (at least 7 digits) is mandatory under 16 CFR 1110.11(a)(4).'
    });
  }
  if (!poc.address) {
    errors.push({
      code: 'MISSING_POC_ADDRESS',
      field: 'Point of Contact (POC) for Test Result Records',
      message: 'Point of Contact (POC) Mailing Address is mandatory under 16 CFR 1110.11(a)(4).'
    });
  }

  const combinedPoc = `${poc.name} | ${poc.email} | ${poc.phone} | ${poc.address}`.trim();
  if (combinedPoc.length > CPSC_FIELD_LIMITS.POC_COMBINED) {
    errors.push({
      code: 'POC_FIELD_TOO_LONG',
      field: 'Point of Contact (POC) for Test Result Records',
      message: `Combined POC string (${combinedPoc.length} chars) exceeds 250 characters.`
    });
  }

  // Importer / Certifier metadata for 16 CFR 1110.11(a)(3) and 3-ID Broker Sheet
  const certifierId = sanitizeNoCommas(
    getField('certifierId', 'Certifier_ID') || 'PENDING-CPSC-ACCT-ID',
    'Certifier ID',
    transformations
  );
  const certifierName = sanitizeNoCommas(
    getField('certifierName', 'importerName') || poc.name || 'Importer of Record (Self-Certified in CPSC Account)',
    'Certifier Name',
    transformations
  );
  const certifierAddress = sanitizeNoCommas(
    getField('certifierAddress', 'importerAddress') || poc.address,
    'Certifier Address',
    transformations
  );

  const normalized = {
    productUpdate,
    newVersionId,
    primaryProductId,
    primaryProductIdType,
    certificateType,
    productName,
    manufacturerId,
    manufacturerIsNew,
    manufacturerLegalName,
    manufacturerStreet1,
    manufacturerStreet2,
    manufacturerCity,
    manufacturerState,
    manufacturerZip,
    manufacturerCountry,
    manufacturerEmail,
    manufacturerPhone,
    manufactureDate: mfgDateRepair.value,
    manufactureCity,
    manufactureCountry,
    labs: normalizedLabs,
    lastTestDate: lastTestRepair.value,
    poc,
    combinedPoc,
    htsCode: htsLookup ? htsLookup.formattedHts : rawHts,
    certifierId,
    certifierName,
    certifierAddress
  };

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    transformations,
    htsLookup,
    normalized
  };
}

/**
 * Lints a batch of product records and aggregates pre-flight diagnostics.
 *
 * @param {Array<object>} rawRecords
 * @param {object} [options]
 */
export function lintCpscBatch(rawRecords, options = {}) {
  const results = rawRecords.map((rec, index) => ({
    rowIndex: index + 1,
    ...lintCpscRecord(rec, options)
  }));

  const maxLabs = results.reduce(
    (max, item) => Math.max(max, item.normalized.labs.length || 1),
    1
  );

  const totalErrors = results.reduce((sum, r) => sum + r.errors.length, 0);
  const totalWarnings = results.reduce((sum, r) => sum + r.warnings.length, 0);
  const totalTransformations = results.reduce((sum, r) => sum + r.transformations.length, 0);
  const commasRemoved = results.reduce(
    (sum, r) =>
      sum +
      r.transformations
        .filter((t) => t.rule === 'ZERO_INTERNAL_COMMAS')
        .reduce((s, t) => s + (t.commasRemoved || 0), 0),
    0
  );

  return {
    allValid: totalErrors === 0 && results.length > 0,
    skuCount: results.length,
    maxLabs,
    totalErrors,
    totalWarnings,
    totalTransformations,
    commasRemoved,
    results
  };
}

/**
 * Strictly re-validates a compiled CPSC CSV Upload V3 string using CPSC's
 * non-RFC-4180 naive comma splitter (`line.split(',')`) to prove zero column shifts,
 * zero internal commas, zero BOM, zero example rows, and 100% field compliance.
 *
 * @param {string} csvContent
 * @returns {{
 *   valid: boolean,
 *   rowCount: number,
 *   headerCount: number,
 *   internalCommaErrors: number,
 *   columnShiftErrors: number,
 *   dateFormatErrors: number,
 *   errors: string[]
 * }}
 */
export function validateCompiledCpscCsvV3(csvContent) {
  const errors = [];
  let internalCommaErrors = 0;
  let columnShiftErrors = 0;
  let dateFormatErrors = 0;

  if (typeof csvContent !== 'string' || csvContent.trim().length === 0) {
    return {
      valid: false,
      rowCount: 0,
      headerCount: 0,
      internalCommaErrors: 0,
      columnShiftErrors: 0,
      dateFormatErrors: 0,
      errors: ['CSV content is empty.']
    };
  }

  if (csvContent.charCodeAt(0) === 0xfeff) {
    errors.push('UTF-8 BOM detected at byte 0; CPSC CSV Upload V3 requires UTF-8 without BOM.');
  }

  if (csvContent.includes('"')) {
    internalCommaErrors += 1;
    errors.push('Double-quote character detected; RFC-4180 quoted fields are rejected when hiding commas in CPSC CSV v3.');
  }

  const lines = csvContent
    .split(/\r?\n/)
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    errors.push('CSV must contain a header row and at least one product data row.');
    return {
      valid: false,
      rowCount: 0,
      headerCount: 0,
      internalCommaErrors,
      columnShiftErrors,
      dateFormatErrors,
      errors
    };
  }

  // Strict non-RFC-4180 split on comma
  const headers = lines[0].split(',');
  const headerIndex = new Map(headers.map((h, idx) => [h, idx]));

  for (const mandatoryHeader of CPSC_V3_MANDATORY_CORE_HEADERS) {
    if (!headerIndex.has(mandatoryHeader)) {
      errors.push(`Missing mandatory CPSC V3 header: '${mandatoryHeader}'.`);
    }
  }

  // Detect how many Lab blocks exist in header
  let labBlockCount = 0;
  while (headerIndex.has(`Lab ${labBlockCount + 1} Type`)) {
    labBlockCount += 1;
  }

  const expectedHeaders = buildCpscV3HeaderList(Math.max(1, labBlockCount));
  if (headers.length !== expectedHeaders.length) {
    columnShiftErrors += 1;
    errors.push(`Header count mismatch: expected ${expectedHeaders.length} columns for ${labBlockCount} lab(s), got ${headers.length}.`);
  }

  const getCell = (cells, colName) => {
    const idx = headerIndex.get(colName);
    return idx !== undefined ? cells[idx] ?? '' : '';
  };

  for (let r = 1; r < lines.length; r += 1) {
    const line = lines[r];
    if (/example company|sample product/i.test(line)) {
      errors.push(`Row ${r}: Template example row was not stripped.`);
    }

    const cells = line.split(',');
    if (cells.length !== headers.length) {
      columnShiftErrors += 1;
      internalCommaErrors += 1;
      errors.push(
        `Row ${r}: Column shift detected! Expected ${headers.length} comma-delimited columns, found ${cells.length}.`
      );
      continue;
    }

    const productUpdate = getCell(cells, 'Product Update');
    if (!CPSC_ALLOWED_ENUMS.PRODUCT_UPDATE.includes(productUpdate)) {
      errors.push(`Row ${r}: Invalid Product Update '${productUpdate}'.`);
    }

    const newVersionId = getCell(cells, 'New Version ID');
    if (!newVersionId || newVersionId.length > CPSC_FIELD_LIMITS.NEW_VERSION_ID) {
      errors.push(`Row ${r}: Invalid New Version ID '${newVersionId}' (must be 1..19 chars).`);
    }

    const primaryId = getCell(cells, 'Primary Product ID');
    if (!primaryId || primaryId.length > CPSC_FIELD_LIMITS.PRIMARY_PRODUCT_ID) {
      errors.push(`Row ${r}: Invalid Primary Product ID '${primaryId}' (must be 1..19 chars).`);
    }

    const primaryIdType = getCell(cells, 'Primary Product ID Type');
    if (!CPSC_ALLOWED_ENUMS.PRIMARY_PRODUCT_ID_TYPE.includes(primaryIdType)) {
      errors.push(`Row ${r}: Invalid Primary Product ID Type '${primaryIdType}'.`);
    }

    const certType = getCell(cells, 'Certificate Type');
    if (!CPSC_ALLOWED_ENUMS.CERTIFICATE_TYPE.includes(certType)) {
      errors.push(`Row ${r}: Invalid Certificate Type '${certType}'.`);
    }

    const prodName = getCell(cells, 'Product Name (Model)');
    if (!prodName || prodName.length > CPSC_FIELD_LIMITS.PRODUCT_NAME) {
      errors.push(`Row ${r}: Invalid Product Name (Model) length.`);
    }

    const mfgId = getCell(cells, 'Manufacturer GLN --or-- Manufacturer Alternate ID');
    if (!mfgId || mfgId.length > CPSC_FIELD_LIMITS.MANUFACTURER_ID) {
      errors.push(`Row ${r}: Invalid Manufacturer ID '${mfgId}'.`);
    }

    const mfgIsNew = getCell(cells, 'Manufacturer Is New?');
    if (mfgIsNew === 'Y') {
      if (
        !getCell(cells, 'Manufacturer Legal Name') ||
        !getCell(cells, 'Manufacturer Street Address 1') ||
        !getCell(cells, 'Manufacturer City') ||
        getCell(cells, 'Manufacturer Country Code').length !== 2
      ) {
        errors.push(`Row ${r}: Incomplete contingent address for Manufacturer Is New? = Y.`);
      }
    }
    if (getCell(cells, 'Manufacturer Postal / Zip Code').length > CPSC_FIELD_LIMITS.ZIP) {
      errors.push(`Row ${r}: Manufacturer Zip exceeds 10 characters.`);
    }

    const mfgDate = getCell(cells, 'Manufacture Date');
    if (!/^(0[1-9]|1[0-2])\/(19\d\d|20\d\d)$/.test(mfgDate)) {
      dateFormatErrors += 1;
      errors.push(`Row ${r}: Manufacture Date '${mfgDate}' violates strict MM/CCYY format.`);
    }

    let activeLabCount = 0;
    let allRowLabsNol = true;
    for (let l = 1; l <= labBlockCount; l += 1) {
      const lType = getCell(cells, `Lab ${l} Type`);
      const lId = getCell(cells, `Lab ${l} ID`);
      const lCitations = getCell(cells, `Lab ${l} Citation Codes`);
      const lDate = getCell(cells, `Lab ${l} Test Date`);

      if (!lType && l > 1) continue; // Optional Lab 2..N unused on single-lab row in multi-lab batch
      activeLabCount += 1;

      if (!CPSC_ALLOWED_ENUMS.LAB_TYPE.includes(lType)) {
        errors.push(`Row ${r}: Invalid Lab ${l} Type '${lType}'.`);
      }
      if (lType !== 'NOL') {
        allRowLabsNol = false;
      }
      if (certType === 'CPC' && lType === 'LAB') {
        errors.push(`Row ${r}: CPC cannot use non-ITL general LAB in Lab ${l}.`);
      }
      if (!lCitations || lCitations.includes(',')) {
        errors.push(`Row ${r}: Lab ${l} Citation Codes missing or contains forbidden comma.`);
      }
      if (lType === 'NOL') {
        if (lDate !== 'N/A' && !/^(0[1-9]|1[0-2])\/(0[1-9]|[12]\d|3[01])\/(19\d\d|20\d\d)$/.test(lDate)) {
          dateFormatErrors += 1;
          errors.push(`Row ${r}: Lab ${l} Test Date '${lDate}' invalid for NOL row.`);
        }
      } else {
        if (!lId) {
          errors.push(`Row ${r}: Lab ${l} ID missing for ${lType}.`);
        }
        if (!/^(0[1-9]|1[0-2])\/(0[1-9]|[12]\d|3[01])\/(19\d\d|20\d\d)$/.test(lDate)) {
          dateFormatErrors += 1;
          errors.push(`Row ${r}: Lab ${l} Test Date '${lDate}' violates strict MM/DD/CCYY format.`);
        }
      }
    }

    if (activeLabCount === 0) {
      errors.push(`Row ${r}: No active Lab 1 block found.`);
    }

    const lastTestDate = getCell(cells, 'Last Test Date');
    if (allRowLabsNol) {
      if (
        lastTestDate !== 'N/A' &&
        !/^(0[1-9]|1[0-2])\/(0[1-9]|[12]\d|3[01])\/(19\d\d|20\d\d)$/.test(lastTestDate)
      ) {
        dateFormatErrors += 1;
        errors.push(`Row ${r}: Last Test Date '${lastTestDate}' must be N/A or MM/DD/CCYY.`);
      }
    } else if (!/^(0[1-9]|1[0-2])\/(0[1-9]|[12]\d|3[01])\/(19\d\d|20\d\d)$/.test(lastTestDate)) {
      dateFormatErrors += 1;
      errors.push(`Row ${r}: Last Test Date '${lastTestDate}' violates strict MM/DD/CCYY format.`);
    }

    const pocVal = getCell(cells, 'Point of Contact (POC) for Test Result Records');
    if (!pocVal || !/@/.test(pocVal) || pocVal.replace(/\D/g, '').length < 7) {
      errors.push(`Row ${r}: Point of Contact missing required email or phone number.`);
    }
  }

  return {
    valid: errors.length === 0,
    rowCount: lines.length - 1,
    headerCount: headers.length,
    internalCommaErrors,
    columnShiftErrors,
    dateFormatErrors,
    errors
  };
}
