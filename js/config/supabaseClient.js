const SUPABASE_URL = 'https://pfxnszvjndjfjyndrsdq.supabase.co';
const SUPABASE_KEY = 'sb_publishable_sOOJzc8HL5ZZqauoUv_NJQ_zj5wXHiy';

if (!window.supabase) {
    throw new Error('Biblioteca do Supabase não foi carregada antes do supabaseClient.js');
}

const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);