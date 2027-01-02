import {
  fmtDate,
  formatServiceLineDescription,
  nio,
  usd,
} from '../../lib/format';
import logoMc from '../../assets/logos/logo-mc.png';
import logoQc from '../../assets/logos/logo-qc.png';
import {
  getOfferDiscountBreakdown,
  type Offer,
  type OfferItemRow,
} from './offerUtils';

interface PrintClient {
  legal_name: string;
  trade_name: string | null;
  country?: string;
  ruc: string;
  address?: string | null;
}

interface PrintContact {
  full_name: string;
  email: string | null;
  whatsapp: string | null;
}

interface PrintUser {
  name: string;
  email: string;
}

interface PrintableOfferItem extends OfferItemRow {
  service_name?: string;
  main_service?: string | null;
  subservice?: string | null;
  line_total_usd?: number | null;
  line_total_nio?: number | null;
}

interface CompanyData {
  name: string;
  ruc: string;
  address: string;
  email: string;
  website: string;
  phone: string;
  logo: string;
  color: string;
  acceptanceEmail: string;
}

interface LogoData {
  dataUrl: string;
  width: number;
  height: number;
}

const COMPANY_DATA: Record<'MC' | 'QC', CompanyData> = {
  MC: {
    name: 'MultiConsultores, S. A.',
    ruc: 'J0610000030638',
    address: 'Los Robles, 14 Av Sureste - Managua, Nicaragua',
    email: '',
    website: 'www.multiconsultores.com',
    phone: '+505 7877 3010',
    logo: logoMc,
    color: '#0F3D5E',
    acceptanceEmail: 'ventas@multiconsultores.com',
  },
  QC: {
    name: 'Qualitas Certification, S. A.',
    ruc: 'J0310000324492',
    address: 'Los Robles, 14 Av Sureste - Managua, Nicaragua',
    email: 'cs@qualitascertification.com',
    website: 'www.qualitascertification.com',
    phone: '+505 7877 3010',
    logo: logoQc,
    color: '#263B55',
    acceptanceEmail: 'cs@qualitascertification.com',
  },
};

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function addDays(iso: string, days: number): string {
  const [year, month, day] = iso.split('-').map(Number);

  if (!year || !month || !day) return iso;

  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + days);

  return date.toISOString().slice(0, 10);
}

function safeFileName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80);
}

async function imageToDataUrl(source: string): Promise<LogoData> {
  const response = await fetch(source);

  if (!response.ok) {
    throw new Error(`No se pudo cargar el logo: ${source}`);
  }

  const blob = await response.blob();

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('No se pudo convertir el logo.'));
      }
    };

    reader.onerror = () => reject(new Error('No se pudo leer el logo.'));
    reader.readAsDataURL(blob);
  });

  const dimensions = await new Promise<{
    width: number;
    height: number;
  }>((resolve, reject) => {
    const image = new Image();

    image.onload = () => {
      if (!image.naturalWidth || !image.naturalHeight) {
        reject(new Error('El logo no tiene dimensiones válidas.'));
        return;
      }

      resolve({
        width: image.naturalWidth,
        height: image.naturalHeight,
      });
    };

    image.onerror = () => {
      reject(new Error('No se pudieron leer las dimensiones del logo.'));
    };

    image.src = dataUrl;
  });

  return {
    dataUrl,
    width: dimensions.width,
    height: dimensions.height,
  };
}

function lineDescription(item: PrintableOfferItem): string {
  return formatServiceLineDescription({
    serviceName: item.service_name || '',
    mainService: item.main_service || '',
    subservice: item.subservice || '',
    productPackage: item.product_package,
    billingPeriod: item.billing_period,
    norms: item.norms || [],
    cycleComplete: item.cycle_complete,
  });
}

function renderServiceRows(
  offer: Offer,
  items: PrintableOfferItem[]
): string {
  const discount = getOfferDiscountBreakdown(offer);
  if (items.length === 0) {
    return `
      <tr>
        <td class="number-cell">1</td>
        <td class="description-cell">
          ${escapeHtml(offer.description || 'Servicio profesional')}
        </td>
        <td class="money-cell">${usd(discount.grossUsd)}</td>
        <td class="money-cell money-nio">${nio(discount.grossNio)}</td>
      </tr>
    `;
  }

  return items
    .map(
      (item, index) => `
        <tr>
          <td class="number-cell">${index + 1}</td>
          <td class="description-cell">
            ${escapeHtml(lineDescription(item))}
          </td>
          <td class="money-cell">
            ${usd(Number(item.line_total_usd || 0))}
          </td>
          <td class="money-cell money-nio">
            ${nio(Number(item.line_total_nio || 0))}
          </td>
        </tr>
      `
    )
    .join('');
}

function renderFinancialRows(
  offer: Offer,
  ivaLabel: string
): string {
  const discount = getOfferDiscountBreakdown(offer);

  if (discount.hasDiscount) {
    return `
      <tr class="summary-row">
        <td class="summary-label" colspan="2">Subtotal</td>
        <td class="money-cell">${usd(discount.grossUsd)}</td>
        <td class="money-cell money-nio">${nio(discount.grossNio)}</td>
      </tr>

      <tr class="summary-row">
        <td class="summary-label" colspan="2">
          Descuento <span class="discount-pct">(${escapeHtml(discount.percentLabel)})</span>
        </td>
        <td class="money-cell">-${usd(discount.discountUsd)}</td>
        <td class="money-cell money-nio">-${nio(discount.discountNio)}</td>
      </tr>

      <tr class="summary-row">
        <td class="summary-label" colspan="2">Subtotal con descuento</td>
        <td class="money-cell">${usd(offer.subtotal_usd)}</td>
        <td class="money-cell money-nio">${nio(offer.subtotal_nio)}</td>
      </tr>

      <tr class="summary-row">
        <td class="summary-label" colspan="2">
          ${escapeHtml(ivaLabel)}
        </td>
        <td class="money-cell">${usd(offer.iva_usd)}</td>
        <td class="money-cell money-nio">${nio(offer.iva_nio)}</td>
      </tr>

      <tr class="summary-row grand-total">
        <td class="summary-label" colspan="2">TOTAL</td>
        <td class="money-cell">${usd(offer.total_usd)}</td>
        <td class="money-cell money-nio">${nio(offer.total_nio)}</td>
      </tr>
    `;
  }

  return `
    <tr class="summary-row">
      <td class="summary-label" colspan="2">Subtotal</td>
      <td class="money-cell">${usd(offer.subtotal_usd)}</td>
      <td class="money-cell money-nio">${nio(offer.subtotal_nio)}</td>
    </tr>

    <tr class="summary-row">
      <td class="summary-label" colspan="2">
        ${escapeHtml(ivaLabel)}
      </td>
      <td class="money-cell">${usd(offer.iva_usd)}</td>
      <td class="money-cell money-nio">${nio(offer.iva_nio)}</td>
    </tr>

    <tr class="summary-row grand-total">
      <td class="summary-label" colspan="2">TOTAL</td>
      <td class="money-cell">${usd(offer.total_usd)}</td>
      <td class="money-cell money-nio">${nio(offer.total_nio)}</td>
    </tr>
  `;
}

async function waitForImages(document: Document): Promise<void> {
  const images = Array.from(document.images);

  await Promise.all(
    images.map(async (image) => {
      if (!image.complete) {
        await new Promise<void>((resolve) => {
          image.addEventListener('load', () => resolve(), {
            once: true,
          });

          image.addEventListener('error', () => resolve(), {
            once: true,
          });
        });
      }

      if (typeof image.decode === 'function') {
        try {
          await image.decode();
        } catch {
          // Continúa aunque el navegador no pueda decodificar explícitamente.
        }
      }
    })
  );
}

export async function printOfferPdf({
  offer,
  items,
  client,
  contact,
  user,
}: {
  offer: Offer;
  items: OfferItemRow[];
  client: PrintClient | null;
  contact: PrintContact | null;
  user: PrintUser;
}): Promise<void> {
  const company = COMPANY_DATA[offer.company];
  const printableItems = items as PrintableOfferItem[];
  const validUntil = addDays(offer.prepared_date, 30);

  const ivaLabel =
    offer.iva_rate === 0
      ? 'IVA exonerado'
      : `IVA ${Number(offer.iva_rate * 100).toFixed(2)}%`;

  const clientAddress = client?.address?.trim() || '—';

  const popup = window.open(
    '',
    '_blank',
    'width=1000,height=800'
  );

  if (!popup) {
    window.alert(
      'El navegador bloqueó la ventana de impresión. Permite ventanas emergentes para este sitio.'
    );
    return;
  }

  popup.document.open();
  popup.document.write(`
    <!doctype html>
    <html lang="es">
      <head>
        <meta charset="utf-8">
        <title>Generando oferta...</title>
      </head>
      <body style="font-family: Arial, sans-serif; padding: 24px;">
        Generando documento...
      </body>
    </html>
  `);
  popup.document.close();

  let logo: LogoData | null = null;

  try {
    logo = await imageToDataUrl(company.logo);
  } catch {
    logo = null;
  }

  const logoWidth = 220;
  const logoHeight = logo
    ? Math.round((logoWidth * logo.height) / logo.width)
    : 0;

  const serviceRows = renderServiceRows(
    offer,
    printableItems
  );

  const financialRows = renderFinancialRows(
    offer,
    ivaLabel
  );

  const html = `
<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <title>${escapeHtml(offer.offer_code)}</title>

  <style>
    @page {
      size: Letter;
      margin: 0;
    }

    :root {
      --company-color: ${company.color};
      --text-color: #263238;
      --muted-color: #66757f;
      --border-color: #d5dde2;
      --line-color: #8998a1;
      --soft-color: #f5f7f8;
    }

    * {
      box-sizing: border-box;
    }

    html,
    body {
      width: 100%;
      min-height: 100%;
      margin: 0;
      padding: 0;
      background: #ffffff;
    }

    body {
      color: var(--text-color);
      font-family: Arial, Helvetica, sans-serif;
      font-size: 9.5pt;
      line-height: 1.32;
    }

    .page {
      display: flex;
      width: calc(100% - 25.4mm);
      min-height: calc(100vh - 25.4mm);
      flex-direction: column;
      margin: 12.7mm;
    }

    .top-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 16px;
      overflow: visible;
      border-bottom: 2px solid var(--company-color);
      margin-bottom: 11px;
      padding-bottom: 7px;
    }

    .brand {
      flex: 0 1 auto;
      min-width: 0;
      overflow: visible;
    }

    .offer-logo {
      display: block;
      width: auto;
      height: auto;
      max-width: 220px;
      max-height: 80px;
      margin: 0;
      object-fit: contain;
      object-position: left top;
    }

    .company-data {
      flex: 0 0 auto;
      max-width: 335px;
      color: var(--muted-color);
      font-size: 8pt;
      line-height: 1.32;
      text-align: right;
    }

    .company-name {
      color: var(--company-color);
      font-size: 10pt;
      font-weight: 700;
      margin-bottom: 1px;
    }

    .company-data strong {
      color: var(--text-color);
    }

    .offer-banner {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: start;
      gap: 16px;
      border-bottom: 2px solid var(--company-color);
      margin-bottom: 12px;
      padding-bottom: 8px;
    }

    h1 {
      color: var(--company-color);
      font-size: 15pt;
      line-height: 1.15;
      margin: 0 0 3px;
    }

    .subtitle {
      max-width: 560px;
      color: var(--muted-color);
      font-size: 8.7pt;
      line-height: 1.3;
    }

    .offer-info {
      min-width: 170px;
      color: var(--text-color);
      font-size: 8pt;
      line-height: 1.42;
      text-align: right;
    }

    .offer-code {
      color: var(--company-color);
      font-family: 'Courier New', monospace;
      font-size: 11pt;
      font-weight: 700;
      margin-bottom: 1px;
    }

    .two-columns {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
      margin-bottom: 12px;
    }

    .box {
      min-height: 94px;
      border: 1px solid var(--border-color);
      border-radius: 4px;
      padding: 7px 8px;
    }

    .box-title {
      border-bottom: 1px solid var(--border-color);
      color: var(--company-color);
      font-size: 8pt;
      font-weight: 700;
      margin-bottom: 5px;
      padding-bottom: 3px;
      text-transform: uppercase;
    }

    .box-row {
      margin-bottom: 3px;
    }

    .label {
      color: #71808a;
      font-size: 7.5pt;
    }

    .value {
      font-weight: 700;
    }

    .section-title {
      color: var(--company-color);
      font-size: 8.5pt;
      font-weight: 700;
      margin-bottom: 3px;
      text-transform: uppercase;
    }

    .services-table {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
      margin-top: 4px;
    }

    .services-table col.number-column {
      width: 34px;
    }

    .services-table col.description-column {
      width: auto;
    }

    .services-table col.money-column {
      width: 136px;
    }

    .services-table th {
      background: var(--company-color);
      color: #ffffff;
      font-size: 7.7pt;
      font-weight: 700;
      padding: 5px;
      text-align: left;
    }

    .services-table td {
      border-bottom: 1px solid var(--border-color);
      padding: 5px;
      vertical-align: top;
    }

    .number-cell {
      text-align: center;
    }

    .description-cell {
      overflow-wrap: anywhere;
    }

    .money-cell {
      font-family: 'Courier New', monospace;
      font-size: 8.2pt;
      text-align: right;
      white-space: nowrap;
    }

    .money-nio {
      border-left: 1px solid var(--line-color);
    }

    .summary-row td {
      border-bottom: 1px solid #e2e7ea;
      padding: 4px 5px;
      vertical-align: middle;
    }

    .summary-label {
      font-family: 'Courier New', monospace;
      text-align: right;
    }

    .discount-pct {
      color: #71808a;
      font-size: 7pt;
    }

    .summary-row .money-cell {
      width: 136px;
    }

    .summary-row .money-nio {
      padding-left: 8px;
    }

    .grand-total td {
      border-top: 2px solid var(--company-color);
      border-bottom: 0;
      color: var(--company-color);
      font-size: 9.8pt;
      font-weight: 700;
      padding-top: 6px;
    }

    .exchange-rate {
      color: #71808a;
      font-size: 7.5pt;
      margin-top: 3px;
      text-align: right;
    }

    .section {
      margin-top: 11px;
    }

    .text {
      white-space: pre-line;
    }

    .conditions {
      background: var(--soft-color);
      border-left: 3px solid var(--company-color);
      font-size: 8.2pt;
      padding: 6px 8px;
    }

    .acceptance-signature {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 250px;
      align-items: start;
      gap: 28px;
      margin-top: 13px;
      page-break-inside: avoid;
    }

    .acceptance {
      font-size: 8.2pt;
      line-height: 1.38;
    }

    .acceptance strong {
      color: var(--company-color);
    }

    .client-signature {
      width: 250px;
      margin-left: auto;
      font-size: 8.2pt;
      padding-top: 4em;
      text-align: center;
    }

    .client-signature-line {
      border-top: 1px solid var(--text-color);
      margin-bottom: 4px;
    }

    .footer {
      display: block;
      border-top: 1px solid var(--border-color);
      color: #71808a;
      font-size: 7pt;
      line-height: 1.25;
      margin-top: auto;
      padding-top: 5px;
      text-align: center;
      white-space: nowrap;
    }

    @media print {
      html,
      body {
        width: auto;
        min-height: auto;
      }

      .page {
        width: auto;
        min-height: calc(100vh - 25.4mm);
        margin: 12.7mm;
      }
    }
  </style>
</head>

<body>
  <main class="page">
    <header class="top-header">
      <div class="brand">
        ${
          logo
            ? `
              <img
                class="offer-logo"
                src="${escapeHtml(logo.dataUrl)}"
                alt="${escapeHtml(company.name)}"
              >
            `
            : ''
        }
      </div>

      <div class="company-data">
        <div class="company-name">
          ${escapeHtml(company.name)}
        </div>

        <div>
          <strong>RUC:</strong>
          ${escapeHtml(company.ruc)}
        </div>

        <div>${escapeHtml(company.address)}</div>

        <div>
          <strong>Tel.:</strong>
          ${escapeHtml(company.phone)}
        </div>

        <div>${escapeHtml(company.website)}</div>
      </div>
    </header>

    <section class="offer-banner">
      <div>
        <h1>Proforma / Cotización</h1>

        <div class="subtitle">
          Agradecemos la oportunidad que nos dan de presentar nuestra
          propuesta. Esperamos que se ajuste a sus necesidades y quedamos
          atentos para coordinar los detalles del servicio.
        </div>
      </div>

      <div class="offer-info">
        <div class="offer-code">
          ${escapeHtml(offer.offer_code)}
        </div>

        <div>
          <strong>Emisión:</strong>
          ${fmtDate(offer.prepared_date)}
        </div>

        <div>
          <strong>Válida hasta:</strong>
          ${fmtDate(validUntil)}
        </div>
      </div>
    </section>

    <section class="two-columns">
      <div class="box">
        <div class="box-title">Datos del cliente</div>

        <div class="box-row">
          <span class="label">Razón social:</span><br>
          <span class="value">
            ${escapeHtml(client?.legal_name || '—')}
          </span>
        </div>

        <div class="box-row">
          <span class="label">RUC:</span><br>
          ${escapeHtml(client?.ruc || '—')}
        </div>

        <div class="box-row">
          <span class="label">Dirección:</span><br>
          ${escapeHtml(clientAddress)}
        </div>
      </div>

      <div class="box">
        <div class="box-title">Contacto</div>

        <div class="box-row">
          <span class="label">Nombre:</span><br>
          <span class="value">
            ${escapeHtml(contact?.full_name || '—')}
          </span>
        </div>

        <div class="box-row">
          <span class="label">Correo:</span><br>
          ${escapeHtml(contact?.email || '—')}
        </div>

        <div class="box-row">
          <span class="label">WhatsApp:</span><br>
          ${escapeHtml(contact?.whatsapp || '—')}
        </div>
      </div>
    </section>

    <section>
      <div class="section-title">
        Detalle de servicios
      </div>

      <table class="services-table">
        <colgroup>
          <col class="number-column">
          <col class="description-column">
          <col class="money-column">
          <col class="money-column">
        </colgroup>

        <thead>
          <tr>
            <th class="number-cell">No.</th>
            <th>Servicio / alcance</th>
            <th class="money-cell">Monto US$</th>
            <th class="money-cell money-nio">Monto C$</th>
          </tr>
        </thead>

        <tbody>
          ${serviceRows}
          ${financialRows}
        </tbody>
      </table>

      <div class="exchange-rate">
        Tipo de cambio: C$
        ${Number(offer.exchange_rate).toFixed(4)}
        por US$ 1.00
      </div>
    </section>

    ${
      offer.description
        ? `
          <section class="section">
            <div class="section-title">
              Alcance / descripción
            </div>

            <div class="text">
              ${escapeHtml(offer.description)}
            </div>
          </section>
        `
        : ''
    }

    ${
      offer.observations
        ? `
          <section class="section">
            <div class="section-title">
              Observaciones
            </div>

            <div class="text">
              ${escapeHtml(offer.observations)}
            </div>
          </section>
        `
        : ''
    }

    <section class="section">
      <div class="section-title">
        Anexo técnico
      </div>

      <div class="conditions">
        Los alcances específicos, actividades, entregables y condiciones
        particulares del servicio se detallan en el anexo técnico que forma
        parte integral de esta oferta.
      </div>
    </section>

    <section class="acceptance-signature">
      <div class="acceptance">
        <strong>Validez y aceptación</strong><br>

        Para proceder con la aceptación de esta cotización, favor firmar
        y enviar una copia de la misma al correo
        <strong>${escapeHtml(company.acceptanceEmail)}</strong>.<br>

        Por favor, no dude en contactarnos para resolver cualquier duda o
        ajustar el alcance según sus necesidades.
      </div>

      <div class="client-signature">
        <div class="client-signature-line"></div>
        <strong>Aceptación</strong><br>
        Nombre: ____________________<br>
        Fecha: _____________________
      </div>
    </section>

    <footer class="footer">
      ${escapeHtml(company.name)}
      · ${escapeHtml(company.address)}
      · Tel. ${escapeHtml(company.phone)}
      · ${escapeHtml(company.website)}
    </footer>
  </main>
</body>
</html>
`;

  popup.document.open();
  popup.document.write(html);
  popup.document.close();

  await waitForImages(popup.document);

  const fileName = `${offer.offer_code}_${safeFileName(
    client?.legal_name || 'cliente'
  )}`;

  popup.document.title = fileName;
  popup.focus();
  popup.print();
}