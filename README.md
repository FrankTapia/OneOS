# One OS

App de gestión comercial, operativa y contable para **Qualias Certification (QC)** y **MultiConsultores (MC)**.

React · TypeScript · Vite · Tailwind CSS · Supabase

## Contenido

- [Módulos](#módulos)
- [Instalación](#instalación)
- [Despliegue](#despliegue)
- [Reglas del negocio](#reglas-del-negocio)
- [Historial de versiones](#historial-de-versiones)
- [Enlaces](#enlaces)

## Módulos

| Área | Módulo | Qué hace |
|---|---|---|
| General | Dashboard | Ofertas ganadas, facturación y cuentas por cobrar |
| Comercial | Clientes y contactos | Clientes, direcciones y contactos |
| Comercial | Prospectos | Captura de interesados y calificación en un paso (crea cliente y oferta) |
| Comercial | Ofertas | Seguimiento, Negociación, Aprobado y Perdido |
| Comercial | Improve | Renovaciones y cruce de cuentas con facturas |
| Operaciones | Proyectos | Tablero por etapas, desde «Por programar» hasta «Facturado» |
| Operaciones | Certificados | Certificados de formación con una o varias fechas de curso |
| Contabilidad | Facturación | Facturas MC y QC, pagos, retenciones y reporte CSV |
| Interno | Ideas y roadmap | Propuestas de los usuarios con aprobación del administrador |
| Interno | Administración | Nombre, rol y estado de los usuarios |

## Instalación

Requisitos: Node.js, npm y acceso al proyecto de Supabase.

```bash
git clone https://github.com/FrankTapia/OneOS.git
cd OneOS
cp .env.example .env
npm install
npm run dev
```

Completa en `.env` los valores de **Supabase → Project Settings → API Keys**:

| Variable | Valor |
|---|---|
| `VITE_SUPABASE_URL` | URL del proyecto |
| `VITE_SUPABASE_ANON_KEY` | Llave *publishable* |

> No uses la llave `secret` / `service_role` en la app ni la subas al repositorio.

## Despliegue

La app se publica en **Bluehost**. Al publicar un **release** en GitHub se activa la construcción y publicación automática.

La versión que aparece en la pantalla de inicio de sesión se lee del tag del release (formato `vX.Y.Z`).

## Reglas del negocio

### Ofertas

- **Código:** `OTF_AA###`. OTF = Oferta Técnica Económica, `AA` = año y `###` = consecutivo dentro del año. Después de `OTF_26144` sigue `OTF_26145`.
- La app sugiere el siguiente código (editable) y el consecutivo vuelve a `001` cada año.
- Lógica en `src/components/Offers.tsx` (`nextOfferCode`); documentado también en la columna `offers.offer_code`.
- **Ofertas ganadas** (Dashboard): ofertas en etapa `aprobado`, con su suma en US$.

### Montos y moneda

- Los montos de oferta llevan siempre dos decimales.
- En Ofertas y Facturación se puede escribir en US$ o C$; al cambiar de moneda se convierte lo escrito.
- **Ofertas** guarda en dólares. La base de datos calcula `subtotal_nio` = US$ × tipo de cambio, redondeado hacia arriba al centavo.
- **Facturación** guarda en córdobas.
- Al crear se usa el tipo de cambio vigente (`EXCHANGE_RATE` en `src/lib/format.ts`); al editar se conserva el de cada registro.

### Facturación y cobros

- MC y QC van en pestañas separadas. El número de factura es único dentro de cada empresa.
- La moneda principal es el córdoba: IVA = 15 % del subtotal y total = subtotal + IVA.
- Los montos en dólares usan el tipo de cambio guardado en cada factura (al crearla, C$ 36.6243 por US$ 1).
- Los cálculos de facturas los hace la base de datos.
- Las facturas se anulan con un motivo; solo un administrador puede reabrirlas.
- Retenciones opcionales e independientes: municipal 1 % e IR 2 %.
- Los saldos y estados de pago se calculan a partir de los pagos aplicados (`invoice_payment_summary`, `accounts_receivable_totals`).

### Clientes y contactos

- No puede haber dos contactos con el mismo correo o WhatsApp en ningún cliente. Se verifica al guardar (`src/lib/contacts.ts`) en las tres pantallas donde se crean contactos.
- Cada cliente tiene como máximo un contacto principal (`is_primary`). Al marcar uno nuevo se desmarca el anterior; lo garantiza el índice `client_contacts_one_primary_per_client`.

### Certificados

- `certificates.course_dates` admite varias fechas, seguidas o salteadas.
- La base de datos las ordena, quita repetidas y deja `issued_date` igual a la primera.

### Fechas y teclado

- Las fechas usan siempre `dd/mm/yy` (ej. 14/12/26). Se escriben solo los números (`src/components/DateInput.tsx`); el formato de lectura está en `src/lib/format.ts`.
- `Esc` cierra cualquier formulario abierto, igual que «Cancelar» (`src/lib/useEscape.ts`).

### Ideas y roadmap

- Cualquier usuario propone una idea, que queda como `borrador` a su nombre.
- Solo un administrador la aprueba o rechaza. Rechazar exige un motivo.
- Flujo al aprobar: `planificada` → `en_desarrollo` → `hecha`.
- Lo garantizan RLS y restricciones (`ideas_rechazo_justificado`, `ideas_roadmap_coherente`). Nadie puede borrar ideas.
- Pantalla en `src/components/Ideas.tsx`.

### Usuarios y responsables

- Los usuarios se crean en Supabase (**Authentication → Users**); un trigger crea su fila en `user_roles` con rol `user`.
- En Administración se define su nombre (`full_name`), rol y estado.
- Ese nombre es el responsable que se elige en Ofertas, Proyectos y Prospectos, y se guarda como texto.
- Desactivar a alguien lo quita de los registros nuevos sin borrar su historial. **No bloquea el inicio de sesión:** para eso usa «Ban user» en Supabase.

## Historial de versiones

### v2.1.2 (21/12/26)

- Opción de banco «N/D» en los recibos de pago.
- Número de cheque opcional al registrar pagos con cheque.

### v2.1.1 (21/12/26)

- Corregido el despliegue automático desde GitHub Releases hacia Bluehost.
- La pantalla de inicio de sesión muestra la versión correcta (antes se quedaba en v1.0.0).

### v2.1.0 (21/12/26)

- Mejoras en Contabilidad, Comercial y Administración.
- Nuevos indicadores de facturación anual en el Dashboard.
- Improve: tarifa anual en US$ con máximo dos decimales y menor riesgo de autocompletado de credenciales.
- Correcciones de saldos al editar recibos aplicados, redondeos, montos equivalentes, fechas de retención y recepción, y acciones sobre documentos anulados.

### v2.0.0 (19/12/26)

- Módulos contables: cuentas por cobrar, recibos de pago, retenciones y renovaciones Improve.
- Indicadores de cobro en el Dashboard: MC, QC, total, facturas pendientes y con pago parcial.
- Vistas, índices, restricciones y políticas RLS nuevas en la base de datos.
- Ventanas modales más amplias y formularios a dos columnas.

### v1.0.0 (15/12/26)

- Primera versión oficial: clientes, prospectos, ofertas, proyectos, certificados y facturación.
- Servicios y normas seleccionables en Prospectos, Ofertas y Facturación.

Detalle completo en [Releases](https://github.com/FrankTapia/OneOS/releases).

## Enlaces

- [Repositorio](https://github.com/FrankTapia/OneOS)
- [Editor en StackBlitz](https://stackblitz.com/edit/vitejs-vite-8yftzw22)
- [Proyecto en Supabase](https://supabase.com/dashboard/project/cnxnmfkiigwnpqpdlnei) (`cnxnmfkiigwnpqpdlnei`)
