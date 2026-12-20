MCQC One
App de gestión de clientes y contactos (React + TypeScript + Vite + Tailwind + Supabase). Para Qualias Certification y MultiConsultores
Enlaces
Repositorio: https://github.com/FrankTapia/mcqc-one
Editor (StackBlitz): https://stackblitz.com/edit/vitejs-vite-8yftzw22
Supabase (proyecto `cnxnmfkiigwnpqpdlnei`): https://supabase.com/dashboard/project/cnxnmfkiigwnpqpdlnei
Configuración
Copia `.env.example` a `.env`.
Completa `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` con la URL y la llave publishable del proyecto (Supabase → Project Settings → API Keys).
`npm install` y `npm run dev`.
Convenciones del negocio
Código de oferta: `OTF_AA###`. OTF = Oferta Técnica Económica, `_` = separador, `AA` = año (2 dígitos), `###` = consecutivo de 3 dígitos dentro del año. Ejemplo: si la última es `OTF_26144`, la siguiente es `OTF_26145`. Al crear una oferta la app sugiere el siguiente código (editable); el consecutivo vuelve a `001` cada año. Lógica en `src/components/Offers.tsx` (`nextOfferCode`); también documentado en la columna `offers.offer_code` de la base de datos.
Montos de oferta: siempre con dos decimales. Los córdobas = US$ × tipo de cambio, redondeado hacia arriba al centavo (`subtotal_nio`, columna calculada en la base de datos).
Fechas de un certificado: un certificado puede tener varias fechas de curso, seguidas o salteadas (`certificates.course_dates`, arreglo de fechas). La base de datos las ordena, quita repetidas y deja `issued_date` igual a la primera.
Teclado: `Esc` cierra cualquier formulario abierto (cliente, contacto, dirección, oferta, certificado, factura), igual que «Cancelar». Lógica compartida en `src/lib/useEscape.ts`.
Montos reversibles: en Ofertas y Facturación el monto se puede escribir en US$ o en C$ (botones junto al campo); al cambiar de moneda se convierte lo escrito. Ofertas guarda en dólares (los córdobas los calcula la base de datos hacia arriba al centavo) y Facturación guarda en córdobas. Al crear se usa el tipo de cambio vigente (`EXCHANGE_RATE` en `src/lib/format.ts`) y al editar se conserva el de cada registro.
Contactos únicos: no puede haber dos contactos con el mismo correo o WhatsApp en ningún cliente; se verifica en la base de datos al guardar (`src/lib/contacts.ts`), en las tres pantallas donde se crean contactos.
Contacto principal: cada cliente tiene como máximo uno (`is_primary`). Al marcar uno nuevo se desmarca el anterior, y la base de datos lo garantiza con el índice `client_contacts_one_primary_per_client`.
Fechas: siempre `dd/mm/yy` (ej. 14/12/26). Se escriben solo los números y las diagonales se agregan solas (`src/components/DateInput.tsx`); el formato de lectura está en `src/lib/format.ts`.
Dashboard: «Ofertas ganadas» cuenta las ofertas en etapa `aprobado` y muestra su suma en US$.
Facturación (`invoices`): MC y QC van en pestañas separadas. El número de factura es único dentro de cada empresa. La moneda principal es el córdoba: IVA = 15 % del subtotal y total = subtotal + IVA; los montos en dólares se calculan al tipo de cambio guardado en cada factura (C$ 36.6243 por US$ 1 al crearla). Todos los cálculos los hace la base de datos.
Ideas y roadmap (`ideas`): cualquier usuario propone una idea (queda como `borrador`, a su nombre); solo los administradores la aprueban o la rechazan. Rechazar exige un motivo. Al aprobar entra al roadmap como `planificada` y el administrador la mueve a `en_desarrollo` y `hecha`. La base de datos garantiza estas reglas con RLS y restricciones (`ideas_rechazo_justificado`, `ideas_roadmap_coherente`). Nadie puede borrar ideas. Pantalla en `src/components/Ideas.tsx`.
Usuarios y responsables: los usuarios se crean en Supabase (Authentication → Users); un trigger les crea su fila en `user_roles` como `user`. En Administración se define su nombre (`full_name`), rol y estado. Ese nombre es el responsable que se elige en Ofertas, Proyectos y Prospectos y se guarda como texto en el registro. Al desactivar a alguien deja de aparecer en registros nuevos, pero no pierde su historial. Desactivar aquí no bloquea el inicio de sesión: para eso usa «Ban user» en Supabase.
Prueba de conección a stack
