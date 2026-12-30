export interface PracticeCsvSnippet {
  id: string;
  tableName: string;
  fileName: string;
  title: string;
  badge: string;
  description: string;
  csv: string;
}

/**
 * Read-only copy-to-clipboard CSV examples displayed inside the Guide / User Manual.
 * These are NEVER auto-loaded into the user's workspace.
 */
export const PRACTICE_CSV_SNIPPETS: PracticeCsvSnippet[] = [
  {
    id: 'ref_countries',
    tableName: 'ref_countries',
    fileName: 'ref_countries.csv',
    title: '1. Reference Countries (Lookup Table)',
    badge: 'REF · 6 rows',
    description: 'Great first import! Use this with CDQ referential integrity checks and CDI Lookup stages.',
    csv: `country_code,country_name,region,currency
US,United States,NA,USD
GB,United Kingdom,EMEA,GBP
DE,Germany,EMEA,EUR
IN,India,APAC,INR
JP,Japan,APAC,JPY
SG,Singapore,APAC,SGD`,
  },
  {
    id: 'erp_suppliers',
    tableName: 'erp_suppliers',
    fileName: 'erp_suppliers.csv',
    title: '2. ERP Suppliers (High-Trust Source)',
    badge: 'SOURCE A · 5 rows',
    description: 'Clean Tier-1 supplier records with valid tax IDs, emails, and leading-zero postal codes.',
    csv: `source_id,supplier_name,tax_id,email,phone,country_code,city,postal_code,annual_spend,status
ERP-101,Apex Global Logistics Inc.,US-84-2910442,ap@apexglobal.com,+1-201-555-0101,US,Hoboken,07030,4250000,ACTIVE
ERP-102,Meridian Precision Parts Ltd,GB-99102488,billing@meridianparts.co.uk,+44-20-7946-0192,GB,London,EC1A1BB,1890000,ACTIVE
ERP-103,Nordic Steelworks GmbH,DE-812944012,finance@nordicsteel.de,+49-40-5550-2210,DE,Hamburg,20095,6120000,ACTIVE
ERP-104,Sunbeam Packaging Solutions,IN-27AABCS1429B,accounts@sunbeampack.in,+91-22-4090-1122,IN,Mumbai,400001,940000,ACTIVE
ERP-105,Kansai Microelectronics Corp,JP-401288901,ar@kansaimicro.jp,+81-6-5555-0144,JP,Osaka,5300001,3740000,ACTIVE`,
  },
  {
    id: 'portal_suppliers',
    tableName: 'portal_suppliers',
    fileName: 'portal_suppliers.csv',
    title: '3. Vendor Portal Suppliers (Duplicates + Errors!)',
    badge: 'SOURCE B · 6 rows',
    description: 'Contains fuzzy duplicates, malformed email, bad country XX, negative spend, whitespace, and subsidiary PRT-206 (distinct EIN for testing false-merge unmerge!).',
    csv: `source_id,supplier_name,tax_id,email,phone,country_code,city,postal_code,annual_spend,status
PRT-201,Apex Global Logistics,US-84-2910442,ar-desk@apexglobal.com,+1-201-555-0101,US,Hoboken,07030,4320000,ACTIVE
PRT-202,Meridian Precision Parts Limited,GB-99102488,billing@@meridianparts.co.uk,+44-20-7946-0192,GB,London,EC1A1BB,1910000,ACTIVE
PRT-203,Nordic Steelworks,DE-812944012,orders@nordicsteel.de,+49-40-5550-2210,XX,Hamburg,20095,6200000,ACTIVE
PRT-204,  Sunbeam Packaging Pvt Ltd  ,IN-27AABCS1429B,TBD,+91-22-4090-1122,IN,Mumbai,400001,94500000,ACTIVE
PRT-205,Kansai Micro-Electronics Corp,JP401288901,bad-email,+81-6-5555-0144,JP,Osaka,5300001,-12000,ACTIVE
PRT-206,Apex Logistics Midwest LLC,US-45-9981726,midwest@apexmidwest.com,+1-312-555-0944,US,Indianapolis,46204,1190000,ACTIVE`,
  },
];
