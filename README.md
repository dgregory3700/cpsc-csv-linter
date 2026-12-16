# `cpsc-csv-linter` — CPSC Product Registry CSV Upload V3 Validator & Broker Sheet Compiler

Zero-dependency Node.js / ESM rule engine and CLI implementing the parser rules in the U.S. Consumer Product Safety Commission's **`User Guide for CSV Upload V3`** (`16 CFR Part 1110` eFiling Product Registry), September 2026 Citation & Testing Exception Codes, and September 2026 HTS eFiling Flag List.

> **Need automated extraction from 20-to-60-page SGS, Intertek, TÜV, Bureau Veritas, Eurofins, or UL lab-report PDFs?**  
> Drop your lab PDFs or messy draft spreadsheets into **[CertifyACE (`https://certifyace.dueltech.io`)](https://certifyace.dueltech.io)** to extract fields into an interactive verification grid and download your `CPSC_Product_Registry_Upload_V3.csv`, `16 CFR § 1110.11` GCC/CPC certificates, and 3-Identifier Customs Broker Reference Sheet.

---

## Why Standard RFC-4180 CSV Exporters Fail CPSC Product Registry Upload V3

Unlike standard CSV parsers that respect quoted commas (`"Shenzhen Toy Co., Ltd."`), CPSC's `User Guide for CSV Upload V3` explicitly warns:

1. **Zero Internal Commas Allowed:** Including a comma anywhere inside a company name, factory address, citation list, or Point of Contact cell shifts columns and causes upload errors—even when wrapped in RFC-4180 double quotes.
2. **Split Date Formats (Silent Excel Corruption):** `Manufacture Date` must be strict `MM/CCYY` (e.g., `11/2026`), whereas `Last Test Date` must be strict `MM/DD/CCYY` (e.g., `11/18/2026`). Opening a CSV in Excel silently reformats `11/2026` into `Nov-26` or `2026-11-01`.
3. **Strict Character Caps:** `Primary Product ID <= 19` chars, `New Version ID <= 19` chars, `Manufacturer GLN / Alternate ID <= 50` chars, `Address Lines <= 100` chars, `Postal / Zip <= 10` chars, and `Product Name (Model) <= 250` chars.
4. **Testing Exclusions Require Synthetic `NOL` Rows:** Products relying on a statutory testing exclusion (such as `16CFR1610.1(d)` plain-surface fabrics weighing `>= 2.6 oz/sq yd`) still require eFiling and must populate `Lab 1 Type = NOL`.
5. **Registry-to-Broker 3-ID Gap:** CPSC's Product Registry does not auto-sync with customs brokers' ABI software. Importers must hand their broker `Certifier ID`, `Primary Product ID`, and `Version ID` for CBP ACE PGA Reference Message Set entry ahead of the **January 8, 2027 Foreign Trade Zone (FTZ)** and **January 20, 2027 CBP Entry Type 13 International Mail** compliance deadlines.

---

## Zero-Install CLI & Package Usage

```bash
# Run directly via npx from GitHub (zero global install needed):
npx github:dgregory3700/cpsc-csv-linter --hts-check 9503.00.0073

# Or install in a Node.js (>=20) project:
npm install github:dgregory3700/cpsc-csv-linter

# 1. Check whether a 10-digit HTS code is flagged for CPSC eFiling
node ./bin/cpsc-csv-linter.mjs --hts-check 9503.00.0073

# 2. Validate & sanitize a draft CSV or JSON batch into CPSC CSV V3 + Customs Broker Reference Sheet
node ./bin/cpsc-csv-linter.mjs \
  --input ./draft-certificates.csv \
  --output ./CPSC_Product_Registry_Upload_V3.csv \
  --broker-sheet ./Customs_Broker_Reference_Sheet.csv
```

---

## Programmatic ESM API

```js
import {
  lintCpscBatch,
  exportCpscRegistryCsvV3,
  export16Cfr1110Certificates,
  exportCustomsBrokerReferenceSheetCsv,
  validateCompiledCpscCsvV3,
  lookupHtsCpscFlag
} from 'cpsc-csv-linter';

const hts = lookupHtsCpscFlag('6109.10.0012');
// => { status: 'Mandatory Flagged', flagCode: 'CP1', likelyCitations: ['16CFR1610', '16CFR1610.1(d)'], ... }

const batch = lintCpscBatch([
  {
    primaryProductId: 'TEE-HVY-BLK-L',
    primaryProductIdType: 'SKU',
    certificateType: 'GCC',
    productName: 'Adult Heavyweight 6.1 oz Cotton T-Shirt, Black',
    manufacturerId: 'VN-GARMENT-004',
    manufacturerIsNew: 'Y',
    manufacturerLegalName: 'Saigon Knitwear Co., Ltd.',
    manufacturerStreet1: 'Lot B2, Tan Thuan EPZ, District 7',
    manufacturerCity: 'Ho Chi Minh City',
    manufacturerCountryCode: 'VN',
    manufactureDate: '2026-10-01', // Auto-repaired to 10/2026
    citations: '16 CFR 1610.1(d)', // Auto-synthesizes Lab 1 Type = NOL
    poc: {
      name: 'Maya Lin',
      email: 'compliance@pacifictees.example',
      phone: '+1-415-555-0142',
      address: '450 Mission St, Ste 300, San Francisco, CA 94105'
    },
    htsCode: '6109.10.0012'
  }
]);

const csvV3 = exportCpscRegistryCsvV3(batch);
const recheck = validateCompiledCpscCsvV3(csvV3);
// recheck.valid === true, recheck.internalCommaErrors === 0, recheck.columnShiftErrors === 0
```

---

## Legal Notice (`16 CFR § 1110.15`)

`cpsc-csv-linter` is a deterministic data-formatting utility, not customs brokerage or legal counsel. Under `16 CFR § 1110.15`, only the importer of record or domestic manufacturer can certify a General Certificate of Conformity (GCC) or Children's Product Certificate (CPC) inside their own CPSC Business Account after verifying every field against original test records.

## License

MIT © 2026 DuelTech
