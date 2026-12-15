// Supabase Edge Function: supabase/functions/admin-users/index.ts
// Desplegar con: supabase functions deploy admin-users
// Requiere las variables automáticas SUPABASE_URL, SUPABASE_ANON_KEY y SUPABASE_SERVICE_ROLE_KEY.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const authHeader = req.headers.get('Authorization') ?? '';
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user }, error: userErr } = await callerClient.auth.getUser();
    if (userErr || !user) {
      return new Response(JSON.stringify({ error: 'Sesión no válida.' }), { status: 401, headers: corsHeaders });
    }

    const adminClient = createClient(supabaseUrl, serviceKey);
    const { data: callerRole } = await adminClient
      .from('user_roles')
      .select('role, active')
      .eq('user_id', user.id)
      .maybeSingle();

    if (callerRole?.role !== 'admin' || callerRole?.active === false) {
      return new Response(JSON.stringify({ error: 'Solo administradores pueden crear o editar usuarios.' }), {
        status: 403,
        headers: corsHeaders,
      });
    }

    const body = await req.json();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const role = body.role === 'admin' ? 'admin' : 'user';

    if (!email || password.length < 6) {
      return new Response(JSON.stringify({ error: 'Correo válido y contraseña mínima de 6 caracteres.' }), {
        status: 400,
        headers: corsHeaders,
      });
    }

    const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });

    if (createErr || !created.user) {
      return new Response(JSON.stringify({ error: createErr?.message || 'No se pudo crear el usuario.' }), {
        status: 400,
        headers: corsHeaders,
      });
    }

    const { error: roleErr } = await adminClient.from('user_roles').upsert({
      user_id: created.user.id,
      email,
      role,
      active: true,
    });

    if (roleErr) {
      return new Response(JSON.stringify({ error: roleErr.message }), { status: 400, headers: corsHeaders });
    }

    return new Response(JSON.stringify({ ok: true, user_id: created.user.id }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), { status: 500, headers: corsHeaders });
  }
});
