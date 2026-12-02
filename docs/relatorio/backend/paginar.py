"""Gera paginas.json com a página de cada seção do relatório de back-end (usada no sumário).

O sumário precisa das páginas do PDF já montado, então o relatório é gerado em duas passadas:

    cd docs/relatorio
    node backend/gerar_relatorio_backend.js
    soffice --headless --convert-to pdf --outdir backend backend/Relatorio_Final_Backend_GSA.docx
    python backend/paginar.py
    node backend/gerar_relatorio_backend.js
    soffice --headless --convert-to pdf --outdir backend backend/Relatorio_Final_Backend_GSA.docx

Requer o pdftotext (pacote poppler-utils).
"""

import json
import re
import subprocess
from pathlib import Path

PASTA = Path(__file__).parent
PDF = PASTA / "Relatorio_Final_Backend_GSA.pdf"
TITULOS = PASTA / "titulos.json"  # escrito pelo gerador: títulos das seções, na ordem


def normalizar(texto: str) -> str:
    return re.sub(r"\s+", " ", texto).strip()


def main() -> None:
    titulos = json.loads(TITULOS.read_text(encoding="utf-8"))
    texto = subprocess.run(
        ["pdftotext", "-layout", str(PDF), "-"], capture_output=True, text=True, check=True
    ).stdout
    paginas = texto.split("\f")
    resultado: dict[str, int] = {}
    inicio = 2  # a capa e o sumário não contêm seções
    for titulo in titulos:
        alvo = normalizar(titulo)
        for numero in range(inicio, len(paginas)):
            linhas = [normalizar(linha) for linha in paginas[numero].splitlines()]
            if alvo in linhas:
                resultado[titulo] = numero + 1
                inicio = numero
                break
    faltando = [t for t in titulos if t not in resultado]
    (PASTA / "paginas.json").write_text(
        json.dumps(resultado, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(
        f"{len(resultado)} seções paginadas"
        + (f"; não encontradas: {faltando}" if faltando else "")
    )


if __name__ == "__main__":
    main()
