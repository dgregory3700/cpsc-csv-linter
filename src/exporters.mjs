/**
 * CPSC Product Registry CSV Upload V3, 16 CFR 1110.11 7-Element Certificate,
 * and 3-Identifier Customs Broker Reference Sheet Exporters.
 */

import { crc32 } from 'node:zlib';
import { CPSC_CITATION_CODES, buildCpscV3HeaderList } from './cpscTables.mjs';
import { lintCpscBatch, sanitizeNoCommas } from './linter.mjs';

function ensureLintedBatch(batchOrRecords, options = {}) {
  const batch = Array.isArray(batchOrRecords)
    ? lintCpscBatch(batchOrRecords, options)
    : batchOrRecords;

  if (options.strict !== false && !batch.allValid) {
    const summary = batch.results
      .flatMap((r) => r.errors.map((e) => `Row ${r.rowIndex} [${e.code}] ${e.field}: ${e.message}`))
      .join('; ');
    throw new Error(`Cannot export CPSC CSV v3 with unresolved errors: ${summary}`);
  }
  return batch;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Exports UTF-8 (no BOM, zero internal commas, example rows stripped)
 * CPSC_Product_Registry_Upload_V3.csv string.
 *
 * @param {object | Array<object>} batchOrRecords
 * @param {object} [options]
 * @returns {string}
 */
export function exportCpscRegistryCsvV3(batchOrRecords, options = {}) {
  const batch = ensureLintedBatch(batchOrRecords, options);
  const headers = buildCpscV3HeaderList(batch.maxLabs);
  const lines = [headers.join(',')];

  for (const item of batch.results) {
    const n = item.normalized;
    const rowCells = [
      n.productUpdate,
      n.newVersionId,
      n.primaryProductId,
      n.primaryProductIdType,
      n.certificateType,
      n.productName,
      n.manufacturerId,
      n.manufacturerIsNew,
      n.manufacturerLegalName,
      n.manufacturerStreet1,
      n.manufacturerStreet2,
      n.manufacturerCity,
      n.manufacturerState,
      n.manufacturerZip,
      n.manufacturerCountry,
      n.manufacturerEmail,
      n.manufacturerPhone,
      n.manufactureDate,
      n.manufactureCity,
      n.manufactureCountry
    ];

    for (let i = 0; i < batch.maxLabs; i += 1) {
      const lab = n.labs[i];
      if (lab) {
        rowCells.push(
          lab.type,
          lab.id,
          lab.isNew,
          lab.legalName,
          lab.streetAddress1,
          lab.city,
          lab.stateProvince,
          lab.postalCode,
          lab.countryCode,
          lab.phone,
          lab.citationCodes,
          lab.testDate
        );
      } else {
        rowCells.push('', '', '', '', '', '', '', '', '', '', '', '');
      }
    }

    rowCells.push(n.lastTestDate, n.combinedPoc);

    // Final hard guarantee: strip any stray comma or double quote in every cell
    const safeLine = rowCells.map((cell) => sanitizeNoCommas(cell)).join(',');
    lines.push(safeLine);
  }

  return `${lines.join('\n')}\n`;
}

/**
 * Exports formatted 16 CFR 1110.11 7-element GCC / CPC compliance certificates
 * in both HTML and Markdown per SKU.
 *
 * @param {object | Array<object>} batchOrRecords
 * @param {object} [options]
 * @returns {Array<{ sku: string, certificateType: string, markdown: string, html: string }>}
 */
export function export16Cfr1110Certificates(batchOrRecords, options = {}) {
  const batch = ensureLintedBatch(batchOrRecords, options);

  return batch.results.map((item) => {
    const n = item.normalized;
    const fullTitle =
      n.certificateType === 'CPC'
        ? "Children's Product Certificate (CPC) — 16 CFR Part 1110"
        : 'General Certificate of Conformity (GCC) — 16 CFR Part 1110';

    const allCodes = [...new Set(n.labs.flatMap((l) => l.citationList))];
    const citationLines = allCodes.map((code) => {
      const meta = CPSC_CITATION_CODES[code];
      return meta ? `${meta.cfrReference}: ${meta.title}` : code;
    });

    const testDatesAndPlaces = n.labs.map((lab, idx) => {
      if (lab.type === 'NOL') {
        return `Lab ${idx + 1} (NOL Testing Exclusion): Exempt from third-party testing under ${lab.citationCodes}`;
      }
      const place = [lab.city, lab.countryCode].filter(Boolean).join(' ');
      return `Lab ${idx + 1}: Tested ${lab.testDate} at ${place || 'Accredited Facility'}`;
    });

    const labIdentifications = n.labs.map((lab, idx) => {
      if (lab.type === 'NOL') {
        return `Lab ${idx + 1}: Statutory Testing Exclusion (NOL) — ${lab.citationCodes}`;
      }
      const addr = [lab.streetAddress1, lab.city, lab.stateProvince, lab.postalCode, lab.countryCode]
        .filter(Boolean)
        .join(' ');
      return `Lab ${idx + 1} (${lab.type} ID: ${lab.id}): ${lab.legalName || 'Testing Laboratory'}${addr ? ` — ${addr}` : ''}${lab.phone ? ` — Tel: ${lab.phone}` : ''}`;
    });

    const mfgPlace = [n.manufacturerLegalName, n.manufactureCity, n.manufactureCountry]
      .filter(Boolean)
      .join(' ');

    const markdown = [
      `# ${fullTitle}`,
      '',
      `> **16 CFR § 1110.15 Self-Certification Notice:** Prepared via CertifyACE formatting software. Under 16 CFR § 1110.15, only the importer of record or domestic manufacturer certifies this certificate inside their CPSC Business Account.`,
      '',
      `## 1. Identification of the Product Covered by This Certificate (16 CFR § 1110.11(a)(1))`,
      `- **Product Name / Model:** ${n.productName}`,
      `- **Primary Product ID (${n.primaryProductIdType}):** ${n.primaryProductId}`,
      `- **CPSC Registry Version ID:** ${n.newVersionId}`,
      `- **HTSUS Classification:** ${n.htsCode || 'See Customs Entry Summary'}`,
      '',
      `## 2. Citation to Each CPSC Consumer Product Safety Rule (16 CFR § 1110.11(a)(2))`,
      ...citationLines.map((line) => `- ${line}`),
      '',
      `## 3. Importer or Domestic Manufacturer Certifying Compliance (16 CFR § 1110.11(a)(3))`,
      `- **Certifying Party:** ${n.certifierName}`,
      `- **CPSC Business Account / Certifier ID:** ${n.certifierId}`,
      `- **Address:** ${n.certifierAddress}`,
      `- **Telephone / Email:** ${n.poc.phone} | ${n.poc.email}`,
      '',
      `## 4. Contact Information for Individual Maintaining Test Records (16 CFR § 1110.11(a)(4))`,
      `- **Name:** ${n.poc.name}`,
      `- **Email:** ${n.poc.email}`,
      `- **Phone:** ${n.poc.phone}`,
      `- **Mailing Address:** ${n.poc.address}`,
      '',
      `## 5. Date and Place Where This Product Was Manufactured (16 CFR § 1110.11(a)(5))`,
      `- **Manufacture Date (MM/CCYY):** ${n.manufactureDate}`,
      `- **Place of Manufacture:** ${mfgPlace} (Manufacturer ID: ${n.manufacturerId})`,
      '',
      `## 6. Date(s) and Place(s) of Compliance Testing (16 CFR § 1110.11(a)(6))`,
      `- **Last Test Date:** ${n.lastTestDate}`,
      ...testDatesAndPlaces.map((line) => `- ${line}`),
      '',
      `## 7. Third-Party CPSC-Accepted Laboratory / Testing Facility (16 CFR § 1110.11(a)(7))`,
      ...labIdentifications.map((line) => `- ${line}`),
      ''
    ].join('\n');

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(fullTitle)} — ${escapeHtml(n.primaryProductId)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; max-width: 840px; margin: 24px auto; padding: 24px; line-height: 1.5; }
    .cert-box { border: 2px solid #1e293b; border-radius: 8px; padding: 24px; }
    h1 { font-size: 20px; margin: 0 0 8px 0; color: #0f172a; }
    .notice { background: #fef3c7; border-left: 4px solid #d97706; padding: 10px 14px; font-size: 13px; margin-bottom: 18px; }
    .element { border-top: 1px solid #cbd5e1; padding: 12px 0; }
    .element h2 { font-size: 14px; text-transform: uppercase; letter-spacing: 0.03em; color: #334155; margin: 0 0 6px 0; }
    .element p, .element li { font-size: 14px; margin: 4px 0; }
    ul { margin: 4px 0 0 18px; padding: 0; }
  </style>
</head>
<body>
  <div class="cert-box">
    <h1>${escapeHtml(fullTitle)}</h1>
    <div class="notice">
      <strong>16 CFR § 1110.15 Notice:</strong> Formatted from importer-verified laboratory records. Under 16 CFR § 1110.15, the importer of record or domestic manufacturer certifies this record in their CPSC Product Registry Business Account.
    </div>
    <div class="element">
      <h2>1. Product Identification (16 CFR § 1110.11(a)(1))</h2>
      <p><strong>Product Name (Model):</strong> ${escapeHtml(n.productName)}</p>
      <p><strong>Primary Product ID (${escapeHtml(n.primaryProductIdType)}):</strong> ${escapeHtml(n.primaryProductId)} &nbsp;|&nbsp; <strong>Version ID:</strong> ${escapeHtml(n.newVersionId)} &nbsp;|&nbsp; <strong>HTS:</strong> ${escapeHtml(n.htsCode || 'N/A')}</p>
    </div>
    <div class="element">
      <h2>2. Applicable CPSC Safety Rules &amp; Citations (16 CFR § 1110.11(a)(2))</h2>
      <ul>${citationLines.map((c) => `<li>${escapeHtml(c)}</li>`).join('')}</ul>
    </div>
    <div class="element">
      <h2>3. Certifying Importer or Domestic Manufacturer (16 CFR § 1110.11(a)(3))</h2>
      <p><strong>Entity:</strong> ${escapeHtml(n.certifierName)} (Certifier ID: ${escapeHtml(n.certifierId)})</p>
      <p><strong>Address &amp; Contact:</strong> ${escapeHtml(n.certifierAddress)} &nbsp;|&nbsp; ${escapeHtml(n.poc.phone)} &nbsp;|&nbsp; ${escapeHtml(n.poc.email)}</p>
    </div>
    <div class="element">
      <h2>4. Point of Contact Maintaining Test Records (16 CFR § 1110.11(a)(4))</h2>
      <p>${escapeHtml(n.poc.name)} &nbsp;|&nbsp; ${escapeHtml(n.poc.email)} &nbsp;|&nbsp; ${escapeHtml(n.poc.phone)} &nbsp;|&nbsp; ${escapeHtml(n.poc.address)}</p>
    </div>
    <div class="element">
      <h2>5. Manufacture Date &amp; Place (16 CFR § 1110.11(a)(5))</h2>
      <p><strong>Manufacture Date:</strong> ${escapeHtml(n.manufactureDate)} &nbsp;|&nbsp; <strong>Location:</strong> ${escapeHtml(mfgPlace)} (ID: ${escapeHtml(n.manufacturerId)})</p>
    </div>
    <div class="element">
      <h2>6. Compliance Testing Date(s) &amp; Place(s) (16 CFR § 1110.11(a)(6))</h2>
      <p><strong>Last Test Date:</strong> ${escapeHtml(n.lastTestDate)}</p>
      <ul>${testDatesAndPlaces.map((d) => `<li>${escapeHtml(d)}</li>`).join('')}</ul>
    </div>
    <div class="element">
      <h2>7. Third-Party CPSC-Accepted Lab / Testing Facility (16 CFR § 1110.11(a)(7))</h2>
      <ul>${labIdentifications.map((l) => `<li>${escapeHtml(l)}</li>`).join('')}</ul>
    </div>
  </div>
</body>
</html>`;

    return {
      sku: n.primaryProductId,
      certificateType: n.certificateType,
      markdown,
      html
    };
  });
}

/**
 * Exports the 3-Identifier Customs_Broker_Reference_Sheet.csv for CBP ACE PGA Message Set filing.
 * Exact columns: SKU,HTS_Code,Cert_Type,Certifier_ID,Primary_Product_ID,Version_ID,ACE_Filing_Instruction
 *
 * @param {object | Array<object>} batchOrRecords
 * @param {object} [options]
 * @returns {string}
 */
export function exportCustomsBrokerReferenceSheetCsv(batchOrRecords, options = {}) {
  const batch = ensureLintedBatch(batchOrRecords, options);
  const headers = [
    'SKU',
    'HTS_Code',
    'Cert_Type',
    'Certifier_ID',
    'Primary_Product_ID',
    'Version_ID',
    'ACE_Filing_Instruction'
  ];

  const lines = [headers.join(',')];
  for (const item of batch.results) {
    const n = item.normalized;
    const instruction =
      `File CPSC PGA Reference Message Set in CBP ACE using Certifier_ID=${n.certifierId} ` +
      `Primary_Product_ID=${n.primaryProductId} and Version_ID=${n.newVersionId} after importer clicks Certify in CPSC Product Registry`;

    const row = [
      sanitizeNoCommas(n.primaryProductId),
      sanitizeNoCommas(n.htsCode || 'VERIFY-10-DIGIT-HTS'),
      sanitizeNoCommas(n.certificateType),
      sanitizeNoCommas(n.certifierId),
      sanitizeNoCommas(n.primaryProductId),
      sanitizeNoCommas(n.newVersionId),
      sanitizeNoCommas(instruction)
    ];
    lines.push(row.join(','));
  }

  return `${lines.join('\n')}\n`;
}

/**
 * Pure Node.js zero-dependency ZIP archive writer (STORE method 0 with standard CRC-32)
 * for delivering downloadable .zip compliance packets from CLI or Vercel API routes.
 *
 * @param {Array<{ name: string, content: string | Buffer }>} files
 * @returns {Buffer}
 */
export function buildStoreZipBuffer(files) {
  const localChunks = [];
  const centralChunks = [];
  let offset = 0;

  for (const file of files) {
    const nameBuf = Buffer.from(file.name, 'utf8');
    const dataBuf = Buffer.isBuffer(file.content)
      ? file.content
      : Buffer.from(String(file.content), 'utf8');
    const crc = crc32(dataBuf) >>> 0;

    // Local file header (30 bytes + filename)
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // signature
    localHeader.writeUInt16LE(20, 4); // version needed
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 flag
    localHeader.writeUInt16LE(0, 8); // method 0 = STORE
    localHeader.writeUInt16LE(0, 10); // mod time
    localHeader.writeUInt16LE(0x598b, 12); // mod date (2026-12-11)
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(dataBuf.length, 18); // compressed size
    localHeader.writeUInt32LE(dataBuf.length, 22); // uncompressed size
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28); // extra len

    localChunks.push(localHeader, nameBuf, dataBuf);

    // Central directory header (46 bytes + filename)
    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0); // signature
    centralHeader.writeUInt16LE(20, 4); // version made by
    centralHeader.writeUInt16LE(20, 6); // version needed
    centralHeader.writeUInt16LE(0x0800, 8); // UTF-8 flag
    centralHeader.writeUInt16LE(0, 10); // method 0
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0x598b, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(dataBuf.length, 20);
    centralHeader.writeUInt32LE(dataBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30); // extra
    centralHeader.writeUInt16LE(0, 32); // comment
    centralHeader.writeUInt16LE(0, 34); // disk start
    centralHeader.writeUInt16LE(0, 36); // internal attr
    centralHeader.writeUInt32LE(0, 38); // external attr
    centralHeader.writeUInt32LE(offset, 42); // relative offset

    centralChunks.push(centralHeader, nameBuf);
    offset += 30 + nameBuf.length + dataBuf.length;
  }

  const centralDirBuf = Buffer.concat(centralChunks);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralDirBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localChunks, centralDirBuf, eocd]);
}

/**
 * Builds a complete CPSC Compliance & Broker Packet (.zip buffer + raw strings).
 *
 * @param {object | Array<object>} batchOrRecords
 * @param {object} [options]
 */
export function exportFullCompliancePacket(batchOrRecords, options = {}) {
  const batch = ensureLintedBatch(batchOrRecords, options);
  const registryCsv = exportCpscRegistryCsvV3(batch, options);
  const brokerSheetCsv = exportCustomsBrokerReferenceSheetCsv(batch, options);
  const certificates = export16Cfr1110Certificates(batch, options);

  const zipEntries = [
    { name: 'CPSC_Product_Registry_Upload_V3.csv', content: registryCsv },
    { name: 'Customs_Broker_Reference_Sheet.csv', content: brokerSheetCsv },
    {
      name: 'README_16CFR1110_UPLOAD_STEPS.txt',
      content: [
        'CertifyACE — CPSC Product Registry V3 & Broker Reference Packet',
        '==============================================================',
        '1. Log in to your CPSC Product Registry Business Account.',
        '2. Open your Product Collection and click [Import] -> upload CPSC_Product_Registry_Upload_V3.csv.',
        '3. Review every imported field against your laboratory test report and click [Certify] (per 16 CFR 1110.15).',
        '4. Copy your assigned Certifier ID and confirmed Version ID into Customs_Broker_Reference_Sheet.csv and send that 3-ID table to your customs broker for CBP ACE PGA Reference Message Set entry.',
        ''
      ].join('\n')
    }
  ];

  for (const cert of certificates) {
    const safeSku = cert.sku.replace(/[^A-Za-z0-9\-_]/g, '_');
    zipEntries.push(
      { name: `Certificates_16CFR1110/${safeSku}_${cert.certificateType}.html`, content: cert.html },
      { name: `Certificates_16CFR1110/${safeSku}_${cert.certificateType}.md`, content: cert.markdown }
    );
  }

  return {
    registryCsv,
    brokerSheetCsv,
    certificates,
    zipBuffer: buildStoreZipBuffer(zipEntries)
  };
}
