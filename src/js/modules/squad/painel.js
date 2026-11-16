// EcoSquad: protótipo do painel da turma, com uma turma de demonstração.
// Nada aqui fala com o banco. Baixado só por quem ligou o protótipo.

// Desenha o painel dentro do contêiner. `estado` é o progresso do jogador.
export function abrirPainel(conteiner, { estado }) {
  const aviso = document.createElement('p');
  aviso.textContent = `Protótipo com uma turma de demonstração. Missões suas: ${estado.completed?.length ?? 0}.`;
  conteiner.replaceChildren(aviso);
}
