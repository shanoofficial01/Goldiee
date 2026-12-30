import type {
  CdiConnection,
  CdiMapping,
  CdiTaskflow,
  CdqRule,
  CdqRuleSet,
  ClassificationPolicy,
  GlossaryTerm,
  GovernanceChangeRequest,
  GovernanceDomain,
  GoldenRecord,
  MatchRule,
  MdmEntity,
  MergeEvent,
  ProjectMeta,
  ProjectWorkspace,
  SourceSystem,
  Stakeholder,
  StewardshipTask,
  SurvivorshipRule,
  TrustDowngradeBinding,
  XrefRecord,
} from '../types/goldiee';
import { runClassificationScan, syncCatalogAssets } from '../engine/cdgcEngine';
import { profileTable, runRuleSet } from '../engine/cdqEngine';
import { importCsvAsTable } from '../engine/csvDb';
import { applyTrustSignals, findMatchCandidates, resolveGoldenRecord } from '../engine/mdmEngine';
import { createDatabase, type Database, exportDatabaseBytes } from '../engine/sqliteEngine';
import { deepClone, nowIso } from '../engine/utils';

// ---------- CSV Seed Datasets (Project 1: Global Vendor & Customer 360) ----------

const REF_COUNTRIES_CSV = `country_code,country_name,region,currency,sanctioned
US,United States,NA,USD,false
CA,Canada,NA,CAD,false
GB,United Kingdom,EMEA,GBP,false
DE,Germany,EMEA,EUR,false
FR,France,EMEA,EUR,false
IN,India,APAC,INR,false
JP,Japan,APAC,JPY,false
SG,Singapore,APAC,SGD,false
AU,Australia,APAC,AUD,false
NL,Netherlands,EMEA,EUR,false`;

const RAW_ERP_SUPPLIERS_CSV = `source_id,supplier_name,tax_id,email,phone,country_code,city,postal_code,annual_spend,status,updated_at
ERP-1001,Apex Global Logistics Inc.,US-84-2910442,ap@apexglobal.com,+1-201-555-0101,US,Hoboken,07030,4250000,ACTIVE,2026-12-10
ERP-1002,Meridian Precision Parts Ltd,GB-99102488,billing@meridianparts.co.uk,+44-20-7946-0192,GB,London,EC1A1BB,1890000,ACTIVE,2026-12-12
ERP-1003,Nordic Steelworks GmbH,DE-812944012,finance@nordicsteel.de,+49-40-5550-2210,DE,Hamburg,20095,6120000,ACTIVE,2026-12-08
ERP-1004,Kansai Microelectronics Corp,JP-401288901,ar@kansaimicro.jp,+81-6-5555-0144,JP,Osaka,5300001,3740000,ACTIVE,2026-12-15
ERP-1005,Sunbeam Packaging Solutions,IN-27AABCS1429B,accounts@sunbeampack.in,+91-22-4090-1122,IN,Mumbai,400001,940000,ACTIVE,2026-12-11
ERP-1006,Clearwater BioMaterials LLC,US-36-4490211,invoices@clearwaterbio.com,+1-312-555-0188,US,Chicago,60606,2150000,ACTIVE,2026-12-09
ERP-1007,Harborline Freight Systems,SG-201944120K,pay@harborline.sg,+65-6555-0199,SG,Singapore,018989,1420000,ACTIVE,2026-12-14
ERP-1008,Vermeer Optical Instruments,NL-809122411B01,ledger@vermeeroptics.nl,+31-20-555-0177,NL,Amsterdam,1012JS,2830000,ACTIVE,2026-12-05
ERP-1009,BlueRidge Cloud Infrastructure,US-54-7781203,billing@blueridgecloud.io,+1-703-555-0133,US,Reston,20190,5180000,ACTIVE,2026-12-16
ERP-1010,Orion Industrial Coatings,CA-881209331RT,ap@orioncoatings.ca,+1-416-555-0155,CA,Toronto,M5J2N8,780000,ACTIVE,2026-12-07
ERP-1011,Silverline Medical Devices,US-91-3349182,ar@silverlinemed.com,+1-617-555-0124,US,Boston,02110,3310000,ACTIVE,2026-12-13
ERP-1012,Atlas Hydraulic Valves SA,FR-4189021134,comptabilite@atlashydraulic.fr,+33-1-42-68-55-01,FR,Paris,75008,1675000,ACTIVE,2026-12-06`;

const RAW_ARIBA_SUPPLIERS_CSV = `source_id,supplier_name,tax_id,email,phone,country_code,city,postal_code,annual_spend,status,updated_at
ARB-2001,Apex Global Logistics,US-84-2910442,ar-desk@apexglobal.com,+1-201-555-0101,US,Hoboken,07030,4320000,ACTIVE,2026-12-18
ARB-2099,Apex Logistics Midwest LLC,US-45-9981726,midwest-ap@apexmidwest.com,+1-312-555-0944,US,Indianapolis,46204,1190000,ACTIVE,2026-12-19
ARB-2002,Meridian Precision Parts Limited,GB-99102488,billing@@meridianparts.co.uk,+44-20-7946-0192,GB,London,EC1A1BB,1910000,ACTIVE,2026-12-19
ARB-2003,Nordic Steelworks,DE-812944012,orders@nordicsteel.de,+49-40-5550-2210,XX,Hamburg,20095,6200000,ACTIVE,2026-12-17
ARB-2004,Kansai Micro-Electronics Corp,JP401288901,ar@kansaimicro.jp,+81-6-5555-0144,JP,Osaka,5300001,3740000,ACTIVE,2026-12-16
ARB-2005,Sunbeam Packaging Pvt Ltd,IN-27AABCS1429B,accounts@sunbeampack.in,+91-22-4090-1122,IN,Mumbai,400001,94500000,ACTIVE,2026-12-20
ARB-2006,Clearwater Biomaterials,US-36-4490211,invoices@clearwaterbio.com,+1-312-555-0188,US,Chicago,60606,2140000,ACTIVE,2026-12-11
ARB-2007,Harborline Freight Pte Ltd,BADTAX99,pay@harborline.sg,+65-6555-0199,SG,Singapore,018989,1430000,ACTIVE,2026-12-21
ARB-2008,Vanguard Cold Chain Corp,US-77-1120983,billing@vanguardcold.com,+1-404-555-0166,US,Atlanta,30303,2650000,ACTIVE,2026-12-14
ARB-2009,Pacific Robotics Assembly,US-88-5501928,finance@pacificrobotics.io,+1-408-555-0172,US,San Jose,95113,4890000,ACTIVE,2026-12-13
ARB-2010,  Silverline Medical Dev. Inc  ,US-91-3349182,ar@silverlinemed.com,+1-617-555-0124,US,Boston,02110,3315000,ACTIVE,2026-12-20
ARB-2011,Redwood Carbon Composites,US-22-6640119,,+1-503-555-0148,US,Portland,97204,880000,ACTIVE,2026-12-12
ARB-2012,Borealis Chemical Group,CA-550129381RT,invalid-email-format,+1-514-555-0181,CA,Montreal,H3B2Y5,-45000,ACTIVE,2026-12-10
ARB-2013,Southern Cross Textiles,AU-19882736102,ap@southerncrosstextiles.au,+61-2-5550-0115,AU,Sydney,2000,1120000,INACTIVE,2026-12-09`;

const RAW_LEGACY_VENDORS_CSV = `source_id,supplier_name,tax_id,email,phone,country_code,city,postal_code,annual_spend,status,updated_at
LEG-3001,APEX GLOBAL LOGISTICS INC,US-84-2910442,TBD,+1-201-555-0101,US,Hoboken,07030,4100000,ACTIVE,2025-11-04
LEG-3002,Nordic Steelworks AG,UNKNOWN,finance@nordicsteel.de,+49-40-5550-2210,DE,Hamburg,20095,5980000,ACTIVE,2025-09-22
LEG-3003,Clearwater BioMaterials,US-36-4490211,invoices@clearwaterbio.com,+1-312-555-0188,US,Chicago,60606,2050000,ACTIVE,2025-10-15
LEG-3004,Summit Fasteners Co,N/A,sales@summitfasteners.com,+1-216-555-0141,US,Cleveland,44114,520000,ACTIVE,2025-08-30
LEG-3005,Alpine Precision Tooling,DE-998123456,info@alpinetooling.de,+49-89-5550-1180,ZZ,Munich,80331,1290000,ACTIVE,2025-07-19
LEG-3006,BlueRidge Cloud Services,US-54-7781203,billing@blueridgecloud.io,+1-703-555-0133,US,Reston,20190,4900000,ACTIVE,2025-12-01
LEG-3007,Crown Paperboard Ltd,GB-44102938,orders@crownpaper.co.uk,+44-161-555-0194,GB,Manchester,M11AE,680000,INACTIVE,2025-06-11
LEG-3008,Emerald Marine Motors,US-61-2284910,ap@emeraldmarine.com,+1-206-555-0175,US,Seattle,98104,1740000,ACTIVE,2025-11-28`;

const RAW_CRM_CUSTOMERS_CSV = `customer_id,company_name,contact_email,phone,country_code,city,tier,lifetime_value,updated_at
CRM-5001,Northstar Retail Holdings,procurement@northstarretail.com,+1-212-555-0110,US,New York,Enterprise,8400000,2026-12-20
CRM-5002,Northstar Retail Corp,ops@northstarretail.com,+1-212-555-0110,US,New York,Enterprise,8400000,2026-12-18
CRM-5003,Cascade Health Network,supply@cascadehealth.org,+1-503-555-0192,US,Portland,Enterprise,6250000,2026-12-19
CRM-5004,Thames Industrial Group,buyer@thamesind.co.uk,+44-20-7946-0820,GB,London,Strategic,4120000,2026-12-15
CRM-5005,Bavaria Mobility GmbH,einkauf@bavariamobility.de,+49-89-5550-4401,DE,Munich,Enterprise,9100000,2026-12-21
CRM-5006,Sakura Healthcare Systems,orders@sakurahealth.jp,+81-3-5555-0299,JP,Tokyo,Strategic,3850000,2026-12-14
CRM-5007,Deccan Energy Partners,vendor@deccanenergy.in,+91-40-4001-9988,IN,Hyderabad,Growth,1450000,2026-12-12
CRM-5008,Great Lakes Manufacturing,ap@greatlakesmfg.com,+1-313-555-0163,US,Detroit,Strategic,2940000,2026-12-17
CRM-5009,Lion City Logistics,desk@lioncitylog.sg,+65-6555-0244,SG,Singapore,Growth,1780000,2026-12-16
CRM-5010,Maple Leaf Foods Direct,sourcing@mapleleaffoods.ca,+1-416-555-0277,CA,Toronto,Strategic,3220000,2026-12-10
CRM-5011,Rhone Valley Aerospace,achats@rhoneaero.fr,+33-4-72-55-0188,FR,Lyon,Enterprise,5640000,2026-12-13
CRM-5012,Tasman Infrastructure,finance@tasmaninfra.au,+61-2-5550-0288,AU,Sydney,Growth,1190000,2026-12-09`;

// ---------- CSV Seed Datasets (Project 2: Retail Product Catalog Hub) ----------

const RAW_POS_PRODUCTS_CSV = `sku,product_name,category,brand,unit_price,gtin,status,updated_at
POS-101,AeroRun Pro Running Shoe,Footwear,StrideX,129.99,0084123456789,ACTIVE,2026-12-19
POS-102,CloudKnit Crew Socks 3pk,Apparel,StrideX,19.50,0084123456796,ACTIVE,2026-12-18
POS-103,TrailBlazer Waterproof Boot,Footwear,SummitGear,189.00,0084123456802,ACTIVE,2026-12-17
POS-104,ThermoCore Insulated Bottle,Accessories,HydroPeak,34.95,0084123456819,ACTIVE,2026-12-16
POS-105,Alpine Fleece Pullover,Apparel,SummitGear,84.00,INVALID,ACTIVE,2026-12-15
POS-106,UrbanCommute 24L Backpack,Bags,NomadPack,-15.00,0084123456833,ACTIVE,2026-12-14`;

const RAW_ECOM_CATALOG_CSV = `sku,product_name,category,brand,unit_price,gtin,status,updated_at
ECO-901,AeroRun Pro Running Shoes,Footwear,StrideX,129.99,0084123456789,ACTIVE,2026-12-20
ECO-902,CloudKnit Crew Socks (3-Pack),Apparel,StrideX,19.99,0084123456796,ACTIVE,2026-12-20
ECO-903,TrailBlazer WP Boot,Footwear,SummitGear,189.00,0084123456802,ACTIVE,2026-12-19
ECO-904,Vertex Carbon Trekking Poles,Gear,SummitGear,112.00,0084123456901,ACTIVE,2026-12-18`;

export interface SeededProjectBundle {
  workspace: ProjectWorkspace;
  sqliteBytes: Uint8Array;
}

export async function buildVendorCustomer360Seed(customMeta?: Partial<ProjectMeta>): Promise<SeededProjectBundle> {
  const db: Database = await createDatabase();
  const ts = nowIso();
  const tables: ProjectWorkspace['tables'] = {};

  const load = (
    name: string,
    csv: string,
    displayName: string,
    description: string,
    sourceSystemId?: string
  ) => {
    const res = importCsvAsTable(db, name, csv, tables, {
      displayName,
      sourceFileName: `${name}.csv`,
      description,
      note: 'Seed dataset loaded',
      sourceSystemId,
    });
    tables[res.meta.name] = res.meta;
  };

  load('ref_countries', REF_COUNTRIES_CSV, 'Reference Countries', 'ISO 3166-1 country reference table used by CDQ referential checks and CDI lookups.');
  load('raw_erp_suppliers', RAW_ERP_SUPPLIERS_CSV, 'ERP Suppliers (SAP)', 'Tier-1 SAP ERP supplier extract with validated tax identifiers.', 'src_erp');
  load('raw_ariba_suppliers', RAW_ARIBA_SUPPLIERS_CSV, 'Ariba Suppliers', 'Ariba network extract containing duplicates, malformed emails, bad country XX, outlier spend, and subsidiary ARB-2099.', 'src_ariba');
  load('raw_legacy_vendors', RAW_LEGACY_VENDORS_CSV, 'Legacy Vendors', 'Legacy procurement table with placeholder values (TBD, UNKNOWN, N/A) and ZZ country code.', 'src_legacy');
  load('raw_crm_customers', RAW_CRM_CUSTOMERS_CSV, 'CRM Customers', 'Salesforce enterprise accounts extract containing fuzzy duplicate Northstar Retail.', 'src_crm');

  const meta: ProjectMeta = {
    id: customMeta?.id ?? 'proj_vendor_360',
    name: customMeta?.name ?? 'Global Vendor & Customer 360',
    code: customMeta?.code ?? 'GV360',
    description:
      customMeta?.description ??
      'Enterprise supplier and customer master data lab uniting multi-source CSV tables, CDQ trust downgrades, CDI pipelines, CDGC lineage, and false-merge unmerge recovery.',
    domain: customMeta?.domain ?? 'Supply Chain & Revenue',
    owner: customMeta?.owner ?? 'Priya Sharma',
    template: 'blank',
    createdAt: customMeta?.createdAt ?? ts,
    updatedAt: ts,
  };

  // Source Systems
  const sourceSystems: SourceSystem[] = [
    {
      id: 'src_erp',
      code: 'ERP',
      name: 'SAP S/4HANA ERP',
      rank: 1,
      baseTrust: 94,
      color: '#1d4ed8',
      connectorType: 'SAP_ERP',
      description: 'Primary financial system of record with audited tax verification.',
      sourceTable: 'raw_erp_suppliers',
    },
    {
      id: 'src_crm',
      code: 'CRM',
      name: 'Salesforce CRM',
      rank: 2,
      baseTrust: 88,
      color: '#0284c7',
      connectorType: 'Salesforce_CRM',
      description: 'Enterprise customer account and contact repository.',
      sourceTable: 'raw_crm_customers',
    },
    {
      id: 'src_ariba',
      code: 'ARB',
      name: 'Ariba Network Portal',
      rank: 3,
      baseTrust: 80,
      color: '#0f766e',
      connectorType: 'Ariba_Network',
      description: 'Supplier self-service onboarding portal; fresher dates but prone to typos.',
      sourceTable: 'raw_ariba_suppliers',
    },
    {
      id: 'src_legacy',
      code: 'LEG',
      name: 'Legacy Procurement DB',
      rank: 4,
      baseTrust: 62,
      color: '#b45309',
      connectorType: 'CSV_SQLite',
      description: 'Historical vendor master migration feed containing placeholder values.',
      sourceTable: 'raw_legacy_vendors',
    },
  ];

  // Stakeholders & Domains
  const stakeholders: Stakeholder[] = [
    { id: 'stk_1', name: 'Priya Sharma', email: 'priya.sharma@goldiee.io', role: 'Governance Lead', department: 'Enterprise Data Office' },
    { id: 'stk_2', name: 'Marcus Chen', email: 'marcus.chen@goldiee.io', role: 'Data Owner', department: 'Global Procurement' },
    { id: 'stk_3', name: 'Elena Rostova', email: 'elena.rostova@goldiee.io', role: 'Business Steward', department: 'Vendor Operations' },
    { id: 'stk_4', name: 'David Patel', email: 'david.patel@goldiee.io', role: 'Technical Steward', department: 'Data Engineering' },
    { id: 'stk_5', name: 'Sofia Alvarez', email: 'sofia.alvarez@goldiee.io', role: 'Data Owner', department: 'Commercial Operations' },
  ];

  const domains: GovernanceDomain[] = [
    { id: 'dom_supplier', name: 'Supplier Master', code: 'SUP', description: 'Third-party vendors, tax identities, payment terms, and spend telemetry.', ownerId: 'stk_2', color: '#1d4ed8' },
    { id: 'dom_customer', name: 'Customer 360', code: 'CUS', description: 'Enterprise buyer accounts, contacts, tiers, and lifetime value.', ownerId: 'stk_5', color: '#0f766e' },
    { id: 'dom_reference', name: 'Reference & Compliance', code: 'REF', description: 'Standardized ISO country codes, currencies, and sanctions status.', ownerId: 'stk_1', color: '#b45309' },
  ];

  // MDM Entities
  const supplierEntity: MdmEntity = {
    id: 'ent_supplier',
    name: 'Supplier',
    label: 'Supplier',
    description: 'Golden vendor entity consolidated across SAP ERP, Ariba Network, and Legacy Procurement.',
    surrogateKeyPrefix: 'GLD-SUP',
    businessKeyAttribute: 'tax_id',
    domainId: 'dom_supplier',
    ownerId: 'stk_2',
    stewardId: 'stk_3',
    createdAt: ts,
    updatedAt: ts,
    attributes: [
      { name: 'golden_id', label: 'Golden ID', dataType: 'string', required: true, isBusinessKey: false, isSurrogateKey: true, isCde: true, description: 'System-assigned golden surrogate key.' },
      { name: 'supplier_name', label: 'Supplier Name', dataType: 'string', required: true, isBusinessKey: false, isSurrogateKey: false, isCde: true, description: 'Legal registered vendor name.' },
      { name: 'tax_id', label: 'Tax ID / EIN', dataType: 'string', required: true, isBusinessKey: true, isSurrogateKey: false, isCde: true, description: 'Government-issued tax identifier (business key).' },
      { name: 'email', label: 'AP Email', dataType: 'email', required: true, isBusinessKey: false, isSurrogateKey: false, isCde: true, description: 'Accounts payable contact email.' },
      { name: 'phone', label: 'Phone', dataType: 'phone', required: false, isBusinessKey: false, isSurrogateKey: false, isCde: false, description: 'Primary switchboard number.' },
      { name: 'country_code', label: 'Country Code', dataType: 'lookup', required: true, isBusinessKey: false, isSurrogateKey: false, isCde: true, lookupTable: 'ref_countries', lookupColumn: 'country_code', description: 'ISO 2-letter country reference.' },
      { name: 'city', label: 'City', dataType: 'string', required: false, isBusinessKey: false, isSurrogateKey: false, isCde: false },
      { name: 'postal_code', label: 'Postal Code', dataType: 'string', required: false, isBusinessKey: false, isSurrogateKey: false, isCde: false },
      { name: 'annual_spend', label: 'Annual Spend (USD)', dataType: 'number', required: false, isBusinessKey: false, isSurrogateKey: false, isCde: true, description: 'Trailing 12-month approved spend.' },
      { name: 'status', label: 'Status', dataType: 'string', required: true, isBusinessKey: false, isSurrogateKey: false, isCde: false },
    ],
    relationships: [
      { id: 'rel_sup_cust', name: 'Partner Account', fromEntityId: 'ent_supplier', toEntityId: 'ent_customer', cardinality: 'N:M', foreignKeyAttr: 'country_code', description: 'Shared geography/partner cross-reference.' },
    ],
    layout: {
      entityId: 'ent_supplier',
      showTrustBadges: true,
      showProvenance: true,
      relatedPanels: {
        crosswalks: true,
        quality_exceptions: true,
        merge_history: true,
        relationships: true,
      },
      sections: [
        { id: 'sec_identity', title: 'Legal Identity & Classification', columns: 2, fields: ['golden_id', 'supplier_name', 'tax_id', 'status'] },
        { id: 'sec_contact', title: 'Contact & Location', columns: 2, fields: ['email', 'phone', 'country_code', 'city', 'postal_code'] },
        { id: 'sec_financial', title: 'Commercial Summary', columns: 1, fields: ['annual_spend'] },
      ],
    },
  };

  const customerEntity: MdmEntity = {
    id: 'ent_customer',
    name: 'Customer',
    label: 'Customer',
    description: 'B2B customer account master consolidated from Salesforce CRM.',
    surrogateKeyPrefix: 'GLD-CUS',
    businessKeyAttribute: 'company_name',
    domainId: 'dom_customer',
    ownerId: 'stk_5',
    stewardId: 'stk_3',
    createdAt: ts,
    updatedAt: ts,
    attributes: [
      { name: 'golden_id', label: 'Golden ID', dataType: 'string', required: true, isBusinessKey: false, isSurrogateKey: true, isCde: true },
      { name: 'company_name', label: 'Company Name', dataType: 'string', required: true, isBusinessKey: true, isSurrogateKey: false, isCde: true },
      { name: 'contact_email', label: 'Contact Email', dataType: 'email', required: true, isBusinessKey: false, isSurrogateKey: false, isCde: true },
      { name: 'phone', label: 'Phone', dataType: 'phone', required: false, isBusinessKey: false, isSurrogateKey: false, isCde: false },
      { name: 'country_code', label: 'Country', dataType: 'lookup', required: true, isBusinessKey: false, isSurrogateKey: false, isCde: false, lookupTable: 'ref_countries', lookupColumn: 'country_code' },
      { name: 'city', label: 'City', dataType: 'string', required: false, isBusinessKey: false, isSurrogateKey: false, isCde: false },
      { name: 'tier', label: 'Account Tier', dataType: 'string', required: false, isBusinessKey: false, isSurrogateKey: false, isCde: false },
      { name: 'lifetime_value', label: 'Lifetime Value (USD)', dataType: 'number', required: false, isBusinessKey: false, isSurrogateKey: false, isCde: true },
    ],
    relationships: [],
    layout: {
      entityId: 'ent_customer',
      showTrustBadges: true,
      showProvenance: true,
      relatedPanels: { crosswalks: true, quality_exceptions: true, merge_history: true, relationships: false },
      sections: [
        { id: 'sec_c_id', title: 'Account Profile', columns: 2, fields: ['golden_id', 'company_name', 'tier', 'lifetime_value'] },
        { id: 'sec_c_contact', title: 'Primary Contact', columns: 2, fields: ['contact_email', 'phone', 'country_code', 'city'] },
      ],
    },
  };

  // Survivorship Rules & Trust Downgrade Bindings
  const survivorshipRules: SurvivorshipRule[] = [
    { id: 'sv_1', entityId: 'ent_supplier', attributeName: 'supplier_name', strategy: 'source_ranking', description: 'Prefer SAP ERP legal name over portal variants.' },
    { id: 'sv_2', entityId: 'ent_supplier', attributeName: 'tax_id', strategy: 'highest_trust', description: 'Choose tax ID with highest effective trust after CDQ penalties.' },
    { id: 'sv_3', entityId: 'ent_supplier', attributeName: 'email', strategy: 'highest_trust', description: 'Downgrade malformed Ariba/Legacy emails automatically.' },
    { id: 'sv_4', entityId: 'ent_supplier', attributeName: 'phone', strategy: 'most_complete' },
    { id: 'sv_5', entityId: 'ent_supplier', attributeName: 'country_code', strategy: 'highest_trust' },
    { id: 'sv_6', entityId: 'ent_supplier', attributeName: 'city', strategy: 'source_ranking' },
    { id: 'sv_7', entityId: 'ent_supplier', attributeName: 'postal_code', strategy: 'source_ranking' },
    { id: 'sv_8', entityId: 'ent_supplier', attributeName: 'annual_spend', strategy: 'most_recent', description: 'Use most recently reported spend figure.' },
    { id: 'sv_9', entityId: 'ent_supplier', attributeName: 'status', strategy: 'most_recent' },
    { id: 'sv_10', entityId: 'ent_customer', attributeName: 'company_name', strategy: 'highest_trust' },
    { id: 'sv_11', entityId: 'ent_customer', attributeName: 'contact_email', strategy: 'most_recent' },
    { id: 'sv_12', entityId: 'ent_customer', attributeName: 'lifetime_value', strategy: 'most_recent' },
  ];

  const trustDowngradeBindings: TrustDowngradeBinding[] = [
    { id: 'tdb_crit', cdqSeverity: 'critical', penaltyPoints: 30, enabled: true, description: 'Severe compliance/referential failure strongly demotes source record trust.' },
    { id: 'tdb_high', cdqSeverity: 'high', penaltyPoints: 18, enabled: true, description: 'Format/email/placeholder defect demotes field winner priority.' },
    { id: 'tdb_med', cdqSeverity: 'medium', penaltyPoints: 8, enabled: true, description: 'Statistical outlier or spend range alert.' },
    { id: 'tdb_low', cdqSeverity: 'low', penaltyPoints: 3, enabled: true, description: 'Minor whitespace or style defect.' },
  ];

  // CDQ Rules & Rule Sets
  const cdqRules: CdqRule[] = [
    {
      id: 'rule_sup_email',
      name: 'Valid Supplier Email Format',
      description: 'Ensures AP email conforms to standard RFC-like address syntax.',
      tableName: 'raw_ariba_suppliers',
      columnName: 'email',
      ruleType: 'regex',
      dimension: 'validity',
      severity: 'high',
      params: { pattern: '^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$' },
      enabled: true,
      sourceSystemId: 'src_ariba',
      sourceKeyColumn: 'source_id',
    },
    {
      id: 'rule_sup_tax',
      name: 'Valid Tax ID Pattern',
      description: 'Tax ID must start with a 2-letter ISO prefix and contain at least 6 alphanumeric characters.',
      tableName: 'raw_ariba_suppliers',
      columnName: 'tax_id',
      ruleType: 'regex',
      dimension: 'validity',
      severity: 'critical',
      params: { pattern: '^[A-Z]{2}[-]?[A-Z0-9-]{6,}$' },
      enabled: true,
      sourceSystemId: 'src_ariba',
      sourceKeyColumn: 'source_id',
    },
    {
      id: 'rule_sup_country',
      name: 'ISO Country Referential Check',
      description: 'Every supplier country_code must exist in ref_countries.',
      tableName: 'raw_ariba_suppliers',
      columnName: 'country_code',
      ruleType: 'referential',
      dimension: 'consistency',
      severity: 'critical',
      params: { refTable: 'ref_countries', refColumn: 'country_code' },
      enabled: true,
      sourceSystemId: 'src_ariba',
      sourceKeyColumn: 'source_id',
    },
    {
      id: 'rule_sup_spend_range',
      name: 'Annual Spend Sanity Bounds',
      description: 'Annual spend must be between $0 and $25,000,000.',
      tableName: 'raw_ariba_suppliers',
      columnName: 'annual_spend',
      ruleType: 'range',
      dimension: 'accuracy',
      severity: 'medium',
      params: { min: 0, max: 25000000 },
      enabled: true,
      sourceSystemId: 'src_ariba',
      sourceKeyColumn: 'source_id',
    },
    {
      id: 'rule_sup_status',
      name: 'Allowed Supplier Status Domain',
      description: 'Status must be ACTIVE, INACTIVE, or ON_HOLD.',
      tableName: 'raw_ariba_suppliers',
      columnName: 'status',
      ruleType: 'domain',
      dimension: 'consistency',
      severity: 'low',
      params: { allowedValues: ['ACTIVE', 'INACTIVE', 'ON_HOLD'] },
      enabled: true,
      sourceSystemId: 'src_ariba',
      sourceKeyColumn: 'source_id',
    },
    {
      id: 'rule_sup_name_expr',
      name: 'No Leading/Trailing Spaces in Name',
      description: 'Flags un-trimmed supplier names entering from Ariba.',
      tableName: 'raw_ariba_suppliers',
      columnName: 'supplier_name',
      ruleType: 'custom_expr',
      dimension: 'consistency',
      severity: 'low',
      params: { expression: 'supplier_name = TRIM(supplier_name)' },
      enabled: true,
      sourceSystemId: 'src_ariba',
      sourceKeyColumn: 'source_id',
    },
    {
      id: 'rule_leg_email',
      name: 'Legacy Email Not Placeholder',
      description: 'Rejects null or placeholder tokens like TBD/UNKNOWN/N/A.',
      tableName: 'raw_legacy_vendors',
      columnName: 'email',
      ruleType: 'not_null',
      dimension: 'completeness',
      severity: 'high',
      params: {},
      enabled: true,
      sourceSystemId: 'src_legacy',
      sourceKeyColumn: 'source_id',
    },
    {
      id: 'rule_leg_tax',
      name: 'Legacy Tax ID Not Placeholder',
      description: 'Flags missing or placeholder tax IDs in legacy procurement extract.',
      tableName: 'raw_legacy_vendors',
      columnName: 'tax_id',
      ruleType: 'not_null',
      dimension: 'completeness',
      severity: 'critical',
      params: {},
      enabled: true,
      sourceSystemId: 'src_legacy',
      sourceKeyColumn: 'source_id',
    },
    {
      id: 'rule_leg_country',
      name: 'Legacy Country Referential Check',
      description: 'Country code must match ref_countries.',
      tableName: 'raw_legacy_vendors',
      columnName: 'country_code',
      ruleType: 'referential',
      dimension: 'consistency',
      severity: 'critical',
      params: { refTable: 'ref_countries', refColumn: 'country_code' },
      enabled: true,
      sourceSystemId: 'src_legacy',
      sourceKeyColumn: 'source_id',
    },
    {
      id: 'rule_erp_email',
      name: 'ERP Supplier Email Validity',
      description: 'Verifies baseline email hygiene on SAP ERP suppliers.',
      tableName: 'raw_erp_suppliers',
      columnName: 'email',
      ruleType: 'regex',
      dimension: 'validity',
      severity: 'high',
      params: { pattern: '^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$' },
      enabled: true,
      sourceSystemId: 'src_erp',
      sourceKeyColumn: 'source_id',
    },
  ];

  const baseRuleSets: CdqRuleSet[] = [
    {
      id: 'rs_ariba_dq',
      name: 'Ariba Supplier Quality Suite',
      description: 'Validates format, tax ID compliance, country referential integrity, and spend outliers before MDM trust scoring.',
      tableName: 'raw_ariba_suppliers',
      ruleIds: ['rule_sup_email', 'rule_sup_tax', 'rule_sup_country', 'rule_sup_spend_range', 'rule_sup_status', 'rule_sup_name_expr'],
      dimensionScores: { completeness: 100, validity: 100, consistency: 100, uniqueness: 100, accuracy: 100 },
    },
    {
      id: 'rs_legacy_dq',
      name: 'Legacy Vendor Hygiene Suite',
      description: 'Catches placeholder tokens and orphan country codes in historical vendor migration data.',
      tableName: 'raw_legacy_vendors',
      ruleIds: ['rule_leg_email', 'rule_leg_tax', 'rule_leg_country'],
      dimensionScores: { completeness: 100, validity: 100, consistency: 100, uniqueness: 100, accuracy: 100 },
    },
  ];

  // Execute CDQ suites & profiling out of the box
  let currentRules = [...cdqRules];
  const updatedRuleSets: CdqRuleSet[] = [];
  const allExceptions = [];
  const allSignals = [];

  for (const rs of baseRuleSets) {
    const out = runRuleSet(db, rs, currentRules, sourceSystems, trustDowngradeBindings);
    currentRules = out.updatedRules;
    updatedRuleSets.push(out.updatedRuleSet);
    allExceptions.push(...out.exceptions);
    allSignals.push(...out.trustSignals);
  }

  const profiles = {
    raw_ariba_suppliers: profileTable(db, 'raw_ariba_suppliers'),
    raw_legacy_vendors: profileTable(db, 'raw_legacy_vendors'),
    raw_erp_suppliers: profileTable(db, 'raw_erp_suppliers'),
  };

  // Build MDM XREFs & Golden Records with realistic clusters + False Merge Scenario on GLD-SUP-1001
  const makeXref = (
    xrefId: string,
    entityId: string,
    sourceSystemId: string,
    sourceKey: string,
    sourceTable: string,
    goldenId: string,
    attrs: Record<string, string | number | null>,
    lastUpdated: string,
    note: string
  ): XrefRecord => {
    const src = sourceSystems.find((s) => s.id === sourceSystemId)!;
    return {
      xrefId,
      entityId,
      sourceSystemId,
      sourceKey,
      sourceTable,
      attributes: attrs,
      lastUpdated,
      baseTrust: src.baseTrust,
      cdqPenalty: 0,
      effectiveTrust: src.baseTrust,
      goldenId,
      status: 'active',
      history: [{ timestamp: lastUpdated, action: 'ingested', toGoldenId: goldenId, actor: 'CDI:SeedLoad', note }],
    };
  };

  const rawXrefs: XrefRecord[] = [
    // GLD-SUP-1001: INTENTIONAL FALSE MERGE! ERP-1001 + ARB-2001 (legitimate match) + ARB-2099 (subsidiary FALSE MERGE!) + LEG-3001
    makeXref('XRF-ERP-1001', 'ent_supplier', 'src_erp', 'ERP-1001', 'raw_erp_suppliers', 'GLD-SUP-1001', {
      supplier_name: 'Apex Global Logistics Inc.', tax_id: 'US-84-2910442', email: 'ap@apexglobal.com', phone: '+1-201-555-0101', country_code: 'US', city: 'Hoboken', postal_code: '07030', annual_spend: 4250000, status: 'ACTIVE',
    }, '2026-12-10T10:00:00Z', 'Initial SAP ERP load'),
    makeXref('XRF-ARB-2001', 'ent_supplier', 'src_ariba', 'ARB-2001', 'raw_ariba_suppliers', 'GLD-SUP-1001', {
      supplier_name: 'Apex Global Logistics', tax_id: 'US-84-2910442', email: 'ar-desk@apexglobal.com', phone: '+1-201-555-0101', country_code: 'US', city: 'Hoboken', postal_code: '07030', annual_spend: 4320000, status: 'ACTIVE',
    }, '2026-12-18T14:20:00Z', 'Auto-matched to ERP-1001 on tax_id + name'),
    makeXref('XRF-ARB-2099', 'ent_supplier', 'src_ariba', 'ARB-2099', 'raw_ariba_suppliers', 'GLD-SUP-1001', {
      supplier_name: 'Apex Logistics Midwest LLC', tax_id: 'US-45-9981726', email: 'midwest-ap@apexmidwest.com', phone: '+1-312-555-0944', country_code: 'US', city: 'Indianapolis', postal_code: '46204', annual_spend: 1190000, status: 'ACTIVE',
    }, '2026-12-19T09:15:00Z', 'Over-aggressive fuzzy match merged subsidiary ARB-2099 with distinct EIN!'),
    makeXref('XRF-LEG-3001', 'ent_supplier', 'src_legacy', 'LEG-3001', 'raw_legacy_vendors', 'GLD-SUP-1001', {
      supplier_name: 'APEX GLOBAL LOGISTICS INC', tax_id: 'US-84-2910442', email: 'TBD', phone: '+1-201-555-0101', country_code: 'US', city: 'Hoboken', postal_code: '07030', annual_spend: 4100000, status: 'ACTIVE',
    }, '2025-11-04T08:00:00Z', 'Legacy migration linked to GLD-SUP-1001'),

    // GLD-SUP-1002: Clean multi-source with Ariba malformed email downgraded by CDQ!
    makeXref('XRF-ERP-1002', 'ent_supplier', 'src_erp', 'ERP-1002', 'raw_erp_suppliers', 'GLD-SUP-1002', {
      supplier_name: 'Meridian Precision Parts Ltd', tax_id: 'GB-99102488', email: 'billing@meridianparts.co.uk', phone: '+44-20-7946-0192', country_code: 'GB', city: 'London', postal_code: 'EC1A1BB', annual_spend: 1890000, status: 'ACTIVE',
    }, '2026-12-12T10:00:00Z', 'ERP extract'),
    makeXref('XRF-ARB-2002', 'ent_supplier', 'src_ariba', 'ARB-2002', 'raw_ariba_suppliers', 'GLD-SUP-1002', {
      supplier_name: 'Meridian Precision Parts Limited', tax_id: 'GB-99102488', email: 'billing@@meridianparts.co.uk', phone: '+44-20-7946-0192', country_code: 'GB', city: 'London', postal_code: 'EC1A1BB', annual_spend: 1910000, status: 'ACTIVE',
    }, '2026-12-19T12:00:00Z', 'Merged via exact tax_id'),

    // GLD-SUP-1003: Nordic Steelworks (Ariba has invalid country XX -> downgraded by CDQ!)
    makeXref('XRF-ERP-1003', 'ent_supplier', 'src_erp', 'ERP-1003', 'raw_erp_suppliers', 'GLD-SUP-1003', {
      supplier_name: 'Nordic Steelworks GmbH', tax_id: 'DE-812944012', email: 'finance@nordicsteel.de', phone: '+49-40-5550-2210', country_code: 'DE', city: 'Hamburg', postal_code: '20095', annual_spend: 6120000, status: 'ACTIVE',
    }, '2026-12-08T10:00:00Z', 'ERP extract'),
    makeXref('XRF-ARB-2003', 'ent_supplier', 'src_ariba', 'ARB-2003', 'raw_ariba_suppliers', 'GLD-SUP-1003', {
      supplier_name: 'Nordic Steelworks', tax_id: 'DE-812944012', email: 'orders@nordicsteel.de', phone: '+49-40-5550-2210', country_code: 'XX', city: 'Hamburg', postal_code: '20095', annual_spend: 6200000, status: 'ACTIVE',
    }, '2026-12-17T10:00:00Z', 'Merged via tax_id'),

    // Unmerged duplicate candidates for Match & Merge Demo!
    makeXref('XRF-ERP-1004', 'ent_supplier', 'src_erp', 'ERP-1004', 'raw_erp_suppliers', 'GLD-SUP-1004', {
      supplier_name: 'Kansai Microelectronics Corp', tax_id: 'JP-401288901', email: 'ar@kansaimicro.jp', phone: '+81-6-5555-0144', country_code: 'JP', city: 'Osaka', postal_code: '5300001', annual_spend: 3740000, status: 'ACTIVE',
    }, '2026-12-15T10:00:00Z', 'ERP extract'),
    makeXref('XRF-ARB-2004', 'ent_supplier', 'src_ariba', 'ARB-2004', 'raw_ariba_suppliers', 'GLD-SUP-2004', {
      supplier_name: 'Kansai Micro-Electronics Corp', tax_id: 'JP401288901', email: 'ar@kansaimicro.jp', phone: '+81-6-5555-0144', country_code: 'JP', city: 'Osaka', postal_code: '5300001', annual_spend: 3740000, status: 'ACTIVE',
    }, '2026-12-16T10:00:00Z', 'Pending match review'),

    makeXref('XRF-ERP-1005', 'ent_supplier', 'src_erp', 'ERP-1005', 'raw_erp_suppliers', 'GLD-SUP-1005', {
      supplier_name: 'Sunbeam Packaging Solutions', tax_id: 'IN-27AABCS1429B', email: 'accounts@sunbeampack.in', phone: '+91-22-4090-1122', country_code: 'IN', city: 'Mumbai', postal_code: '400001', annual_spend: 940000, status: 'ACTIVE',
    }, '2026-12-11T10:00:00Z', 'ERP extract'),
    makeXref('XRF-ARB-2005', 'ent_supplier', 'src_ariba', 'ARB-2005', 'raw_ariba_suppliers', 'GLD-SUP-2005', {
      supplier_name: 'Sunbeam Packaging Pvt Ltd', tax_id: 'IN-27AABCS1429B', email: 'accounts@sunbeampack.in', phone: '+91-22-4090-1122', country_code: 'IN', city: 'Mumbai', postal_code: '400001', annual_spend: 94500000, status: 'ACTIVE',
    }, '2026-12-20T10:00:00Z', 'Pending match review (outlier spend flagged by CDQ)'),

    makeXref('XRF-ERP-1006', 'ent_supplier', 'src_erp', 'ERP-1006', 'raw_erp_suppliers', 'GLD-SUP-1006', {
      supplier_name: 'Clearwater BioMaterials LLC', tax_id: 'US-36-4490211', email: 'invoices@clearwaterbio.com', phone: '+1-312-555-0188', country_code: 'US', city: 'Chicago', postal_code: '60606', annual_spend: 2150000, status: 'ACTIVE',
    }, '2026-12-09T10:00:00Z', 'ERP extract'),
    makeXref('XRF-ARB-2006', 'ent_supplier', 'src_ariba', 'ARB-2006', 'raw_ariba_suppliers', 'GLD-SUP-2006', {
      supplier_name: 'Clearwater Biomaterials', tax_id: 'US-36-4490211', email: 'invoices@clearwaterbio.com', phone: '+1-312-555-0188', country_code: 'US', city: 'Chicago', postal_code: '60606', annual_spend: 2140000, status: 'ACTIVE',
    }, '2026-12-11T10:00:00Z', 'Pending match review'),

    makeXref('XRF-ERP-1009', 'ent_supplier', 'src_erp', 'ERP-1009', 'raw_erp_suppliers', 'GLD-SUP-1009', {
      supplier_name: 'BlueRidge Cloud Infrastructure', tax_id: 'US-54-7781203', email: 'billing@blueridgecloud.io', phone: '+1-703-555-0133', country_code: 'US', city: 'Reston', postal_code: '20190', annual_spend: 5180000, status: 'ACTIVE',
    }, '2026-12-16T10:00:00Z', 'ERP extract'),
    makeXref('XRF-ARB-2008', 'ent_supplier', 'src_ariba', 'ARB-2008', 'raw_ariba_suppliers', 'GLD-SUP-2008', {
      supplier_name: 'Vanguard Cold Chain Corp', tax_id: 'US-77-1120983', email: 'billing@vanguardcold.com', phone: '+1-404-555-0166', country_code: 'US', city: 'Atlanta', postal_code: '30303', annual_spend: 2650000, status: 'ACTIVE',
    }, '2026-12-14T10:00:00Z', 'Ariba extract'),
    makeXref('XRF-ERP-1011', 'ent_supplier', 'src_erp', 'ERP-1011', 'raw_erp_suppliers', 'GLD-SUP-1011', {
      supplier_name: 'Silverline Medical Devices', tax_id: 'US-91-3349182', email: 'ar@silverlinemed.com', phone: '+1-617-555-0124', country_code: 'US', city: 'Boston', postal_code: '02110', annual_spend: 3310000, status: 'ACTIVE',
    }, '2026-12-13T10:00:00Z', 'ERP extract'),
    makeXref('XRF-ARB-2010', 'ent_supplier', 'src_ariba', 'ARB-2010', 'raw_ariba_suppliers', 'GLD-SUP-2010', {
      supplier_name: '  Silverline Medical Dev. Inc  ', tax_id: 'US-91-3349182', email: 'ar@silverlinemed.com', phone: '+1-617-555-0124', country_code: 'US', city: 'Boston', postal_code: '02110', annual_spend: 3315000, status: 'ACTIVE',
    }, '2026-12-20T10:00:00Z', 'Pending match review (whitespace defect)'),

    // Customer records
    makeXref('XRF-CRM-5001', 'ent_customer', 'src_crm', 'CRM-5001', 'raw_crm_customers', 'GLD-CUS-5001', {
      company_name: 'Northstar Retail Holdings', contact_email: 'procurement@northstarretail.com', phone: '+1-212-555-0110', country_code: 'US', city: 'New York', tier: 'Enterprise', lifetime_value: 8400000,
    }, '2026-12-20T10:00:00Z', 'Salesforce CRM sync'),
    makeXref('XRF-CRM-5002', 'ent_customer', 'src_crm', 'CRM-5002', 'raw_crm_customers', 'GLD-CUS-5002', {
      company_name: 'Northstar Retail Corp', contact_email: 'ops@northstarretail.com', phone: '+1-212-555-0110', country_code: 'US', city: 'New York', tier: 'Enterprise', lifetime_value: 8400000,
    }, '2026-12-18T10:00:00Z', 'Salesforce CRM sync'),
    makeXref('XRF-CRM-5003', 'ent_customer', 'src_crm', 'CRM-5003', 'raw_crm_customers', 'GLD-CUS-5003', {
      company_name: 'Cascade Health Network', contact_email: 'supply@cascadehealth.org', phone: '+1-503-555-0192', country_code: 'US', city: 'Portland', tier: 'Enterprise', lifetime_value: 6250000,
    }, '2026-12-19T10:00:00Z', 'Salesforce CRM sync'),
    makeXref('XRF-CRM-5004', 'ent_customer', 'src_crm', 'CRM-5004', 'raw_crm_customers', 'GLD-CUS-5004', {
      company_name: 'Thames Industrial Group', contact_email: 'buyer@thamesind.co.uk', phone: '+44-20-7946-0820', country_code: 'GB', city: 'London', tier: 'Strategic', lifetime_value: 4120000,
    }, '2026-12-15T10:00:00Z', 'Salesforce CRM sync'),
    makeXref('XRF-CRM-5005', 'ent_customer', 'src_crm', 'CRM-5005', 'raw_crm_customers', 'GLD-CUS-5005', {
      company_name: 'Bavaria Mobility GmbH', contact_email: 'einkauf@bavariamobility.de', phone: '+49-89-5550-4401', country_code: 'DE', city: 'Munich', tier: 'Enterprise', lifetime_value: 9100000,
    }, '2026-12-21T10:00:00Z', 'Salesforce CRM sync'),
  ];

  // Apply CDQ trust downgrade signals to XREFs right away
  const scoredXrefs = applyTrustSignals(rawXrefs, allSignals, sourceSystems);

  // Build Golden Records grouped by goldenId
  const groups = new Map<string, XrefRecord[]>();
  for (const x of scoredXrefs) {
    const list = groups.get(x.goldenId) ?? [];
    list.push(x);
    groups.set(x.goldenId, list);
  }

  const goldenRecords: GoldenRecord[] = [];
  for (const [gid, cluster] of groups.entries()) {
    const ent = cluster[0].entityId === 'ent_supplier' ? supplierEntity : customerEntity;
    const isFalseMerge = gid === 'GLD-SUP-1001';
    goldenRecords.push(
      resolveGoldenRecord(gid, ent, cluster, sourceSystems, survivorshipRules, {
        status: isFalseMerge ? 'false_merge_alert' : 'active',
        version: isFalseMerge ? 3 : cluster.length > 1 ? 2 : 1,
        flagReason: isFalseMerge
          ? 'ARB-2099 ("Apex Logistics Midwest LLC", EIN US-45-9981726) appears to be a distinct legal subsidiary falsely auto-merged with Apex Global Logistics Inc. (EIN US-84-2910442).'
          : undefined,
      })
    );
  }

  // Record prior MergeEvents for audit history on GLD-SUP-1001
  const gld1001 = goldenRecords.find((g) => g.goldenId === 'GLD-SUP-1001')!;
  const mergeEvents: MergeEvent[] = [
    {
      id: 'mrg_seed_false_1001',
      entityId: 'ent_supplier',
      survivorGoldenId: 'GLD-SUP-1001',
      victimGoldenId: 'GLD-SUP-2099',
      mergedXrefIds: ['XRF-ARB-2099'],
      score: 79.4,
      method: 'auto',
      actor: 'MDM:AutoMatchJob',
      reason: 'Fuzzy name match (Apex Logistics) crossed legacy auto-merge threshold prior to EIN guard.',
      timestamp: '2026-12-19T09:16:00Z',
      isSuspectedFalseMerge: true,
      preMergeSnapshot: {
        goldenRecords: deepClone([gld1001]),
        xrefs: deepClone(scoredXrefs.filter((x) => x.goldenId === 'GLD-SUP-1001')),
      },
    },
    {
      id: 'mrg_seed_1002',
      entityId: 'ent_supplier',
      survivorGoldenId: 'GLD-SUP-1002',
      victimGoldenId: 'GLD-SUP-2002',
      mergedXrefIds: ['XRF-ARB-2002'],
      score: 96.2,
      method: 'auto',
      actor: 'MDM:AutoMatchJob',
      reason: 'Exact tax_id GB-99102488 and Jaro-Winkler name match.',
      timestamp: '2026-12-19T12:02:00Z',
      preMergeSnapshot: { goldenRecords: [], xrefs: [] },
    },
  ];

  // Match Rules
  const matchRules: MatchRule[] = [
    {
      id: 'mr_supplier_std',
      entityId: 'ent_supplier',
      name: 'Supplier Legal & Tax Matcher',
      description: 'Weighted match rule combining normalized EIN/Tax ID, fuzzy company name, phone digits, and email.',
      enabled: true,
      autoMergeThreshold: 88,
      reviewThreshold: 68,
      fieldWeights: [
        { attribute: 'tax_id', method: 'digits_only', weight: 40 },
        { attribute: 'supplier_name', method: 'token_jaccard', weight: 30 },
        { attribute: 'phone', method: 'digits_only', weight: 20 },
        { attribute: 'email', method: 'exact', weight: 10 },
      ],
    },
    {
      id: 'mr_customer_std',
      entityId: 'ent_customer',
      name: 'Customer Account Deduplication',
      description: 'Matches B2B CRM accounts by company name similarity and switchboard digits.',
      enabled: true,
      autoMergeThreshold: 90,
      reviewThreshold: 65,
      fieldWeights: [
        { attribute: 'company_name', method: 'token_jaccard', weight: 50 },
        { attribute: 'phone', method: 'digits_only', weight: 35 },
        { attribute: 'city', method: 'exact', weight: 15 },
      ],
    },
  ];

  const matchCandidates = [
    ...findMatchCandidates(goldenRecords, matchRules[0], []),
    ...findMatchCandidates(goldenRecords, matchRules[1], []),
  ];

  const stewardshipTasks: StewardshipTask[] = [
    {
      id: 'tsk_false_merge_1',
      type: 'false_merge_alert',
      title: 'Inspect suspected false merge: GLD-SUP-1001',
      description: 'Subsidiary ARB-2099 ("Apex Logistics Midwest LLC", EIN US-45-9981726) shares different tax ID and Indianapolis HQ with Apex Global Logistics Inc.',
      entityId: 'ent_supplier',
      goldenId: 'GLD-SUP-1001',
      priority: 'critical',
      status: 'open',
      assignee: 'Elena Rostova',
      createdAt: '2026-12-19T11:00:00Z',
      updatedAt: '2026-12-19T11:00:00Z',
    },
    {
      id: 'tsk_trust_1',
      type: 'trust_downgrade',
      title: 'Review CDQ trust downgrades on Ariba feed',
      description: 'ARB-2002 (malformed email) and ARB-2003 (country code XX) were downgraded automatically; SAP ERP remains winning source.',
      entityId: 'ent_supplier',
      goldenId: 'GLD-SUP-1003',
      priority: 'high',
      status: 'open',
      assignee: 'Elena Rostova',
      createdAt: '2026-12-20T08:30:00Z',
      updatedAt: '2026-12-20T08:30:00Z',
    },
    ...(matchCandidates[0]
      ? [
          {
            id: 'tsk_match_1',
            type: 'match_review' as const,
            title: `Approve candidate merge (${matchCandidates[0].score}% score)`,
            description: `${matchCandidates[0].goldenIdA} ↔ ${matchCandidates[0].goldenIdB} matched above review threshold.`,
            entityId: matchCandidates[0].entityId,
            candidateId: matchCandidates[0].id,
            priority: 'medium' as const,
            status: 'open' as const,
            assignee: 'Marcus Chen',
            createdAt: ts,
            updatedAt: ts,
          },
        ]
      : []),
  ];

  // CDI Connections, Mappings, Taskflows, Parameters, Schedules
  const connections: CdiConnection[] = [
    { id: 'conn_sqlite', name: 'Goldiee Local SQLite Hub', connectorType: 'CSV_SQLite', hostLabel: 'workspace.db', databaseName: 'goldiee_local', tables: Object.keys(tables), status: 'connected', lastTestedAt: ts, description: 'Embedded relational engine hosting uploaded CSV tables.' },
    { id: 'conn_erp', name: 'SAP S/4HANA Production', connectorType: 'SAP_ERP', hostLabel: 'sap-erp.internal:8443', databaseName: 'PRD_VENDOR', tables: ['raw_erp_suppliers'], status: 'connected', lastTestedAt: ts },
    { id: 'conn_ariba', name: 'Ariba Network Feed', connectorType: 'Ariba_Network', hostLabel: 'ariba-api.goldiee.io', databaseName: 'SUP_PORTAL', tables: ['raw_ariba_suppliers'], status: 'connected', lastTestedAt: ts },
    { id: 'conn_mdm', name: 'MDM Business 360 Ingress', connectorType: 'MDM_Ingress', hostLabel: 'mdm-hub.goldiee.io', databaseName: 'B360_SUPPLIER', tables: ['raw_erp_suppliers', 'raw_ariba_suppliers'], status: 'connected', lastTestedAt: ts },
  ];

  const mappings: CdiMapping[] = [
    {
      id: 'map_ariba_clean',
      name: 'm_ariba_supplier_cleanse_load',
      description: 'Reads Ariba suppliers, standardizes names/emails, filters minimum spend, enriches country name via lookup, executes CDQ suite, and loads curated target.',
      updatedAt: ts,
      lastRunAt: '2026-12-21T06:00:00Z',
      lastRunStatus: 'warning',
      nodes: [
        { id: 'n_src', type: 'source', label: 'SRC_ARIBA_SUPPLIERS', x: 40, y: 120, config: { tableName: 'raw_ariba_suppliers', connectionId: 'conn_ariba' } },
        {
          id: 'n_exp',
          type: 'expression',
          label: 'EXP_STANDARDIZE',
          x: 245,
          y: 120,
          config: {
            expressions: [
              { outputColumn: 'supplier_name', expression: 'TRIM(supplier_name)' },
              { outputColumn: 'email', expression: 'LOWER(TRIM(email))' },
              { outputColumn: 'country_code', expression: 'UPPER(TRIM(country_code))' },
              { outputColumn: 'source_tag', expression: '$$ENV_SOURCE_TAG' },
            ],
          },
        },
        { id: 'n_flt', type: 'filter', label: 'FLT_MIN_SPEND', x: 450, y: 120, config: { filterCondition: 'annual_spend >= $$MIN_SPEND_USD' } },
        {
          id: 'n_lkp',
          type: 'lookup',
          label: 'LKP_COUNTRY_REF',
          x: 655,
          y: 120,
          config: {
            lookupTable: 'ref_countries',
            lookupSourceKey: 'country_code',
            lookupTargetKey: 'country_code',
            lookupReturnColumns: ['country_name', 'region'],
          },
        },
        {
          id: 'n_cdq',
          type: 'cdq_check',
          label: 'CDQ_SUPPLIER_GATE',
          x: 860,
          y: 120,
          config: { ruleSetId: 'rs_ariba_dq', rejectInvalidRows: true },
        },
        {
          id: 'n_tgt',
          type: 'target',
          label: 'TGT_CURATED_SUPPLIERS',
          x: 1065,
          y: 120,
          config: { targetMode: 'sqlite_table', tableName: 'curated_suppliers' },
        },
      ],
      edges: [
        { id: 'e1', sourceNodeId: 'n_src', targetNodeId: 'n_exp' },
        { id: 'e2', sourceNodeId: 'n_exp', targetNodeId: 'n_flt' },
        { id: 'e3', sourceNodeId: 'n_flt', targetNodeId: 'n_lkp' },
        { id: 'e4', sourceNodeId: 'n_lkp', targetNodeId: 'n_cdq' },
        { id: 'e5', sourceNodeId: 'n_cdq', targetNodeId: 'n_tgt' },
      ],
    },
    {
      id: 'map_legacy_to_mdm',
      name: 'm_legacy_vendors_to_mdm',
      description: 'Filters active legacy vendors, trims company names, validates via Legacy Hygiene Suite, and stages XREFs into MDM Supplier.',
      updatedAt: ts,
      nodes: [
        { id: 'l_src', type: 'source', label: 'SRC_LEGACY_VENDORS', x: 50, y: 120, config: { tableName: 'raw_legacy_vendors', connectionId: 'conn_sqlite' } },
        { id: 'l_flt', type: 'filter', label: 'FLT_ACTIVE_ONLY', x: 280, y: 120, config: { filterCondition: "status = 'ACTIVE'" } },
        {
          id: 'l_exp',
          type: 'expression',
          label: 'EXP_TRIM_FIELDS',
          x: 510,
          y: 120,
          config: {
            expressions: [
              { outputColumn: 'supplier_name', expression: 'TRIM(supplier_name)' },
              { outputColumn: 'country_code', expression: 'UPPER(TRIM(country_code))' },
            ],
          },
        },
        {
          id: 'l_tgt',
          type: 'target',
          label: 'MDM_STG_SUPPLIER',
          x: 740,
          y: 120,
          config: {
            targetMode: 'mdm_staging',
            targetEntityId: 'ent_supplier',
            sourceSystemId: 'src_legacy',
            sourceKeyColumn: 'source_id',
          },
        },
      ],
      edges: [
        { id: 'le1', sourceNodeId: 'l_src', targetNodeId: 'l_flt' },
        { id: 'le2', sourceNodeId: 'l_flt', targetNodeId: 'l_exp' },
        { id: 'le3', sourceNodeId: 'l_exp', targetNodeId: 'l_tgt' },
      ],
    },
  ];

  const taskflows: CdiTaskflow[] = [
    {
      id: 'tf_supplier_nightly',
      name: 'tf_nightly_supplier_360',
      description: 'End-to-end nightly orchestration: Ariba cleanse mapping -> CDQ trust refresh -> MDM match job -> CDGC catalog sync.',
      updatedAt: ts,
      lastRunAt: '2026-12-21T06:00:00Z',
      lastRunStatus: 'warning',
      steps: [
        { id: 'st1', label: 'Cleanse & Load Ariba Suppliers', type: 'mapping', refId: 'map_ariba_clean' },
        { id: 'st2', label: 'Run Legacy Vendor Hygiene Suite', type: 'cdq_ruleset', refId: 'rs_legacy_dq' },
        { id: 'st3', label: 'Refresh MDM Match Candidates', type: 'mdm_match', refId: 'mr_supplier_std' },
        { id: 'st4', label: 'Publish Metadata & Scorecards to CDGC', type: 'cdgc_sync', refId: 'sync' },
      ],
    },
    {
      id: 'tf_legacy_onboarding',
      name: 'tf_legacy_mdm_onboarding',
      description: 'Stages active legacy vendor rows into MDM and refreshes governance catalog.',
      updatedAt: ts,
      steps: [
        { id: 'st_l1', label: 'Stage Active Legacy Vendors to MDM', type: 'mapping', refId: 'map_legacy_to_mdm' },
        { id: 'st_l2', label: 'Sync CDGC Assets', type: 'cdgc_sync', refId: 'sync' },
      ],
    },
  ];

  // CDGC Glossary, Policies, Change Requests
  const classificationPolicies: ClassificationPolicy[] = [
    { id: 'pol_pii_email', name: 'PII - Email Address', code: 'PII_EMAIL', description: 'Detects electronic mail contact fields.', sensitivity: 'confidential', columnPattern: 'email', valuePattern: '@', color: '#be123c', enabled: true },
    { id: 'pol_pii_phone', name: 'PII - Phone Number', code: 'PII_PHONE', description: 'Detects telephone contact fields.', sensitivity: 'confidential', columnPattern: 'phone|tel|mobile', color: '#c2410c', enabled: true },
    { id: 'pol_fin_tax', name: 'Tax & Legal Identifier', code: 'TAX_ID', description: 'Restricted government tax/EIN/VAT identifiers.', sensitivity: 'restricted', columnPattern: 'tax_id|ein|vat|gtin', color: '#991b1b', enabled: true },
    { id: 'pol_fin_amt', name: 'Financial Metric', code: 'FIN_AMOUNT', description: 'Spend, revenue, or lifetime valuation metrics.', sensitivity: 'internal', columnPattern: 'spend|value|price|amount', color: '#1d4ed8', enabled: true },
  ];

  const glossaryTerms: GlossaryTerm[] = [
    { id: 'trm_golden', name: 'Golden Record', domainId: 'dom_supplier', definition: 'Single authoritative, deduplicated master entity record resolved via survivorship and trust policies.', synonyms: ['Best Version of Truth', 'Master Record'], status: 'approved', stewardId: 'stk_3', linkedAssetIds: ['mdm:ent_supplier', 'mdm:ent_customer'], updatedAt: ts },
    { id: 'trm_tax_id', name: 'Tax Identification Number', domainId: 'dom_supplier', definition: 'Unique government-assigned identifier distinguishing legal entities and subsidiaries during match/merge.', synonyms: ['EIN', 'VAT ID', 'TIN'], status: 'approved', stewardId: 'stk_2', linkedAssetIds: ['mdmattr:ent_supplier.tax_id', 'col:raw_erp_suppliers.tax_id', 'col:raw_ariba_suppliers.tax_id'], updatedAt: ts },
    { id: 'trm_trust', name: 'Effective Trust Score', domainId: 'dom_supplier', definition: 'Dynamic 0–100 reliability score combining source baseline trust minus active CDQ rule penalty points.', synonyms: ['Reliability Index', 'Field Confidence'], status: 'approved', stewardId: 'stk_1', linkedAssetIds: ['mdm:ent_supplier'], updatedAt: ts },
    { id: 'trm_xref', name: 'Crosswalk (XREF)', domainId: 'dom_supplier', definition: 'Persistent lineage mapping linking a source system primary key to its consolidated MDM Golden ID.', synonyms: ['Source Mapping', 'Identity Link'], status: 'approved', stewardId: 'stk_4', linkedAssetIds: ['mdm:ent_supplier'], updatedAt: ts },
    { id: 'trm_false_merge', name: 'False Merge', domainId: 'dom_supplier', definition: 'Erroneous consolidation of two distinct legal entities into one golden record requiring selective or full unmerge.', synonyms: ['Over-merge', 'Collision'], status: 'approved', stewardId: 'stk_3', linkedAssetIds: ['mdm:ent_supplier'], updatedAt: ts },
    { id: 'trm_spend', name: 'Annual Supplier Spend', domainId: 'dom_supplier', definition: 'Trailing 12-month approved invoice expenditure with a supplier in USD.', synonyms: ['T12 Spend'], status: 'approved', stewardId: 'stk_2', linkedAssetIds: ['mdmattr:ent_supplier.annual_spend'], updatedAt: ts },
    { id: 'trm_ltv', name: 'Customer Lifetime Value', domainId: 'dom_customer', definition: 'Cumulative recognized revenue attributed to an enterprise customer account.', synonyms: ['LTV', 'CLV'], status: 'approved', stewardId: 'stk_5', linkedAssetIds: ['mdmattr:ent_customer.lifetime_value'], updatedAt: ts },
    { id: 'trm_iso_country', name: 'ISO Country Code', domainId: 'dom_reference', definition: 'Two-character ISO 3166-1 alpha-2 territory code used for tax and sanctions compliance.', synonyms: ['Territory Code'], status: 'approved', stewardId: 'stk_1', linkedAssetIds: ['tbl:ref_countries', 'mdmattr:ent_supplier.country_code'], updatedAt: ts },
  ];

  const changeRequests: GovernanceChangeRequest[] = [
    {
      id: 'cr_101',
      title: 'Split subsidiary ARB-2099 from GLD-SUP-1001 & add EIN guard',
      type: 'false_merge_remediation',
      description: 'Formal governance approval to detach Apex Logistics Midwest LLC and require exact EIN match for auto-merges.',
      targetAssetId: 'mdm:ent_supplier',
      requestedBy: 'Elena Rostova',
      reviewerId: 'stk_2',
      status: 'in_review',
      comments: [{ author: 'Elena Rostova', text: 'Distinct EIN US-45-9981726 confirmed via W-9 certificate.', timestamp: '2026-12-19T11:20:00Z' }],
      createdAt: '2026-12-19T11:20:00Z',
      updatedAt: '2026-12-19T11:20:00Z',
    },
    {
      id: 'cr_102',
      title: 'Promote supplier tax_id to mandatory CDE across all feeds',
      type: 'cde_promotion',
      description: 'Mandate tax_id completeness >= 98% for onboarding into SAP S/4HANA ERP.',
      targetAssetId: 'mdmattr:ent_supplier.tax_id',
      requestedBy: 'Marcus Chen',
      reviewerId: 'stk_1',
      status: 'approved',
      comments: [{ author: 'Priya Sharma', text: 'Approved for Q1 compliance cycle.', timestamp: '2026-12-14T15:10:00Z' }],
      createdAt: '2026-12-12T09:00:00Z',
      updatedAt: '2026-12-14T15:10:00Z',
    },
    {
      id: 'cr_103',
      title: 'Deprecate legacy TBD placeholder exceptions',
      type: 'classification_exception',
      description: 'Confirm legacy migration feed remediation SLA before closing 2026 audit.',
      targetAssetId: 'tbl:raw_legacy_vendors',
      requestedBy: 'David Patel',
      reviewerId: 'stk_1',
      status: 'draft',
      comments: [],
      createdAt: '2026-12-20T14:00:00Z',
      updatedAt: '2026-12-20T14:00:00Z',
    },
  ];

  const workspace: ProjectWorkspace = {
    meta,
    tables,
    mdm: {
      entities: [supplierEntity, customerEntity],
      sourceSystems,
      survivorshipRules,
      trustDowngradeBindings,
      xrefs: scoredXrefs,
      goldenRecords,
      matchRules,
      matchCandidates,
      mergeEvents,
      unmergeEvents: [],
      doNotMatchPairs: [],
      stewardshipTasks,
    },
    cdgc: {
      assets: [],
      domains,
      glossaryTerms,
      classificationPolicies,
      stakeholders,
      changeRequests,
      scorecards: [],
    },
    cdi: {
      connections,
      mappings,
      taskflows,
      executionRuns: [
        {
          id: 'run_seed_01',
          targetType: 'taskflow',
          targetId: 'tf_supplier_nightly',
          targetName: 'tf_nightly_supplier_360',
          status: 'warning',
          startedAt: '2026-12-21T06:00:00Z',
          finishedAt: '2026-12-21T06:00:03Z',
          rowsRead: 14,
          rowsFiltered: 1,
          rowsError: 4,
          rowsLoaded: 9,
          stepLogs: [
            { timestamp: '2026-12-21T06:00:00Z', level: 'info', stage: 'SRC_ARIBA_SUPPLIERS', message: 'Read 14 rows from "raw_ariba_suppliers".', rowCount: 14 },
            { timestamp: '2026-12-21T06:00:01Z', level: 'info', stage: 'FLT_MIN_SPEND', message: 'Filtered 1 negative-spend row (ARB-2012).', rowCount: 13 },
            { timestamp: '2026-12-21T06:00:02Z', level: 'warn', stage: 'CDQ_SUPPLIER_GATE', message: 'CDQ flagged 4 records (invalid email, country XX, bad tax ID, outlier spend).', rowCount: 9 },
            { timestamp: '2026-12-21T06:00:03Z', level: 'success', stage: 'CDGC_SYNC', message: 'Published updated quality scorecards into CDGC.' },
          ],
        },
      ],
      parameters: [
        { id: 'prm_min_spend', name: '$$MIN_SPEND_USD', dataType: 'number', defaultValue: '0', description: 'Minimum annual spend threshold for supplier pipeline filter.' },
        { id: 'prm_env_tag', name: '$$ENV_SOURCE_TAG', dataType: 'string', defaultValue: "'ARIBA_PROD'", description: 'Source batch tag stamped by expression transform.' },
        { id: 'prm_min_trust', name: '$$MIN_TRUST_SCORE', dataType: 'number', defaultValue: '70', description: 'Minimum effective trust score for automated publishing.' },
      ],
      schedules: [
        { id: 'sch_nightly', name: 'Nightly Supplier 360 Refresh', taskflowId: 'tf_supplier_nightly', cronExpression: '0 6 * * *', enabled: true, lastTriggeredAt: '2026-12-21T06:00:00Z', nextRunLabel: 'Daily at 06:00 UTC' },
        { id: 'sch_legacy', name: 'Weekly Legacy Check', taskflowId: 'tf_legacy_onboarding', cronExpression: '0 4 * * 1', enabled: false, nextRunLabel: 'Paused' },
      ],
    },
    cdq: {
      rules: currentRules,
      ruleSets: updatedRuleSets,
      profiles,
      exceptions: allExceptions,
      trustSignals: allSignals,
    },
    auditLogs: [
      { id: 'aud_seed_1', module: 'cdq', action: 'ruleset_executed', actor: 'CDQ:Engine', targetType: 'ruleset', targetId: 'rs_ariba_dq', summary: `Evaluated Ariba Supplier Quality Suite (${updatedRuleSets[0]?.overallScore ?? 0}% score, ${allSignals.length} trust signals pushed to MDM).`, timestamp: '2026-12-21T06:00:02Z' },
      { id: 'aud_seed_2', module: 'mdm', action: 'auto_merge', actor: 'MDM:AutoMatchJob', targetType: 'golden_record', targetId: 'GLD-SUP-1001', summary: 'Suspected false merge detected: ARB-2099 merged into GLD-SUP-1001 (flagged for stewardship unmerge).', timestamp: '2026-12-19T09:16:00Z' },
      { id: 'aud_seed_3', module: 'cdgc', action: 'catalog_sync', actor: 'CDGC:Sync', targetType: 'project', targetId: meta.id, summary: 'Synchronized MDM entities, CSV schemas, CDI mappings, and CDQ scorecards.', timestamp: ts },
    ],
  };

  // Sync catalog & run classification scan
  const synced = syncCatalogAssets(workspace);
  const scanned = runClassificationScan(synced.assets, workspace.cdgc.classificationPolicies);
  workspace.cdgc.assets = scanned.assets;
  workspace.cdgc.scorecards = synced.scorecards;
  workspace.cdgc.lastSyncedAt = synced.lastSyncedAt;

  const sqliteBytes = exportDatabaseBytes(db);
  db.close();
  return { workspace, sqliteBytes };
}

export async function buildRetailProductHubSeed(customMeta?: Partial<ProjectMeta>): Promise<SeededProjectBundle> {
  const db: Database = await createDatabase();
  const ts = nowIso();
  const tables: ProjectWorkspace['tables'] = {};

  const p1 = importCsvAsTable(db, 'raw_pos_products', RAW_POS_PRODUCTS_CSV, tables, {
    displayName: 'POS Product Master',
    sourceFileName: 'raw_pos_products.csv',
    description: 'Store POS product SKU feed with price and GTIN formatting issues.',
    sourceSystemId: 'src_pos',
  });
  tables[p1.meta.name] = p1.meta;

  const p2 = importCsvAsTable(db, 'raw_ecom_catalog', RAW_ECOM_CATALOG_CSV, tables, {
    displayName: 'E-Commerce Catalog',
    sourceFileName: 'raw_ecom_catalog.csv',
    description: 'Online storefront catalog feed.',
    sourceSystemId: 'src_ecom',
  });
  tables[p2.meta.name] = p2.meta;

  const meta: ProjectMeta = {
    id: customMeta?.id ?? 'proj_retail_hub',
    name: customMeta?.name ?? 'Retail Product Catalog Hub',
    code: customMeta?.code ?? 'RPCH',
    description: customMeta?.description ?? 'Omnichannel product catalog workspace reconciling POS and E-Commerce SKUs with GTIN validation.',
    domain: customMeta?.domain ?? 'Retail Merchandising',
    owner: customMeta?.owner ?? 'David Patel',
    template: 'blank',
    createdAt: customMeta?.createdAt ?? ts,
    updatedAt: ts,
  };

  const sourceSystems: SourceSystem[] = [
    { id: 'src_pos', code: 'POS', name: 'In-Store POS System', rank: 1, baseTrust: 90, color: '#1d4ed8', connectorType: 'CSV_SQLite', sourceTable: 'raw_pos_products' },
    { id: 'src_ecom', code: 'ECO', name: 'E-Commerce Platform', rank: 2, baseTrust: 86, color: '#0f766e', connectorType: 'CSV_SQLite', sourceTable: 'raw_ecom_catalog' },
  ];

  const productEntity: MdmEntity = {
    id: 'ent_product',
    name: 'Product',
    label: 'Product',
    description: 'Omnichannel master SKU entity.',
    surrogateKeyPrefix: 'GLD-PRD',
    businessKeyAttribute: 'gtin',
    createdAt: ts,
    updatedAt: ts,
    attributes: [
      { name: 'golden_id', label: 'Golden ID', dataType: 'string', required: true, isBusinessKey: false, isSurrogateKey: true, isCde: true },
      { name: 'product_name', label: 'Product Name', dataType: 'string', required: true, isBusinessKey: false, isSurrogateKey: false, isCde: true },
      { name: 'gtin', label: 'GTIN Barcode', dataType: 'string', required: true, isBusinessKey: true, isSurrogateKey: false, isCde: true },
      { name: 'category', label: 'Category', dataType: 'string', required: true, isBusinessKey: false, isSurrogateKey: false, isCde: false },
      { name: 'brand', label: 'Brand', dataType: 'string', required: true, isBusinessKey: false, isSurrogateKey: false, isCde: false },
      { name: 'unit_price', label: 'Unit Price', dataType: 'number', required: true, isBusinessKey: false, isSurrogateKey: false, isCde: true },
      { name: 'status', label: 'Status', dataType: 'string', required: true, isBusinessKey: false, isSurrogateKey: false, isCde: false },
    ],
    relationships: [],
    layout: {
      entityId: 'ent_product',
      showTrustBadges: true,
      showProvenance: true,
      relatedPanels: { crosswalks: true, quality_exceptions: true, merge_history: true, relationships: false },
      sections: [
        { id: 'sec_p1', title: 'Core Merchandising', columns: 2, fields: ['golden_id', 'product_name', 'gtin', 'brand'] },
        { id: 'sec_p2', title: 'Pricing & Status', columns: 2, fields: ['category', 'unit_price', 'status'] },
      ],
    },
  };

  const cdqRules: CdqRule[] = [
    {
      id: 'rule_prd_price',
      name: 'Positive Unit Price',
      description: 'Unit price must be greater than 0.',
      tableName: 'raw_pos_products',
      columnName: 'unit_price',
      ruleType: 'range',
      dimension: 'accuracy',
      severity: 'critical',
      params: { min: 0.01, max: 10000 },
      enabled: true,
      sourceSystemId: 'src_pos',
      sourceKeyColumn: 'sku',
    },
    {
      id: 'rule_prd_gtin',
      name: 'Valid 13-digit GTIN',
      description: 'Barcode must be 13 numeric digits.',
      tableName: 'raw_pos_products',
      columnName: 'gtin',
      ruleType: 'regex',
      dimension: 'validity',
      severity: 'high',
      params: { pattern: '^\\d{13}$' },
      enabled: true,
      sourceSystemId: 'src_pos',
      sourceKeyColumn: 'sku',
    },
  ];

  const trustBindings: TrustDowngradeBinding[] = [
    { id: 'tdb_c', cdqSeverity: 'critical', penaltyPoints: 25, enabled: true, description: 'Invalid price demotes trust.' },
    { id: 'tdb_h', cdqSeverity: 'high', penaltyPoints: 15, enabled: true, description: 'Bad GTIN demotes trust.' },
    { id: 'tdb_m', cdqSeverity: 'medium', penaltyPoints: 8, enabled: true, description: 'Warning penalty.' },
    { id: 'tdb_l', cdqSeverity: 'low', penaltyPoints: 3, enabled: true, description: 'Minor defect.' },
  ];

  const rsOut = runRuleSet(
    db,
    {
      id: 'rs_pos_dq',
      name: 'POS Product Quality Suite',
      description: 'Validates retail GTIN barcodes and pricing.',
      tableName: 'raw_pos_products',
      ruleIds: ['rule_prd_price', 'rule_prd_gtin'],
      dimensionScores: { completeness: 100, validity: 100, consistency: 100, uniqueness: 100, accuracy: 100 },
    },
    cdqRules,
    sourceSystems,
    trustBindings
  );

  const xrefs: XrefRecord[] = [
    {
      xrefId: 'XRF-POS-101', entityId: 'ent_product', sourceSystemId: 'src_pos', sourceKey: 'POS-101', sourceTable: 'raw_pos_products',
      attributes: { product_name: 'AeroRun Pro Running Shoe', gtin: '0084123456789', category: 'Footwear', brand: 'StrideX', unit_price: 129.99, status: 'ACTIVE' },
      lastUpdated: '2026-12-19T10:00:00Z', baseTrust: 90, cdqPenalty: 0, effectiveTrust: 90, goldenId: 'GLD-PRD-1001', status: 'active',
      history: [{ timestamp: '2026-12-19T10:00:00Z', action: 'ingested', toGoldenId: 'GLD-PRD-1001', actor: 'CDI:Seed', note: 'POS feed' }],
    },
    {
      xrefId: 'XRF-ECO-901', entityId: 'ent_product', sourceSystemId: 'src_ecom', sourceKey: 'ECO-901', sourceTable: 'raw_ecom_catalog',
      attributes: { product_name: 'AeroRun Pro Running Shoes', gtin: '0084123456789', category: 'Footwear', brand: 'StrideX', unit_price: 129.99, status: 'ACTIVE' },
      lastUpdated: '2026-12-20T10:00:00Z', baseTrust: 86, cdqPenalty: 0, effectiveTrust: 86, goldenId: 'GLD-PRD-1001', status: 'active',
      history: [{ timestamp: '2026-12-20T10:00:00Z', action: 'merged', toGoldenId: 'GLD-PRD-1001', actor: 'MDM:Auto', note: 'Matched on GTIN' }],
    },
    {
      xrefId: 'XRF-POS-105', entityId: 'ent_product', sourceSystemId: 'src_pos', sourceKey: 'POS-105', sourceTable: 'raw_pos_products',
      attributes: { product_name: 'Alpine Fleece Pullover', gtin: 'INVALID', category: 'Apparel', brand: 'SummitGear', unit_price: 84.0, status: 'ACTIVE' },
      lastUpdated: '2026-12-15T10:00:00Z', baseTrust: 90, cdqPenalty: 0, effectiveTrust: 90, goldenId: 'GLD-PRD-1005', status: 'active',
      history: [{ timestamp: '2026-12-15T10:00:00Z', action: 'ingested', toGoldenId: 'GLD-PRD-1005', actor: 'CDI:Seed', note: 'POS feed' }],
    },
  ];

  const scoredXrefs = applyTrustSignals(xrefs, rsOut.trustSignals, sourceSystems);
  const survRules: SurvivorshipRule[] = [
    { id: 'sv_p1', entityId: 'ent_product', attributeName: 'product_name', strategy: 'most_recent' },
    { id: 'sv_p2', entityId: 'ent_product', attributeName: 'unit_price', strategy: 'source_ranking' },
  ];

  const goldenRecords: GoldenRecord[] = [
    resolveGoldenRecord('GLD-PRD-1001', productEntity, scoredXrefs.filter((x) => x.goldenId === 'GLD-PRD-1001'), sourceSystems, survRules),
    resolveGoldenRecord('GLD-PRD-1005', productEntity, scoredXrefs.filter((x) => x.goldenId === 'GLD-PRD-1005'), sourceSystems, survRules),
  ];

  const workspace: ProjectWorkspace = {
    meta,
    tables,
    mdm: {
      entities: [productEntity],
      sourceSystems,
      survivorshipRules: survRules,
      trustDowngradeBindings: trustBindings,
      xrefs: scoredXrefs,
      goldenRecords,
      matchRules: [
        {
          id: 'mr_prd', entityId: 'ent_product', name: 'GTIN & Title Matcher', description: 'Matches omnichannel SKUs.', enabled: true, autoMergeThreshold: 90, reviewThreshold: 70,
          fieldWeights: [{ attribute: 'gtin', method: 'exact', weight: 60 }, { attribute: 'product_name', method: 'token_jaccard', weight: 40 }],
        },
      ],
      matchCandidates: [],
      mergeEvents: [],
      unmergeEvents: [],
      doNotMatchPairs: [],
      stewardshipTasks: [],
    },
    cdgc: {
      assets: [],
      domains: [{ id: 'dom_prd', name: 'Product Merchandising', code: 'PRD', description: 'Retail product catalog metadata.', color: '#0f766e' }],
      glossaryTerms: [
        { id: 'trm_gtin', name: 'GTIN Barcode', domainId: 'dom_prd', definition: 'Global Trade Item Number identifying retail products.', synonyms: ['UPC', 'EAN'], status: 'approved', linkedAssetIds: ['mdmattr:ent_product.gtin'], updatedAt: ts },
      ],
      classificationPolicies: [
        { id: 'pol_gtin', name: 'Product Barcode', code: 'GTIN_ID', description: 'GTIN identifiers', sensitivity: 'internal', columnPattern: 'gtin|sku', color: '#1d4ed8', enabled: true },
      ],
      stakeholders: [{ id: 'stk_r1', name: 'David Patel', email: 'david.patel@goldiee.io', role: 'Data Owner', department: 'Retail Ops' }],
      changeRequests: [],
      scorecards: [],
    },
    cdi: {
      connections: [{ id: 'conn_pos', name: 'POS SQLite Store', connectorType: 'CSV_SQLite', hostLabel: 'retail.db', databaseName: 'goldiee_retail', tables: ['raw_pos_products', 'raw_ecom_catalog'], status: 'connected', lastTestedAt: ts }],
      mappings: [
        {
          id: 'map_pos_clean', name: 'm_pos_product_cleanse', description: 'Filters valid priced POS products.', updatedAt: ts,
          nodes: [
            { id: 'pn1', type: 'source', label: 'SRC_POS_PRODUCTS', x: 50, y: 120, config: { tableName: 'raw_pos_products' } },
            { id: 'pn2', type: 'filter', label: 'FLT_POSITIVE_PRICE', x: 310, y: 120, config: { filterCondition: 'unit_price > 0' } },
            { id: 'pn3', type: 'target', label: 'TGT_CURATED_PRODUCTS', x: 570, y: 120, config: { targetMode: 'sqlite_table', tableName: 'curated_products' } },
          ],
          edges: [
            { id: 'pe1', sourceNodeId: 'pn1', targetNodeId: 'pn2' },
            { id: 'pe2', sourceNodeId: 'pn2', targetNodeId: 'pn3' },
          ],
        },
      ],
      taskflows: [],
      executionRuns: [],
      parameters: [],
      schedules: [],
    },
    cdq: {
      rules: rsOut.updatedRules,
      ruleSets: [rsOut.updatedRuleSet],
      profiles: { raw_pos_products: profileTable(db, 'raw_pos_products') },
      exceptions: rsOut.exceptions,
      trustSignals: rsOut.trustSignals,
    },
    auditLogs: [
      { id: 'aud_r1', module: 'cdq', action: 'ruleset_executed', actor: 'CDQ:Engine', targetType: 'ruleset', targetId: 'rs_pos_dq', summary: `Evaluated POS Product Quality Suite (${rsOut.updatedRuleSet.overallScore}%).`, timestamp: ts },
    ],
  };

  const synced = syncCatalogAssets(workspace);
  workspace.cdgc.assets = runClassificationScan(synced.assets, workspace.cdgc.classificationPolicies).assets;
  workspace.cdgc.scorecards = synced.scorecards;
  workspace.cdgc.lastSyncedAt = synced.lastSyncedAt;

  const sqliteBytes = exportDatabaseBytes(db);
  db.close();
  return { workspace, sqliteBytes };
}

export async function buildBlankProjectSeed(meta: ProjectMeta): Promise<SeededProjectBundle> {
  const db: Database = await createDatabase();
  const ts = nowIso();
  const workspace: ProjectWorkspace = {
    meta: { ...meta, template: 'blank', updatedAt: ts },
    tables: {},
    mdm: {
      entities: [],
      sourceSystems: [
        { id: 'src_default', code: 'SRC1', name: 'Primary Source System', rank: 1, baseTrust: 90, color: '#1d4ed8', connectorType: 'CSV_SQLite' },
      ],
      survivorshipRules: [],
      trustDowngradeBindings: [
        { id: 'tdb_crit', cdqSeverity: 'critical', penaltyPoints: 25, enabled: true, description: 'Critical rule failure.' },
        { id: 'tdb_high', cdqSeverity: 'high', penaltyPoints: 15, enabled: true, description: 'High severity failure.' },
        { id: 'tdb_med', cdqSeverity: 'medium', penaltyPoints: 8, enabled: true, description: 'Medium severity failure.' },
        { id: 'tdb_low', cdqSeverity: 'low', penaltyPoints: 3, enabled: true, description: 'Low severity failure.' },
      ],
      xrefs: [],
      goldenRecords: [],
      matchRules: [],
      matchCandidates: [],
      mergeEvents: [],
      unmergeEvents: [],
      doNotMatchPairs: [],
      stewardshipTasks: [],
    },
    cdgc: {
      assets: [],
      domains: [{ id: 'dom_core', name: 'Core Data Domain', code: 'CORE', description: 'Default workspace governance domain.', color: '#0f766e' }],
      glossaryTerms: [],
      classificationPolicies: [
        { id: 'pol_email', name: 'Email Address', code: 'PII_EMAIL', description: 'Detects email columns.', sensitivity: 'confidential', columnPattern: 'email', color: '#be123c', enabled: true },
      ],
      stakeholders: [{ id: 'stk_owner', name: meta.owner || 'Workspace Owner', email: 'owner@goldiee.io', role: 'Governance Lead', department: meta.domain || 'Data Office' }],
      changeRequests: [],
      scorecards: [],
      lastSyncedAt: ts,
    },
    cdi: {
      connections: [{ id: 'conn_local', name: 'Workspace SQLite Store', connectorType: 'CSV_SQLite', hostLabel: 'workspace.db', databaseName: meta.code.toLowerCase(), tables: [], status: 'connected', lastTestedAt: ts }],
      mappings: [],
      taskflows: [],
      executionRuns: [],
      parameters: [],
      schedules: [],
    },
    cdq: {
      rules: [],
      ruleSets: [],
      profiles: {},
      exceptions: [],
      trustSignals: [],
    },
    auditLogs: [
      { id: 'aud_init', module: 'hub', action: 'project_created', actor: meta.owner || 'User', targetType: 'project', targetId: meta.id, summary: `Created blank workspace "${meta.name}".`, timestamp: ts },
    ],
  };
  const sqliteBytes = exportDatabaseBytes(db);
  db.close();
  return { workspace, sqliteBytes };
}
