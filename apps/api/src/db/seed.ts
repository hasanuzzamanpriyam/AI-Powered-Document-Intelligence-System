import { getPool, query, closePool, transaction } from './client.js';
import 'dotenv/config';

interface SeedDocument {
  filename: string;
  original_filename: string;
  mime_type: string;
  file_size: number;
  storage_path: string;
  status: 'pending' | 'processing' | 'needs_review' | 'completed' | 'failed';
  page_count: number;
  sheet_count: number;
}

interface SeedInvoice {
  document_id: string;
  invoice_number: string;
  invoice_date: string;
  due_date: string;
  vendor_name: string;
  vendor_address: string;
  vendor_tax_id: string;
  customer_name: string;
  customer_address: string;
  customer_tax_id: string;
  currency: string;
  subtotal: number;
  tax_amount: number;
  total_amount: number;
  line_items: unknown[];
  needs_review: boolean;
  confidence_score: number;
}

interface SeedPage {
  document_id: string;
  page_number: number;
  sheet_name: string | null;
  raw_text: string;
  parsed_rows: unknown[];
}

interface SeedValidationIssue {
  document_id: string;
  invoice_id: string | null;
  rule_code: string;
  severity: 'info' | 'warning' | 'error';
  message: string;
  field_name: string | null;
  resolved: boolean;
}

const seedDocuments: SeedDocument[] = [
  {
    filename: 'invoice_001.pdf',
    original_filename: 'INV-2024-001.pdf',
    mime_type: 'application/pdf',
    file_size: 245760,
    storage_path: '/uploads/invoice_001.pdf',
    status: 'completed',
    page_count: 1,
    sheet_count: 0,
  },
  {
    filename: 'invoice_002.xlsx',
    original_filename: 'Invoice_March_2024.xlsx',
    mime_type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    file_size: 102400,
    storage_path: '/uploads/invoice_002.xlsx',
    status: 'completed',
    page_count: 0,
    sheet_count: 2,
  },
  {
    filename: 'receipt_001.pdf',
    original_filename: 'Receipt_Store_ABC.pdf',
    mime_type: 'application/pdf',
    file_size: 156789,
    storage_path: '/uploads/receipt_001.pdf',
    status: 'needs_review',
    page_count: 1,
    sheet_count: 0,
  },
  {
    filename: 'invoice_003.pdf',
    original_filename: 'INV-2024-003_TechCorp.pdf',
    mime_type: 'application/pdf',
    file_size: 312450,
    storage_path: '/uploads/invoice_003.pdf',
    status: 'processing',
    page_count: 2,
    sheet_count: 0,
  },
  {
    filename: 'invoice_004.pdf',
    original_filename: 'INV-2024-004_GlobalSupply.pdf',
    mime_type: 'application/pdf',
    file_size: 198765,
    storage_path: '/uploads/invoice_004.pdf',
    status: 'failed',
    page_count: 1,
    sheet_count: 0,
  },
];

const seedInvoices: Omit<SeedInvoice, 'document_id'>[] = [
  {
    invoice_number: 'INV-2024-001',
    invoice_date: '2024-01-15',
    due_date: '2024-02-14',
    vendor_name: 'Acme Corporation',
    vendor_address: '123 Business Ave, Suite 100, New York, NY 10001',
    vendor_tax_id: 'US123456789',
    customer_name: 'TechStart Inc.',
    customer_address: '456 Innovation Dr, San Francisco, CA 94105',
    customer_tax_id: 'US987654321',
    currency: 'USD',
    subtotal: 1500.00,
    tax_amount: 120.00,
    total_amount: 1620.00,
    line_items: [
      { description: 'Software Development Services', quantity: 10, unit_price: 100.00, total: 1000.00 },
      { description: 'Cloud Infrastructure Setup', quantity: 1, unit_price: 500.00, total: 500.00 },
    ],
    needs_review: false,
    confidence_score: 0.95,
  },
  {
    invoice_number: 'INV-2024-002',
    invoice_date: '2024-03-01',
    due_date: '2024-03-31',
    vendor_name: 'Global Supply Co.',
    vendor_address: '789 Industrial Blvd, Chicago, IL 60601',
    vendor_tax_id: 'US456789123',
    customer_name: 'TechStart Inc.',
    customer_address: '456 Innovation Dr, San Francisco, CA 94105',
    customer_tax_id: 'US987654321',
    currency: 'USD',
    subtotal: 2500.00,
    tax_amount: 200.00,
    total_amount: 2700.00,
    line_items: [
      { description: 'Office Supplies - Bulk Order', quantity: 50, unit_price: 30.00, total: 1500.00 },
      { description: 'Ergonomic Chairs', quantity: 5, unit_price: 200.00, total: 1000.00 },
    ],
    needs_review: false,
    confidence_score: 0.92,
  },
  {
    invoice_number: 'REC-2024-001',
    invoice_date: '2024-02-20',
    due_date: '2024-02-20',
    vendor_name: 'Store ABC',
    vendor_address: '321 Retail St, Los Angeles, CA 90001',
    vendor_tax_id: 'US789123456',
    customer_name: 'John Doe',
    customer_address: '555 Customer Ln, Los Angeles, CA 90002',
    customer_tax_id: '',
    currency: 'USD',
    subtotal: 85.50,
    tax_amount: 7.65,
    total_amount: 93.15,
    line_items: [
      { description: 'Notebook', quantity: 2, unit_price: 12.00, total: 24.00 },
      { description: 'Pen Set', quantity: 1, unit_price: 15.50, total: 15.50 },
      { description: 'Coffee Mug', quantity: 1, unit_price: 22.00, total: 22.00 },
      { description: 'USB Cable', quantity: 2, unit_price: 12.00, total: 24.00 },
    ],
    needs_review: true,
    confidence_score: 0.68,
  },
];

const seedPages: Omit<SeedPage, 'document_id'>[] = [
  {
    page_number: 1,
    sheet_name: null,
    raw_text: 'ACME CORPORATION\n123 Business Ave, Suite 100\nNew York, NY 10001\n\nINVOICE: INV-2024-001\nDATE: 01/15/2024\nDUE: 02/14/2024\n\nBILL TO:\nTechStart Inc.\n456 Innovation Dr\nSan Francisco, CA 94105\n\nDESCRIPTION              QTY  UNIT PRICE  TOTAL\nSoftware Development      10     $100.00  $1,000.00\nCloud Infrastructure       1     $500.00    $500.00\n\nSUBTOTAL: $1,500.00\nTAX (8%):   $120.00\nTOTAL:    $1,620.00',
    parsed_rows: [
      { description: 'Software Development Services', quantity: 10, unit_price: 100.00, total: 1000.00 },
      { description: 'Cloud Infrastructure Setup', quantity: 1, unit_price: 500.00, total: 500.00 },
    ],
  },
  {
    page_number: 1,
    sheet_name: 'Invoice',
    raw_text: 'GLOBAL SUPPLY CO.\n789 Industrial Blvd\nChicago, IL 60601\n\nINVOICE: INV-2024-002\nDATE: 03/01/2024\n\nBILL TO: TechStart Inc.\n\nOffice Supplies - Bulk Order    50    $30.00    $1,500.00\nErgonomic Chairs                 5    $200.00   $1,000.00\n\nSUBTOTAL: $2,500.00\nTAX:       $200.00\nTOTAL:    $2,700.00',
    parsed_rows: [
      { description: 'Office Supplies - Bulk Order', quantity: 50, unit_price: 30.00, total: 1500.00 },
      { description: 'Ergonomic Chairs', quantity: 5, unit_price: 200.00, total: 1000.00 },
    ],
  },
  {
    page_number: 2,
    sheet_name: 'Details',
    raw_text: 'DETAILED BREAKDOWN\n\nItem                          Qty  Price   Ext Price\nPremium Paper A4             20   $15.00     $300.00\nBallpoint Pens (box)         15   $20.00     $300.00\nSticky Notes                 10    $5.00      $50.00\nFolders                      5    $10.00     $50.00\n\nSheet Total: $700.00',
    parsed_rows: [
      { description: 'Premium Paper A4', quantity: 20, unit_price: 15.00, total: 300.00 },
      { description: 'Ballpoint Pens (box)', quantity: 15, unit_price: 20.00, total: 300.00 },
      { description: 'Sticky Notes', quantity: 10, unit_price: 5.00, total: 50.00 },
      { description: 'Folders', quantity: 5, unit_price: 10.00, total: 50.00 },
    ],
  },
  {
    page_number: 1,
    sheet_name: null,
    raw_text: 'STORE ABC\n321 Retail St\nLos Angeles, CA 90001\n\nRECEIPT: REC-2024-001\nDATE: 02/20/2024\n\nNotebook           2 x $12.00 = $24.00\nPen Set            1 x $15.50 = $15.50\nCoffee Mug         1 x $22.00 = $22.00\nUSB Cable          2 x $12.00 = $24.00\n\nSUBTOTAL: $85.50\nTAX:       $7.65\nTOTAL:    $93.15\n\nTHANK YOU!',
    parsed_rows: [
      { description: 'Notebook', quantity: 2, unit_price: 12.00, total: 24.00 },
      { description: 'Pen Set', quantity: 1, unit_price: 15.50, total: 15.50 },
      { description: 'Coffee Mug', quantity: 1, unit_price: 22.00, total: 22.00 },
      { description: 'USB Cable', quantity: 2, unit_price: 12.00, total: 24.00 },
    ],
  },
];

const seedValidationIssues: Omit<SeedValidationIssue, 'document_id' | 'invoice_id'>[] = [
  {
    rule_code: 'MISSING_VENDOR_TAX_ID',
    severity: 'warning',
    message: 'Vendor tax ID is missing or invalid',
    field_name: 'vendor_tax_id',
    resolved: false,
  },
  {
    rule_code: 'TOTAL_MISMATCH',
    severity: 'error',
    message: 'Line items total does not match invoice total',
    field_name: 'total_amount',
    resolved: false,
  },
  {
    rule_code: 'LOW_CONFIDENCE',
    severity: 'warning',
    message: 'Extraction confidence below threshold (0.7)',
    field_name: 'confidence_score',
    resolved: false,
  },
  {
    rule_code: 'MISSING_DUE_DATE',
    severity: 'info',
    message: 'Due date not specified on invoice',
    field_name: 'due_date',
    resolved: true,
  },
];

async function seedDatabase(): Promise<void> {
  console.log('🌱 Starting database seed...');

  try {
    // Clear existing data (in correct order due to foreign keys)
    console.log('🧹 Clearing existing data...');
    await query('TRUNCATE TABLE document_corrections, validation_issues, document_embeddings, extracted_invoices, document_pages_or_sheets, processing_jobs, documents RESTART IDENTITY CASCADE');

    // Insert documents
    console.log('📄 Inserting documents...');
    const documentIds: string[] = [];
    for (const doc of seedDocuments) {
      const result = await query(
        `INSERT INTO documents (filename, original_filename, mime_type, file_size, storage_path, status, page_count, sheet_count)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id`,
        [doc.filename, doc.original_filename, doc.mime_type, doc.file_size, doc.storage_path, doc.status, doc.page_count, doc.sheet_count]
      );
      documentIds.push(result.rows[0].id);
      console.log(`  ✓ Created document: ${doc.original_filename} (${result.rows[0].id})`);
    }

    // Insert extracted invoices
    console.log('🧾 Inserting extracted invoices...');
    const invoiceIds: string[] = [];
    for (let i = 0; i < seedInvoices.length; i++) {
      const inv = seedInvoices[i];
      const result = await query(
        `INSERT INTO extracted_invoices (document_id, invoice_number, invoice_date, due_date, vendor_name, vendor_address, vendor_tax_id,
           customer_name, customer_address, customer_tax_id, currency, subtotal, tax_amount, total_amount,
           line_items, needs_review, confidence_score)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
         RETURNING id`,
        [
          documentIds[i],
          inv.invoice_number,
          inv.invoice_date,
          inv.due_date,
          inv.vendor_name,
          inv.vendor_address,
          inv.vendor_tax_id,
          inv.customer_name,
          inv.customer_address,
          inv.customer_tax_id,
          inv.currency,
          inv.subtotal,
          inv.tax_amount,
          inv.total_amount,
          JSON.stringify(inv.line_items),
          inv.needs_review,
          inv.confidence_score,
        ]
      );
      invoiceIds.push(result.rows[0].id);
      console.log(`  ✓ Created invoice: ${inv.invoice_number} (${result.rows[0].id})`);
    }

    // Insert document pages/sheets
    console.log('📑 Inserting document pages/sheets...');
    for (let i = 0; i < seedPages.length; i++) {
      const page = seedPages[i];
      // Map pages to documents: first 2 pages -> doc 0 (invoice_001), next 2 -> doc 1 (invoice_002), last -> doc 2 (receipt)
      const docIndex = i < 2 ? 0 : i < 4 ? 1 : 2;
      await query(
        `INSERT INTO document_pages_or_sheets (document_id, page_number, sheet_name, raw_text, parsed_rows)
         VALUES ($1, $2, $3, $4, $5)`,
        [documentIds[docIndex], page.page_number, page.sheet_name, page.raw_text, JSON.stringify(page.parsed_rows)]
      );
      console.log(`  ✓ Created page/sheet for document ${documentIds[docIndex]}`);
    }

    // Insert validation issues
    console.log('⚠️  Inserting validation issues...');
    // First issue for invoice 0 (Acme Corp)
    await query(
      `INSERT INTO validation_issues (document_id, invoice_id, rule_code, severity, message, field_name, resolved)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [documentIds[0], invoiceIds[0], seedValidationIssues[0].rule_code, seedValidationIssues[0].severity, seedValidationIssues[0].message, seedValidationIssues[0].field_name, seedValidationIssues[0].resolved]
    );
    // Second issue for invoice 1 (Global Supply)
    await query(
      `INSERT INTO validation_issues (document_id, invoice_id, rule_code, severity, message, field_name, resolved)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [documentIds[1], invoiceIds[1], seedValidationIssues[1].rule_code, seedValidationIssues[1].severity, seedValidationIssues[1].message, seedValidationIssues[1].field_name, seedValidationIssues[1].resolved]
    );
    // Third issue for invoice 2 (Store ABC - needs review)
    await query(
      `INSERT INTO validation_issues (document_id, invoice_id, rule_code, severity, message, field_name, resolved)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [documentIds[2], invoiceIds[2], seedValidationIssues[2].rule_code, seedValidationIssues[2].severity, seedValidationIssues[2].message, seedValidationIssues[2].field_name, seedValidationIssues[2].resolved]
    );
    // Fourth issue for invoice 0 (resolved)
    await query(
      `INSERT INTO validation_issues (document_id, invoice_id, rule_code, severity, message, field_name, resolved, resolved_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())`,
      [documentIds[0], invoiceIds[0], seedValidationIssues[3].rule_code, seedValidationIssues[3].severity, seedValidationIssues[3].message, seedValidationIssues[3].field_name, seedValidationIssues[3].resolved]
    );
    console.log('  ✓ Created validation issues');

    // Insert sample document embeddings (random vectors for testing)
    console.log('🔍 Inserting document embeddings...');
    for (let i = 0; i < Math.min(3, documentIds.length); i++) {
      // Generate a random 768-dimensional vector
      const embedding = Array.from({ length: 768 }, () => Math.random() * 2 - 1);
      const embeddingStr = `[${embedding.join(',')}]`;
      await query(
        `INSERT INTO document_embeddings (document_id, embedding, content_summary)
         VALUES ($1, $2::vector, $3)`,
        [documentIds[i], embeddingStr, `Sample content summary for document ${documentIds[i]}`]
      );
      console.log(`  ✓ Created embedding for document ${documentIds[i]}`);
    }

    // Insert sample processing jobs
    console.log('⚙️  Inserting processing jobs...');
    const jobTypes = ['pdf_extraction', 'excel_extraction', 'llm_extraction', 'validation', 'embedding'];
    for (let i = 0; i < documentIds.length; i++) {
      const jobType = jobTypes[i % jobTypes.length];
      const statuses: Array<'waiting' | 'active' | 'completed' | 'failed' | 'delayed'> = ['completed', 'completed', 'active', 'waiting', 'failed'];
      await query(
        `INSERT INTO processing_jobs (job_id, queue_name, document_id, job_type, status, progress, payload)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          `job_${Date.now()}_${i}`,
          'document-processing',
          documentIds[i],
          jobType,
          statuses[i % statuses.length],
          statuses[i % statuses.length] === 'completed' ? 100 : statuses[i % statuses.length] === 'active' ? 50 : 0,
          JSON.stringify({ documentId: documentIds[i], options: {} }),
        ]
      );
      console.log(`  ✓ Created processing job for document ${documentIds[i]}`);
    }

    console.log('✅ Database seed completed successfully!');
    console.log(`   Documents: ${documentIds.length}`);
    console.log(`   Invoices: ${invoiceIds.length}`);
    console.log(`   Pages/Sheets: ${seedPages.length}`);
    console.log(`   Validation Issues: ${seedValidationIssues.length}`);
    console.log(`   Embeddings: ${Math.min(3, documentIds.length)}`);
    console.log(`   Processing Jobs: ${documentIds.length}`);

  } catch (error) {
    console.error('❌ Seed failed:', error);
    throw error;
  }
}

// Run seed if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  seedDatabase()
    .then(() => closePool())
    .then(() => process.exit(0))
    .catch((error) => {
      console.error(error);
      closePool().then(() => process.exit(1));
    });
}

export { seedDatabase };