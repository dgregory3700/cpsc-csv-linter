#!/usr/bin/env node
/**
 * cpsc-csv-linter CLI
 * Deterministic pre-flight validator and compiler for U.S. CPSC Product Registry CSV Upload V3.
 *
 * Flags:
 *   --input <path>          Input draft CSV or structured JSON array/object
 *   --output <path>         Write sanitized CPSC_Product_Registry_Upload_V3.csv (UTF-8 no BOM, zero internal commas)
 *   --broker-sheet <path>   Write 3-Identifier Customs_Broker_Reference_Sheet.csv
 *   --hts-check <code...>   Check 10-digit HTS code CPSC eFiling flag status
 *   --auto-compact-ids      Deterministically compact >19-char SKUs/Version IDs
 *   --help                  Show CLI usage
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname, resolve } from 'node:path';
import { lookupHtsCpscFlag } from '../src/cpscTables.mjs';
import {
  exportCustomsBrokerReferenceSheetCsv,
  exportCpscRegistryCsvV3
} from '../src/exporters.mjs';
import {
  lintCpscBatch,
  parseDraftCsvToRecords,
  validateCompiledCpscCsvV3
} from '../src/linter.mjs';

function printHelp() {
  console.log(`cpsc-csv-linter v1.0.0 — CPSC Product Registry CSV Upload V3 Validator & Compiler

Usage:
  cpsc-csv-linter --hts-check 9503.00.0073
  cpsc-csv-linter --input draft.csv --output CPSC_Product_Registry_Upload_V3.csv --broker-sheet Customs_Broker_Reference_Sheet.csv

Options:
  --input <file>          Path to draft .csv or .json certificate records
  --output <file>         Output path for validated CPSC Product Registry CSV V3
  --broker-sheet <file>   Output path for 3-ID Customs Broker Reference Sheet CSV
  --hts-check <hts>       Check a 6-to-10-digit HTS code against CPSC September 2026 eFiling flags
  --auto-compact-ids      Apply deterministic <=19-char compaction to over-length SKUs/Version IDs
  --help                  Display this help message

Legal Notice (16 CFR 1110.15):
  Formatting utility only. Only the importer of record or domestic manufacturer
  certifies records inside their own CPSC Business Account.
`);
}

function parseArgs(argv) {
  const args = {
    input: null,
    output: null,
    brokerSheet: null,
    htsCheck: null,
    autoCompactIds: false,
    help: false
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--help' || token === '-h') {
      args.help = true;
    } else if (token === '--input' || token === '-i') {
      args.input = argv[++i] || null;
    } else if (token === '--output' || token === '-o') {
      args.output = argv[++i] || null;
    } else if (token === '--broker-sheet' || token === '-b') {
      args.brokerSheet = argv[++i] || null;
    } else if (token === '--hts-check') {
      args.htsCheck = argv[++i] || null;
    } else if (token === '--auto-compact-ids') {
      args.autoCompactIds = true;
    }
  }
  return args;
}

export function runCli(argv = process.argv.slice(2)) {
  const args = parseArgs(argv);

  if (args.help || (!args.input && !args.htsCheck)) {
    printHelp();
    return args.help ? 0 : 1;
  }

  if (args.htsCheck) {
    const htsInfo = lookupHtsCpscFlag(args.htsCheck);
    console.log(JSON.stringify(htsInfo, null, 2));
    if (!args.input) {
      return htsInfo.validFormat ? 0 : 1;
    }
  }

  const inputPath = resolve(args.input);
  const rawText = readFileSync(inputPath, 'utf8');
  const ext = extname(inputPath).toLowerCase();

  let rawRecords = [];
  let intakeTransformations = [];

  if (ext === '.json') {
    const parsed = JSON.parse(rawText);
    rawRecords = Array.isArray(parsed) ? parsed : parsed.records || [parsed];
  } else {
    const parsedCsv = parseDraftCsvToRecords(rawText);
    rawRecords = parsedCsv.records;
    intakeTransformations = parsedCsv.intakeTransformations;
  }

  const batch = lintCpscBatch(rawRecords, {
    applySuggestedIdCompaction: args.autoCompactIds
  });

  console.log(
    `[cpsc-csv-linter] Audited ${batch.skuCount} SKU(s) | Errors: ${batch.totalErrors} | Warnings: ${batch.totalWarnings} | Auto-Repairs: ${
      batch.totalTransformations + intakeTransformations.length
    } | Internal Commas Removed: ${batch.commasRemoved}`
  );

  for (const item of batch.results) {
    for (const err of item.errors) {
      const fixNote = err.suggestedValue ? ` (Suggested <=19-char ID: ${err.suggestedValue})` : '';
      console.error(`  [ERROR] Row ${item.rowIndex} (${err.field}): ${err.message}${fixNote}`);
    }
    for (const warn of item.warnings) {
      console.warn(`  [WARN]  Row ${item.rowIndex} (${warn.field}): ${warn.message}`);
    }
  }

  if (!batch.allValid) {
    console.error('[cpsc-csv-linter] Pre-flight check failed. Resolve blocking errors above before CPSC upload.');
    return 1;
  }

  const csvOut = exportCpscRegistryCsvV3(batch);
  const recheck = validateCompiledCpscCsvV3(csvOut);
  if (!recheck.valid) {
    console.error('[cpsc-csv-linter] Internal strict re-validation failed:', recheck.errors.join('; '));
    return 1;
  }

  if (args.output) {
    const outPath = resolve(args.output);
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, csvOut, 'utf8');
    console.log(`[cpsc-csv-linter] Wrote clean CPSC CSV Upload V3 (${recheck.rowCount} rows, 0 commas inside fields): ${outPath}`);
  }

  if (args.brokerSheet) {
    const brokerPath = resolve(args.brokerSheet);
    mkdirSync(dirname(brokerPath), { recursive: true });
    const brokerCsv = exportCustomsBrokerReferenceSheetCsv(batch);
    writeFileSync(brokerPath, brokerCsv, 'utf8');
    console.log(`[cpsc-csv-linter] Wrote 3-Identifier Customs Broker Reference Sheet: ${brokerPath}`);
  }

  return 0;
}

const isDirectRun =
  process.argv[1] &&
  resolve(process.argv[1]).toLowerCase().endsWith('cpsc-csv-linter.mjs');

if (isDirectRun) {
  process.exitCode = runCli();
}
