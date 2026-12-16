/**
 * CPSC Product Registry CSV Upload V3 Reference Dictionaries
 * Source baseline: U.S. CPSC eFiling Document Library (https://www.cpsc.gov/eFiling-Document-Library)
 * - User Guide for CSV Upload V3 (12/18/2025)
 * - .CSV Template for Bulk Upload V3 (12/18/2025)
 * - CPSC Guidance and HTS List for Filing of Electronic Certificates (09/30/2026)
 * - eFiling Citation and Testing Exception Codes - September 2026 Update
 *
 * Notice under 16 CFR 1110.15: Only the importer of record or domestic manufacturer
 * certifies records inside their CPSC Business Account.
 */

export const CPSC_FIELD_LIMITS = Object.freeze({
  NEW_VERSION_ID: 19,
  PRIMARY_PRODUCT_ID: 19,
  PRODUCT_NAME: 250,
  MANUFACTURER_ID: 50,
  LAB_ID: 50,
  LEGAL_NAME: 100,
  ADDRESS_LINE: 100,
  CITY: 100,
  STATE: 100,
  ZIP: 10,
  COUNTRY_CODE: 2,
  PHONE: 30,
  EMAIL: 100,
  POC_COMBINED: 250
});

export const CPSC_ALLOWED_ENUMS = Object.freeze({
  PRODUCT_UPDATE: ['N', 'Y'],
  PRIMARY_PRODUCT_ID_TYPE: ['SKU', 'GTIN', 'UPC', 'MODEL'],
  CERTIFICATE_TYPE: ['GCC', 'CPC'],
  LAB_TYPE: ['ITL', 'LAB', 'NOL'],
  YES_NO: ['Y', 'N']
});

/**
 * The 12 core mandatory CPSC CSV Upload V3 column headers.
 */
export const CPSC_V3_MANDATORY_CORE_HEADERS = Object.freeze([
  'Product Update',
  'New Version ID',
  'Primary Product ID',
  'Primary Product ID Type',
  'Certificate Type',
  'Product Name (Model)',
  'Manufacturer GLN --or-- Manufacturer Alternate ID',
  'Manufacture Date',
  'Lab 1 Type',
  'Lab 1 ID',
  'Lab 1 Citation Codes',
  'Last Test Date',
  'Point of Contact (POC) for Test Result Records'
]);

/**
 * Builds the full deterministic CPSC CSV Upload V3 header list including
 * contingent Manufacturer trade-party address columns and dynamic Lab 1..N blocks.
 *
 * @param {number} maxLabs Number of Lab blocks (minimum 1)
 * @returns {string[]}
 */
export function buildCpscV3HeaderList(maxLabs = 1) {
  const labCount = Math.max(1, Number.isInteger(maxLabs) ? maxLabs : 1);
  const headers = [
    'Product Update',
    'New Version ID',
    'Primary Product ID',
    'Primary Product ID Type',
    'Certificate Type',
    'Product Name (Model)',
    'Manufacturer GLN --or-- Manufacturer Alternate ID',
    'Manufacturer Is New?',
    'Manufacturer Legal Name',
    'Manufacturer Street Address 1',
    'Manufacturer Street Address 2',
    'Manufacturer City',
    'Manufacturer State / Province',
    'Manufacturer Postal / Zip Code',
    'Manufacturer Country Code',
    'Manufacturer Email',
    'Manufacturer Phone',
    'Manufacture Date',
    'Manufacture City',
    'Manufacture Country Code'
  ];

  for (let i = 1; i <= labCount; i += 1) {
    headers.push(
      `Lab ${i} Type`,
      `Lab ${i} ID`,
      `Lab ${i} Is New?`,
      `Lab ${i} Legal Name`,
      `Lab ${i} Street Address 1`,
      `Lab ${i} City`,
      `Lab ${i} State / Province`,
      `Lab ${i} Postal / Zip Code`,
      `Lab ${i} Country Code`,
      `Lab ${i} Phone`,
      `Lab ${i} Citation Codes`,
      `Lab ${i} Test Date`
    );
  }

  headers.push(
    'Last Test Date',
    'Point of Contact (POC) for Test Result Records'
  );

  return headers;
}

/**
 * Canonical CPSC CFR Citation and Testing Exception Codes (September 2026 update).
 */
export const CPSC_CITATION_CODES = Object.freeze({
  '16CFR1250': {
    code: '16CFR1250',
    cfrReference: '16 CFR Part 1250 (ASTM F963-23)',
    title: 'Safety Standard Mandating ASTM F963 for Toys',
    category: 'Children Toys',
    requiresCPC: true,
    defaultCertType: 'CPC',
    isTestingExclusion: false,
    aliases: ['ASTM F963', 'ASTMF963', 'ASTM F963-23', 'ASTM F963-17', '16 CFR 1250', '16CFR1250', 'PART 1250']
  },
  'CPSIA101': {
    code: 'CPSIA101',
    cfrReference: '15 U.S.C. 1278a (CPSIA Section 101)',
    title: 'Total Lead Content in Children Products Substrate (100 ppm limit)',
    category: 'Children Chemical Limits',
    requiresCPC: true,
    defaultCertType: 'CPC',
    isTestingExclusion: false,
    aliases: ['CPSIA 101', 'CPSIA SEC 101', 'CPSIA SECTION 101', '15 USC 1278A', '15USC1278A', 'TOTAL LEAD SUBSTRATE', 'CPSIA101']
  },
  'CPSIA103': {
    code: 'CPSIA103',
    cfrReference: '15 U.S.C. 2063(a)(5) (CPSIA Section 103)',
    title: 'Tracking Labels for Children Products',
    category: 'Children Labeling',
    requiresCPC: true,
    defaultCertType: 'CPC',
    isTestingExclusion: false,
    aliases: ['CPSIA 103', 'CPSIA SEC 103', 'TRACKING LABEL', '15 USC 2063(A)(5)', 'CPSIA103']
  },
  '16CFR1307': {
    code: '16CFR1307',
    cfrReference: '16 CFR Part 1307',
    title: 'Prohibition of Children Toys and Child Care Articles Containing Specified Phthalates',
    category: 'Children Chemical Limits',
    requiresCPC: true,
    defaultCertType: 'CPC',
    isTestingExclusion: false,
    aliases: ['16 CFR 1307', '16 CFR PART 1307', 'CPSIA 108', 'PHTHALATES', '16CFR1307']
  },
  '16CFR1263': {
    code: '16CFR1263',
    cfrReference: '16 CFR Part 1263 (Reese Law / ANSI/UL 4200A)',
    title: 'Safety Standard for Button Cell or Coin Batteries and Consumer Products Containing Such Batteries',
    category: 'Button and Coin Cell Batteries',
    requiresCPC: false,
    defaultCertType: 'GCC',
    isTestingExclusion: false,
    aliases: ['UL 4200A', 'UL4200A', 'ANSI/UL 4200A', 'ANSI/UL 4200A-2023', '16 CFR 1263', '16 CFR PART 1263', 'REESE LAW', 'REESES LAW', '16CFR1263']
  },
  '16CFR1610': {
    code: '16CFR1610',
    cfrReference: '16 CFR Part 1610',
    title: 'Standard for the Flammability of Clothing Textiles',
    category: 'Wearing Apparel',
    requiresCPC: false,
    defaultCertType: 'GCC',
    isTestingExclusion: false,
    aliases: ['16 CFR 1610', '16 CFR PART 1610', 'CLOTHING TEXTILES FLAMMABILITY', '16CFR1610']
  },
  '16CFR1610.1(d)': {
    code: '16CFR1610.1(d)',
    cfrReference: '16 CFR 1610.1(d)',
    title: 'Clothing Textiles Specific Testing Exemption (Plain-Surface >= 2.6 oz/sq yd or Exempt Fibers)',
    category: 'Wearing Apparel Testing Exclusion',
    requiresCPC: false,
    defaultCertType: 'GCC',
    isTestingExclusion: true,
    aliases: [
      '16 CFR 1610.1(D)',
      '16CFR1610.1(D)',
      '16 CFR 1610.1(D)(1)',
      '16 CFR 1610.1(D)(2)',
      '16CFR1610.1D',
      '1610.1(D)',
      'FABRIC WEIGHT EXEMPTION',
      'EXEMPT FIBER 1610.1(D)'
    ]
  },
  '16CFR1500.91': {
    code: '16CFR1500.91',
    cfrReference: '16 CFR 1500.91',
    title: 'Determinations Regarding Lead Content for Certain Materials (Untreated Wood and Natural Fibers)',
    category: 'Material Determination Exclusion',
    requiresCPC: false,
    defaultCertType: 'CPC',
    isTestingExclusion: true,
    aliases: ['16 CFR 1500.91', '16CFR1500.91', '1500.91', 'LEAD DETERMINATION EXCLUSION']
  },
  '16CFR1615': {
    code: '16CFR1615',
    cfrReference: '16 CFR Part 1615',
    title: 'Standard for the Flammability of Children Sleepwear: Sizes 0 Through 6X',
    category: 'Children Sleepwear',
    requiresCPC: true,
    defaultCertType: 'CPC',
    isTestingExclusion: false,
    aliases: ['16 CFR 1615', '16 CFR PART 1615', '16CFR1615']
  },
  '16CFR1616': {
    code: '16CFR1616',
    cfrReference: '16 CFR Part 1616',
    title: 'Standard for the Flammability of Children Sleepwear: Sizes 7 Through 14',
    category: 'Children Sleepwear',
    requiresCPC: true,
    defaultCertType: 'CPC',
    isTestingExclusion: false,
    aliases: ['16 CFR 1616', '16 CFR PART 1616', '16CFR1616']
  },
  '16CFR1303': {
    code: '16CFR1303',
    cfrReference: '16 CFR Part 1303',
    title: 'Ban of Lead-Containing Paint and Certain Consumer Products Bearing Lead-Containing Paint (90 ppm limit)',
    category: 'Surface Coatings and Furniture',
    requiresCPC: false,
    defaultCertType: 'GCC',
    isTestingExclusion: false,
    aliases: ['16 CFR 1303', '16 CFR PART 1303', 'LEAD PAINT', 'LEAD IN SURFACE COATING', '16CFR1303']
  },
  '16CFR1500.48': {
    code: '16CFR1500.48',
    cfrReference: '16 CFR 1500.48',
    title: 'Technical Requirements for Determining a Sharp Point in Toys and Articles for Children Under 8',
    category: 'Children Mechanical Hazards',
    requiresCPC: true,
    defaultCertType: 'CPC',
    isTestingExclusion: false,
    aliases: ['16 CFR 1500.48', '1500.48', 'SHARP POINTS', '16CFR1500.48']
  },
  '16CFR1500.49': {
    code: '16CFR1500.49',
    cfrReference: '16 CFR 1500.49',
    title: 'Technical Requirements for Determining a Sharp Metal or Glass Edge in Toys and Articles for Children Under 8',
    category: 'Children Mechanical Hazards',
    requiresCPC: true,
    defaultCertType: 'CPC',
    isTestingExclusion: false,
    aliases: ['16 CFR 1500.49', '1500.49', 'SHARP EDGES', '16CFR1500.49']
  },
  '16CFR1501': {
    code: '16CFR1501',
    cfrReference: '16 CFR Part 1501',
    title: 'Method for Identifying Toys and Articles for Children Under 3 Presenting Small Parts Hazards',
    category: 'Children Mechanical Hazards',
    requiresCPC: true,
    defaultCertType: 'CPC',
    isTestingExclusion: false,
    aliases: ['16 CFR 1501', '16 CFR PART 1501', 'SMALL PARTS', '16CFR1501']
  },
  '16CFR1203': {
    code: '16CFR1203',
    cfrReference: '16 CFR Part 1203',
    title: 'Safety Standard for Bicycle Helmets',
    category: 'Helmets and Micromobility',
    requiresCPC: false,
    defaultCertType: 'GCC',
    isTestingExclusion: false,
    aliases: ['16 CFR 1203', '16 CFR PART 1203', 'BICYCLE HELMETS', '16CFR1203']
  },
  '16CFR1512': {
    code: '16CFR1512',
    cfrReference: '16 CFR Part 1512',
    title: 'Requirements for Bicycles',
    category: 'Bicycles',
    requiresCPC: false,
    defaultCertType: 'GCC',
    isTestingExclusion: false,
    aliases: ['16 CFR 1512', '16 CFR PART 1512', 'BICYCLES', '16CFR1512']
  },
  '16CFR1215': {
    code: '16CFR1215',
    cfrReference: '16 CFR Part 1215',
    title: 'Safety Standard for Infant Bath Seats',
    category: 'Durable Infant and Toddler Products',
    requiresCPC: true,
    defaultCertType: 'CPC',
    isTestingExclusion: false,
    aliases: ['16 CFR 1215', '16 CFR PART 1215', 'INFANT BATH SEATS', '16CFR1215']
  },
  '16CFR1219': {
    code: '16CFR1219',
    cfrReference: '16 CFR Part 1219',
    title: 'Safety Standard for Full-Size Baby Cribs',
    category: 'Durable Infant and Toddler Products',
    requiresCPC: true,
    defaultCertType: 'CPC',
    isTestingExclusion: false,
    aliases: ['16 CFR 1219', '16 CFR PART 1219', 'FULL-SIZE BABY CRIBS', '16CFR1219']
  },
  '16CFR1223': {
    code: '16CFR1223',
    cfrReference: '16 CFR Part 1223',
    title: 'Safety Standard for Infant Swings',
    category: 'Durable Infant and Toddler Products',
    requiresCPC: true,
    defaultCertType: 'CPC',
    isTestingExclusion: false,
    aliases: ['16 CFR 1223', '16 CFR PART 1223', 'INFANT SWINGS', '16CFR1223']
  },
  '16CFR1227': {
    code: '16CFR1227',
    cfrReference: '16 CFR Part 1227',
    title: 'Safety Standard for Carriages and Strollers',
    category: 'Durable Infant and Toddler Products',
    requiresCPC: true,
    defaultCertType: 'CPC',
    isTestingExclusion: false,
    aliases: ['16 CFR 1227', '16 CFR PART 1227', 'STROLLERS', '16CFR1227']
  },
  '16CFR1261': {
    code: '16CFR1261',
    cfrReference: '16 CFR Part 1261 (STURDY Act / ASTM F2057)',
    title: 'Safety Standard for Clothing Storage Units',
    category: 'Furniture',
    requiresCPC: false,
    defaultCertType: 'GCC',
    isTestingExclusion: false,
    aliases: ['16 CFR 1261', '16 CFR PART 1261', 'ASTM F2057', 'STURDY ACT', 'CLOTHING STORAGE UNITS', '16CFR1261']
  },
  '16CFR1262': {
    code: '16CFR1262',
    cfrReference: '16 CFR Part 1262',
    title: 'Safety Standard for Magnets',
    category: 'Magnets',
    requiresCPC: false,
    defaultCertType: 'GCC',
    isTestingExclusion: false,
    aliases: ['16 CFR 1262', '16 CFR PART 1262', 'MAGNETS', '16CFR1262']
  },
  '16CFR1700.15': {
    code: '16CFR1700.15',
    cfrReference: '16 CFR 1700.15 (PPPA)',
    title: 'Poison Prevention Packaging Standards (Child-Resistant Special Packaging)',
    category: 'PPPA Packaging',
    requiresCPC: false,
    defaultCertType: 'GCC',
    isTestingExclusion: false,
    aliases: ['16 CFR 1700.15', '1700.15', 'PPPA', '16 CFR 1700', '16 CFR PART 1700', '16CFR1700', '16CFR1700.15']
  },
  '16CFR1210': {
    code: '16CFR1210',
    cfrReference: '16 CFR Part 1210',
    title: 'Safety Standard for Cigarette Lighters',
    category: 'Lighters',
    requiresCPC: false,
    defaultCertType: 'GCC',
    isTestingExclusion: false,
    aliases: ['16 CFR 1210', '16 CFR PART 1210', '16CFR1210']
  },
  '16CFR1212': {
    code: '16CFR1212',
    cfrReference: '16 CFR Part 1212',
    title: 'Safety Standard for Multi-Purpose Lighters',
    category: 'Lighters',
    requiresCPC: false,
    defaultCertType: 'GCC',
    isTestingExclusion: false,
    aliases: ['16 CFR 1212', '16 CFR PART 1212', '16CFR1212']
  },
  '16CFR1630': {
    code: '16CFR1630',
    cfrReference: '16 CFR Part 1630',
    title: 'Standard for the Surface Flammability of Carpets and Rugs',
    category: 'Home Textiles',
    requiresCPC: false,
    defaultCertType: 'GCC',
    isTestingExclusion: false,
    aliases: ['16 CFR 1630', '16 CFR PART 1630', '16CFR1630']
  },
  '16CFR1632': {
    code: '16CFR1632',
    cfrReference: '16 CFR Part 1632',
    title: 'Standard for the Flammability of Mattresses and Mattress Pads',
    category: 'Mattresses',
    requiresCPC: false,
    defaultCertType: 'GCC',
    isTestingExclusion: false,
    aliases: ['16 CFR 1632', '16 CFR PART 1632', '16CFR1632']
  }
});

/**
 * Major CPSC-Accepted Independent Third-Party Testing Laboratories (ITL) lookup patterns.
 * All legal names and street addresses are pre-sanitized with zero internal commas.
 */
export const CPSC_ACCEPTED_ITL_LABS = Object.freeze([
  {
    itlId: '1026',
    group: 'SGS',
    legalName: 'SGS-CSTC Standards Technical Services Co. Ltd. Shenzhen Branch',
    city: 'Shenzhen',
    countryCode: 'CN',
    phone: '+86-755-83118888',
    patterns: [/sgs.*shenzhen/i, /sgs-cstc.*sz/i, /\b1026\b/]
  },
  {
    itlId: '1027',
    group: 'SGS',
    legalName: 'SGS-CSTC Standards Technical Services Co. Ltd. Guangzhou Branch',
    city: 'Guangzhou',
    countryCode: 'CN',
    phone: '+86-20-82155555',
    patterns: [/sgs.*guangzhou/i, /\b1027\b/]
  },
  {
    itlId: '1025',
    group: 'SGS',
    legalName: 'SGS-CSTC Standards Technical Services (Shanghai) Co. Ltd.',
    city: 'Shanghai',
    countryCode: 'CN',
    phone: '+86-21-61402666',
    patterns: [/sgs.*shanghai/i, /\b1025\b/]
  },
  {
    itlId: '1024',
    group: 'SGS',
    legalName: 'SGS Hong Kong Limited',
    city: 'Hong Kong',
    countryCode: 'HK',
    phone: '+852-23344481',
    patterns: [/sgs.*hong\s*kong/i, /sgs\s*hk/i, /\b1024\b/]
  },
  {
    itlId: '1029',
    group: 'Intertek',
    legalName: 'Intertek Testing Services Shenzhen Ltd.',
    city: 'Shenzhen',
    countryCode: 'CN',
    phone: '+86-755-26020111',
    patterns: [/intertek.*shenzhen/i, /its\s*shenzhen/i, /\b1029\b/]
  },
  {
    itlId: '1028',
    group: 'Intertek',
    legalName: 'Intertek Testing Services Hong Kong Ltd.',
    city: 'Hong Kong',
    countryCode: 'HK',
    phone: '+852-21738888',
    patterns: [/intertek.*hong\s*kong/i, /intertek\s*hk/i, /\b1028\b/]
  },
  {
    itlId: '1030',
    group: 'Intertek',
    legalName: 'Intertek Testing Services Shenzhen Ltd. Guangzhou Branch',
    city: 'Guangzhou',
    countryCode: 'CN',
    phone: '+86-20-82139688',
    patterns: [/intertek.*guangzhou/i, /\b1030\b/]
  },
  {
    itlId: '1051',
    group: 'TUV Rheinland',
    legalName: 'TUV Rheinland (Shenzhen) Co. Ltd.',
    city: 'Shenzhen',
    countryCode: 'CN',
    phone: '+86-755-82681188',
    patterns: [/t[uü]v\s*rheinland.*shenzhen/i, /t[uü]v\s*rheinland/i, /\b1051\b/]
  },
  {
    itlId: '1063',
    group: 'TUV SUD',
    legalName: 'TUV SUD Certification and Testing (China) Co. Ltd. Shenzhen Branch',
    city: 'Shenzhen',
    countryCode: 'CN',
    phone: '+86-755-88286998',
    patterns: [/t[uü]v\s*s[uü]d.*shenzhen/i, /t[uü]v\s*s[uü]d/i, /\b1063\b/]
  },
  {
    itlId: '1015',
    group: 'Bureau Veritas',
    legalName: 'Bureau Veritas Consumer Products Services Shenzhen',
    city: 'Shenzhen',
    countryCode: 'CN',
    phone: '+86-755-86185200',
    patterns: [/bureau\s*veritas.*shenzhen/i, /bvcps/i, /bureau\s*veritas/i, /\b1015\b/]
  },
  {
    itlId: '1001',
    group: 'Bureau Veritas',
    legalName: 'Bureau Veritas Consumer Products Services Inc.',
    city: 'Buffalo',
    countryCode: 'US',
    phone: '+1-716-505-3300',
    patterns: [/bureau\s*veritas.*buffalo/i, /\b1001\b/]
  },
  {
    itlId: '1145',
    group: 'Eurofins',
    legalName: 'Eurofins Product Testing Service (Shenzhen) Co. Ltd.',
    city: 'Shenzhen',
    countryCode: 'CN',
    phone: '+86-755-82911867',
    patterns: [/eurofins.*shenzhen/i, /eurofins\s*mts/i, /eurofins/i, /\b1145\b/]
  },
  {
    itlId: '1072',
    group: 'UL Solutions',
    legalName: 'UL Verification Services (Guangzhou) Co. Ltd.',
    city: 'Guangzhou',
    countryCode: 'CN',
    phone: '+86-20-32131000',
    patterns: [/ul\s*verification.*guangzhou/i, /ul\s*solutions.*china/i, /\b1072\b/]
  },
  {
    itlId: '1070',
    group: 'UL Solutions',
    legalName: 'UL LLC (UL Solutions Northbrook)',
    city: 'Northbrook',
    countryCode: 'US',
    phone: '+1-847-272-8800',
    patterns: [/ul\s*solutions/i, /ul\s*llc/i, /underwriters\s*laboratories/i, /\b1070\b/]
  },
  {
    itlId: '1182',
    group: 'QIMA',
    legalName: 'QIMA Testing (HK) Limited',
    city: 'Hong Kong',
    countryCode: 'HK',
    phone: '+852-31854800',
    patterns: [/qima/i, /asiainspection/i, /\b1182\b/]
  },
  {
    itlId: '1038',
    group: 'STC',
    legalName: 'The Hong Kong Standards and Testing Centre Ltd. (STC Dongguan)',
    city: 'Dongguan',
    countryCode: 'CN',
    phone: '+86-769-81119888',
    patterns: [/\bstc\b/i, /standards\s*and\s*testing\s*centre/i, /\b1038\b/]
  }
]);

/**
 * 10-digit HTS Prefix Lookup Table aligned with CPSC Guidance and HTS List
 * for Filing of Electronic Certificates (September 30 2026 update).
 */
export const CPSC_HTS_FLAG_TABLE = Object.freeze([
  {
    prefix: '950300',
    displayPrefix: '9503.00',
    status: 'Mandatory Flagged',
    flagCode: 'CP2',
    category: 'Tricycles, scooters, pedal cars, dolls, and children toys',
    likelyCitations: ['16CFR1250', 'CPSIA101', '16CFR1307', '16CFR1501', 'CPSIA103'],
    recommendedCertType: 'CPC',
    brokerNote: 'Mandatory CPSC PGA Reference Message Set (Certifier ID + Product ID + Version ID) required in CBP ACE.'
  },
  {
    prefix: '950450',
    displayPrefix: '9504.50',
    status: 'Mandatory Flagged',
    flagCode: 'CP1',
    category: 'Video game consoles and wireless controllers (coin/button battery check)',
    likelyCitations: ['16CFR1263'],
    recommendedCertType: 'GCC',
    brokerNote: 'Mandatory eFiling if product contains or uses replaceable button or coin cell batteries under 16 CFR Part 1263.'
  },
  {
    prefix: '854370',
    displayPrefix: '8543.70',
    status: 'Mandatory Flagged',
    flagCode: 'CP1',
    category: 'Electronic keyfobs, LED remotes, trackers, and personal devices with button/coin batteries',
    likelyCitations: ['16CFR1263', '16CFR1700.15'],
    recommendedCertType: 'GCC',
    brokerNote: 'Flagged for Reese Law / UL 4200A (16 CFR 1263); disclaim eligible only if powered exclusively by non-button/coin power.'
  },
  {
    prefix: '850650',
    displayPrefix: '8506.50',
    status: 'Mandatory Flagged',
    flagCode: 'CP2',
    category: 'Lithium primary button and coin cell batteries packaged for retail',
    likelyCitations: ['16CFR1263', '16CFR1700.15'],
    recommendedCertType: 'GCC',
    brokerNote: 'Requires 16 CFR 1263 labeling and 16 CFR 1700.15 PPPA child-resistant packaging GCC.'
  },
  {
    prefix: '610910',
    displayPrefix: '6109.10',
    status: 'Mandatory Flagged',
    flagCode: 'CP1',
    category: 'Cotton T-shirts, singlets, and tank tops, knitted or crocheted',
    likelyCitations: ['16CFR1610', '16CFR1610.1(d)'],
    recommendedCertType: 'GCC',
    brokerNote: 'Mandatory GCC (or CPC for children sizes). Plain-surface fabrics >= 2.6 oz/sq yd still require eFiling using Lab Type = NOL (16CFR1610.1(d)).'
  },
  {
    prefix: '611120',
    displayPrefix: '6111.20',
    status: 'Mandatory Flagged',
    flagCode: 'CP2',
    category: 'Babies garments and clothing accessories of cotton',
    likelyCitations: ['16CFR1610', 'CPSIA101', '16CFR1501', 'CPSIA103'],
    recommendedCertType: 'CPC',
    brokerNote: 'Children wearing apparel requires CPC and CPSC Registry Reference IDs.'
  },
  {
    prefix: '620342',
    displayPrefix: '6203.42',
    status: 'Mandatory Flagged',
    flagCode: 'CP1',
    category: 'Men or boys cotton trousers, bib and brace overalls, breeches, and shorts',
    likelyCitations: ['16CFR1610', '16CFR1610.1(d)'],
    recommendedCertType: 'GCC',
    brokerNote: 'Adult apparel requires GCC (Lab Type ITL/LAB or NOL under 16CFR1610.1(d)); boys apparel requires CPC.'
  },
  {
    prefix: '620462',
    displayPrefix: '6204.62',
    status: 'Mandatory Flagged',
    flagCode: 'CP1',
    category: 'Women or girls cotton trousers, overalls, and shorts',
    likelyCitations: ['16CFR1610', '16CFR1610.1(d)'],
    recommendedCertType: 'GCC',
    brokerNote: 'Adult apparel requires GCC; girls sizes require CPC.'
  },
  {
    prefix: '940350',
    displayPrefix: '9403.50',
    status: 'Mandatory Flagged',
    flagCode: 'CP2',
    category: 'Wooden furniture of a kind used in the bedroom (dressers, chests, clothing storage units)',
    likelyCitations: ['16CFR1261', '16CFR1303'],
    recommendedCertType: 'GCC',
    brokerNote: 'Flagged for STURDY Act Clothing Storage Unit stability (16 CFR 1261) and Lead-Containing Paint (16 CFR 1303).'
  },
  {
    prefix: '940360',
    displayPrefix: '9403.60',
    status: 'Mandatory Flagged',
    flagCode: 'CP1',
    category: 'Other wooden household furniture (painted tables, shelves, nursery storage)',
    likelyCitations: ['16CFR1303'],
    recommendedCertType: 'GCC',
    brokerNote: 'Painted or surface-coated household wooden furniture requires 16 CFR 1303 Lead Paint GCC (or CPC if children furniture).'
  },
  {
    prefix: '940389',
    displayPrefix: '9403.89',
    status: 'Mandatory Flagged',
    flagCode: 'CP2',
    category: 'Baby cribs, bassinets, and durable nursery furniture',
    likelyCitations: ['16CFR1219', '16CFR1303', '16CFR1307', 'CPSIA101'],
    recommendedCertType: 'CPC',
    brokerNote: 'Durable infant product requiring third-party ITL testing and CPC Reference IDs.'
  },
  {
    prefix: '6506106045',
    displayPrefix: '6506.10.6045',
    status: 'Mandatory Flagged',
    flagCode: 'CP2',
    category: 'Athletic, recreational, and sporting safety headgear (Bicycle Helmets)',
    likelyCitations: ['16CFR1203'],
    recommendedCertType: 'GCC',
    brokerNote: 'Mandatory 16 CFR 1203 certificate (GCC for adult/general helmets; CPC for youth/children helmets).'
  },
  {
    prefix: '650610',
    displayPrefix: '6506.10',
    status: 'Mandatory Flagged',
    flagCode: 'CP1',
    category: 'Safety headgear including bicycle and youth helmets',
    likelyCitations: ['16CFR1203'],
    recommendedCertType: 'GCC',
    brokerNote: 'Bicycle helmets require 16 CFR 1203 eFiling; industrial hardhats outside CPSC jurisdiction are Disclaim eligible.'
  },
  {
    prefix: '871200',
    displayPrefix: '8712.00',
    status: 'Mandatory Flagged',
    flagCode: 'CP2',
    category: 'Bicycles and other cycles (not motorized)',
    likelyCitations: ['16CFR1512', '16CFR1303'],
    recommendedCertType: 'GCC',
    brokerNote: 'Mandatory 16 CFR 1512 GCC (or CPC for children bicycles).'
  },
  {
    prefix: '340600',
    displayPrefix: '3406.00',
    status: 'Mandatory Flagged',
    flagCode: 'CP1',
    category: 'Candles, tapers, and the like (methyl salicylate / wintergreen PPPA & lead-wick ban)',
    likelyCitations: ['16CFR1700.15'],
    recommendedCertType: 'GCC',
    brokerNote: 'Flagged for PPPA special packaging (16 CFR 1700.15) when containing regulated essential oils or hydrocarbons, and lead-core candle wick rules.'
  },
  {
    prefix: '961310',
    displayPrefix: '9613.10',
    status: 'Mandatory Flagged',
    flagCode: 'CP2',
    category: 'Pocket cigarette lighters, gas fueled, non-refillable',
    likelyCitations: ['16CFR1210'],
    recommendedCertType: 'GCC',
    brokerNote: 'Mandatory 16 CFR 1210 GCC eFiling.'
  },
  {
    prefix: '961380',
    displayPrefix: '9613.80',
    status: 'Mandatory Flagged',
    flagCode: 'CP2',
    category: 'Multi-purpose utility and grill lighters',
    likelyCitations: ['16CFR1212'],
    recommendedCertType: 'GCC',
    brokerNote: 'Mandatory 16 CFR 1212 GCC eFiling.'
  },
  {
    prefix: '940421',
    displayPrefix: '9404.21',
    status: 'Mandatory Flagged',
    flagCode: 'CP2',
    category: 'Mattresses of cellular rubber or plastics',
    likelyCitations: ['16CFR1632'],
    recommendedCertType: 'GCC',
    brokerNote: 'Mandatory 16 CFR 1632 / 1633 Mattress Flammability GCC (or CPC for crib mattresses).'
  },
  {
    prefix: '5703',
    displayPrefix: '5703',
    status: 'Mandatory Flagged',
    flagCode: 'CP1',
    category: 'Tufted carpets and other tufted textile floor coverings',
    likelyCitations: ['16CFR1630'],
    recommendedCertType: 'GCC',
    brokerNote: 'Mandatory 16 CFR 1630 / 1631 Surface Flammability GCC.'
  },
  {
    prefix: '711719',
    displayPrefix: '7117.19',
    status: 'Mandatory Flagged',
    flagCode: 'CP1',
    category: 'Imitation jewelry and hair accessories of base metal (children hair clips / lead paint)',
    likelyCitations: ['16CFR1303', 'CPSIA101', '16CFR1501'],
    recommendedCertType: 'CPC',
    brokerNote: 'Children hair clips and jewelry require CPC; adult unpainted jewelry may be Disclaim eligible.'
  },
  {
    prefix: '732393',
    displayPrefix: '7323.93',
    status: 'Check Scope / Disclaim Eligible',
    flagCode: 'CP1',
    category: 'Table, kitchen, or household articles of stainless steel',
    likelyCitations: ['16CFR1303'],
    recommendedCertType: 'GCC',
    brokerNote: 'Check Scope: Uncoated adult stainless kitchenware without lead paint or child appeal is eligible for CPSC PGA Disclaim; coated or children drinkware requires GCC/CPC.'
  },
  {
    prefix: '940131',
    displayPrefix: '9401.31',
    status: 'Check Scope / Disclaim Eligible',
    flagCode: 'CP1',
    category: 'Swivel seats with variable height adjustment (office vs home)',
    likelyCitations: ['16CFR1303'],
    recommendedCertType: 'GCC',
    brokerNote: 'Check Scope: Strictly commercial B2B office seating is eligible for CPSC Disclaim; painted consumer household chairs require 16 CFR 1303 GCC.'
  },
  {
    prefix: '392690',
    displayPrefix: '3926.90',
    status: 'Check Scope / Disclaim Eligible',
    flagCode: 'CP1',
    category: 'Other articles of plastics (broad catch-all tariff line)',
    likelyCitations: ['16CFR1303', '16CFR1501'],
    recommendedCertType: 'GCC',
    brokerNote: 'Check Scope: Broad plastic basket code. Regulated consumer/children items require GCC/CPC; non-regulated industrial parts use CPSC Disclaim in ACE.'
  },
  {
    prefix: '420292',
    displayPrefix: '4202.92',
    status: 'Check Scope / Disclaim Eligible',
    flagCode: 'CP1',
    category: 'Backpacks, travel bags, and containers with outer surface of textile or plastic sheeting',
    likelyCitations: ['CPSIA101', '16CFR1303', '16CFR1307'],
    recommendedCertType: 'CPC',
    brokerNote: 'Check Scope: Children school backpacks require CPC; adult uncoated travel bags without regulated surface paint may qualify for CPSC Disclaim.'
  }
]);

/**
 * Normalizes messy lab-report rule citations (comma-separated, slash-separated, or prose)
 * into canonical semicolon-delimited CPSC citation codes with zero commas.
 *
 * @param {string | string[]} rawInput
 * @returns {{ codes: string[], formatted: string, unknownTokens: string[], hasTestingExclusion: boolean, requiresCPC: boolean }}
 */
export function normalizeCitationCodes(rawInput) {
  if (!rawInput) {
    return {
      codes: [],
      formatted: '',
      unknownTokens: [],
      hasTestingExclusion: false,
      requiresCPC: false
    };
  }

  const rawList = Array.isArray(rawInput)
    ? rawInput
    : String(rawInput)
        .split(/[;,|\n]+/)
        .map((s) => s.trim())
        .filter(Boolean);

  const matchedCodes = [];
  const unknownTokens = [];

  for (const rawToken of rawList) {
    const cleaned = rawToken.replace(/\s+/g, ' ').trim();
    if (!cleaned) continue;
    const upper = cleaned.toUpperCase();

    let foundCode = null;
    // Exact canonical key check first
    for (const [code, entry] of Object.entries(CPSC_CITATION_CODES)) {
      if (upper === code.toUpperCase()) {
        foundCode = code;
        break;
      }
      for (const alias of entry.aliases) {
        if (upper === alias.toUpperCase() || upper.includes(alias.toUpperCase())) {
          // Prefer more specific 16CFR1610.1(d) over 16CFR1610 when both match
          if (code === '16CFR1610' && upper.includes('1610.1(D)')) {
            foundCode = '16CFR1610.1(d)';
          } else {
            foundCode = code;
          }
          break;
        }
      }
      if (foundCode) break;
    }

    if (foundCode) {
      if (!matchedCodes.includes(foundCode)) {
        matchedCodes.push(foundCode);
      }
    } else {
      const sanitizedUnknown = cleaned.replace(/,/g, '').replace(/\s+/g, '');
      unknownTokens.push(sanitizedUnknown);
    }
  }

  let hasTestingExclusion = false;
  let requiresCPC = false;
  for (const code of matchedCodes) {
    const meta = CPSC_CITATION_CODES[code];
    if (meta?.isTestingExclusion) hasTestingExclusion = true;
    if (meta?.requiresCPC) requiresCPC = true;
  }

  return {
    codes: matchedCodes,
    formatted: matchedCodes.join(';'),
    unknownTokens,
    hasTestingExclusion,
    requiresCPC
  };
}

/**
 * Matches a lab name or ID string to a CPSC-Accepted Independent Third-Party Laboratory (ITL).
 *
 * @param {string} labNameOrId
 * @returns {object | null}
 */
export function matchCpscItlLab(labNameOrId) {
  if (!labNameOrId) return null;
  const text = String(labNameOrId).trim();
  if (!text) return null;

  for (const lab of CPSC_ACCEPTED_ITL_LABS) {
    if (text === lab.itlId) return lab;
    for (const pattern of lab.patterns) {
      if (pattern.test(text)) {
        return lab;
      }
    }
  }
  return null;
}

/**
 * Performs a 10-digit HTS prefix lookup against CPSC's September 2026 eFiling HTS Flag list.
 *
 * @param {string} htsInput
 */
export function lookupHtsCpscFlag(htsInput) {
  const digits = String(htsInput || '').replace(/\D/g, '');
  if (digits.length < 4) {
    return {
      input: String(htsInput || ''),
      digits,
      formattedHts: digits,
      validFormat: false,
      status: 'Invalid HTS Format',
      flagCode: null,
      category: 'Enter at least a 6-to-10-digit US Harmonized Tariff Schedule code.',
      likelyCitations: [],
      recommendedCertType: null,
      brokerNote: 'Provide a valid 6-to-10-digit HTSUS code (for example 9503.00.0073 or 6109.10.0012).'
    };
  }

  const padded = digits.slice(0, 10);
  const formattedHts =
    padded.length >= 10
      ? `${padded.slice(0, 4)}.${padded.slice(4, 6)}.${padded.slice(6, 10)}`
      : padded.length >= 6
      ? `${padded.slice(0, 4)}.${padded.slice(4, 6)}`
      : padded;

  // Longest-prefix match first
  const sortedEntries = [...CPSC_HTS_FLAG_TABLE].sort((a, b) => b.prefix.length - a.prefix.length);
  for (const entry of sortedEntries) {
    if (padded.startsWith(entry.prefix) || entry.prefix.startsWith(padded)) {
      return {
        input: String(htsInput || ''),
        digits: padded,
        formattedHts,
        validFormat: true,
        status: entry.status,
        flagCode: entry.flagCode,
        matchedPrefix: entry.displayPrefix,
        category: entry.category,
        likelyCitations: entry.likelyCitations,
        recommendedCertType: entry.recommendedCertType,
        brokerNote: entry.brokerNote
      };
    }
  }

  return {
    input: String(htsInput || ''),
    digits: padded,
    formattedHts,
    validFormat: true,
    status: 'Check Scope / Disclaim Eligible',
    flagCode: 'NONE_OR_VERIFY',
    matchedPrefix: padded.slice(0, 4),
    category: 'Tariff heading not in primary CPSC mandatory consumer-product core prefixes',
    likelyCitations: [],
    recommendedCertType: 'GCC',
    brokerNote:
      'Not matched to a core CPSC mandatory prefix. Verify against your customs broker ABI CATAIR HTS table if the item contains button/coin batteries (16 CFR 1263) or lead paint (16 CFR 1303).'
  };
}
