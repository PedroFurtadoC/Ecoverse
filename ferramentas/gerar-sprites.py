"""Gera os sprites que o jogo carrega a partir dos recortes originais.

Os recortes em design/sprites-recortados/ são PNG de 1024 px com fundo
transparente, o material de origem. O jogo nunca desenha um sprite maior que
uns 200 px na tela, então servir o original custava cerca de meio megabyte
por imagem. Este script apara a sobra transparente, enquadra cada recorte
num quadrado e grava WebP em dois tamanhos em public/assets/sprites/:

    256/  telas comuns
    512/  telas densas (celulares e tablets com 2x ou mais)

Uso, na raiz do projeto (precisa de Python 3 com Pillow):

    python ferramentas/gerar-sprites.py              # todos
    python ferramentas/gerar-sprites.py bin-ewaste   # só os citados

Rode de novo sempre que um recorte mudar. Gerar todos leva alguns minutos,
porque usa a compressão mais lenta do WebP. A saída é determinística: o mesmo
recorte gera o mesmo arquivo.

O coletor de eletrônicos (bin-ewaste) é o recorte do coletor de plástico com
a matiz trocada para azul-petróleo. A Resolução CONAMA 275/2001 não define
cor para resíduo eletrônico, e as dez cores dela já significam outra coisa.
"""
import sys
from pathlib import Path

from PIL import Image

RAIZ = Path(__file__).resolve().parent.parent
ORIGEM = RAIZ / 'design' / 'sprites-recortados'
DESTINO = RAIZ / 'public' / 'assets' / 'sprites'
TAMANHOS = (256, 512)
# Folga em volta do desenho, para a borda suavizada não encostar no limite.
MARGEM = 0.04
QUALIDADE = 82


def enquadrar(imagem):
    """Corta a sobra transparente e centraliza o desenho num quadrado."""
    imagem = imagem.convert('RGBA')
    caixa = imagem.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox()
    if caixa is None:
        return imagem
    desenho = imagem.crop(caixa)
    lado = round(max(desenho.size) * (1 + 2 * MARGEM))
    quadro = Image.new('RGBA', (lado, lado), (0, 0, 0, 0))
    quadro.paste(desenho, ((lado - desenho.width) // 2, (lado - desenho.height) // 2))
    return quadro


def main():
    pedidos = set(sys.argv[1:])
    recortes = sorted(c for c in ORIGEM.glob('*.png') if not pedidos or c.stem in pedidos)
    if not recortes:
        raise SystemExit(f'Nenhum recorte em {ORIGEM}')
    total = 0
    for caminho in recortes:
        quadro = enquadrar(Image.open(caminho))
        for tamanho in TAMANHOS:
            pasta = DESTINO / str(tamanho)
            pasta.mkdir(parents=True, exist_ok=True)
            saida = pasta / f'{caminho.stem}.webp'
            quadro.resize((tamanho, tamanho), Image.LANCZOS).save(
                saida, 'WEBP', quality=QUALIDADE, method=6, exact=False)
            total += saida.stat().st_size
    print(f'{len(recortes)} recortes, {len(recortes) * len(TAMANHOS)} arquivos, {total / 1024:.0f} KB em {DESTINO}')


if __name__ == '__main__':
    main()
