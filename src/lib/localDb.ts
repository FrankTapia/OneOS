// Almacenamiento local compatible con Supabase para vista previa cuando no hay variables .env configuradas.
import {
  EXCHANGE_RATE,
  DEFAULT_IVA_RATE,
  usdToNio,
  addYearsISO,
  todayISO,
} from './format';

const STORAGE_KEY = 'mcqc_one_local_db_v5';

type Row = Record<string, any>;

interface DbState {
  clients: Row[];
  client_contacts: Row[];
  client_addresses: Row[];
  contact_departments: Row[];
  nicaragua_municipalities: Row[];
  contact_people: Row[];
  client_contact_links: Row[];
  offers: Row[];
  offer_items: Row[];
  service_orders: Row[];
  certificates: Row[];
  invoices: Row[];
  payment_receipts: Row[];
  payment_receipt_allocations: Row[];
  retention_documents: Row[];
  app_settings: Row[];
  offer_owners: Row[];
  service_catalog: Row[];
  service_catalog_options: Row[];
  norms: Row[];
  void_reasons: Row[];
  prospects: Row[];
  improve_accounts: Row[];
  improve_credentials: Row[];
  user_roles: Row[];
  ideas: Row[];
}

type TableOrView = keyof DbState | 'invoice_payment_summary';

const uid = () =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : 'id-' + Math.random().toString(36).slice(2, 11) + Date.now().toString(36);

function roundCents(value: number): number {
  return Math.round((Number(value) || 0) * 100) / 100;
}

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

const BASE_MUNICIPALITIES: Array<[string, string]> = [
  ['Managua', 'Managua'],
  ['Managua', 'Tipitapa'],
  ['Managua', 'Ciudad Sandino'],
  ['Managua', 'Mateare'],
  ['Managua', 'San Rafael del Sur'],
  ['León', 'León'],
  ['León', 'Nagarote'],
  ['Chinandega', 'Chinandega'],
  ['Chinandega', 'El Viejo'],
  ['Chinandega', 'Corinto'],
  ['Masaya', 'Masaya'],
  ['Masaya', 'Nindirí'],
  ['Granada', 'Granada'],
  ['Carazo', 'Jinotepe'],
  ['Carazo', 'Diriamba'],
  ['Rivas', 'Rivas'],
  ['Matagalpa', 'Matagalpa'],
  ['Matagalpa', 'Sébaco'],
  ['Estelí', 'Estelí'],
  ['Jinotega', 'Jinotega'],
  ['Boaco', 'Boaco'],
  ['Chontales', 'Juigalpa'],
  ['Nueva Segovia', 'Ocotal'],
  ['Madriz', 'Somoto'],
  ['Río San Juan', 'San Carlos'],
  ['RACCS', 'Bluefields'],
  ['RACCN', 'Puerto Cabezas'],
];

function createSeedData(): DbState {
  const now = new Date().toISOString();
  const today = todayISO();

  const c1 = '11111111-1111-4111-8111-111111111101';
  const c2 = '11111111-1111-4111-8111-111111111102';
  const c3 = '11111111-1111-4111-8111-111111111103';

  const k1 = '22222222-2222-4222-8222-222222222201';
  const k2 = '22222222-2222-4222-8222-222222222202';
  const k3 = '22222222-2222-4222-8222-222222222203';

  const s1 = '33333333-3333-4333-8333-333333333301';
  const s2 = '33333333-3333-4333-8333-333333333302';
  const s3 = '33333333-3333-4333-8333-333333333303';
  const s4 = '33333333-3333-4333-8333-333333333304';
  const s5 = '33333333-3333-4333-8333-333333333305';

  const o1 = '44444444-4444-4444-8444-444444444401';
  const o2 = '44444444-4444-4444-8444-444444444402';
  const o3 = '44444444-4444-4444-8444-444444444403';

  const inv1 = 'inv-1';
  const inv2 = 'inv-2';
  const inv3 = 'inv-3';
  const rec1 = 'rec-1';

  const adminId = '99999999-9999-4999-8999-999999999901';

  return {
    app_settings: [
      {
        id: 1,
        exchange_rate: EXCHANGE_RATE,
        default_iva_rate: DEFAULT_IVA_RATE,
        updated_at: now,
      },
    ],
    offer_owners: [
      { id: 'own-1', name: 'Iveth', active: true },
      { id: 'own-2', name: 'Fran', active: true },
      { id: 'own-3', name: 'Ale', active: true },
      { id: 'own-4', name: 'Deborah', active: true },
      { id: 'own-5', name: 'Ana', active: true },
    ],
    contact_departments: [
      { id: 'dept-1', code: 'administracion', name: 'Administración', active: true, sort_order: 10, created_at: now, updated_at: now },
      { id: 'dept-2', code: 'contabilidad', name: 'Contabilidad', active: true, sort_order: 20, created_at: now, updated_at: now },
      { id: 'dept-3', code: 'tesoreria', name: 'Tesorería', active: true, sort_order: 30, created_at: now, updated_at: now },
      { id: 'dept-4', code: 'compras', name: 'Compras', active: true, sort_order: 40, created_at: now, updated_at: now },
      { id: 'dept-5', code: 'RRHH', name: 'RRHH', active: true, sort_order: 50, created_at: now, updated_at: now },
      { id: 'dept-6', code: 'tecnico', name: 'Técnico', active: true, sort_order: 60, created_at: now, updated_at: now },
    ],
    nicaragua_municipalities: BASE_MUNICIPALITIES.map(([department, name], idx) => ({
      id: `mun-${idx + 1}`,
      department,
      name,
      normalized_name: normalizeText(name),
      active: true,
    })),
    service_catalog: [
      { id: s1, name: 'Auditoría ISO 9001:2015', main_service: 'Auditoría', subservice: 'Certificación', active: true, category: 'Auditorías', sort_order: 10, requires_norm: true, requires_norms: true, allows_multiple_norms: true, created_at: now },
      { id: s2, name: 'Auditoría Interna de Calidad', main_service: 'Auditoría', subservice: 'Interna', active: true, category: 'Auditorías', sort_order: 20, requires_norm: true, requires_norms: true, allows_multiple_norms: true, created_at: now },
      { id: s3, name: 'Implementación BPM / HACCP', main_service: 'Consultoría', subservice: 'Implementación', active: true, category: 'Implementación', sort_order: 110, requires_norm: false, requires_norms: false, created_at: now },
      { id: s4, name: 'Curso Seguridad e Higiene Ocupacional', main_service: 'Formación', subservice: 'Temas', active: true, category: 'Capacitación', sort_order: 210, requires_norm: false, requires_norms: false, created_at: now },
      { id: s5, name: 'Licencia Anual Software Improve', main_service: 'Software', subservice: 'Improve', active: true, category: 'Improve', sort_order: 410, requires_norm: false, requires_norms: false, created_at: now },
    ],
    service_catalog_options: [
      { id: 'sco-1', service_id: s5, product_package: 'Básico (5 usuarios)', billing_period: 'Anual', active: true, sort_order: 10, created_at: now, updated_at: now },
      { id: 'sco-2', service_id: s5, product_package: 'Profesional (15 usuarios)', billing_period: 'Anual', active: true, sort_order: 20, created_at: now, updated_at: now },
      { id: 'sco-3', service_id: s5, product_package: 'Empresarial (Ilimitado)', billing_period: 'Anual', active: true, sort_order: 30, created_at: now, updated_at: now },
    ],
    norms: [
      { id: 'nm-1', name: 'ISO 9001', active: true, sort_order: 10, created_at: now },
      { id: 'nm-2', name: 'ISO 14001', active: true, sort_order: 20, created_at: now },
      { id: 'nm-3', name: 'ISO 45001', active: true, sort_order: 30, created_at: now },
      { id: 'nm-4', name: 'ISO 19011', active: true, sort_order: 40, created_at: now },
      { id: 'nm-5', name: 'FSSC 22000', active: true, sort_order: 50, created_at: now },
      { id: 'nm-6', name: 'HACCP', active: true, sort_order: 60, created_at: now },
      { id: 'nm-7', name: 'Otra', active: true, sort_order: 99, created_at: now },
    ],
    void_reasons: [
      { id: 'vr-1', label: 'Error de impresión', active: true, created_at: now },
      { id: 'vr-2', label: 'Cancelada por cliente', active: true, created_at: now },
      { id: 'vr-3', label: 'Error en datos fiscales', active: true, created_at: now },
    ],
    clients: [
      {
        id: c1,
        legal_name: 'Agroindustria del Norte S.A.',
        trade_name: 'AgroNorte',
        country: 'NI',
        ruc: 'J0310000123456',
        status: 'active',
        notes: 'Cliente prioritario de auditoría anual y plataforma Improve.',
        created_at: now,
      },
      {
        id: c2,
        legal_name: 'Carnes de Coclé S.A.',
        trade_name: 'Carnes de Coclé',
        country: 'PA',
        ruc: '155612345-2-2016 DV 12',
        status: 'active',
        notes: 'Cliente internacional (Panamá). RUC con formato panameño.',
        created_at: now,
      },
      {
        id: c3,
        legal_name: 'Laboratorio Farmacéutico Central S.A.',
        trade_name: 'LabCentral',
        country: 'NI',
        ruc: 'J0310000998877',
        status: 'active',
        notes: null,
        created_at: now,
      },
    ],
    contact_people: [
      {
        id: k1,
        first_name: 'María',
        last_name: 'Fernández',
        email: 'mfernandez@agronorte.com.ni',
        whatsapp: '+50588758899',
        status: 'active',
        created_at: now,
        updated_at: now,
      },
      {
        id: k2,
        first_name: 'Carlos',
        last_name: 'Mendoza',
        email: 'cmendoza@carnescocle.pa',
        whatsapp: '+50761234567',
        status: 'active',
        created_at: now,
        updated_at: now,
      },
      {
        id: k3,
        first_name: 'Sofía',
        last_name: 'Rivas',
        email: 'srivas@labcentral.com.ni',
        whatsapp: '+50584501122',
        status: 'active',
        created_at: now,
        updated_at: now,
      },
    ],
    client_contact_links: [
      {
        id: 'ccl-1',
        person_id: k1,
        client_id: c1,
        department: 'administracion',
        is_primary: true,
        status: 'active',
        created_at: now,
        updated_at: now,
      },
      {
        id: 'ccl-2',
        person_id: k2,
        client_id: c2,
        department: 'tecnico',
        is_primary: true,
        status: 'active',
        created_at: now,
        updated_at: now,
      },
      {
        id: 'ccl-3',
        person_id: k3,
        client_id: c3,
        department: 'contabilidad',
        is_primary: true,
        status: 'active',
        created_at: now,
        updated_at: now,
      },
    ],
    client_contacts: [
      {
        id: k1,
        client_id: c1,
        first_name: 'María',
        last_name: 'Fernández',
        full_name: 'María Fernández',
        department: 'administracion',
        email: 'mfernandez@agronorte.com.ni',
        whatsapp: '+50588758899',
        is_primary: true,
        status: 'active',
      },
      {
        id: k2,
        client_id: c2,
        first_name: 'Carlos',
        last_name: 'Mendoza',
        full_name: 'Carlos Mendoza',
        department: 'tecnico',
        email: 'cmendoza@carnescocle.pa',
        whatsapp: '+50761234567',
        is_primary: true,
        status: 'active',
      },
      {
        id: k3,
        client_id: c3,
        first_name: 'Sofía',
        last_name: 'Rivas',
        full_name: 'Sofía Rivas',
        department: 'contabilidad',
        email: 'srivas@labcentral.com.ni',
        whatsapp: '+50584501122',
        is_primary: true,
        status: 'active',
      },
    ],
    client_addresses: [
      {
        id: 'addr-1',
        client_id: c1,
        type: 'proyecto',
        address: 'Km 14.5 Carretera Norte, Managua',
        geo_department: 'Managua',
        maps_url: 'https://maps.google.com/?q=12.1508,-86.1683',
        schedule_notes: 'Recepción de lunes a viernes 8:00 am - 4:30 pm',
        is_primary: true,
      },
      {
        id: 'addr-2',
        client_id: c2,
        type: 'proyecto',
        address: 'Vía Panamericana, Penonomé, Coclé, Panamá',
        geo_department: null,
        maps_url: null,
        schedule_notes: null,
        is_primary: true,
      },
    ],
    prospects: [
      {
        id: 'pros-1',
        company_name: 'Empacadora Pacífico Sur',
        country: 'NI',
        contact_first_name: 'Roberto',
        contact_last_name: 'Aguilar',
        contact_department: 'tecnico',
        email: 'raguilar@pacificosur.ni',
        whatsapp: '+50588223344',
        owner: 'Iveth',
        service_id: s3,
        norms: ['HACCP'],
        status: 'contactado',
        notes: 'Solicitó diagnóstico preliminar de BPM para planta de empaque.',
        client_id: null,
        offer_id: null,
        created_at: now,
      },
      {
        id: 'pros-2',
        company_name: 'Logística Istmo Panamá',
        country: 'PA',
        contact_first_name: 'Elena',
        contact_last_name: 'Castillo',
        contact_department: 'administracion',
        email: 'ecastillo@istmo.pa',
        whatsapp: '+50766554433',
        owner: 'Fran',
        service_id: s1,
        norms: ['ISO 9001'],
        status: 'nuevo',
        notes: 'Referido por Carnes de Coclé para certificación ISO 9001.',
        client_id: null,
        offer_id: null,
        created_at: now,
      },
    ],
    offers: [
      {
        id: o1,
        client_id: c1,
        contact_id: k1,
        service_id: s1,
        norms: ['ISO 9001'],
        company: 'QC',
        status: 'enviada',
        offer_code: 'OTF_26142',
        prepared_date: today,
        exchange_rate: EXCHANGE_RATE,
        subtotal_usd: 2400,
        subtotal_nio: usdToNio(2400, EXCHANGE_RATE),
        stage: 'aprobado',
        description: 'Auditoría ISO 9001:2015 — Seguimiento anual planta Managua',
        owner: 'Iveth',
        drive_url: 'https://drive.google.com',
        observations: 'Incluye visita de 2 días en planta.',
        created_at: now,
      },
      {
        id: o2,
        client_id: c2,
        contact_id: k2,
        service_id: s3,
        norms: ['HACCP'],
        company: 'MC',
        status: 'enviada',
        offer_code: 'OTF_26143',
        prepared_date: today,
        exchange_rate: EXCHANGE_RATE,
        subtotal_usd: 3850,
        subtotal_nio: usdToNio(3850, EXCHANGE_RATE),
        stage: 'negociacion',
        description: 'Implementación BPM / HACCP — Planta Coclé, Panamá',
        owner: 'Fran',
        drive_url: null,
        observations: 'Pendiente aprobación de gerencia regional.',
        created_at: now,
      },
      {
        id: o3,
        client_id: c3,
        contact_id: k3,
        service_id: s4,
        norms: [],
        company: 'MC',
        status: 'pendiente',
        offer_code: 'OTF_26144',
        prepared_date: today,
        exchange_rate: EXCHANGE_RATE,
        subtotal_usd: 950,
        subtotal_nio: usdToNio(950, EXCHANGE_RATE),
        stage: 'seguimiento',
        description: 'Curso Seguridad e Higiene Ocupacional (20 participantes)',
        owner: 'Ale',
        drive_url: null,
        observations: null,
        created_at: now,
      },
    ],
    offer_items: [
      {
        id: 'oi-1',
        offer_id: o1,
        service_id: s1,
        norms: ['ISO 9001'],
        product_package: null,
        billing_period: null,
        cycle_complete: false,
        line_total_usd: 2400,
        line_total_nio: usdToNio(2400, EXCHANGE_RATE),
        sort_order: 0,
      },
      {
        id: 'oi-2',
        offer_id: o2,
        service_id: s3,
        norms: ['HACCP'],
        product_package: null,
        billing_period: null,
        cycle_complete: false,
        line_total_usd: 3850,
        line_total_nio: usdToNio(3850, EXCHANGE_RATE),
        sort_order: 0,
      },
      {
        id: 'oi-3',
        offer_id: o3,
        service_id: s4,
        norms: [],
        product_package: null,
        billing_period: null,
        cycle_complete: false,
        line_total_usd: 950,
        line_total_nio: usdToNio(950, EXCHANGE_RATE),
        sort_order: 0,
      },
    ],
    service_orders: [
      {
        id: 'so-1',
        offer_id: o1,
        service_type: 'auditoria',
        status: 'programado',
        assignee: 'Deborah',
        estimated_date: today,
        start_date: today,
        end_date: today,
        report_due_date: null,
        delivered_date: null,
        modality: 'presencial',
        participants: null,
        notes: 'Confirmada asistencia de gerencia de calidad.',
        invoice_id: null,
        created_at: now,
      },
    ],
    certificates: [
      {
        id: 'cert-1',
        code: 'CERT-2026-089',
        format: 'cerrado',
        participant: 'María Fernández',
        training_title: 'Interpretación de la Norma ISO 9001:2015',
        issued_date: today,
        course_dates: [today],
        duration_hours: 16,
        client_id: c1,
        created_at: now,
      },
    ],
    invoices: [
      {
        id: inv1,
        company: 'QC',
        status: 'emitida',
        invoice_date: today,
        invoice_number: '333',
        country: 'NI',
        ruc: 'J0310000123456',
        legal_name: 'Agroindustria del Norte S.A.',
        concept: 'Auditoría ISO 9001:2015 — Cuota inicial',
        service_id: s1,
        norms: ['ISO 9001'],
        client_id: c1,
        subtotal_nio: 43949.16,
        iva_rate: 0.15,
        exchange_rate: EXCHANGE_RATE,
        iva_nio: 6592.37,
        total_nio: 50541.53,
        subtotal_usd: 1200,
        iva_usd: 180,
        total_usd: 1380,
        voided_date: null,
        void_reason: null,
        created_at: now,
      },
      {
        id: inv2,
        company: 'MC',
        status: 'anulada',
        invoice_date: today,
        invoice_number: '1706',
        country: 'NI',
        ruc: null,
        legal_name: null,
        concept: null,
        service_id: null,
        norms: [],
        client_id: null,
        subtotal_nio: 0,
        iva_rate: 0.15,
        exchange_rate: EXCHANGE_RATE,
        iva_nio: 0,
        total_nio: 0,
        subtotal_usd: 0,
        iva_usd: 0,
        total_usd: 0,
        voided_date: today,
        void_reason: 'Error de impresión en papelería preimpresa',
        created_at: now,
      },
      {
        id: inv3,
        company: 'MC',
        status: 'emitida',
        invoice_date: today,
        invoice_number: '1707',
        country: 'NI',
        ruc: 'J0310000998877',
        legal_name: 'Laboratorio Farmacéutico Central S.A.',
        concept: 'Licencia anual plataforma Improve (8 usuarios)',
        service_id: s5,
        norms: [],
        client_id: c3,
        subtotal_nio: 31130.66,
        iva_rate: 0.15,
        exchange_rate: EXCHANGE_RATE,
        iva_nio: 4669.6,
        total_nio: 35800.26,
        subtotal_usd: 850,
        iva_usd: 127.5,
        total_usd: 977.5,
        voided_date: null,
        void_reason: null,
        created_at: now,
      },
    ],
    payment_receipts: [
      {
        id: rec1,
        company: 'QC',
        receipt_number: '0001',
        invoice_id: inv1,
        client_id: c1,
        receipt_date: today,
        payment_currency: 'NIO',
        exchange_rate: EXCHANGE_RATE,
        amount_received: 24000,
        amount_received_nio: 24000,
        municipal_withholding: 439.49,
        municipal_withholding_currency: 'NIO',
        municipal_withholding_nio: 439.49,
        income_tax_withholding: 878.98,
        income_tax_withholding_currency: 'NIO',
        income_tax_withholding_nio: 878.98,
        adjustment_nio: 0,
        total_applied: 25318.47,
        payment_method: 'transferencia',
        transfer_bank: 'BAC',
        transfer_currency: 'NIO',
        check_issuer_bank: null,
        check_number: null,
        check_deposit_bank: null,
        check_deposit_currency: null,
        reference: 'TRF-2026-0142',
        status: 'activo',
        voided_at: null,
        void_reason: null,
        notes: 'Abono inicial 50% en vista previa.',
        created_at: now,
        updated_at: now,
      },
    ],
    payment_receipt_allocations: [
      {
        id: 'pra-1',
        receipt_id: rec1,
        invoice_id: inv1,
        applied_amount_nio: 25318.47,
        created_at: now,
      },
    ],
    retention_documents: [
      {
        id: 'ret-1',
        invoice_id: inv1,
        client_id: c1,
        receipt_id: rec1,
        retention_type: 'municipal',
        amount: 439.49,
        currency: 'NIO',
        exchange_rate: EXCHANGE_RATE,
        amount_nio: 439.49,
        document_code: 'ALM-2026-881',
        municipality: 'Managua',
        document_status: 'recibida',
        pending_reason: null,
        retention_date: today,
        received_date: today,
        voided_at: null,
        void_reason: null,
        notes: 'Constancia recibida junto con transferencia.',
        created_at: now,
        updated_at: now,
      },
      {
        id: 'ret-2',
        invoice_id: inv1,
        client_id: c1,
        receipt_id: rec1,
        retention_type: 'ir',
        amount: 878.98,
        currency: 'NIO',
        exchange_rate: EXCHANGE_RATE,
        amount_nio: 878.98,
        document_code: null,
        municipality: null,
        document_status: 'pendiente',
        pending_reason: 'Pendiente envío por contabilidad del cliente',
        retention_date: today,
        received_date: null,
        voided_at: null,
        void_reason: null,
        notes: null,
        created_at: now,
        updated_at: now,
      },
    ],
    improve_accounts: [
      {
        id: 'imp-1',
        client_id: c1,
        plan_name: 'Improve Gestión Anual (15 usuarios)',
        annual_fee_usd: 1200,
        start_date: '2026-01-15',
        renewal_date: '2027-01-15',
        payment_status: 'pagado',
        paid_date: '2026-01-20',
        invoice_id: inv1,
        invoice_number: 'QC · 333',
        access_url: 'https://improve.multiconsultores.com',
        login_user: 'agronorte_admin',
        notes: 'Renovación anual pagada por transferencia.',
        created_at: now,
      },
      {
        id: 'imp-2',
        client_id: c3,
        plan_name: 'Improve Gestión Anual (8 usuarios)',
        annual_fee_usd: 850,
        start_date: '2025-12-20',
        renewal_date: addYearsISO('2025-12-20', 1),
        payment_status: 'pendiente',
        paid_date: null,
        invoice_id: inv3,
        invoice_number: 'MC · 1707',
        access_url: 'https://improve.multiconsultores.com',
        login_user: 'labcentral_qa',
        notes: 'Usa la plataforma activamente; pendiente pago de factura anual.',
        created_at: now,
      },
    ],
    improve_credentials: [
      { account_id: 'imp-1', secret_encrypted: 'ImpAgro#2026!', updated_at: now },
      { account_id: 'imp-2', secret_encrypted: 'LabCentral$2026', updated_at: now },
    ],
    user_roles: [
      {
        user_id: adminId,
        email: 'ftapia@multiconsultores.com',
        full_name: 'Fran',
        role: 'admin',
        active: true,
        created_at: now,
      },
      ...['Iveth', 'Ale', 'Deborah', 'Ana'].map((n) => ({
        user_id: uid(),
        email: `${n.toLowerCase()}@multiconsultores.com`,
        full_name: n,
        role: 'user',
        active: true,
        created_at: now,
      })),
    ],
    ideas: [
      {
        id: 'idea-1',
        title: 'Conectar facturas emitidas con tarjetas de Proyectos',
        module: 'operaciones',
        kind: 'funcion',
        priority: 'alta',
        problem: 'Al facturar un servicio, hay que actualizar manualmente la tarjeta en Proyectos.',
        proposal: 'Permitir vincular la factura desde Proyectos para mover automáticamente a Facturado.',
        frequency: 'diaria',
        status: 'aprobada',
        roadmap_status: 'en_desarrollo',
        rejection_reason: null,
        author_id: adminId,
        author_email: 'ftapia@multiconsultores.com',
        created_at: now,
        reviewed_at: now,
      },
      {
        id: 'idea-2',
        title: 'Recordatorio automático de cobros próximos a vencer',
        module: 'cuentas_por_cobrar',
        kind: 'mejora',
        priority: 'media',
        problem: 'Hay que revisar manualmente qué facturas cumplen 30 días sin pago.',
        proposal: 'Mostrar una alerta visual en CxC y en el Dashboard para saldos vencidos.',
        frequency: 'semanal',
        status: 'aprobada',
        roadmap_status: 'planificada',
        rejection_reason: null,
        author_id: adminId,
        author_email: 'ftapia@multiconsultores.com',
        created_at: now,
        reviewed_at: now,
      },
      {
        id: 'idea-3',
        title: 'Exportar historial de certificados a Excel',
        module: 'certificados',
        kind: 'funcion',
        priority: 'baja',
        problem: 'Los clientes piden ocasionalmente un resumen de sus certificados emitidos.',
        proposal: 'Agregar un botón de descarga CSV filtrado por cliente y año.',
        frequency: 'ocasional',
        status: 'aprobada',
        roadmap_status: 'backlog',
        rejection_reason: null,
        author_id: adminId,
        author_email: 'ftapia@multiconsultores.com',
        created_at: now,
        reviewed_at: now,
      },
      {
        id: 'idea-4',
        title: 'Opción de banco N/D y cheque opcional en recibos',
        module: 'recibos',
        kind: 'mejora',
        priority: 'media',
        problem: 'Al registrar pagos sin banco definido o sin número de cheque no dejaba guardar.',
        proposal: 'Incluir N/D en el selector de bancos y dejar el número de cheque opcional.',
        frequency: 'semanal',
        status: 'aprobada',
        roadmap_status: 'hecha',
        rejection_reason: null,
        author_id: adminId,
        author_email: 'ftapia@multiconsultores.com',
        created_at: '2026-12-18T14:00:00.000Z',
        reviewed_at: '2026-12-21T16:30:00.000Z',
      },
      {
        id: 'idea-5',
        title: 'Vista rápida de historial de ofertas por cliente',
        module: 'clientes',
        kind: 'mejora',
        priority: 'media',
        problem: 'Para ver todas las ofertas previas de un cliente hay que cambiar de módulo.',
        proposal: 'Agregar una pestaña compacta de ofertas dentro de la ficha de cada cliente.',
        frequency: 'semanal',
        status: 'borrador',
        roadmap_status: null,
        rejection_reason: null,
        author_id: adminId,
        author_email: 'ftapia@multiconsultores.com',
        created_at: now,
        reviewed_at: null,
      },
    ],
  };
}

function loadState(): DbState {
  const seed = createSeedData();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DbState>;
      // Completa cualquier tabla faltante sin perder datos guardados.
      return { ...seed, ...parsed };
    }
  } catch {
    // ignore
  }
  saveState(seed);
  return seed;
}

function saveState(state: DbState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

function computeInvoiceFields(row: Row): Row {
  if (row.status === 'anulada') {
    return {
      ...row,
      ruc: null,
      legal_name: null,
      concept: null,
      client_id: null,
      subtotal_nio: 0,
      iva_nio: 0,
      total_nio: 0,
      subtotal_usd: 0,
      iva_usd: 0,
      total_usd: 0,
    };
  }
  const sub = Number(row.subtotal_nio || 0);
  const ivaRate = Number(row.iva_rate ?? DEFAULT_IVA_RATE);
  const rate = Number(row.exchange_rate || EXCHANGE_RATE);
  const ivaNio = roundCents(sub * ivaRate);
  const totalNio = roundCents(sub + ivaNio);
  const subUsd = roundCents(sub / rate);
  const ivaUsd = roundCents(ivaNio / rate);
  const totalUsd = roundCents(subUsd + ivaUsd);
  return {
    ...row,
    iva_nio: ivaNio,
    total_nio: totalNio,
    subtotal_usd: subUsd,
    iva_usd: ivaUsd,
    total_usd: totalUsd,
  };
}

function computeReceiptFields(row: Row): Row {
  const rate = Number(row.exchange_rate || EXCHANGE_RATE);
  const receivedNio =
    row.amount_received_nio !== undefined
      ? roundCents(Number(row.amount_received_nio || 0))
      : row.payment_currency === 'USD'
        ? roundCents(Number(row.amount_received || 0) * rate)
        : roundCents(Number(row.amount_received || 0));
  const munNio =
    row.municipal_withholding_nio !== undefined
      ? roundCents(Number(row.municipal_withholding_nio || 0))
      : row.municipal_withholding_currency === 'USD'
        ? roundCents(Number(row.municipal_withholding || 0) * rate)
        : roundCents(Number(row.municipal_withholding || 0));
  const irNio =
    row.income_tax_withholding_nio !== undefined
      ? roundCents(Number(row.income_tax_withholding_nio || 0))
      : row.income_tax_withholding_currency === 'USD'
        ? roundCents(Number(row.income_tax_withholding || 0) * rate)
        : roundCents(Number(row.income_tax_withholding || 0));
  const adjNio = roundCents(Number(row.adjustment_nio || 0));
  return {
    ...row,
    status: row.status || 'activo',
    amount_received_nio: receivedNio,
    municipal_withholding_nio: munNio,
    income_tax_withholding_nio: irNio,
    adjustment_nio: adjNio,
    total_applied: roundCents(receivedNio + munNio + irNio + adjNio),
  };
}

function computeRetentionFields(row: Row): Row {
  const rate = Number(row.exchange_rate || EXCHANGE_RATE);
  const amt = Number(row.amount || 0);
  const amountNio =
    row.currency === 'USD' ? roundCents(amt * rate) : roundCents(amt);
  return {
    ...row,
    amount_nio: amountNio,
  };
}

function buildInvoicePaymentSummary(state: DbState): Row[] {
  const activeReceiptIds = new Set(
    (state.payment_receipts || [])
      .filter((r) => r.status !== 'anulado')
      .map((r) => r.id)
  );
  const paidByInvoice = new Map<string, number>();
  for (const alloc of state.payment_receipt_allocations || []) {
    if (!activeReceiptIds.has(alloc.receipt_id)) continue;
    paidByInvoice.set(
      alloc.invoice_id,
      roundCents((paidByInvoice.get(alloc.invoice_id) || 0) + Number(alloc.applied_amount_nio || 0))
    );
  }
  return (state.invoices || []).map((inv) => {
    const invoiceTotal = roundCents(Number(inv.total_nio || 0));
    const paidTotal = inv.status === 'anulada' ? 0 : roundCents(paidByInvoice.get(inv.id) || 0);
    const balanceDue =
      inv.status === 'anulada' ? 0 : Math.max(0, roundCents(invoiceTotal - paidTotal));
    let paymentStatus = 'pendiente';
    if (inv.status === 'anulada') paymentStatus = 'anulada';
    else if (invoiceTotal > 0 && paidTotal >= invoiceTotal - 0.01) paymentStatus = 'pagada';
    else if (paidTotal > 0) paymentStatus = 'parcialmente_pagada';
    return {
      invoice_id: inv.id,
      company: inv.company,
      invoice_number: inv.invoice_number,
      invoice_date: inv.invoice_date,
      client_id: inv.client_id ?? null,
      legal_name: inv.legal_name ?? null,
      invoice_total: invoiceTotal,
      subtotal_nio: roundCents(Number(inv.subtotal_nio || 0)),
      paid_total: paidTotal,
      balance_due: balanceDue,
      payment_status: paymentStatus,
    };
  });
}

function syncSingleReceiptAllocation(state: DbState, receipt: Row) {
  if (!receipt.invoice_id) return;
  const others = (state.payment_receipt_allocations || []).filter(
    (a) => a.receipt_id !== receipt.id
  );
  others.push({
    id: uid(),
    receipt_id: receipt.id,
    invoice_id: receipt.invoice_id,
    applied_amount_nio: roundCents(Number(receipt.total_applied || 0)),
    created_at: new Date().toISOString(),
  });
  state.payment_receipt_allocations = others;
}

function matchOrClause(row: Row, orExpr: string): boolean {
  const parts = orExpr.split(',');
  return parts.some((part) => {
    const [col, op, ...rest] = part.split('.');
    const val = rest.join('.');
    const cell = row[col];
    if (op === 'eq') return String(cell ?? '') === val;
    if (op === 'ilike') {
      const pattern = val.replace(/^%|%$/g, '').toLowerCase();
      return String(cell ?? '').toLowerCase().includes(pattern);
    }
    return false;
  });
}

function enrichRow(
  table: TableOrView,
  row: Row,
  state: DbState,
  selectExpr: string
): Row {
  const out = { ...row };
  if (table === 'client_contacts' && selectExpr.includes('clients(')) {
    const cl = state.clients.find((c) => c.id === row.client_id);
    out.clients = cl ? { legal_name: cl.legal_name } : null;
  }
  if (table === 'client_contact_links') {
    if (selectExpr.includes('contact_people')) {
      const person = state.contact_people.find((p) => p.id === row.person_id);
      out.contact_people = person ? { ...person } : null;
    }
    if (selectExpr.includes('clients(')) {
      const cl = state.clients.find((c) => c.id === row.client_id);
      out.clients = cl ? { id: cl.id, legal_name: cl.legal_name, trade_name: cl.trade_name } : null;
    }
  }
  if (table === 'contact_people' && selectExpr.includes('client_contact_links(')) {
    out.client_contact_links = state.client_contact_links
      .filter((l) => l.person_id === row.id)
      .map((l) => {
        const cl = state.clients.find((c) => c.id === l.client_id);
        return {
          ...l,
          clients: cl ? { legal_name: cl.legal_name } : null,
        };
      });
  }
  if (table === 'service_orders' && selectExpr.includes('offer:offers')) {
    const off = state.offers.find((o) => o.id === row.offer_id);
    out.offer = off
      ? {
          id: off.id,
          offer_code: off.offer_code,
          company: off.company,
          client_id: off.client_id,
          owner: off.owner,
          description: off.description,
          subtotal_usd: off.subtotal_usd,
          subtotal_nio: off.subtotal_nio,
        }
      : null;
  }
  if (table === 'payment_receipts') {
    if (selectExpr.includes('invoices')) {
      const inv = state.invoices.find((i) => i.id === row.invoice_id);
      out.invoices = inv ? { company: inv.company, invoice_number: inv.invoice_number } : null;
    }
    if (selectExpr.includes('clients')) {
      const cl = state.clients.find((c) => c.id === row.client_id);
      out.clients = cl ? { legal_name: cl.legal_name } : null;
    }
    if (selectExpr.includes('payment_receipt_allocations')) {
      out.payment_receipt_allocations = state.payment_receipt_allocations
        .filter((a) => a.receipt_id === row.id)
        .map((a) => {
          const inv = state.invoices.find((i) => i.id === a.invoice_id);
          return {
            invoice_id: a.invoice_id,
            applied_amount_nio: a.applied_amount_nio,
            invoices: inv ? { invoice_number: inv.invoice_number } : null,
          };
        });
    }
  }
  if (table === 'retention_documents') {
    if (selectExpr.includes('invoices')) {
      const inv = state.invoices.find((i) => i.id === row.invoice_id);
      out.invoices = inv ? { company: inv.company, invoice_number: inv.invoice_number } : null;
    }
    if (selectExpr.includes('clients')) {
      const cl = state.clients.find((c) => c.id === row.client_id);
      out.clients = cl ? { legal_name: cl.legal_name } : null;
    }
  }
  return out;
}

class LocalQueryBuilder {
  private table: TableOrView;
  private op: 'select' | 'insert' | 'update' | 'upsert' | 'delete' = 'select';
  private selectExpr = '*';
  private headOnly = false;
  private wantCount = false;
  private filters: ((r: Row) => boolean)[] = [];
  private orders: { col: string; asc: boolean }[] = [];
  private limitNum: number | null = null;
  private payload: Row | Row[] | null = null;
  private conflictCols: string[] = [];
  private expectSingle: 'single' | 'maybeSingle' | null = null;

  constructor(table: TableOrView) {
    this.table = table;
  }

  select(cols = '*', opts?: { count?: 'exact'; head?: boolean }) {
    this.selectExpr = cols;
    if (opts?.count === 'exact') this.wantCount = true;
    if (opts?.head) this.headOnly = true;
    return this;
  }

  insert(data: Row | Row[]) {
    this.op = 'insert';
    this.payload = data;
    return this;
  }

  update(data: Row) {
    this.op = 'update';
    this.payload = data;
    return this;
  }

  upsert(data: Row | Row[], opts?: { onConflict?: string }) {
    this.op = 'upsert';
    this.payload = data;
    this.conflictCols = (opts?.onConflict || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return this;
  }

  delete() {
    this.op = 'delete';
    return this;
  }

  eq(col: string, val: any) {
    this.filters.push((r) => r[col] === val);
    return this;
  }

  neq(col: string, val: any) {
    this.filters.push((r) => r[col] !== val);
    return this;
  }

  in(col: string, values: any[]) {
    const allowed = new Set(values || []);
    this.filters.push((r) => allowed.has(r[col]));
    return this;
  }

  ilike(col: string, pattern: string) {
    const norm = pattern.replace(/\\/g, '').replace(/^%|%$/g, '').toLowerCase();
    const starts = pattern.startsWith('%');
    const ends = pattern.endsWith('%');
    this.filters.push((r) => {
      const s = String(r[col] ?? '').toLowerCase();
      if (starts && ends) return s.includes(norm);
      if (ends) return s.startsWith(norm);
      if (starts) return s.endsWith(norm);
      return s === norm;
    });
    return this;
  }

  or(expr: string) {
    this.filters.push((r) => matchOrClause(r, expr));
    return this;
  }

  order(col: string, opts?: { ascending?: boolean }) {
    this.orders.push({ col, asc: opts?.ascending !== false });
    return this;
  }

  limit(n: number) {
    this.limitNum = n;
    return this;
  }

  single() {
    this.expectSingle = 'single';
    return this;
  }

  maybeSingle() {
    this.expectSingle = 'maybeSingle';
    return this;
  }

  private applyRowTransforms(table: keyof DbState, raw: Row): Row {
    let row: Row = { ...raw };
    if (table === 'client_contacts') {
      row.full_name = `${row.first_name || ''} ${row.last_name || ''}`.trim();
      row.status = row.status || 'active';
    }
    if (table === 'offers') {
      row.subtotal_nio = usdToNio(Number(row.subtotal_usd || 0), Number(row.exchange_rate || EXCHANGE_RATE));
    }
    if (table === 'invoices') {
      row.status = row.status || 'emitida';
      row = computeInvoiceFields(row);
    }
    if (table === 'payment_receipts') {
      row = computeReceiptFields(row);
    }
    if (table === 'retention_documents') {
      row = computeRetentionFields(row);
    }
    if (table === 'certificates') {
      const dates = Array.from(new Set((row.course_dates || []) as string[])).sort();
      row.course_dates = dates;
      row.issued_date = dates[0] || row.issued_date || todayISO();
    }
    return row;
  }

  private run(): { data: any; error: { message: string; code?: string } | null; count?: number } {
    const state = loadState();

    if (this.table === 'invoice_payment_summary') {
      if (this.op !== 'select') {
        return { data: null, error: { message: 'Vista solo lectura.' } };
      }
      let rows = buildInvoicePaymentSummary(state).filter((r) =>
        this.filters.every((fn) => fn(r))
      );
      for (let i = this.orders.length - 1; i >= 0; i--) {
        const { col, asc } = this.orders[i];
        rows.sort((a, b) => {
          const av = a[col] ?? '';
          const bv = b[col] ?? '';
          return (av < bv ? -1 : av > bv ? 1 : 0) * (asc ? 1 : -1);
        });
      }
      const count = rows.length;
      if (this.limitNum !== null) rows = rows.slice(0, this.limitNum);
      if (this.headOnly) return { data: null, error: null, count: this.wantCount ? count : undefined };
      if (this.expectSingle === 'single') {
        return rows[0] ? { data: rows[0], error: null } : { data: null, error: { message: 'Registro no encontrado' } };
      }
      if (this.expectSingle === 'maybeSingle') return { data: rows[0] ?? null, error: null };
      return { data: rows, error: null, count: this.wantCount ? count : undefined };
    }

    const tableName = this.table as keyof DbState;
    if (!state[tableName]) state[tableName] = [];
    const list = state[tableName];

    if (this.op === 'select') {
      let rows = list.filter((r) => this.filters.every((fn) => fn(r)));
      for (let i = this.orders.length - 1; i >= 0; i--) {
        const { col, asc } = this.orders[i];
        rows.sort((a, b) => {
          const av = a[col] ?? '';
          const bv = b[col] ?? '';
          return (av < bv ? -1 : av > bv ? 1 : 0) * (asc ? 1 : -1);
        });
      }
      const count = rows.length;
      if (this.limitNum !== null) rows = rows.slice(0, this.limitNum);
      const enriched = rows.map((r) => enrichRow(tableName, r, state, this.selectExpr));
      if (this.headOnly) return { data: null, error: null, count: this.wantCount ? count : undefined };
      if (this.expectSingle === 'single') {
        return enriched[0]
          ? { data: enriched[0], error: null }
          : { data: null, error: { message: 'Registro no encontrado' } };
      }
      if (this.expectSingle === 'maybeSingle') {
        return { data: enriched[0] ?? null, error: null };
      }
      return { data: enriched, error: null, count: this.wantCount ? count : undefined };
    }

    if (this.op === 'upsert') {
      const items = Array.isArray(this.payload) ? this.payload : [this.payload!];
      const out: Row[] = [];
      for (const raw of items) {
        const matchIdx =
          this.conflictCols.length > 0
            ? list.findIndex((existing) =>
                this.conflictCols.every((col) => existing[col] === raw[col])
              )
            : -1;
        if (matchIdx >= 0) {
          const updated = this.applyRowTransforms(tableName, {
            ...list[matchIdx],
            ...raw,
            updated_at: new Date().toISOString(),
          });
          list[matchIdx] = updated;
          out.push(updated);
        } else {
          const created = this.applyRowTransforms(tableName, {
            id: raw.id || uid(),
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            ...raw,
          });
          list.push(created);
          out.push(created);
        }
      }
      saveState(state);
      const enriched = out.map((r) => enrichRow(tableName, r, state, this.selectExpr));
      if (this.expectSingle) return { data: enriched[0] ?? null, error: null };
      return { data: enriched, error: null };
    }

    if (this.op === 'insert') {
      const items = Array.isArray(this.payload) ? this.payload : [this.payload!];
      const inserted: Row[] = [];
      for (const raw of items) {
        let row: Row = {
          id: raw.id || uid(),
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          ...raw,
        };

        // Validaciones únicas básicas (código 23505)
        if (tableName === 'clients' && list.some((c) => c.ruc === row.ruc)) {
          return { data: null, error: { message: 'RUC duplicado', code: '23505' } };
        }
        if (tableName === 'offers' && list.some((o) => o.offer_code?.toLowerCase() === row.offer_code?.toLowerCase())) {
          return { data: null, error: { message: 'Código de oferta duplicado', code: '23505' } };
        }
        if (
          tableName === 'invoices' &&
          list.some(
            (i) =>
              i.company === row.company &&
              String(i.invoice_number || '').trim().toLowerCase() === String(row.invoice_number || '').trim().toLowerCase()
          )
        ) {
          return { data: null, error: { message: 'Número de factura duplicado', code: '23505' } };
        }
        if (
          tableName === 'payment_receipts' &&
          list.some(
            (r) =>
              r.company === row.company &&
              String(r.receipt_number || '').trim().toLowerCase() === String(row.receipt_number || '').trim().toLowerCase()
          )
        ) {
          return { data: null, error: { message: 'Número de recibo duplicado', code: '23505' } };
        }
        if (tableName === 'certificates' && list.some((c) => c.code?.toLowerCase() === row.code?.toLowerCase())) {
          return { data: null, error: { message: 'Código de certificado duplicado', code: '23505' } };
        }
        if (tableName === 'offer_owners' && list.some((o) => o.name?.toLowerCase() === row.name?.toLowerCase())) {
          return { data: null, error: { message: 'Responsable duplicado', code: '23505' } };
        }
        if (
          tableName === 'contact_departments' &&
          list.some((d) => String(d.code || '').trim().toLowerCase() === String(row.code || '').trim().toLowerCase())
        ) {
          return { data: null, error: { message: 'Código de área duplicado', code: '23505' } };
        }
        if (
          tableName === 'service_catalog' &&
          list.some((s) => s.name?.trim().toLowerCase() === row.name?.trim().toLowerCase())
        ) {
          return { data: null, error: { message: 'Servicio duplicado', code: '23505' } };
        }
        if (
          tableName === 'void_reasons' &&
          list.some((v) => v.label?.trim().toLowerCase() === row.label?.trim().toLowerCase())
        ) {
          return { data: null, error: { message: 'Motivo duplicado', code: '23505' } };
        }

        if (tableName === 'ideas') {
          row.status = row.status || 'borrador';
          row.author_id = '99999999-9999-4999-8999-999999999901';
          row.author_email = 'ftapia@multiconsultores.com';
        }
        if (tableName === 'improve_credentials') {
          const idx = list.findIndex((x) => x.account_id === row.account_id);
          if (idx >= 0) list[idx] = row;
          else list.push(row);
          inserted.push(row);
          continue;
        }

        row = this.applyRowTransforms(tableName, row);
        list.push(row);
        inserted.push(row);

        // Trigger: recibo de una sola factura sincroniza su asignación
        if (tableName === 'payment_receipts' && row.invoice_id) {
          syncSingleReceiptAllocation(state, row);
        }

        // Trigger: oferta aprobada crea tarjeta en OS
        if (tableName === 'offers' && row.stage === 'aprobado') {
          if (!state.service_orders.some((so) => so.offer_id === row.id)) {
            state.service_orders.push({
              id: uid(),
              offer_id: row.id,
              service_type: 'auditoria',
              status: 'por_programar',
              assignee: null,
              estimated_date: null,
              start_date: null,
              end_date: null,
              report_due_date: null,
              delivered_date: null,
              modality: null,
              participants: null,
              notes: null,
              invoice_id: null,
              created_at: new Date().toISOString(),
            });
          }
        }
      }
      saveState(state);
      const enriched = inserted.map((r) => enrichRow(tableName, r, state, this.selectExpr));
      if (this.expectSingle) return { data: enriched[0] ?? null, error: null };
      return { data: enriched, error: null };
    }

    if (this.op === 'update') {
      const updated: Row[] = [];
      for (let i = 0; i < list.length; i++) {
        if (!this.filters.every((fn) => fn(list[i]))) continue;
        let next: Row = this.applyRowTransforms(tableName, {
          ...list[i],
          ...this.payload,
          updated_at: new Date().toISOString(),
        });
        if (tableName === 'offers') {
          if (next.stage === 'aprobado' && !state.service_orders.some((so) => so.offer_id === next.id)) {
            state.service_orders.push({
              id: uid(),
              offer_id: next.id,
              service_type: 'auditoria',
              status: 'por_programar',
              assignee: null,
              estimated_date: null,
              start_date: null,
              end_date: null,
              report_due_date: null,
              delivered_date: null,
              modality: null,
              participants: null,
              notes: null,
              invoice_id: null,
              created_at: new Date().toISOString(),
            });
          }
        }
        if (tableName === 'invoices') {
          const dup = list.some(
            (other, idx) =>
              idx !== i &&
              other.company === next.company &&
              String(other.invoice_number || '').trim().toLowerCase() ===
                String(next.invoice_number || '').trim().toLowerCase()
          );
          if (dup) {
            return { data: null, error: { message: 'Número de factura duplicado', code: '23505' } };
          }
        }
        if (tableName === 'payment_receipts') {
          const dup = list.some(
            (other, idx) =>
              idx !== i &&
              other.company === next.company &&
              String(other.receipt_number || '').trim().toLowerCase() ===
                String(next.receipt_number || '').trim().toLowerCase()
          );
          if (dup) {
            return { data: null, error: { message: 'Número de recibo duplicado', code: '23505' } };
          }
          if (next.invoice_id) syncSingleReceiptAllocation(state, next);
        }
        list[i] = next;
        updated.push(next);
      }
      saveState(state);
      const enriched = updated.map((r) => enrichRow(tableName, r, state, this.selectExpr));
      if (this.expectSingle === 'single') {
        return enriched[0] ? { data: enriched[0], error: null } : { data: null, error: { message: 'No actualizado' } };
      }
      if (this.expectSingle === 'maybeSingle') return { data: enriched[0] ?? null, error: null };
      return { data: enriched, error: null };
    }

    if (this.op === 'delete') {
      state[tableName] = list.filter((r) => !this.filters.every((fn) => fn(r)));
      saveState(state);
      return { data: [], error: null };
    }

    return { data: null, error: null };
  }

  then<TResult1 = any, TResult2 = never>(
    onfulfilled?: ((value: any) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null
  ) {
    return Promise.resolve(this.run()).then(onfulfilled, onrejected);
  }
}

const DEMO_SESSION = {
  user: {
    id: '99999999-9999-4999-8999-999999999901',
    email: 'ftapia@multiconsultores.com',
  },
};

export function createLocalSupabaseClient() {
  let loggedIn = true;
  const listeners = new Set<(event: string, session: any) => void>();

  return {
    from(table: TableOrView) {
      return new LocalQueryBuilder(table);
    },
    async rpc(name: string) {
      if (name === 'refresh_client_activity_status') {
        return { data: null, error: null };
      }
      if (name === 'next_receipt_number') {
        const state = loadState();
        let maxNum = 0;
        for (const r of state.payment_receipts || []) {
          const val = String(r.receipt_number || '').trim();
          if (/^\d+$/.test(val)) {
            maxNum = Math.max(maxNum, Number(val));
          }
        }
        return { data: String(maxNum + 1).padStart(4, '0'), error: null };
      }
      return { data: null, error: { message: `RPC no disponible en vista local: ${name}` } };
    },
    auth: {
      async getSession() {
        return { data: { session: loggedIn ? DEMO_SESSION : null } };
      },
      onAuthStateChange(cb: (event: string, session: any) => void) {
        listeners.add(cb);
        return { data: { subscription: { unsubscribe: () => listeners.delete(cb) } } };
      },
      async signInWithPassword({ email }: { email: string; password: string }) {
        loggedIn = true;
        const session = { user: { id: DEMO_SESSION.user.id, email } };
        listeners.forEach((cb) => cb('SIGNED_IN', session));
        return { data: { session }, error: null };
      },
      async signOut() {
        loggedIn = false;
        listeners.forEach((cb) => cb('SIGNED_OUT', null));
        return { error: null };
      },
    },
    functions: {
      async invoke(name: string, opts?: { body?: any }) {
        if (name === 'admin-users' && opts?.body) {
          const state = loadState();
          const email = String(opts.body.email || '').trim().toLowerCase();
          if (!email) return { data: null, error: { message: 'Correo requerido.' } };
          if (state.user_roles.some((u) => u.email?.toLowerCase() === email)) {
            return { data: null, error: { message: `Ya existe un usuario con el correo ${email}.` } };
          }
          const newUser = {
            user_id: uid(),
            email,
            role: opts.body.role === 'admin' ? 'admin' : 'user',
            active: true,
            created_at: new Date().toISOString(),
          };
          state.user_roles.push(newUser);
          saveState(state);
          return { data: { ok: true, user_id: newUser.user_id }, error: null };
        }
        return { data: null, error: { message: 'Función no disponible.' } };
      },
    },
  };
}
