const DOMINIO_PROFESSOR = 'eebd.interno';

const normalizarLogin = (valorDigitado) => {
    const limpo = valorDigitado.trim();

    if (!limpo) {
        return { valido: false, erro: 'Preencha seu e-mail (ADM) ou CPF (Professor).' };
    }

    // Fluxo ADM: e-mail
    if (limpo.includes('@')) {
        const emailValido = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(limpo);
        if (!emailValido) {
            return { valido: false, erro: 'Digite um e-mail válido.' };
        }
        return { valido: true, tipo: 'adm', emailAuth: limpo.toLowerCase() };
    }

    // Fluxo Professor: CPF (aceita com ou sem pontos e traço)
    if (!/^[\d.\-\s]+$/.test(limpo)) {
        return { valido: false, erro: 'Digite um e-mail válido ou um CPF apenas com números.' };
    }

    const cpfDigitos = limpo.replace(/\D/g, '');
    if (cpfDigitos.length !== 11) {
        return { valido: false, erro: 'Digite um CPF válido com 11 números ou um e-mail.' };
    }

    return {
        valido: true,
        tipo: 'professor',
        emailAuth: `${cpfDigitos}@${DOMINIO_PROFESSOR}`
    };
};

const normalizarSenha = (senhaDigitada, tipo) => {
    if (tipo === 'adm') {
        if (!senhaDigitada) {
            return { valido: false, erro: 'Digite sua senha.' };
        }
        return { valido: true, senhaAuth: senhaDigitada };
    }

    // Fluxo Professor: aceita 15/03/1985, 15-03-1985 ou 15031985
    if (!/^[\d/\-\s]+$/.test(senhaDigitada.trim())) {
        return { valido: false, erro: 'Digite sua data de nascimento no formato DD/MM/AAAA.' };
    }

    const dataDigitos = senhaDigitada.replace(/\D/g, '');
    if (dataDigitos.length !== 8) {
        return { valido: false, erro: 'Digite a data de nascimento completa (DD/MM/AAAA).' };
    }

    return { valido: true, senhaAuth: dataDigitos };
};

document.addEventListener('DOMContentLoaded', () => {
    const formLogin = document.getElementById('form-login');
    const inputLogin = document.getElementById('login-usuario');
    const inputSenha = document.getElementById('login-senha');
    const btnEntrar = document.getElementById('btn-entrar');
    const caixaErro = document.getElementById('login-erro');

    const exibirErro = (mensagem) => {
        if (!caixaErro) {
            alert(mensagem);
            return;
        }
        caixaErro.textContent = mensagem;
        caixaErro.classList.remove('d-none');
    };

    const limparErro = () => {
        if (!caixaErro) return;
        caixaErro.textContent = '';
        caixaErro.classList.add('d-none');
    };

    const definirCarregando = (carregando) => {
        if (!btnEntrar) return;
        if (!btnEntrar.dataset.textoOriginal) {
            btnEntrar.dataset.textoOriginal = btnEntrar.textContent;
        }
        btnEntrar.disabled = carregando;
        btnEntrar.textContent = carregando ? 'Entrando...' : btnEntrar.dataset.textoOriginal;
    };

    const redirecionarPorPerfil = async (usuarioId) => {
        const { data: perfil, error } = await supabaseClient
            .from('perfis')
            .select('tipo, ativo')
            .eq('id', usuarioId)
            .single();

        if (error || !perfil) {
            await supabaseClient.auth.signOut();
            exibirErro('Não foi possível carregar seu perfil de acesso.');
            return;
        }

        if (!perfil.ativo) {
            await supabaseClient.auth.signOut();
            exibirErro('Seu acesso está inativo. Procure a administração da EBD.');
            return;
        }

        if (perfil.tipo === 'adm') {
            window.location.href = './pages/adm/dashboard.html';
        } else {
            window.location.href = './pages/professor/chamada.html';
        }
    };

    // Se já houver sessão ativa, redireciona direto
    supabaseClient.auth.getSession().then(({ data: { session } }) => {
        if (session?.user) {
            redirecionarPorPerfil(session.user.id);
        }
    });

    if (!formLogin) return;

    formLogin.addEventListener('submit', async (evento) => {
        evento.preventDefault();
        limparErro();

        const login = normalizarLogin(inputLogin.value);
        if (!login.valido) {
            exibirErro(login.erro);
            return;
        }

        const senha = normalizarSenha(inputSenha.value, login.tipo);
        if (!senha.valido) {
            exibirErro(senha.erro);
            return;
        }

        definirCarregando(true);

        const { data, error } = await supabaseClient.auth.signInWithPassword({
            email: login.emailAuth,
            password: senha.senhaAuth
        });

        if (error) {
            console.error('Erro no login:', error.status, error.message, error);
            let mensagem = 'Não foi possível entrar. Tente novamente.';
            if (error.message.includes('Invalid login credentials')) {
                mensagem = login.tipo === 'professor'
                    ? 'CPF ou data de nascimento inválidos.'
                    : 'E-mail ou senha inválidos.';
            } else if (error.message.includes('Email not confirmed')) {
                mensagem = 'E-mail ainda não confirmado. Verifique sua caixa de entrada.';
            }
            exibirErro(mensagem);
            definirCarregando(false);
            return;
            
        }

        await redirecionarPorPerfil(data.user.id);
        definirCarregando(false);
    });
});