import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  ImageRun,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from 'docx';
import { saveAs } from 'file-saver';
import {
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

interface WordClient {
  legal_name: string;
  ruc: string;
  address?: string | null;
}

interface WordContact {
  full_name: string;
  email: string | null;
  whatsapp: string | null;
}

interface WordUser {
  name: string;
  email: string;
}

interface WordItem extends OfferItemRow {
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
  website: string;
  phone: string;
  logo: string;
  color: string;
  acceptanceEmail: string;
}

interface LoadedLogo {
  bytes: Uint8Array;
  width: number;
  height: number;
}

const TEXT_COLOR = '263238';
const MUTED_COLOR = '66757F';
const LABEL_COLOR = '71808A';
const BORDER_COLOR = 'D5DDE2';
const SUMMARY_BORDER_COLOR = 'E2E7EA';
const DIVIDER_COLOR = '8998A1';
const SOFT_COLOR = 'F5F7F8';

const PAGE_WIDTH = 12240;
const PAGE_HEIGHT = 15840;
const PAGE_MARGIN = 720; // 12.7mm (0.5 in)
const CONTENT_WIDTH = PAGE_WIDTH - PAGE_MARGIN * 2; // 10800 DXA

const NONE_BORDER = {
  style: BorderStyle.NONE,
  size: 0,
  color: 'auto',
} as const;

const NO_TABLE_BORDERS = {
  top: NONE_BORDER,
  bottom: NONE_BORDER,
  left: NONE_BORDER,
  right: NONE_BORDER,
  insideHorizontal: NONE_BORDER,
  insideVertical: NONE_BORDER,
} as const;

const COMPANY_DATA: Record<'MC' | 'QC', CompanyData> = {
  MC: {
    name: 'MultiConsultores, S. A.',
    ruc: 'J0610000030638',
    address: 'Los Robles, 14 Av Sureste - Managua, Nicaragua',
    website: 'www.multiconsultores.com',
    phone: '+505 7877 3010',
    logo: logoMc,
    color: '0F3D5E',
    acceptanceEmail: 'ventas@multiconsultores.com',
  },
  QC: {
    name: 'Qualitas Certification, S. A.',
    ruc: 'J0310000324492',
    address: 'Los Robles, 14 Av Sureste - Managua, Nicaragua',
    website: 'www.qualitascertification.com',
    phone: '+505 7877 3010',
    logo: logoQc,
    color: '263B55',
    acceptanceEmail: 'cs@qualitascertification.com',
  },
};

type DocAlignment =
  (typeof AlignmentType)[keyof typeof AlignmentType];

type DocVerticalAlign =
  (typeof VerticalAlign)['TOP' | 'CENTER' | 'BOTTOM'];

interface BorderOption {
  style: (typeof BorderStyle)[keyof typeof BorderStyle];
  size: number;
  color: string;
}

function addDays(iso: string, days: number): string {
  const [year, month, day] = iso.split('-').map(Number);

  if (!year || !month || !day) return iso;

  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + days);

  return date.toISOString().slice(0, 10);
}

function formatDate(iso: string): string {
  const [year, month, day] = iso.split('-');

  if (!year || !month || !day) return iso;

  return `${day}/${month}/${year}`;
}

function safeFileName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 90);
}

function lineDescription(item: WordItem): string {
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

async function loadImage(source: string): Promise<LoadedLogo> {
  const response = await fetch(source);

  if (!response.ok) {
    throw new Error(`No se pudo cargar el logo: ${source}`);
  }

  const buffer = await response.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const blob = new Blob([bytes]);
  const objectUrl = URL.createObjectURL(blob);

  try {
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

      image.src = objectUrl;
    });

    const maxWidth = 220;
    const maxHeight = 80;
    const scale = Math.min(
      maxWidth / dimensions.width,
      maxHeight / dimensions.height,
      1
    );

    return {
      bytes,
      width: Math.max(1, Math.round(dimensions.width * scale)),
      height: Math.max(1, Math.round(dimensions.height * scale)),
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function run(
  value: string,
  options?: {
    bold?: boolean;
    color?: string;
    size?: number;
    font?: string;
  }
): TextRun {
  return new TextRun({
    text: value,
    bold: options?.bold,
    color: options?.color ?? TEXT_COLOR,
    size: options?.size ?? 19,
    font: options?.font ?? 'Arial',
  });
}

function para(
  children: TextRun[],
  options?: {
    alignment?: DocAlignment;
    before?: number;
    after?: number;
    line?: number;
    borderTop?: BorderOption;
    borderBottom?: BorderOption;
    borderSpace?: number;
  }
): Paragraph {
  return new Paragraph({
    children,
    alignment: options?.alignment,
    spacing: {
      before: options?.before ?? 0,
      after: options?.after ?? 0,
      line: options?.line,
    },
    border:
      options?.borderTop || options?.borderBottom
        ? {
            top: options.borderTop
              ? {
                  ...options.borderTop,
                  space: options.borderSpace ?? 4,
                }
              : undefined,
            bottom: options.borderBottom
              ? {
                  ...options.borderBottom,
                  space: options.borderSpace ?? 4,
                }
              : undefined,
          }
        : undefined,
  });
}

function makeCell(
  children: Paragraph[],
  options?: {
    width?: number;
    columnSpan?: number;
    shading?: string;
    verticalAlign?: DocVerticalAlign;
    margins?: {
      top?: number;
      bottom?: number;
      left?: number;
      right?: number;
    };
    borders?: {
      top?: BorderOption;
      bottom?: BorderOption;
      left?: BorderOption;
      right?: BorderOption;
    };
  }
): TableCell {
  return new TableCell({
    width: options?.width
      ? {
          size: options.width,
          type: WidthType.DXA,
        }
      : undefined,

    columnSpan: options?.columnSpan,

    shading: options?.shading
      ? {
          type: ShadingType.CLEAR,
          color: options.shading,
          fill: options.shading,
        }
      : undefined,

    verticalAlign: options?.verticalAlign ?? VerticalAlign.TOP,

    margins: options?.margins,

    borders: {
      top: options?.borders?.top ?? NONE_BORDER,
      bottom: options?.borders?.bottom ?? NONE_BORDER,
      left: options?.borders?.left ?? NONE_BORDER,
      right: options?.borders?.right ?? NONE_BORDER,
    },

    children,
  });
}

function multilineParagraphs(value: string, size = 19): Paragraph[] {
  const lines = value.split(/\r?\n/);

  return lines.map((line, index) =>
    para([run(line || ' ', { size })], {
      after: index < lines.length - 1 ? 30 : 0,
      line: 290,
    })
  );
}

export async function downloadOfferWord({
  offer,
  items,
  client,
  contact,
  user,
}: {
  offer: Offer;
  items: WordItem[];
  client: WordClient | null;
  contact: WordContact | null;
  user: WordUser;
}): Promise<void> {
  void user;

  const company = COMPANY_DATA[offer.company];
  const clientAddress = client?.address?.trim() || '—';
  const validUntil = addDays(offer.prepared_date, 30);

  const ivaLabel =
    offer.iva_rate === 0
      ? 'IVA exonerado'
      : `IVA ${Number(offer.iva_rate * 100).toFixed(2)}%`;

  let logo: LoadedLogo | null = null;
  try {
    logo = await loadImage(company.logo);
  } catch {
    logo = null;
  }

  const discount = getOfferDiscountBreakdown(offer);

  const serviceRows =
    items.length > 0
      ? items
      : [
          {
            offer_id: offer.id,
            service_id: offer.service_id,
            service_name:
              offer.description || 'Servicio profesional',
            main_service: '',
            subservice: '',
            norms: [],
            product_package: null,
            billing_period: null,
            cycle_complete: false,
            line_total_usd: discount.grossUsd,
            line_total_nio: discount.grossNio,
            sort_order: 0,
          } as WordItem,
        ];

  const colNo = 560;
  const colDesc = 6240;
  const colUsd = 2000;
  const colNio = 2000;

  const rowBottomBorder: BorderOption = {
    style: BorderStyle.SINGLE,
    size: 4,
    color: BORDER_COLOR,
  };

  const summaryBottomBorder: BorderOption = {
    style: BorderStyle.SINGLE,
    size: 4,
    color: SUMMARY_BORDER_COLOR,
  };

  const nioDividerBorder: BorderOption = {
    style: BorderStyle.SINGLE,
    size: 4,
    color: DIVIDER_COLOR,
  };

  const companyThickBorder: BorderOption = {
    style: BorderStyle.SINGLE,
    size: 16,
    color: company.color,
  };

  const boxOuterBorder: BorderOption = {
    style: BorderStyle.SINGLE,
    size: 4,
    color: BORDER_COLOR,
  };

  const dataRowMargins = {
    top: 75,
    bottom: 75,
    left: 75,
    right: 75,
  };

  const summaryRowMargins = {
    top: 60,
    bottom: 60,
    left: 75,
    right: 75,
  };

  const rows = serviceRows.map(
    (item, index) =>
      new TableRow({
        children: [
          makeCell(
            [
              para(
                [run(String(index + 1), { size: 19 })],
                { alignment: AlignmentType.CENTER }
              ),
            ],
            {
              width: colNo,
              margins: dataRowMargins,
              borders: { bottom: rowBottomBorder },
            }
          ),

          makeCell(
            [
              para([
                run(lineDescription(item), { size: 19 }),
              ]),
            ],
            {
              width: colDesc,
              margins: dataRowMargins,
              borders: { bottom: rowBottomBorder },
            }
          ),

          makeCell(
            [
              para(
                [
                  run(usd(Number(item.line_total_usd || 0)), {
                    font: 'Courier New',
                    size: 16,
                  }),
                ],
                { alignment: AlignmentType.RIGHT }
              ),
            ],
            {
              width: colUsd,
              margins: dataRowMargins,
              borders: { bottom: rowBottomBorder },
            }
          ),

          makeCell(
            [
              para(
                [
                  run(nio(Number(item.line_total_nio || 0)), {
                    font: 'Courier New',
                    size: 16,
                  }),
                ],
                { alignment: AlignmentType.RIGHT }
              ),
            ],
            {
              width: colNio,
              margins: { ...dataRowMargins, left: 100 },
              borders: {
                bottom: rowBottomBorder,
                left: nioDividerBorder,
              },
            }
          ),
        ],
      })
  );

  const summaryItems: Array<{
    label: string;
    note?: string;
    usdValue: string;
    nioValue: string;
    isTotal?: boolean;
  }> = discount.hasDiscount
    ? [
        {
          label: 'Subtotal',
          usdValue: usd(discount.grossUsd),
          nioValue: nio(discount.grossNio),
        },
        {
          label: 'Descuento',
          note: ` (${discount.percentLabel})`,
          usdValue: `-${usd(discount.discountUsd)}`,
          nioValue: `-${nio(discount.discountNio)}`,
        },
        {
          label: 'Subtotal con descuento',
          usdValue: usd(offer.subtotal_usd),
          nioValue: nio(offer.subtotal_nio),
        },
        {
          label: ivaLabel,
          usdValue: usd(offer.iva_usd),
          nioValue: nio(offer.iva_nio),
        },
        {
          label: 'TOTAL',
          usdValue: usd(offer.total_usd),
          nioValue: nio(offer.total_nio),
          isTotal: true,
        },
      ]
    : [
        {
          label: 'Subtotal',
          usdValue: usd(offer.subtotal_usd),
          nioValue: nio(offer.subtotal_nio),
        },
        {
          label: ivaLabel,
          usdValue: usd(offer.iva_usd),
          nioValue: nio(offer.iva_nio),
        },
        {
          label: 'TOTAL',
          usdValue: usd(offer.total_usd),
          nioValue: nio(offer.total_nio),
          isTotal: true,
        },
      ];

  const totalRows = summaryItems.map(({ label, note, usdValue, nioValue, isTotal = false }) => {
    const textColor = isTotal ? company.color : TEXT_COLOR;
    const labelSize = isTotal ? 20 : 19;
    const valueSize = isTotal ? 19 : 16;

    const labelRuns = [
      run(label, {
        bold: isTotal,
        color: textColor,
        font: 'Courier New',
        size: labelSize,
      }),
      ...(note
        ? [
            run(note, {
              color: LABEL_COLOR,
              font: 'Courier New',
              size: 14,
            }),
          ]
        : []),
    ];

    return new TableRow({
      children: [
        makeCell(
          [
            para(labelRuns, { alignment: AlignmentType.RIGHT }),
          ],
          {
            width: colNo + colDesc,
            columnSpan: 2,
            verticalAlign: VerticalAlign.CENTER,
            margins: isTotal
              ? { ...summaryRowMargins, top: 90 }
              : summaryRowMargins,
            borders: isTotal
              ? { top: companyThickBorder }
              : { bottom: summaryBottomBorder },
          }
        ),

        makeCell(
          [
            para(
              [
                run(usdValue, {
                  bold: isTotal,
                  color: textColor,
                  font: 'Courier New',
                  size: valueSize,
                }),
              ],
              { alignment: AlignmentType.RIGHT }
            ),
          ],
          {
            width: colUsd,
            verticalAlign: VerticalAlign.CENTER,
            margins: isTotal
              ? { ...summaryRowMargins, top: 90 }
              : summaryRowMargins,
            borders: isTotal
              ? { top: companyThickBorder }
              : { bottom: summaryBottomBorder },
          }
        ),

        makeCell(
          [
            para(
              [
                run(nioValue, {
                  bold: isTotal,
                  color: textColor,
                  font: 'Courier New',
                  size: valueSize,
                }),
              ],
              { alignment: AlignmentType.RIGHT }
            ),
          ],
          {
            width: colNio,
            verticalAlign: VerticalAlign.CENTER,
            margins: isTotal
              ? { ...summaryRowMargins, top: 90, left: 110 }
              : { ...summaryRowMargins, left: 110 },
            borders: isTotal
              ? {
                  top: companyThickBorder,
                  left: nioDividerBorder,
                }
              : {
                  bottom: summaryBottomBorder,
                  left: nioDividerBorder,
                },
          }
        ),
      ],
    });
  });

  const document = new Document({
    sections: [
      {
        properties: {
          page: {
            size: {
              width: PAGE_WIDTH,
              height: PAGE_HEIGHT,
            },
            margin: {
              top: PAGE_MARGIN,
              bottom: 900,
              left: PAGE_MARGIN,
              right: PAGE_MARGIN,
              footer: 420,
            },
          },
        },

        footers: {
          default: new Footer({
            children: [
              para(
                [
                  run(
                    `${company.name} · ${company.address} · Tel. ${company.phone} · ${company.website}`,
                    {
                      color: LABEL_COLOR,
                      size: 14,
                    }
                  ),
                ],
                {
                  alignment: AlignmentType.CENTER,
                  borderTop: {
                    style: BorderStyle.SINGLE,
                    size: 4,
                    color: BORDER_COLOR,
                  },
                  borderSpace: 5,
                }
              ),
            ],
          }),
        },

        children: [
          // Encabezado superior (Logo + Datos de empresa)
          new Table({
            width: {
              size: CONTENT_WIDTH,
              type: WidthType.DXA,
            },
            columnWidths: [5800, 5000],
            borders: NO_TABLE_BORDERS,
            rows: [
              new TableRow({
                children: [
                  makeCell(
                    logo
                      ? [
                          new Paragraph({
                            children: [
                              new ImageRun({
                                type: 'png',
                                data: logo.bytes,
                                transformation: {
                                  width: logo.width,
                                  height: logo.height,
                                },
                              }),
                            ],
                          }),
                        ]
                      : [para([run('')])],
                    {
                      width: 5800,
                      verticalAlign: VerticalAlign.TOP,
                      margins: { bottom: 110, right: 120 },
                      borders: { bottom: companyThickBorder },
                    }
                  ),

                  makeCell(
                    [
                      para(
                        [
                          run(company.name, {
                            bold: true,
                            color: company.color,
                            size: 20,
                          }),
                        ],
                        { alignment: AlignmentType.RIGHT, after: 15 }
                      ),
                      para(
                        [
                          run('RUC: ', { bold: true, size: 16 }),
                          run(company.ruc, {
                            color: MUTED_COLOR,
                            size: 16,
                          }),
                        ],
                        { alignment: AlignmentType.RIGHT, line: 240 }
                      ),
                      para(
                        [
                          run(company.address, {
                            color: MUTED_COLOR,
                            size: 16,
                          }),
                        ],
                        { alignment: AlignmentType.RIGHT, line: 240 }
                      ),
                      para(
                        [
                          run('Tel.: ', { bold: true, size: 16 }),
                          run(company.phone, {
                            color: MUTED_COLOR,
                            size: 16,
                          }),
                        ],
                        { alignment: AlignmentType.RIGHT, line: 240 }
                      ),
                      para(
                        [
                          run(company.website, {
                            color: MUTED_COLOR,
                            size: 16,
                          }),
                        ],
                        { alignment: AlignmentType.RIGHT, line: 240 }
                      ),
                    ],
                    {
                      width: 5000,
                      verticalAlign: VerticalAlign.TOP,
                      margins: { bottom: 110, left: 120 },
                      borders: { bottom: companyThickBorder },
                    }
                  ),
                ],
              }),
            ],
          }),

          // Banner de oferta (Título + Código y vigencia)
          new Table({
            width: {
              size: CONTENT_WIDTH,
              type: WidthType.DXA,
            },
            columnWidths: [7600, 3200],
            borders: NO_TABLE_BORDERS,
            rows: [
              new TableRow({
                children: [
                  makeCell(
                    [
                      para(
                        [
                          run('Proforma / Cotización', {
                            bold: true,
                            color: company.color,
                            size: 30,
                          }),
                        ],
                        { after: 45 }
                      ),
                      para(
                        [
                          run(
                            'Agradecemos la oportunidad que nos dan de presentar nuestra propuesta. Esperamos que se ajuste a sus necesidades y quedamos atentos para coordinar los detalles del servicio.',
                            {
                              color: MUTED_COLOR,
                              size: 17,
                            }
                          ),
                        ],
                        { line: 260 }
                      ),
                    ],
                    {
                      width: 7600,
                      verticalAlign: VerticalAlign.TOP,
                      margins: { top: 150, bottom: 120, right: 160 },
                      borders: { bottom: companyThickBorder },
                    }
                  ),

                  makeCell(
                    [
                      para(
                        [
                          run(offer.offer_code, {
                            bold: true,
                            color: company.color,
                            font: 'Courier New',
                            size: 22,
                          }),
                        ],
                        { alignment: AlignmentType.RIGHT, after: 20 }
                      ),
                      para(
                        [
                          run('Emisión: ', { bold: true, size: 16 }),
                          run(formatDate(offer.prepared_date), {
                            size: 16,
                          }),
                        ],
                        { alignment: AlignmentType.RIGHT, line: 250 }
                      ),
                      para(
                        [
                          run('Válida hasta: ', { bold: true, size: 16 }),
                          run(formatDate(validUntil), { size: 16 }),
                        ],
                        { alignment: AlignmentType.RIGHT, line: 250 }
                      ),
                    ],
                    {
                      width: 3200,
                      verticalAlign: VerticalAlign.TOP,
                      margins: { top: 150, bottom: 120, left: 120 },
                      borders: { bottom: companyThickBorder },
                    }
                  ),
                ],
              }),
            ],
          }),

          // Separación antes de las dos cajas
          para([run('', { size: 8 })], { before: 120, after: 40 }),

          // Cajas de Datos del cliente y Contacto
          new Table({
            width: {
              size: CONTENT_WIDTH,
              type: WidthType.DXA,
            },
            columnWidths: [5280, 240, 5280],
            borders: NO_TABLE_BORDERS,
            rows: [
              new TableRow({
                children: [
                  makeCell(
                    [
                      para(
                        [
                          run('DATOS DEL CLIENTE', {
                            bold: true,
                            color: company.color,
                            size: 16,
                          }),
                        ],
                        {
                          after: 70,
                          borderBottom: boxOuterBorder,
                          borderSpace: 4,
                        }
                      ),
                      para([
                        run('Razón social:', {
                          color: LABEL_COLOR,
                          size: 15,
                        }),
                      ]),
                      para(
                        [
                          run(client?.legal_name || '—', {
                            bold: true,
                            size: 19,
                          }),
                        ],
                        { after: 55 }
                      ),
                      para([
                        run('RUC:', {
                          color: LABEL_COLOR,
                          size: 15,
                        }),
                      ]),
                      para(
                        [run(client?.ruc || '—', { size: 19 })],
                        { after: 55 }
                      ),
                      para([
                        run('Dirección:', {
                          color: LABEL_COLOR,
                          size: 15,
                        }),
                      ]),
                      para([run(clientAddress, { size: 19 })]),
                    ],
                    {
                      width: 5280,
                      verticalAlign: VerticalAlign.TOP,
                      margins: {
                        top: 100,
                        bottom: 100,
                        left: 120,
                        right: 120,
                      },
                      borders: {
                        top: boxOuterBorder,
                        bottom: boxOuterBorder,
                        left: boxOuterBorder,
                        right: boxOuterBorder,
                      },
                    }
                  ),

                  makeCell([para([run('', { size: 8 })])], {
                    width: 240,
                  }),

                  makeCell(
                    [
                      para(
                        [
                          run('CONTACTO', {
                            bold: true,
                            color: company.color,
                            size: 16,
                          }),
                        ],
                        {
                          after: 70,
                          borderBottom: boxOuterBorder,
                          borderSpace: 4,
                        }
                      ),
                      para([
                        run('Nombre:', {
                          color: LABEL_COLOR,
                          size: 15,
                        }),
                      ]),
                      para(
                        [
                          run(contact?.full_name || '—', {
                            bold: true,
                            size: 19,
                          }),
                        ],
                        { after: 55 }
                      ),
                      para([
                        run('Correo:', {
                          color: LABEL_COLOR,
                          size: 15,
                        }),
                      ]),
                      para(
                        [run(contact?.email || '—', { size: 19 })],
                        { after: 55 }
                      ),
                      para([
                        run('WhatsApp:', {
                          color: LABEL_COLOR,
                          size: 15,
                        }),
                      ]),
                      para([
                        run(contact?.whatsapp || '—', { size: 19 }),
                      ]),
                    ],
                    {
                      width: 5280,
                      verticalAlign: VerticalAlign.TOP,
                      margins: {
                        top: 100,
                        bottom: 100,
                        left: 120,
                        right: 120,
                      },
                      borders: {
                        top: boxOuterBorder,
                        bottom: boxOuterBorder,
                        left: boxOuterBorder,
                        right: boxOuterBorder,
                      },
                    }
                  ),
                ],
              }),
            ],
          }),

          // Detalle de servicios
          para(
            [
              run('DETALLE DE SERVICIOS', {
                bold: true,
                color: company.color,
                size: 17,
              }),
            ],
            {
              before: 180,
              after: 60,
            }
          ),

          new Table({
            width: {
              size: CONTENT_WIDTH,
              type: WidthType.DXA,
            },
            columnWidths: [colNo, colDesc, colUsd, colNio],
            borders: NO_TABLE_BORDERS,
            rows: [
              new TableRow({
                tableHeader: true,
                children: [
                  makeCell(
                    [
                      para(
                        [
                          run('No.', {
                            bold: true,
                            color: 'FFFFFF',
                            size: 15,
                          }),
                        ],
                        { alignment: AlignmentType.CENTER }
                      ),
                    ],
                    {
                      width: colNo,
                      shading: company.color,
                      verticalAlign: VerticalAlign.CENTER,
                      margins: dataRowMargins,
                    }
                  ),

                  makeCell(
                    [
                      para([
                        run('Servicio / alcance', {
                          bold: true,
                          color: 'FFFFFF',
                          size: 15,
                        }),
                      ]),
                    ],
                    {
                      width: colDesc,
                      shading: company.color,
                      verticalAlign: VerticalAlign.CENTER,
                      margins: dataRowMargins,
                    }
                  ),

                  makeCell(
                    [
                      para(
                        [
                          run('Monto US$', {
                            bold: true,
                            color: 'FFFFFF',
                            font: 'Courier New',
                            size: 15,
                          }),
                        ],
                        { alignment: AlignmentType.RIGHT }
                      ),
                    ],
                    {
                      width: colUsd,
                      shading: company.color,
                      verticalAlign: VerticalAlign.CENTER,
                      margins: dataRowMargins,
                    }
                  ),

                  makeCell(
                    [
                      para(
                        [
                          run('Monto C$', {
                            bold: true,
                            color: 'FFFFFF',
                            font: 'Courier New',
                            size: 15,
                          }),
                        ],
                        { alignment: AlignmentType.RIGHT }
                      ),
                    ],
                    {
                      width: colNio,
                      shading: company.color,
                      verticalAlign: VerticalAlign.CENTER,
                      margins: { ...dataRowMargins, left: 100 },
                    }
                  ),
                ],
              }),

              ...rows,
              ...totalRows,
            ],
          }),

          para(
            [
              run(
                `Tipo de cambio: C$ ${Number(
                  offer.exchange_rate
                ).toFixed(4)} por US$ 1.00`,
                {
                  color: LABEL_COLOR,
                  size: 15,
                }
              ),
            ],
            {
              alignment: AlignmentType.RIGHT,
              before: 45,
            }
          ),

          // Alcance / descripción
          ...(offer.description
            ? [
                para(
                  [
                    run('ALCANCE / DESCRIPCIÓN', {
                      bold: true,
                      color: company.color,
                      size: 17,
                    }),
                  ],
                  {
                    before: 165,
                    after: 45,
                  }
                ),
                ...multilineParagraphs(offer.description, 19),
              ]
            : []),

          // Observaciones
          ...(offer.observations
            ? [
                para(
                  [
                    run('OBSERVACIONES', {
                      bold: true,
                      color: company.color,
                      size: 17,
                    }),
                  ],
                  {
                    before: 165,
                    after: 45,
                  }
                ),
                ...multilineParagraphs(offer.observations, 19),
              ]
            : []),

          // Anexo técnico
          para(
            [
              run('ANEXO TÉCNICO', {
                bold: true,
                color: company.color,
                size: 17,
              }),
            ],
            {
              before: 165,
              after: 50,
            }
          ),

          new Table({
            width: {
              size: CONTENT_WIDTH,
              type: WidthType.DXA,
            },
            columnWidths: [CONTENT_WIDTH],
            borders: NO_TABLE_BORDERS,
            rows: [
              new TableRow({
                children: [
                  makeCell(
                    [
                      para(
                        [
                          run(
                            'Los alcances específicos, actividades, entregables y condiciones particulares del servicio se detallan en el anexo técnico que forma parte integral de esta oferta.',
                            { size: 16 }
                          ),
                        ],
                        { line: 260 }
                      ),
                    ],
                    {
                      width: CONTENT_WIDTH,
                      shading: SOFT_COLOR,
                      margins: {
                        top: 90,
                        bottom: 90,
                        left: 130,
                        right: 120,
                      },
                      borders: {
                        left: {
                          style: BorderStyle.SINGLE,
                          size: 24,
                          color: company.color,
                        },
                      },
                    }
                  ),
                ],
              }),
            ],
          }),

          para([run('', { size: 8 })], { before: 160, after: 40 }),

          // Validez y aceptación + Firma
          new Table({
            width: {
              size: CONTENT_WIDTH,
              type: WidthType.DXA,
            },
            columnWidths: [6700, 400, 3700],
            borders: NO_TABLE_BORDERS,
            rows: [
              new TableRow({
                cantSplit: true,
                children: [
                  makeCell(
                    [
                      para(
                        [
                          run('Validez y aceptación', {
                            bold: true,
                            color: company.color,
                            size: 16,
                          }),
                        ],
                        { after: 30 }
                      ),
                      para(
                        [
                          run(
                            'Para proceder con la aceptación de esta cotización, favor firmar y enviar una copia de la misma al correo ',
                            { size: 16 }
                          ),
                          run(company.acceptanceEmail, {
                            bold: true,
                            color: company.color,
                            size: 16,
                          }),
                          run('.', { size: 16 }),
                        ],
                        { line: 250, after: 30 }
                      ),
                      para(
                        [
                          run(
                            'Por favor, no dude en contactarnos para resolver cualquier duda o ajustar el alcance según sus necesidades.',
                            { size: 16 }
                          ),
                        ],
                        { line: 250 }
                      ),
                    ],
                    {
                      width: 6700,
                      verticalAlign: VerticalAlign.TOP,
                    }
                  ),

                  makeCell([para([run('', { size: 8 })])], {
                    width: 400,
                  }),

                  makeCell(
                    [
                      para(
                        [
                          run('Aceptación', {
                            bold: true,
                            size: 16,
                          }),
                        ],
                        {
                          alignment: AlignmentType.CENTER,
                          before: 520,
                          borderTop: {
                            style: BorderStyle.SINGLE,
                            size: 6,
                            color: TEXT_COLOR,
                          },
                          borderSpace: 4,
                        }
                      ),
                      para(
                        [
                          run('Nombre: ____________________', {
                            size: 16,
                          }),
                        ],
                        { alignment: AlignmentType.CENTER, line: 250 }
                      ),
                      para(
                        [
                          run('Fecha: _____________________', {
                            size: 16,
                          }),
                        ],
                        { alignment: AlignmentType.CENTER, line: 250 }
                      ),
                    ],
                    {
                      width: 3700,
                      verticalAlign: VerticalAlign.TOP,
                    }
                  ),
                ],
              }),
            ],
          }),
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(document);

  saveAs(
    blob,
    `${offer.offer_code}_${safeFileName(
      client?.legal_name || 'cliente'
    )}.docx`
  );
}