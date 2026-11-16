// Os nove experimentos do EcoLab, do mais simples ao mais exigente. Todo o
// conteúdo fica aqui: o código do experimento só sabe as três mecânicas
// (classificar, ordenar e decidir) e desenha o que este arquivo descreve.
//
// De onde vem o que é afirmado:
// - Cores dos coletores: Resolução CONAMA 275/2001.
// - Logística reversa (pilhas, baterias, eletroeletrônicos, embalagens de
//   agrotóxico): Lei 12.305/2010, a Política Nacional de Resíduos Sólidos,
//   art. 33.
// - Ordem de prioridade (não gerar, reduzir, reutilizar, reciclar, tratar e
//   dispor o rejeito): Lei 12.305/2010, art. 9º.
// - Microplástico como pedaço de plástico com menos de 5 milímetros e o
//   caminho da terra ao mar pelos rios: UNEP, "From Pollution to Solution"
//   (2021).
// O "rastro" e os pontos de cada escolha são contagens do jogo, não medidas.

const COLETOR = Object.freeze({
  papel:    { id: 'papel',    nome: 'Papel',    cor: 'azul',     sprite: 'bin-paper' },
  plastico: { id: 'plastico', nome: 'Plástico', cor: 'vermelho', sprite: 'bin-plastic' },
  vidro:    { id: 'vidro',    nome: 'Vidro',    cor: 'verde',    sprite: 'bin-glass' },
  metal:    { id: 'metal',    nome: 'Metal',    cor: 'amarelo',  sprite: 'bin-metal' },
  organico: { id: 'organico', nome: 'Orgânico', cor: 'marrom',   sprite: 'bin-organic' },
  perigoso: { id: 'perigoso', nome: 'Perigoso', cor: 'laranja',  sprite: 'bin-hazard' },
  rejeito:  { id: 'rejeito',  nome: 'Rejeito',  cor: 'cinza',    sprite: 'bin-trash' }
});

export const EXPERIMENTOS = Object.freeze([
  {
    id: 'separacao',
    titulo: 'Cada um no seu coletor',
    tema: 'Separação correta',
    mecanica: 'classificar',
    objetivo: 'Leve cada resíduo ao coletor da cor certa.',
    alvos: [COLETOR.papel, COLETOR.plastico, COLETOR.vidro, COLETOR.metal],
    itens: [
      { id: 'jornal',   nome: 'Jornal',           sprite: 'waste-paper-newspaper', alvo: 'papel',    explicacao: 'Jornal é papel: coletor azul.' },
      { id: 'pet',      nome: 'Garrafa PET',      sprite: 'waste-plastic-pet',     alvo: 'plastico', explicacao: 'Garrafa PET é plástico: coletor vermelho.' },
      { id: 'pote',     nome: 'Pote de vidro',    sprite: 'waste-glass-jar',       alvo: 'vidro',    explicacao: 'Pote de vidro vai no coletor verde.' },
      { id: 'lata',     nome: 'Lata',             sprite: 'waste-metal-can',       alvo: 'metal',    explicacao: 'Lata é metal: coletor amarelo.' },
      { id: 'papelao',  nome: 'Caixa de papelão', sprite: 'waste-cardboard',       alvo: 'papel',    explicacao: 'Papelão é papel: coletor azul.' },
      { id: 'sacola',   nome: 'Sacola plástica',  sprite: 'waste-plastic-bag',     alvo: 'plastico', explicacao: 'Sacola é plástico: coletor vermelho.' },
      { id: 'prego',    nome: 'Prego',            sprite: 'waste-nail',            alvo: 'metal',    explicacao: 'Prego é de aço, um metal: coletor amarelo.' },
      { id: 'isopor',   nome: 'Isopor',           sprite: 'waste-styrofoam',       alvo: 'plastico', explicacao: 'Isopor é um tipo de plástico: coletor vermelho.' }
    ],
    aprendizado: {
      problema: 'Resíduo misturado perde o valor: o que podia ser reciclado acaba indo junto com o rejeito.',
      saida: 'As cores dos coletores valem no Brasil inteiro (Resolução CONAMA 275/2001): azul para papel, vermelho para plástico, verde para vidro e amarelo para metal.',
      ods: [12, 11]
    }
  },
  {
    id: 'reciclagem',
    titulo: 'O caminho da garrafa',
    tema: 'Reciclagem',
    mecanica: 'ordenar',
    objetivo: 'Monte, na ordem, o caminho que a garrafa faz até virar um produto novo.',
    passos: [
      { id: 'casa',        texto: 'Você esvazia a garrafa e põe no coletor de plástico', explicacao: 'Tudo começa na separação. Garrafa vazia não suja o resto do material.' },
      { id: 'coleta',      texto: 'A coleta seletiva leva o material',                    explicacao: 'O caminhão da coleta seletiva recolhe só o que foi separado.' },
      { id: 'cooperativa', texto: 'Na cooperativa, os catadores separam cada tipo de plástico', explicacao: 'Cada tipo de plástico é reciclado de um jeito, por isso a triagem é feita à mão.' },
      { id: 'fardo',       texto: 'As garrafas são prensadas em fardos',                  explicacao: 'Prensado, o material ocupa menos espaço no transporte.' },
      { id: 'industria',   texto: 'A indústria tritura, lava e derrete o plástico',       explicacao: 'Limpo e derretido, o plástico volta a ser matéria-prima.' },
      { id: 'produto',     texto: 'O plástico vira um produto novo',                      explicacao: 'O material que ia ser descartado voltou a ser usado.' }
    ],
    aprendizado: {
      problema: 'Reciclar não acontece sozinho: é um caminho com várias etapas e muita gente trabalhando.',
      saida: 'O caminho começa em casa. Garrafa separada e vazia chega inteira à cooperativa.',
      ods: [12, 8]
    }
  },
  {
    id: 'reutilizacao',
    titulo: 'Antes de descartar',
    tema: 'Reutilização',
    mecanica: 'classificar',
    umPorAlvo: true,
    objetivo: 'Dê um novo uso a cada objeto antes que ele vire resíduo.',
    alvos: [
      { id: 'mantimentos', nome: 'Guardar mantimentos' },
      { id: 'organizar',   nome: 'Organizar brinquedos' },
      { id: 'vaso',        nome: 'Vaso para mudas' },
      { id: 'embrulho',    nome: 'Embrulhar objetos frágeis' },
      { id: 'lapis',       nome: 'Porta-lápis' }
    ],
    itens: [
      { id: 'pote',    nome: 'Pote de vidro',    sprite: 'waste-glass-jar',       alvo: 'mantimentos', explicacao: 'Lavado e com tampa, o pote de vidro guarda mantimentos por muito tempo.' },
      { id: 'papelao', nome: 'Caixa de papelão', sprite: 'waste-cardboard',       alvo: 'organizar',   explicacao: 'A caixa é grande e firme: serve para organizar brinquedos.' },
      { id: 'pet',     nome: 'Garrafa PET',      sprite: 'waste-plastic-pet',     alvo: 'vaso',        explicacao: 'Cortada ao meio, a garrafa PET vira vaso para mudas.' },
      { id: 'jornal',  nome: 'Jornal',           sprite: 'waste-paper-newspaper', alvo: 'embrulho',    explicacao: 'O jornal amassado protege o que quebra fácil.' },
      { id: 'lata',    nome: 'Lata',             sprite: 'waste-metal-can',       alvo: 'lapis',       explicacao: 'A lata limpa e sem rebarba vira porta-lápis.' }
    ],
    aprendizado: {
      problema: 'Muita coisa vai para o coletor quando ainda serve.',
      saida: 'Reutilizar vem antes de reciclar: o objeto ganha outro uso sem precisar virar matéria-prima de novo.',
      ods: [12]
    }
  },
  {
    id: 'eletronicos',
    titulo: 'O que volta para a loja',
    tema: 'Resíduos eletrônicos',
    mecanica: 'classificar',
    objetivo: 'Separe o que volta para o fabricante do que vai para o coletor de recicláveis.',
    alvos: [
      { id: 'entrega',     nome: 'Ponto de entrega', sprite: 'bin-ewaste', detalhe: 'Volta para o fabricante' },
      { id: 'reciclaveis', nome: 'Recicláveis',      detalhe: 'Coleta seletiva' }
    ],
    itens: [
      { id: 'bateria',    nome: 'Pilha ou bateria', sprite: 'waste-battery',         alvo: 'entrega',     explicacao: 'Pilhas e baterias têm logística reversa: voltam para o fabricante pelos pontos de entrega.' },
      { id: 'lata',       nome: 'Lata',             sprite: 'waste-metal-can',       alvo: 'reciclaveis', explicacao: 'Lata é metal comum: vai para a coleta seletiva.' },
      { id: 'celular',    nome: 'Celular',          sprite: 'waste-smartphone',      alvo: 'entrega',     explicacao: 'Celular é eletroeletrônico: volta para o fabricante pelo ponto de entrega.' },
      { id: 'jornal',     nome: 'Jornal',           sprite: 'waste-paper-newspaper', alvo: 'reciclaveis', explicacao: 'Jornal é papel: coleta seletiva.' },
      { id: 'carregador', nome: 'Carregador',       sprite: 'waste-charger',         alvo: 'entrega',     explicacao: 'Carregador e cabo também são eletroeletrônicos: ponto de entrega.' },
      { id: 'pet',        nome: 'Garrafa PET',      sprite: 'waste-plastic-pet',     alvo: 'reciclaveis', explicacao: 'Garrafa PET é plástico comum: coleta seletiva.' },
      { id: 'fone',       nome: 'Fone de ouvido',   sprite: 'waste-headphones',      alvo: 'entrega',     explicacao: 'Fone de ouvido é eletroeletrônico: ponto de entrega.' },
      { id: 'pote',       nome: 'Pote de vidro',    sprite: 'waste-glass-jar',       alvo: 'reciclaveis', explicacao: 'Vidro vai para a coleta seletiva.' },
      { id: 'tv',         nome: 'Televisão',        sprite: 'waste-tv',              alvo: 'entrega',     explicacao: 'Televisão é eletroeletrônico: ponto de entrega.' }
    ],
    aprendizado: {
      problema: 'Pilhas, baterias e aparelhos eletrônicos têm metais e substâncias que não podem ir para o coletor comum.',
      saida: 'Eles voltam para o fabricante pelos pontos de entrega em lojas e mercados. É a logística reversa, prevista na Lei 12.305/2010.',
      ods: [12]
    }
  },
  {
    id: 'oceanos',
    titulo: 'Da rua ao mar',
    tema: 'Oceanos e microplásticos',
    mecanica: 'ordenar',
    objetivo: 'Monte, na ordem, o caminho de um plástico largado na rua.',
    passos: [
      { id: 'rua',     texto: 'Uma embalagem plástica fica largada na rua',                    explicacao: 'É aqui que o caminho pode ser cortado: no coletor, ela não sai do lugar.' },
      { id: 'chuva',   texto: 'A chuva arrasta a embalagem para o bueiro',                     explicacao: 'A água da chuva leva junto o que encontra pelo chão.' },
      { id: 'rio',     texto: 'O bueiro deságua num rio',                                       explicacao: 'A água que entra no bueiro segue para os rios.' },
      { id: 'mar',     texto: 'O rio carrega o plástico até o mar',                             explicacao: 'Os rios são um dos caminhos do plástico até o oceano.' },
      { id: 'quebra',  texto: 'Sol e ondas quebram o plástico em pedaços cada vez menores',    explicacao: 'O plástico não desaparece: ele só se parte.' },
      { id: 'micro',   texto: 'Os pedaços com menos de 5 milímetros são os microplásticos',    explicacao: 'Desse tamanho, já não dá para recolher com a mão.' }
    ],
    aprendizado: {
      problema: 'Plástico largado em terra pode chegar ao mar, levado pela chuva e pelos rios, e lá se parte em microplásticos.',
      saida: 'O caminho se corta no começo: plástico no coletor não chega ao bueiro.',
      ods: [14, 12]
    }
  },
  {
    id: 'consumo',
    titulo: 'Um dia de escolhas',
    tema: 'Consumo consciente',
    mecanica: 'decidir',
    objetivo: 'Passe o dia gerando o mínimo de resíduo que conseguir.',
    medidor: 'Resíduos do dia',
    situacoes: [
      {
        id: 'agua', texto: 'Bateu a sede na escola.',
        opcoes: [
          { texto: 'Encher a garrafa que você trouxe de casa', rastro: 0, explicacao: 'Nenhuma garrafa virou resíduo hoje.' },
          { texto: 'Comprar água numa garrafa descartável',    rastro: 1, explicacao: 'Uma garrafa a mais para descartar. Garrafa reutilizável resolve o mesmo problema todos os dias.' }
        ]
      },
      {
        id: 'compras', texto: 'Hora de levar as compras para casa.',
        opcoes: [
          { texto: 'Usar a sacola retornável',        rastro: 0, explicacao: 'A mesma sacola serve para muitas compras.' },
          { texto: 'Pegar duas sacolas plásticas',    rastro: 2, explicacao: 'Duas sacolas para usar uma vez só.' }
        ]
      },
      {
        id: 'lanche', texto: 'O que vai no lanche de amanhã?',
        opcoes: [
          { texto: 'Fruta e sanduíche num pote',             rastro: 0, explicacao: 'O pote volta para casa e é usado de novo.' },
          { texto: 'Salgadinho e bolacha em pacotes',        rastro: 2, explicacao: 'Dois pacotes viram resíduo em poucos minutos.' }
        ]
      },
      {
        id: 'presente', texto: 'Um presente para embrulhar.',
        opcoes: [
          { texto: 'Embrulhar com um papel bonito que já foi usado', rastro: 0, explicacao: 'O papel ganhou um segundo uso.' },
          { texto: 'Comprar papel de presente novo',                 rastro: 1, explicacao: 'Um papel novo que será rasgado em segundos.' }
        ]
      },
      {
        id: 'caderno', texto: 'O caderno do ano passado ainda tem muitas folhas em branco.',
        opcoes: [
          { texto: 'Continuar usando o mesmo caderno',  rastro: 0, explicacao: 'O caderno foi usado até o fim.' },
          { texto: 'Descartar e comprar um novo',       rastro: 1, explicacao: 'Folhas em branco foram descartadas sem uso.' }
        ]
      }
    ],
    aprendizado: {
      problema: 'Todo resíduo começa numa escolha: o que comprar, como levar, quando trocar.',
      saida: 'A melhor forma de lidar com o resíduo é não gerar. Depois vêm reduzir, reutilizar e só então reciclar (Lei 12.305/2010, art. 9º).',
      ods: [12]
    }
  },
  {
    id: 'descarte',
    titulo: 'Tudo misturado',
    tema: 'Descarte adequado',
    mecanica: 'classificar',
    objetivo: 'Agora são sete coletores. Encontre o destino de cada resíduo.',
    alvos: [COLETOR.papel, COLETOR.plastico, COLETOR.vidro, COLETOR.metal, COLETOR.organico, COLETOR.perigoso, COLETOR.rejeito],
    itens: [
      { id: 'banana',  nome: 'Casca de banana',          sprite: 'waste-banana-peel',     alvo: 'organico', explicacao: 'Casca de fruta é resíduo orgânico: coletor marrom. Pode virar adubo.' },
      { id: 'pilha',   nome: 'Pilha',                    sprite: 'waste-battery',         alvo: 'perigoso', explicacao: 'Pilha é resíduo perigoso: coletor laranja ou ponto de entrega.' },
      { id: 'jornal',  nome: 'Jornal',                   sprite: 'waste-paper-newspaper', alvo: 'papel',    explicacao: 'Jornal é papel: coletor azul.' },
      { id: 'esponja', nome: 'Esponja usada',            sprite: 'waste-sponge',          alvo: 'rejeito',  explicacao: 'Esponja usada não tem reciclagem na coleta comum: é rejeito, coletor cinza.' },
      { id: 'cafe',    nome: 'Borra de café',            sprite: 'waste-coffee-grounds',  alvo: 'organico', explicacao: 'Borra de café é resíduo orgânico: coletor marrom.' },
      { id: 'pote',    nome: 'Pote de vidro',            sprite: 'waste-glass-jar',       alvo: 'vidro',    explicacao: 'Vidro vai no coletor verde.' },
      { id: 'agro',    nome: 'Embalagem de agrotóxico',  sprite: 'waste-pesticide-bottle', alvo: 'perigoso', explicacao: 'Embalagem de agrotóxico é resíduo perigoso e volta para o posto de recebimento.' },
      { id: 'isopor',  nome: 'Isopor',                   sprite: 'waste-styrofoam',       alvo: 'plastico', explicacao: 'Isopor é um tipo de plástico: coletor vermelho.' },
      { id: 'ovo',     nome: 'Casca de ovo',             sprite: 'waste-eggshell',        alvo: 'organico', explicacao: 'Casca de ovo é resíduo orgânico: coletor marrom.' },
      { id: 'lata',    nome: 'Lata',                     sprite: 'waste-metal-can',       alvo: 'metal',    explicacao: 'Lata é metal: coletor amarelo.' },
      { id: 'maca',    nome: 'Miolo de maçã',            sprite: 'waste-apple-core',      alvo: 'organico', explicacao: 'Resto de fruta é resíduo orgânico: coletor marrom.' }
    ],
    aprendizado: {
      problema: 'Nem tudo é reciclável, e o que é orgânico ou perigoso tem destino próprio.',
      saida: 'Orgânico vai no marrom e pode virar adubo. Resíduo perigoso vai no laranja. Só o que não tem outro destino é rejeito, no cinza.',
      ods: [12, 11]
    }
  },
  {
    id: 'circular',
    titulo: 'A ordem que a lei manda',
    tema: 'Economia circular',
    mecanica: 'ordenar',
    objetivo: 'Ponha as seis atitudes na ordem de prioridade, da melhor à última saída.',
    passos: [
      { id: 'nao-gerar',  texto: 'Não gerar o resíduo',                       explicacao: 'O resíduo que não existe não precisa de destino. Por isso vem primeiro.' },
      { id: 'reduzir',    texto: 'Reduzir o que se consome',                  explicacao: 'Se não dá para evitar, que seja menos.' },
      { id: 'reutilizar', texto: 'Reutilizar o que ainda serve',              explicacao: 'O objeto continua em uso do jeito que está.' },
      { id: 'reciclar',   texto: 'Reciclar o material',                       explicacao: 'O objeto acaba, mas o material volta a ser matéria-prima.' },
      { id: 'tratar',     texto: 'Tratar o que não deu para reciclar',        explicacao: 'A compostagem do orgânico é um exemplo de tratamento.' },
      { id: 'dispor',     texto: 'Mandar só o rejeito para o aterro',         explicacao: 'O aterro é a última saída, só para o que não teve outro destino.' }
    ],
    aprendizado: {
      problema: 'No modelo linear, a gente extrai, fabrica, usa e descarta. O material se perde no fim.',
      saida: 'Na economia circular, o material volta para o ciclo. A lei brasileira põe as prioridades nesta ordem: não gerar, reduzir, reutilizar, reciclar, tratar e, por último, dispor o rejeito (Lei 12.305/2010, art. 9º).',
      ods: [12, 9]
    }
  },
  {
    id: 'biodiversidade',
    titulo: 'Visita sem rastro',
    tema: 'Biodiversidade',
    mecanica: 'decidir',
    objetivo: 'Faça o passeio inteiro sem deixar rastro no lugar.',
    medidor: 'Rastro deixado',
    situacoes: [
      {
        id: 'lanche', texto: 'O lanche na trilha acabou e não há coletor por perto.',
        opcoes: [
          { texto: 'Guardar as embalagens na mochila',      rastro: 0, explicacao: 'O que chegou na mochila volta na mochila.' },
          { texto: 'Deixar num cantinho escondido',         rastro: 1, explicacao: 'Escondido continua lá. Resíduo deixado na natureza fere os animais e contamina os rios.' }
        ]
      },
      {
        id: 'linha', texto: 'A linha de pesca embaraçou e não tem mais conserto.',
        opcoes: [
          { texto: 'Cortar, enrolar e levar de volta',      rastro: 0, explicacao: 'A linha saiu do rio junto com você.' },
          { texto: 'Largar na margem',                      rastro: 1, explicacao: 'Linha largada continua prendendo o que encostar nela.' }
        ]
      },
      {
        id: 'casca', texto: 'Sobrou a casca da fruta.',
        opcoes: [
          { texto: 'Levar de volta junto com o resto',      rastro: 0, explicacao: 'Tudo o que você trouxe volta com você, até a casca.' },
          { texto: 'Jogar no mato, porque é orgânico',      rastro: 1, explicacao: 'Aquele lugar não é o coletor de ninguém. A casca também volta na mochila.' }
        ]
      },
      {
        id: 'sacola', texto: 'Na areia há uma sacola plástica que não é sua.',
        opcoes: [
          { texto: 'Recolher e levar até o coletor',        rastro: 0, explicacao: 'Uma sacola a menos no caminho do mar.' },
          { texto: 'Deixar onde está',                      rastro: 1, explicacao: 'A sacola não é sua, mas o lugar é de todo mundo.' }
        ]
      },
      {
        id: 'animais', texto: 'Um animal silvestre chega perto do seu lanche.',
        opcoes: [
          { texto: 'Observar de longe, sem dar comida',     rastro: 0, explicacao: 'Animal silvestre encontra a própria comida.' },
          { texto: 'Dar um pedaço do lanche',               rastro: 1, explicacao: 'O lanche e a embalagem são seus: voltam na mochila.' }
        ]
      }
    ],
    aprendizado: {
      problema: 'Resíduo deixado na natureza fere os animais e contamina os rios.',
      saida: 'Quem visita um lugar leva de volta tudo o que trouxe. O que chegou na mochila volta na mochila.',
      ods: [15, 14]
    }
  }
]);

export const experimentoPorId = (id) => EXPERIMENTOS.find((e) => e.id === id) ?? null;

// Quantas escolhas o jogador faz num experimento, para o progresso do HUD.
export function tamanhoDoExperimento(experimento) {
  return (experimento.itens ?? experimento.passos ?? experimento.situacoes).length;
}
