// Almacenamiento local compatible con Supabase para vista previa cuando no hay variables .env configuradas.
import { EXCHANGE_RATE, DEFAULT_IVA_RATE, usdToNio, addYearsISO, todayISO } from './format';

const STORAGE_KEY = 'mcqc_one_local_db_v4';

type Row = Record<string, any>;

interface DbState {
  clients: Row[];
  client_contacts: Row[];
  client_addresses: Row[];
  offers: Row[];
  service_orders: Row[];
  certificates: Row[];
  invoices: Row[];
  app_settings: Row[];
  offer_owners: Row[];
  service_catalog: Row[];
  norms: Row[];
  void_reasons: Row[];
  prospects: Row[];
  improve_accounts: Row[];
  improve_credentials: Row[];
  user_roles: Row[];
  ideas: Row[];
}

const uid = () =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : 'id-' + Math.random().toString(36).slice(2, 11) + Date.now().toString(36);

function createSeedData(): DbState {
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

  const adminId = '99999999-9999-4999-8999-999999999901';

  return {
    app_settings: [
      { id: 1, exchange_rate: EXCHANGE_RATE, default_iva_rate: DEFAULT_IVA_RATE, updated_at: new Date().toISOString() },
    ],
    offer_owners: [
      { id: 'own-1', name: 'Iveth', active: true },
      { id: 'own-2', name: 'Fran', active: true },
      { id: 'own-3', name: 'Ale', active: true },
      { id: 'own-4', name: 'Deborah', active: true },
      { id: 'own-5', name: 'Ana', active: true },
    ],
    service_catalog: [
      { id: s1, name: 'Auditoría ISO 9001:2015', active: true, category: 'Auditorías', sort_order: 10, requires_norm: true, created_at: new Date().toISOString() },
      { id: s2, name: 'Auditoría Interna de Calidad', active: true, category: 'Auditorías', sort_order: 20, requires_norm: true, created_at: new Date().toISOString() },
      { id: s3, name: 'Implementación BPM / HACCP', active: true, category: 'Implementación', sort_order: 110, requires_norm: false, created_at: new Date().toISOString() },
      { id: s4, name: 'Curso Seguridad e Higiene Ocupacional', active: true, category: 'Capacitación', sort_order: 210, requires_norm: false, created_at: new Date().toISOString() },
      { id: s5, name: 'Licencia Anual Software Improve', active: true, category: 'Improve', sort_order: 410, requires_norm: false, created_at: new Date().toISOString() },
    ],
    norms: [
      { id: 'nm-1', name: 'ISO 9001', active: true, sort_order: 10, created_at: new Date().toISOString() },
      { id: 'nm-2', name: 'ISO 14001', active: true, sort_order: 20, created_at: new Date().toISOString() },
      { id: 'nm-3', name: 'ISO 45001', active: true, sort_order: 30, created_at: new Date().toISOString() },
      { id: 'nm-4', name: 'ISO 19011', active: true, sort_order: 40, created_at: new Date().toISOString() },
      { id: 'nm-5', name: 'FSSC 22000', active: true, sort_order: 50, created_at: new Date().toISOString() },
      { id: 'nm-6', name: 'HACCP', active: true, sort_order: 60, created_at: new Date().toISOString() },
      { id: 'nm-7', name: 'Otra', active: true, sort_order: 99, created_at: new Date().toISOString() },
    ],
    void_reasons: [
      { id: 'vr-1', label: 'Error de impresión', active: true, created_at: new Date().toISOString() },
      { id: 'vr-2', label: 'Cancelada por cliente', active: true, created_at: new Date().toISOString() },
      { id: 'vr-3', label: 'Error en datos fiscales', active: true, created_at: new Date().toISOString() },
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
        created_at: new Date().toISOString(),
      },
      {
        id: c2,
        legal_name: 'Carnes de Coclé S.A.',
        trade_name: 'Carnes de Coclé',
        country: 'PA',
        ruc: '155612345-2-2016 DV 12',
        status: 'active',
        notes: 'Cliente internacional (Panamá). RUC con formato panameño.',
        created_at: new Date().toISOString(),
      },
      {
        id: c3,
        legal_name: 'Laboratorio Farmacéutico Central S.A.',
        trade_name: 'LabCentral',
        country: 'NI',
        ruc: 'J0310000998877',
        status: 'active',
        notes: null,
        created_at: new Date().toISOString(),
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
        status: 'contactado',
        notes: 'Solicitó diagnóstico preliminar de BPM para planta de empaque.',
        client_id: null,
        offer_id: null,
        created_at: new Date().toISOString(),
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
        status: 'nuevo',
        notes: 'Referido por Carnes de Coclé para certificación ISO 9001.',
        client_id: null,
        offer_id: null,
        created_at: new Date().toISOString(),
      },
    ],
    offers: [
      {
        id: o1,
        client_id: c1,
        contact_id: k1,
        service_id: s1,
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
        created_at: new Date().toISOString(),
      },
      {
        id: o2,
        client_id: c2,
        contact_id: k2,
        service_id: s3,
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
        created_at: new Date().toISOString(),
      },
      {
        id: o3,
        client_id: c3,
        contact_id: k3,
        service_id: s4,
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
        created_at: new Date().toISOString(),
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
        created_at: new Date().toISOString(),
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
        created_at: new Date().toISOString(),
      },
    ],
    invoices: [
      {
        id: 'inv-1',
        company: 'QC',
        status: 'emitida',
        invoice_date: today,
        invoice_number: '333',
        country: 'NI',
        ruc: 'J0310000123456',
        legal_name: 'Agroindustria del Norte S.A.',
        concept: 'Auditoría ISO 9001:2015 — Cuota inicial',
        service_id: s1,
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
        created_at: new Date().toISOString(),
      },
      {
        id: 'inv-2',
        company: 'MC',
        status: 'anulada',
        invoice_date: today,
        invoice_number: '1706',
        country: 'NI',
        ruc: null,
        legal_name: null,
        concept: null,
        service_id: null,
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
        created_at: new Date().toISOString(),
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
        invoice_id: 'inv-1',
        invoice_number: 'QC · 333',
        access_url: 'https://improve.multiconsultores.com',
        login_user: 'agronorte_admin',
        notes: 'Renovación anual pagada por transferencia.',
        created_at: new Date().toISOString(),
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
        invoice_id: null,
        invoice_number: null,
        access_url: 'https://improve.multiconsultores.com',
        login_user: 'labcentral_qa',
        notes: 'Usa la plataforma activamente; pendiente emisión de factura anual.',
        created_at: new Date().toISOString(),
      },
    ],
    improve_credentials: [
      { account_id: 'imp-1', secret_encrypted: 'ImpAgro#2026!', updated_at: new Date().toISOString() },
      { account_id: 'imp-2', secret_encrypted: 'LabCentral$2026', updated_at: new Date().toISOString() },
    ],
    user_roles: [
      {
        user_id: adminId,
        email: 'ftapia@multiconsultores.com',
        full_name: 'Fran',
        role: 'admin',
        active: true,
        created_at: new Date().toISOString(),
      },
      ...['Iveth', 'Ale', 'Deborah', 'Ana'].map((n) => ({
        user_id: uid(),
        email: `${n.toLowerCase()}@multiconsultores.com`,
        full_name: n,
        role: 'user',
        active: true,
        created_at: new Date().toISOString(),
      })),
      {
        user_id: '99999999-9999-4999-8999-999999999902',
        email: 'iveth@multiconsultores.com',
        role: 'user',
        active: true,
        created_at: new Date().toISOString(),
      },
    ],
    ideas: [
      {
        id: 'idea-1',
        title: 'Conectar facturas emitidas con tarjetas de Proyectos',
        module: 'operaciones',
        kind: 'funcion',
        problem: 'Al facturar un servicio, hay que actualizar manualmente la tarjeta en Proyectos.',
        proposal: 'Permitir vincular la factura desde Proyectos para mover automáticamente a Facturado.',
        frequency: 'diaria',
        status: 'aprobada',
        roadmap_status: 'planificada',
        rejection_reason: null,
        author_id: adminId,
        author_email: 'ftapia@multiconsultores.com',
        created_at: new Date().toISOString(),
        reviewed_at: new Date().toISOString(),
      },
    ],
  };
}

function loadState(): DbState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as DbState;
  } catch {
    // ignore
  }
  const seed = createSeedData();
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
  const ivaNio = Math.round(sub * ivaRate * 100) / 100;
  const totalNio = Math.round((sub + ivaNio) * 100) / 100;
  const subUsd = Math.round((sub / rate) * 100) / 100;
  const ivaUsd = Math.round((ivaNio / rate) * 100) / 100;
  const totalUsd = Math.round((subUsd + ivaUsd) * 100) / 100;
  return {
    ...row,
    iva_nio: ivaNio,
    total_nio: totalNio,
    subtotal_usd: subUsd,
    iva_usd: ivaUsd,
    total_usd: totalUsd,
  };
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

function enrichRow(table: keyof DbState, row: Row, state: DbState, selectExpr: string): Row {
  const out = { ...row };
  if (table === 'client_contacts' && selectExpr.includes('clients(')) {
    const cl = state.clients.find((c) => c.id === row.client_id);
    out.clients = cl ? { legal_name: cl.legal_name } : null;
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
  return out;
}

class LocalQueryBuilder {
  private table: keyof DbState;
  private op: 'select' | 'insert' | 'update' | 'delete' = 'select';
  private selectExpr = '*';
  private headOnly = false;
  private wantCount = false;
  private filters: ((r: Row) => boolean)[] = [];
  private orders: { col: string; asc: boolean }[] = [];
  private limitNum: number | null = null;
  private payload: Row | Row[] | null = null;
  private expectSingle: 'single' | 'maybeSingle' | null = null;

  constructor(table: keyof DbState) {
    this.table = table;
  }

  select(cols = '*', opts?: { count?: 'exact'; head?: boolean }) {
    if (this.op === 'select') this.selectExpr = cols;
    else this.selectExpr = cols;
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

  private run(): { data: any; error: { message: string; code?: string } | null; count?: number } {
    const state = loadState();
    const list = state[this.table] || [];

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
      const enriched = rows.map((r) => enrichRow(this.table, r, state, this.selectExpr));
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
        if (this.table === 'clients' && list.some((c) => c.ruc === row.ruc)) {
          return { data: null, error: { message: 'RUC duplicado', code: '23505' } };
        }
        if (this.table === 'offers' && list.some((o) => o.offer_code?.toLowerCase() === row.offer_code?.toLowerCase())) {
          return { data: null, error: { message: 'Código de oferta duplicado', code: '23505' } };
        }
        if (
          this.table === 'invoices' &&
          list.some(
            (i) =>
              i.company === row.company &&
              String(i.invoice_number || '').trim().toLowerCase() === String(row.invoice_number || '').trim().toLowerCase()
          )
        ) {
          return { data: null, error: { message: 'Número de factura duplicado', code: '23505' } };
        }
        if (this.table === 'certificates' && list.some((c) => c.code?.toLowerCase() === row.code?.toLowerCase())) {
          return { data: null, error: { message: 'Código de certificado duplicado', code: '23505' } };
        }
        if (
          this.table === 'offer_owners' &&
          list.some((o) => o.name?.toLowerCase() === row.name?.toLowerCase())
        ) {
          return { data: null, error: { message: 'Responsable duplicado', code: '23505' } };
        }
        if (
          this.table === 'service_catalog' &&
          list.some((s) => s.name?.trim().toLowerCase() === row.name?.trim().toLowerCase())
        ) {
          return { data: null, error: { message: 'Servicio duplicado', code: '23505' } };
        }
        if (
          this.table === 'void_reasons' &&
          list.some((v) => v.label?.trim().toLowerCase() === row.label?.trim().toLowerCase())
        ) {
          return { data: null, error: { message: 'Motivo duplicado', code: '23505' } };
        }

        if (this.table === 'client_contacts') {
          row.full_name = `${row.first_name} ${row.last_name}`.trim();
          row.status = row.status || 'active';
        }
        if (this.table === 'offers') {
          row.subtotal_nio = usdToNio(Number(row.subtotal_usd), Number(row.exchange_rate));
        }
        if (this.table === 'invoices') {
          row.status = row.status || 'emitida';
          row = computeInvoiceFields(row);
        }
        if (this.table === 'certificates') {
          const dates = Array.from(new Set((row.course_dates || []) as string[])).sort();
          row.course_dates = dates;
          row.issued_date = dates[0] || todayISO();
        }
        if (this.table === 'ideas') {
          row.status = row.status || 'borrador';
          row.author_id = '99999999-9999-4999-8999-999999999901';
          row.author_email = 'ftapia@multiconsultores.com';
        }
        if (this.table === 'improve_credentials') {
          const idx = list.findIndex((x) => x.account_id === row.account_id);
          if (idx >= 0) list[idx] = row;
          else list.push(row);
          inserted.push(row);
          continue;
        }

        list.push(row);
        inserted.push(row);

        // Trigger: oferta aprobada crea tarjeta en OS
        if (this.table === 'offers' && row.stage === 'aprobado') {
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
      const enriched = inserted.map((r) => enrichRow(this.table, r, state, this.selectExpr));
      if (this.expectSingle) return { data: enriched[0] ?? null, error: null };
      return { data: enriched, error: null };
    }

    if (this.op === 'update') {
      const updated: Row[] = [];
      for (let i = 0; i < list.length; i++) {
        if (!this.filters.every((fn) => fn(list[i]))) continue;
        let next: Row = { ...list[i], ...this.payload, updated_at: new Date().toISOString() };
        if (this.table === 'client_contacts') {
          next.full_name = `${next.first_name} ${next.last_name}`.trim();
        }
        if (this.table === 'offers') {
          next.subtotal_nio = usdToNio(Number(next.subtotal_usd), Number(next.exchange_rate));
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
        if (this.table === 'invoices') {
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
          next = computeInvoiceFields(next);
        }
        if (this.table === 'certificates') {
          const dates = Array.from(new Set((next.course_dates || []) as string[])).sort();
          next.course_dates = dates;
          next.issued_date = dates[0] || next.issued_date;
        }
        list[i] = next;
        updated.push(next);
      }
      saveState(state);
      const enriched = updated.map((r) => enrichRow(this.table, r, state, this.selectExpr));
      if (this.expectSingle === 'single') {
        return enriched[0] ? { data: enriched[0], error: null } : { data: null, error: { message: 'No actualizado' } };
      }
      if (this.expectSingle === 'maybeSingle') return { data: enriched[0] ?? null, error: null };
      return { data: enriched, error: null };
    }

    if (this.op === 'delete') {
      state[this.table] = list.filter((r) => !this.filters.every((fn) => fn(r)));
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
    from(table: keyof DbState) {
      return new LocalQueryBuilder(table);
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
