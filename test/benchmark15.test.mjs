import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  export16Cfr1110Certificates,
  exportCpscRegistryCsvV3,
  exportCustomsBrokerReferenceSheetCsv,
  exportFullCompliancePacket,
  lintCpscBatch,
  lintCpscRecord,
  lookupHtsCpscFlag,
  parseDraftCsvToRecords,
  validateCompiledCpscCsvV3
} from '../src/index.mjs';
import { runCli } from '../bin/cpsc-csv-linter.mjs';

const STANDARD_POC = {
  name: 'Elena Vance, Director of Import Compliance',
  email: 'compliance@northstarimports.example',
  phone: '+1-206-555-0183',
  address: '1420 Fifth Ave, Suite 2200, Seattle, WA 98101'
};

/**
 * 15 Distinct Realistic Importer Benchmark Fixtures (WP-CA1 Day-1 Technical Gate)
 */
const BENCHMARK_15_CASES = [
  {
    id: 'CASE-01',
    name: 'Children ASTM F963 Multi-Lab Wooden Toy Report (SGS ITL 1026 + Intertek ITL 1028)',
    records: [
      {
        primaryProductId: 'TOY-WOOD-TRAIN-01',
        primaryProductIdType: 'SKU',
        newVersionId: '2026Q4-V1',
        certificateType: 'CPC',
        productName: 'NorthStar Deluxe 24-Piece Painted Wooden Train Set, Ages 3+',
        manufacturerId: 'CN-DG-HAPPYKIDS-88',
        manufacturerIsNew: 'Y',
        manufacturerLegalName: 'Dongguan Happy Kids Wooden Toys Co., Ltd.',
        manufacturerStreet1: 'No. 18 Chashan Industrial Rd., Bldg C, Chashan Town',
        manufacturerCity: 'Dongguan',
        manufacturerState: 'Guangdong',
        manufacturerZip: '523380',
        manufacturerCountryCode: 'CN',
        manufactureDate: '10/2026',
        htsCode: '9503.00.0073',
        certifierId: 'CERT-NS-9001',
        labs: [
          {
            legalName: 'SGS-CSTC Standards Technical Services Co., Ltd., Shenzhen Branch',
            citationCodes: 'ASTM F963-23, 16 CFR 1501, CPSIA Sec 101',
            testDate: '10/24/2026'
          },
          {
            legalName: 'Intertek Testing Services Hong Kong, Ltd.',
            citationCodes: '16 CFR Part 1303; 16 CFR 1307; CPSIA 103',
            testDate: '10/27/2026'
          }
        ],
        poc: STANDARD_POC
      }
    ],
    verifyAudit(batch) {
      assert.equal(batch.allValid, true);
      assert.equal(batch.maxLabs, 2);
      assert.equal(batch.results[0].normalized.labs[0].id, '1026');
      assert.equal(batch.results[0].normalized.labs[1].id, '1028');
      assert.equal(
        batch.results[0].normalized.manufacturerLegalName,
        'Dongguan Happy Kids Wooden Toys Co. Ltd.'
      );
    }
  },
  {
    id: 'CASE-02',
    name: 'UL 4200A / 16 CFR 1263 Coin-Battery Keyfob + 16 CFR 1700.15 PPPA Packaging',
    records: [
      {
        primaryProductId: 'FOB-CR2032-PRO',
        primaryProductIdType: 'SKU',
        newVersionId: 'UL4200A-V2',
        certificateType: 'GCC',
        productName: 'SmartEntry CR2032 Bluetooth Keyfob Finder, Matte Slate',
        manufacturerId: 'GLN-6901234500012',
        manufacturerIsNew: 'N',
        manufactureDate: '11/2026',
        htsCode: '8543.70.9860',
        labs: [
          {
            legalName: 'UL Verification Services (Guangzhou) Co., Ltd.',
            citationCodes: 'ANSI/UL 4200A-2023, 16 CFR Part 1263, 16 CFR 1700.15',
            testDate: '11/12/2026'
          }
        ],
        poc: STANDARD_POC
      }
    ],
    verifyAudit(batch) {
      assert.equal(batch.allValid, true);
      assert.equal(batch.results[0].normalized.labs[0].id, '1072');
      assert.equal(
        batch.results[0].normalized.labs[0].citationCodes,
        '16CFR1263;16CFR1700.15'
      );
    }
  },
  {
    id: 'CASE-03',
    name: '16 CFR 1610.1(d) Heavyweight Cotton Wearing Apparel NOL Testing Exclusion',
    records: [
      {
        primaryProductId: 'APP-TEE-6OZ-NVY',
        primaryProductIdType: 'SKU',
        newVersionId: 'FW26-V1',
        certificateType: 'GCC',
        productName: 'Mens 6.1 oz/sq yd Plain-Surface 100% Cotton Crewneck Tee, Navy',
        manufacturerId: 'VN-SAIGON-KNIT-04',
        manufacturerIsNew: 'Y',
        manufacturerLegalName: 'Saigon Precision Knitwear Co., Ltd.',
        manufacturerStreet1: 'Lot B4, Tan Thuan Export Processing Zone, Dist. 7',
        manufacturerCity: 'Ho Chi Minh City',
        manufacturerCountryCode: 'VN',
        manufactureDate: '09/2026',
        htsCode: '6109.10.0012',
        citations: '16 CFR 1610.1(d)(1)',
        poc: STANDARD_POC
      }
    ],
    verifyAudit(batch) {
      assert.equal(batch.allValid, true);
      assert.equal(batch.results[0].normalized.labs[0].type, 'NOL');
      assert.equal(batch.results[0].normalized.labs[0].id, 'N/A');
      assert.equal(batch.results[0].normalized.lastTestDate, 'N/A');
    }
  },
  {
    id: 'CASE-04',
    name: '16 CFR 1303 Lead Paint + 16 CFR 1261 STURDY Bedroom Clothing Storage Furniture',
    records: [
      {
        primaryProductId: 'FURN-DRESSER-6DRW',
        primaryProductIdType: 'MODEL',
        newVersionId: 'STURDY-26B',
        certificateType: 'GCC',
        productName: 'Harbor Oak 6-Drawer Bedroom Dresser, White Lacquer Finish',
        manufacturerId: 'VN-BINHDUONG-WOOD-19',
        manufacturerIsNew: 'Y',
        manufacturerLegalName: 'Mekong Heritage Timber & Furniture, Co., Ltd.',
        manufacturerStreet1: 'Plot C12, VSIP II Industrial Park, Thu Dau Mot',
        manufacturerCity: 'Binh Duong',
        manufacturerZip: '75000',
        manufacturerCountryCode: 'VN',
        manufactureDate: '10/2026',
        htsCode: '9403.50.9045',
        labs: [
          {
            legalName: 'Bureau Veritas Consumer Products Services, Shenzhen',
            citationCodes: '16 CFR Part 1261; 16 CFR Part 1303',
            testDate: '10/19/2026'
          }
        ],
        poc: STANDARD_POC
      }
    ],
    verifyAudit(batch) {
      assert.equal(batch.allValid, true);
      assert.equal(batch.results[0].normalized.labs[0].id, '1015');
      assert.equal(batch.results[0].htsLookup.status, 'Mandatory Flagged');
    }
  },
  {
    id: 'CASE-05',
    name: '16 CFR 1203 Youth Bicycle Helmet CPC (TUV Rheinland ITL 1051)',
    records: [
      {
        primaryProductId: 'HLM-YTH-AERO-SM',
        primaryProductIdType: 'UPC',
        newVersionId: 'YTH-2026-V1',
        certificateType: 'CPC',
        productName: 'TrailGuard Youth Multi-Sport Bicycle Helmet, Ages 5-11, Cobalt',
        manufacturerId: 'CN-HZ-HELMET-302',
        manufacturerIsNew: 'N',
        manufactureDate: '11/2026',
        htsCode: '6506.10.6045',
        labs: [
          {
            legalName: 'TÜV Rheinland (Shenzhen) Co., Ltd.',
            citationCodes: '16 CFR 1203, CPSIA 101, CPSIA 103',
            testDate: '11/14/2026'
          }
        ],
        poc: STANDARD_POC
      }
    ],
    verifyAudit(batch) {
      assert.equal(batch.allValid, true);
      assert.equal(batch.results[0].normalized.labs[0].id, '1051');
      assert.equal(batch.results[0].normalized.certificateType, 'CPC');
    }
  },
  {
    id: 'CASE-06',
    name: '16 CFR 1700.15 PPPA Wintergreen Essential-Oil Scented Candle Tin (Eurofins ITL 1145)',
    records: [
      {
        primaryProductId: 'CNDL-WINT-8OZ',
        primaryProductIdType: 'SKU',
        newVersionId: 'HOLIDAY26-V1',
        certificateType: 'GCC',
        productName: 'Alpine Wintergreen & Pine Soy Candle Tin with Child-Resistant Twist Lid, 8 oz',
        manufacturerId: 'CN-NB-AROMA-77',
        manufacturerIsNew: 'N',
        manufactureDate: '09/2026',
        htsCode: '3406.00.0000',
        labs: [
          {
            legalName: 'Eurofins Product Testing Service (Shenzhen) Co., Ltd.',
            citationCodes: '16 CFR 1700.15',
            testDate: '09/25/2026'
          }
        ],
        poc: STANDARD_POC
      }
    ],
    verifyAudit(batch) {
      assert.equal(batch.allValid, true);
      assert.equal(batch.results[0].normalized.labs[0].id, '1145');
    }
  },
  {
    id: 'CASE-07',
    name: 'January 8 2027 Foreign Trade Zone (FTZ) Type 06 Multi-SKU Weekly Withdrawal Batch',
    records: [
      {
        productUpdate: 'Y',
        newVersionId: 'FTZ-2027W02-A',
        primaryProductId: 'FTZ-PLUSH-BEAR-01',
        primaryProductIdType: 'SKU',
        certificateType: 'CPC',
        productName: 'FTZ Zone 49 Plush Teddy Bear, 12-Inch',
        manufacturerId: 'CN-QD-PLUSH-11',
        manufactureDate: '10/2026',
        htsCode: '9503.00.0073',
        labs: [{ id: '1026', type: 'ITL', citationCodes: '16CFR1250;CPSIA101;CPSIA103', testDate: '10/30/2026' }],
        poc: STANDARD_POC
      },
      {
        productUpdate: 'Y',
        newVersionId: 'FTZ-2027W02-B',
        primaryProductId: 'FTZ-INF-BIB-3PK',
        primaryProductIdType: 'SKU',
        certificateType: 'CPC',
        productName: 'FTZ Zone 49 Organic Cotton Infant Bib 3-Pack',
        manufacturerId: 'CN-QD-PLUSH-11',
        manufactureDate: '10/2026',
        htsCode: '6111.20.6070',
        labs: [{ id: '1029', type: 'ITL', citationCodes: '16CFR1610;CPSIA101;16CFR1501', testDate: '11/02/2026' }],
        poc: STANDARD_POC
      },
      {
        productUpdate: 'Y',
        newVersionId: 'FTZ-2027W02-C',
        primaryProductId: 'FTZ-COAT-RACK-WHT',
        primaryProductIdType: 'SKU',
        certificateType: 'GCC',
        productName: 'FTZ Zone 49 Entryway Painted Wood Coat Rack',
        manufacturerId: 'VN-WOOD-55',
        manufactureDate: '10/2026',
        htsCode: '9403.60.8081',
        labs: [{ id: '1015', type: 'ITL', citationCodes: '16CFR1303', testDate: '11/03/2026' }],
        poc: STANDARD_POC
      }
    ],
    verifyAudit(batch) {
      assert.equal(batch.allValid, true);
      assert.equal(batch.skuCount, 3);
    }
  },
  {
    id: 'CASE-08',
    name: 'January 20 2027 CBP Entry Type 13 International Mail Parcel (Zero Section 321 De Minimis)',
    records: [
      {
        primaryProductId: 'MAIL-CLIP-STAR-6P',
        primaryProductIdType: 'SKU',
        newVersionId: 'ET13-JAN27-V1',
        certificateType: 'CPC',
        productName: 'Direct-Mail Cross-Border Enamel Star Hair Clips for Girls, 6-Pack',
        manufacturerId: 'CN-YW-ACCESSORY-09',
        manufacturerIsNew: 'Y',
        manufacturerLegalName: 'Yiwu Starlight Fashion Accessories, Co., Ltd.',
        manufacturerStreet1: 'No. 412 Chouzhou North Rd., Futian Subdistrict',
        manufacturerCity: 'Yiwu',
        manufacturerCountryCode: 'CN',
        manufactureDate: '11/2026',
        htsCode: '7117.19.9000',
        labs: [
          {
            legalName: 'The Hong Kong Standards and Testing Centre Ltd. (STC Dongguan)',
            citationCodes: '16 CFR 1303; 16 CFR 1501; CPSIA 101; CPSIA 103',
            testDate: '11/22/2026'
          }
        ],
        poc: STANDARD_POC
      }
    ],
    verifyAudit(batch) {
      assert.equal(batch.allValid, true);
      assert.equal(batch.results[0].normalized.labs[0].id, '1038');
    }
  },
  {
    id: 'CASE-09',
    name: 'Excel-Corrupted Dates Auto-Repair (YYYY-MM-DD, Mon-YY, M/D/YY, DD-Mon-YYYY, Serial)',
    records: [
      {
        primaryProductId: 'EXCEL-DATE-SKU-1',
        primaryProductIdType: 'SKU',
        newVersionId: 'DATEFIX-V1',
        certificateType: 'GCC',
        productName: 'Painted Metal Kitchen Step Stool',
        manufacturerId: 'CN-METAL-01',
        manufactureDate: '2026-09-01',
        labs: [{ id: '1026', type: 'ITL', citationCodes: '16CFR1303', testDate: '2026-10-05' }],
        poc: STANDARD_POC
      },
      {
        primaryProductId: 'EXCEL-DATE-SKU-2',
        primaryProductIdType: 'SKU',
        newVersionId: 'DATEFIX-V2',
        certificateType: 'GCC',
        productName: 'Button Battery LED Book Light',
        manufacturerId: 'CN-LIGHT-02',
        manufactureDate: 'Nov-26',
        labs: [{ id: '1072', type: 'ITL', citationCodes: '16CFR1263', testDate: '11/5/26' }],
        poc: STANDARD_POC
      },
      {
        primaryProductId: 'EXCEL-DATE-SKU-3',
        primaryProductIdType: 'SKU',
        newVersionId: 'DATEFIX-V3',
        certificateType: 'GCC',
        productName: 'Multi-Purpose Grill Lighter',
        manufacturerId: 'CN-FLAME-03',
        manufactureDate: '46327',
        labs: [{ id: '1029', type: 'ITL', citationCodes: '16CFR1212', testDate: '18-Nov-2026' }],
        poc: STANDARD_POC
      }
    ],
    verifyAudit(batch) {
      assert.equal(batch.allValid, true);
      assert.equal(batch.results[0].normalized.manufactureDate, '09/2026');
      assert.equal(batch.results[0].normalized.lastTestDate, '10/05/2026');
      assert.equal(batch.results[1].normalized.manufactureDate, '11/2026');
      assert.equal(batch.results[1].normalized.lastTestDate, '11/05/2026');
      assert.match(batch.results[2].normalized.manufactureDate, /^\d{2}\/2026$/);
      assert.equal(batch.results[2].normalized.lastTestDate, '11/18/2026');
    }
  },
  {
    id: 'CASE-10',
    name: 'Comma-Heavy Factory Names, Multi-Clause Addresses, and Quoted RFC-4180 CSV Upload',
    rawDraftCsv: [
      'Product Update,New Version ID,Primary Product ID,Primary Product ID Type,Certificate Type,Product Name (Model),Manufacturer GLN --or-- Manufacturer Alternate ID,Manufacturer Is New?,Manufacturer Legal Name,Manufacturer Street Address 1,Manufacturer City,Manufacturer Country Code,Manufacture Date,Lab 1 Type,Lab 1 ID,Lab 1 Citation Codes,Last Test Date,Point of Contact (POC) for Test Result Records',
      'N,V1-2026,COMMA-TEST-01,SKU,CPC,"Deluxe Building Blocks, 100-Pc Set, Pastel",MFG-SZ-991,Y,"Shenzhen Toy Co., Ltd.","Suite 400, Bldg B, No. 99 Qianhai Rd., Nanshan","Shenzhen, GD",CN,10/2026,ITL,1026,"16CFR1250, 16CFR1303, 16CFR1501",10/29/2026,"Marcus Reed | mreed@blockco.example | +1-512-555-0148 | 500 W 2nd St, Suite 1900, Austin, TX 78701"'
    ].join('\n'),
    verifyAudit(batch) {
      assert.equal(batch.allValid, true);
      assert.ok(batch.commasRemoved >= 8, `Expected >=8 commas stripped, got ${batch.commasRemoved}`);
      assert.equal(batch.results[0].normalized.manufacturerLegalName, 'Shenzhen Toy Co. Ltd.');
      assert.equal(
        batch.results[0].normalized.manufacturerStreet1,
        'Suite 400 Bldg B No. 99 Qianhai Rd. Nanshan'
      );
      assert.equal(batch.results[0].normalized.labs[0].citationCodes, '16CFR1250;16CFR1303;16CFR1501');
    }
  },
  {
    id: 'CASE-11',
    name: 'Over-Length 28-Char Amazon FBA SKU Auto-Flagging & Deterministic <=19-Char Compaction',
    rawPreResolutionRecord: {
      primaryProductId: 'FBA-KIDS-SCOOTER-2026-BLU-XL', // 28 chars (> 19 max)
      newVersionId: 'VERSION-2026-BATCH-0094-REV2', // 28 chars (> 19 max)
      primaryProductIdType: 'SKU',
      certificateType: 'CPC',
      productName: 'Foldable 3-Wheel Kick Scooter for Kids',
      manufacturerId: 'CN-SCOOT-88',
      manufactureDate: '11/2026',
      labs: [{ id: '1026', type: 'ITL', citationCodes: '16CFR1250;CPSIA101;16CFR1303', testDate: '11/10/2026' }],
      poc: STANDARD_POC
    },
    compileWithAutoCompact: true,
    verifyPreFlightAndCompiled(preFlight, compiledBatch) {
      // 1. Must auto-flag over-length 28-char IDs during pre-flight without silent truncation
      assert.equal(preFlight.valid, false);
      const skuErr = preFlight.errors.find((e) => e.code === 'PRIMARY_PRODUCT_ID_TOO_LONG');
      const verErr = preFlight.errors.find((e) => e.code === 'NEW_VERSION_ID_TOO_LONG');
      assert.ok(skuErr, 'Expected PRIMARY_PRODUCT_ID_TOO_LONG flag on 28-char SKU');
      assert.ok(verErr, 'Expected NEW_VERSION_ID_TOO_LONG flag on 28-char Version ID');
      assert.ok(skuErr.suggestedValue.length <= 19);
      assert.throws(() => exportCpscRegistryCsvV3([this.rawPreResolutionRecord]));

      // 2. Once user accepts compaction in grid / CLI (--auto-compact-ids), compiles cleanly
      assert.equal(compiledBatch.allValid, true);
      assert.ok(compiledBatch.results[0].normalized.primaryProductId.length <= 19);
      assert.ok(compiledBatch.results[0].normalized.newVersionId.length <= 19);
    }
  },
  {
    id: 'CASE-12',
    name: 'Missing Point of Contact (POC) Phone Detection & Human-in-the-Loop Grid Resolution',
    rawPreResolutionRecord: {
      primaryProductId: 'KITCH-MUG-PNT-04',
      primaryProductIdType: 'SKU',
      newVersionId: 'V1',
      certificateType: 'GCC',
      productName: 'Hand-Painted Ceramic Campfire Mug, 14 oz',
      manufacturerId: 'CN-CERAMIC-21',
      manufactureDate: '10/2026',
      htsCode: '7323.93.0060',
      labs: [{ id: '1029', type: 'ITL', citationCodes: '16CFR1303', testDate: '10/21/2026' }],
      poc: {
        name: 'claire bennett',
        email: 'claire@campfiregoods.example',
        phone: '', // Missing POC phone!
        address: '800 Market St, Suite 400, Portland, OR 97205'
      }
    },
    resolvedGridPatch: {
      poc: {
        name: 'Claire Bennett',
        email: 'claire@campfiregoods.example',
        phone: '+1-503-555-0194',
        address: '800 Market St, Suite 400, Portland, OR 97205'
      }
    },
    verifyPreFlightAndCompiled(preFlight, compiledBatch) {
      assert.equal(preFlight.valid, false);
      assert.ok(
        preFlight.errors.some((e) => e.code === 'MISSING_POC_PHONE'),
        'Expected MISSING_POC_PHONE detection when POC phone is omitted'
      );
      assert.throws(() => exportCpscRegistryCsvV3([this.rawPreResolutionRecord]));
      assert.equal(compiledBatch.allValid, true);
    }
  },
  {
    id: 'CASE-13',
    name: '16 CFR 1219 Durable Infant Full-Size Baby Crib CPC (TUV SUD ITL 1063)',
    records: [
      {
        primaryProductId: 'CRIB-OAK-CONV-4N1',
        primaryProductIdType: 'GTIN',
        newVersionId: 'CRIB26-V1',
        certificateType: 'CPC',
        productName: 'Willowbrook 4-in-1 Convertible Full-Size Baby Crib, Natural Ash',
        manufacturerId: 'VN-CRIB-CRAFT-02',
        manufacturerIsNew: 'N',
        manufactureDate: '10/2026',
        htsCode: '9403.89.6003',
        labs: [
          {
            legalName: 'TÜV SÜD Certification and Testing (China) Co., Ltd. Shenzhen Branch',
            citationCodes: '16 CFR 1219; 16 CFR 1303; 16 CFR 1307; CPSIA 101; CPSIA 103',
            testDate: '10/28/2026'
          }
        ],
        poc: STANDARD_POC
      }
    ],
    verifyAudit(batch) {
      assert.equal(batch.allValid, true);
      assert.equal(batch.results[0].normalized.labs[0].id, '1063');
    }
  },
  {
    id: 'CASE-14',
    name: '16 CFR 1512 Adult Commuter Bicycle with Contingent New General Lab (Lab 1 Type = LAB)',
    records: [
      {
        primaryProductId: 'BIKE-COMMUTE-700C',
        primaryProductIdType: 'SKU',
        newVersionId: '2027MY-V1',
        certificateType: 'GCC',
        productName: 'MetroStride 700c Aluminum 8-Speed Adult Commuter Bicycle',
        manufacturerId: 'TW-TAICHUNG-CYCLE-07',
        manufacturerIsNew: 'N',
        manufactureDate: '11/2026',
        htsCode: '8712.00.1510',
        labs: [
          {
            type: 'LAB',
            id: 'TW-CYCLELAB-ISO17025',
            isNew: 'Y',
            legalName: 'Taichung Precision Mobility Test Center, Co., Ltd.',
            streetAddress1: 'No. 66 Gongye 28th Rd., Xitun Dist.',
            city: 'Taichung',
            postalCode: '40768',
            countryCode: 'TW',
            phone: '+886-4-23590000',
            citationCodes: '16 CFR 1512; 16 CFR 1303',
            testDate: '11/19/2026'
          }
        ],
        poc: STANDARD_POC
      }
    ],
    verifyAudit(batch) {
      assert.equal(batch.allValid, true);
      assert.equal(batch.results[0].normalized.labs[0].type, 'LAB');
      assert.equal(batch.results[0].normalized.labs[0].isNew, 'Y');

      // Also prove that a CPC trying to use non-ITL general LAB is strictly blocked
      const illegalCpcWithGeneralLab = lintCpscRecord({
        ...this.records[0],
        certificateType: 'CPC',
        labs: [{ ...this.records[0].labs[0], citationCodes: '16CFR1250' }]
      });
      assert.equal(illegalCpcWithGeneralLab.valid, false);
      assert.ok(illegalCpcWithGeneralLab.errors.some((e) => e.code === 'CPC_REQUIRES_ITL_OR_NOL'));
    }
  },
  {
    id: 'CASE-15',
    name: 'Mixed Sharp Points/Edges ITL (QIMA 1182) + Exempt Polyester Plush NOL with UTF-8 BOM & Example Row Stripping',
    rawDraftCsv:
      '\uFEFF' +
      [
        'Product Update,New Version ID,Primary Product ID,Primary Product ID Type,Certificate Type,Product Name (Model),Manufacturer GLN --or-- Manufacturer Alternate ID,Manufacture Date,Lab 1 Type,Lab 1 ID,Lab 1 Citation Codes,Lab 1 Test Date,Lab 2 Type,Lab 2 ID,Lab 2 Citation Codes,Lab 2 Test Date,Last Test Date,Point of Contact (POC) for Test Result Records',
        'N,EXAMPLE-V1,SAMPLE-SKU,SKU,GCC,"Example Company, LLC Sample Product",EXAMPLE-MFG,01/2026,ITL,1001,16CFR1303,01/15/2026,,,,,01/15/2026,"Example Company LLC | test@example.com | 800-555-0100 | 123 Example St"',
        'N,PLUSH-OWL-V1,TOY-OWL-PLUSH-9IN,SKU,CPC,"Moonbeam 9-Inch Polyester Plush Owl with Plastic Eyes",CN-YANGZHOU-TOY-44,11/2026,ITL,QIMA Hong Kong,"16 CFR 1250, 16 CFR 1500.48, 16 CFR 1500.49",2026-11-20,NOL,N/A,16 CFR 1610.1(d),N/A,2026-11-20,"Elena Vance | compliance@northstarimports.example | +1-206-555-0183 | 1420 Fifth Ave, Suite 2200, Seattle, WA 98101"'
      ].join('\n'),
    verifyAudit(batch, intakeTransformations) {
      assert.equal(batch.allValid, true);
      assert.equal(batch.skuCount, 1, 'CPSC template example row must be stripped automatically');
      assert.ok(intakeTransformations.some((t) => t.rule === 'STRIPPED_UTF8_BOM'));
      assert.ok(intakeTransformations.some((t) => t.rule === 'STRIPPED_TEMPLATE_EXAMPLE_ROW'));
      assert.equal(batch.results[0].normalized.labs[0].id, '1182');
      assert.equal(batch.results[0].normalized.labs[1].type, 'NOL');
    }
  }
];

test('WP-CA1 15-Case Deterministic CPSC CSV Upload V3 Benchmark Gate (15/15 strict re-validation)', async (t) => {
  const compiledCsvOutputs = [];

  for (const benchCase of BENCHMARK_15_CASES) {
    await t.test(`${benchCase.id}: ${benchCase.name}`, () => {
      let batch;
      let intakeTransformations = [];

      if (benchCase.rawDraftCsv) {
        const parsed = parseDraftCsvToRecords(benchCase.rawDraftCsv);
        intakeTransformations = parsed.intakeTransformations;
        batch = lintCpscBatch(parsed.records);
        benchCase.verifyAudit(batch, intakeTransformations);
      } else if (benchCase.rawPreResolutionRecord) {
        const preFlight = lintCpscRecord(benchCase.rawPreResolutionRecord);
        if (benchCase.compileWithAutoCompact) {
          batch = lintCpscBatch([benchCase.rawPreResolutionRecord], {
            applySuggestedIdCompaction: true
          });
        } else {
          batch = lintCpscBatch([
            {
              ...benchCase.rawPreResolutionRecord,
              ...benchCase.resolvedGridPatch
            }
          ]);
        }
        benchCase.verifyPreFlightAndCompiled(preFlight, batch);
      } else {
        batch = lintCpscBatch(benchCase.records);
        benchCase.verifyAudit(batch);
      }

      const compiledCsv = exportCpscRegistryCsvV3(batch);
      const strictValidation = validateCompiledCpscCsvV3(compiledCsv);

      assert.equal(
        strictValidation.valid,
        true,
        `${benchCase.id} failed strict CPSC V3 re-validation: ${strictValidation.errors.join('; ')}`
      );
      assert.equal(strictValidation.internalCommaErrors, 0);
      assert.equal(strictValidation.dateFormatErrors, 0);
      assert.equal(strictValidation.columnShiftErrors, 0);
      assert.equal(compiledCsv.charCodeAt(0) !== 0xfeff, true, 'Must not contain UTF-8 BOM');
      assert.equal(compiledCsv.includes('"'), false, 'Must not contain RFC-4180 quote-escaped commas');

      compiledCsvOutputs.push({ id: benchCase.id, strictValidation, compiledCsv, batch });
    });
  }

  assert.equal(compiledCsvOutputs.length, 15, 'All 15 benchmark fixtures must execute and pass');
});

test('Exporters: 16 CFR 1110.11 7-Element Certificates, 3-ID Broker Sheet, and ZIP Packet', () => {
  const batch = lintCpscBatch(BENCHMARK_15_CASES[0].records);
  const packet = exportFullCompliancePacket(batch);

  // Verify 16 CFR 1110.11 7 statutory elements in HTML & Markdown
  assert.equal(packet.certificates.length, 1);
  const cert = packet.certificates[0];
  for (let el = 1; el <= 7; el += 1) {
    assert.match(cert.markdown, new RegExp(`16 CFR § 1110\\.11\\(a\\)\\(${el}\\)`));
    assert.match(cert.html, new RegExp(`16 CFR § 1110\\.11\\(a\\)\\(${el}\\)`));
  }
  assert.match(cert.html, /16 CFR § 1110\.15/);

  // Verify 3-ID Customs Broker Reference Sheet columns & zero internal commas
  const brokerLines = packet.brokerSheetCsv.trim().split('\n');
  assert.equal(
    brokerLines[0],
    'SKU,HTS_Code,Cert_Type,Certifier_ID,Primary_Product_ID,Version_ID,ACE_Filing_Instruction'
  );
  assert.equal(brokerLines[1].split(',').length, 7);

  // Verify pure-Node ZIP magic bytes (PK\x03\x04) and embedded filenames
  assert.equal(packet.zipBuffer.subarray(0, 4).toString('binary'), 'PK\x03\x04');
  const zipAscii = packet.zipBuffer.toString('utf8');
  assert.ok(zipAscii.includes('CPSC_Product_Registry_Upload_V3.csv'));
  assert.ok(zipAscii.includes('Customs_Broker_Reference_Sheet.csv'));
  assert.ok(zipAscii.includes('Certificates_16CFR1110/TOY-WOOD-TRAIN-01_CPC.html'));
});

test('CLI & HTS Lookup: --hts-check, --input, --output, and --broker-sheet', () => {
  const htsToy = lookupHtsCpscFlag('9503.00.0073');
  assert.equal(htsToy.status, 'Mandatory Flagged');
  assert.equal(htsToy.recommendedCertType, 'CPC');

  const htsSteel = lookupHtsCpscFlag('7323.93.0060');
  assert.equal(htsSteel.status, 'Check Scope / Disclaim Eligible');

  const tempDir = mkdtempSync(join(tmpdir(), 'certifyace-cli-'));
  try {
    const inputJson = join(tempDir, 'input.json');
    const outCsv = join(tempDir, 'CPSC_Product_Registry_Upload_V3.csv');
    const outBroker = join(tempDir, 'Customs_Broker_Reference_Sheet.csv');

    writeFileSync(inputJson, JSON.stringify(BENCHMARK_15_CASES[1].records, null, 2), 'utf8');
    const exitCode = runCli([
      '--input',
      inputJson,
      '--output',
      outCsv,
      '--broker-sheet',
      outBroker,
      '--hts-check',
      '8543.70.9860'
    ]);

    assert.equal(exitCode, 0);
    const writtenCsv = readFileSync(outCsv, 'utf8');
    const recheck = validateCompiledCpscCsvV3(writtenCsv);
    assert.equal(recheck.valid, true);
    const writtenBroker = readFileSync(outBroker, 'utf8');
    assert.match(writtenBroker, /FOB-CR2032-PRO/);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
});
