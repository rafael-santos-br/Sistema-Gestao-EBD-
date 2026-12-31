const formatarMoeda = (valorEmCentavos) => {
    return new Intl.NumberFormat('pt-BR', {
        style: 'currency',
        currency: 'BRL'
    }).format(valorEmCentavos / 100);
};

const paraCentavos = (valor) => Math.round(Number(valor || 0) * 100);

const obterIntervaloMesAtual = () => {
    const agora = new Date();
    const ano = agora.getFullYear();
    const mes = agora.getMonth();

    const formatarDataISO = (data) => {
        const a = data.getFullYear();
        const m = String(data.getMonth() + 1).padStart(2, '0');
        const d = String(data.getDate()).padStart(2, '0');
        return `${a}-${m}-${d}`;
    };

    const inicio = new Date(ano, mes, 1);
    const proximoMes = new Date(ano, mes + 1, 1);

    return {
        inicio: formatarDataISO(inicio),
        fimExclusivo: formatarDataISO(proximoMes)
    };
};

const carregarCaixa = async () => {
    const elSaldo = document.getElementById('caixa-saldo');
    const elEntrada = document.getElementById('ultima-arrecadacao');
    const elSaida = document.getElementById('ultima-retirada');

    const { data: movimentacoes, error } = await supabaseClient
        .from('caixa_movimentacoes')
        .select('tipo, valor, data_movimentacao, criado_em')
        .order('data_movimentacao', { ascending: false })
        .order('criado_em', { ascending: false });

    if (error) {
        console.error('Erro ao carregar caixa:', error.message);
        return;
    }

    let saldoCentavos = 0;
    let ultimaEntradaCentavos = 0;
    let ultimaSaidaCentavos = 0;
    let achouEntrada = false;
    let achouSaida = false;

    for (const item of movimentacoes || []) {
        const valorCentavos = paraCentavos(item.valor);

        if (item.tipo === 'entrada') {
            saldoCentavos += valorCentavos;
            if (!achouEntrada) {
                ultimaEntradaCentavos = valorCentavos;
                achouEntrada = true;
            }
        } else if (item.tipo === 'saida') {
            saldoCentavos -= valorCentavos;
            if (!achouSaida) {
                ultimaSaidaCentavos = valorCentavos;
                achouSaida = true;
            }
        }
    }

    if (elSaldo) elSaldo.textContent = formatarMoeda(saldoCentavos);
    if (elEntrada) elEntrada.textContent = formatarMoeda(ultimaEntradaCentavos);
    if (elSaida) elSaida.textContent = formatarMoeda(ultimaSaidaCentavos);
};

const criarCardRanking = (posicao, sala, professor, totalAlunos, percentual) => {
    const coluna = document.createElement('div');
    coluna.className = 'col-12 col-md-4';

    const card = document.createElement('article');
    card.className = 'ranking-card';

    const badge = document.createElement('span');
    badge.className = posicao === 1
        ? 'ranking-badge ranking-badge-first'
        : 'ranking-badge ranking-badge-other';
    badge.textContent = `Lugar ${posicao}`;

    const titulo = document.createElement('h3');
    titulo.className = 'ranking-sala';
    titulo.textContent = sala;

    const textoProfessor = document.createElement('p');
    textoProfessor.className = 'ranking-professor';
    textoProfessor.textContent = `Professor(a): ${professor || 'não informado'}`;

    const progresso = document.createElement('div');
    progresso.className = 'ranking-progress';
    progresso.setAttribute('role', 'progressbar');
    progresso.setAttribute('aria-label', `Presença da ${sala}`);
    progresso.setAttribute('aria-valuenow', String(percentual));
    progresso.setAttribute('aria-valuemin', '0');
    progresso.setAttribute('aria-valuemax', '100');

    const barra = document.createElement('div');
    barra.className = 'ranking-progress-bar';
    barra.style.width = `${percentual}%`;
    progresso.appendChild(barra);

    const textoAlunos = document.createElement('p');
    textoAlunos.className = 'ranking-alunos';
    textoAlunos.textContent = totalAlunos === 1 ? '1 aluno' : `${totalAlunos} alunos`;

    card.append(badge, titulo, textoProfessor, progresso, textoAlunos);
    coluna.appendChild(card);

    return coluna;
};

const carregarRanking = async () => {
    const lista = document.getElementById('ranking-lista');
    if (!lista) return;

    const { inicio, fimExclusivo } = obterIntervaloMesAtual();

    const [{ data: turmas, error: erroTurmas }, { data: chamadas, error: erroChamadas }] = await Promise.all([
        supabaseClient
            .from('turmas')
            .select('id, nome, perfis(nome)')
            .eq('ativo', true)
            .order('nome', { ascending: true }),
        supabaseClient
            .from('chamadas')
            .select('turma_id, aluno_id')
            .eq('presente', true)
            .gte('data_aula', inicio)
            .lt('data_aula', fimExclusivo)
    ]);

    if (erroTurmas || erroChamadas) {
        console.error('Erro ao carregar ranking:', erroTurmas?.message || erroChamadas?.message);
        return;
    }

    if (!turmas || turmas.length === 0) return;

    // Conta alunos distintos presentes no mês por turma
    const presencasPorTurma = new Map();
    for (const chamada of chamadas || []) {
        if (!presencasPorTurma.has(chamada.turma_id)) {
            presencasPorTurma.set(chamada.turma_id, new Set());
        }
        presencasPorTurma.get(chamada.turma_id).add(chamada.aluno_id);
    }

    const ranking = turmas
        .map((turma) => ({
            nome: turma.nome,
            professor: turma.perfis?.nome || 'não informado',
            totalAlunos: presencasPorTurma.get(turma.id)?.size || 0
        }))
        .sort((a, b) => b.totalAlunos - a.totalAlunos)
        .slice(0, 3);

    const maiorTotal = ranking[0]?.totalAlunos || 0;
    lista.replaceChildren();

    ranking.forEach((item, indice) => {
        const percentual = maiorTotal > 0 ? Math.round((item.totalAlunos / maiorTotal) * 100) : 0;
        lista.appendChild(
            criarCardRanking(indice + 1, item.nome, item.professor, item.totalAlunos, percentual)
        );
    });
};

document.addEventListener('DOMContentLoaded', async () => {
    const { data: { session } } = await supabaseClient.auth.getSession();

    if (!session?.user) {
        window.location.href = '../../index.html';
        return;
    }

    const { data: perfil, error } = await supabaseClient
        .from('perfis')
        .select('nome, tipo, ativo')
        .eq('id', session.user.id)
        .single();

    if (error || !perfil || !perfil.ativo) {
        await supabaseClient.auth.signOut();
        window.location.href = '../../index.html';
        return;
    }

    if (perfil.tipo !== 'adm') {
        window.location.href = '../professor/chamada.html';
        return;
    }

    const elNome = document.getElementById('usuario-nome');
    if (elNome) elNome.textContent = perfil.nome;

    const btnSair = document.getElementById('btn-sair');
    if (btnSair) {
        btnSair.addEventListener('click', async () => {
            await supabaseClient.auth.signOut();
            window.location.href = '../../index.html';
        });
    }

    await Promise.all([carregarCaixa(), carregarRanking()]);
});