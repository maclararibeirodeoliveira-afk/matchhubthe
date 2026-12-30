"""Gera js/camisas.js e fotos/ a partir do catálogo aberto no navegador.

Uso, com o site rodando em http://localhost:8000:
    python estoquematch/ferramentas/gerar_camisas.py http://localhost:8000/catalogo/
"""
import base64
import hashlib
import json
import re
import subprocess
import sys
import tempfile
import unicodedata
from html.parser import HTMLParser
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
NAVEGADORES = [
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
]
# Mesmas listas do filtro do catálogo.
BRASILEIROS = "flamengo,palmeiras,corinthians,sao paulo,vasco,santos,fluminense".split(",")
SELECOES = "brasil,espanha,inglaterra,portugal,alemanha,mexico,japao,argentina,franca".split(",")
EUROPEUS = (
    "real madrid,barcelona,arsenal,manchester city,manchester united,chelsea,liverpool,bayern,"
    "aston villa,lyon,juventus,napoli,psg,inter milan,sporting,atletico,real betis,como,milan,roma,parma"
).split(",")


def normal(texto):
    decomposto = unicodedata.normalize("NFD", texto.lower())
    return "".join(c for c in decomposto if not unicodedata.combining(c))


def categoria(nome):
    n = normal(nome)
    for prefixo in ("F1", "NBA", "NFL"):
        if n.startswith(prefixo.lower() + " "):
            return prefixo
    for rotulo, times in (("Brasileiros", BRASILEIROS), ("Seleções", SELECOES), ("Europeus", EUROPEUS)):
        if any(n.startswith(t) or " " + t in n for t in times):
            return rotulo
    return "Outros"


class Catalogo(HTMLParser):
    """Lê os cartões <article class="product"> da página pronta."""

    def __init__(self):
        super().__init__()
        self.cartoes, self.atual, self.campo, self.miniatura = [], None, None, None

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        classes = (a.get("class") or "").split()
        # data-nova: camisa enviada pelo painel, que já está na lista dele.
        if tag == "article" and "product" in classes and "data-nova" not in a:
            self.atual = {"nome": a["data-nome"], "variantes": a.get("data-variantes") == "1",
                          "manga": a.get("data-manga"), "fem": a.get("data-fem"),
                          "foto": None, "preco": "", "tag": "", "miniaturas": []}
            self.cartoes.append(self.atual)
        if not self.atual:
            return
        if tag == "button":
            self.miniatura = {"src": None, "rotulo": ""} if "thumb" in classes else None
            if self.miniatura:
                self.atual["miniaturas"].append(self.miniatura)
        elif tag == "img" and self.miniatura:
            self.miniatura["src"] = a["src"]
        elif tag == "img" and "foto" in classes:
            self.atual["foto"] = a["src"]
        elif tag == "span" and self.miniatura:
            self.campo = "rotulo"
        elif tag == "span" and "tag" in classes:
            self.campo = "tag"
        elif tag == "strong":
            self.campo = "preco"

    def handle_data(self, data):
        if self.campo == "rotulo":
            self.miniatura["rotulo"] += data.strip()
        elif self.campo:
            self.atual[self.campo] += data.strip()

    def handle_endtag(self, tag):
        if tag in ("span", "strong"):
            self.campo = None
        elif tag == "button":
            self.miniatura = None
        elif tag == "article":
            self.atual = None


def abrir(url):
    navegador = next((n for n in NAVEGADORES if Path(n).exists()), None)
    if not navegador:
        sys.exit("Edge ou Chrome não encontrado.")
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as perfil:
        saida = subprocess.run(
            [navegador, "--headless", "--disable-gpu", "--no-first-run", f"--user-data-dir={perfil}",
             "--virtual-time-budget=8000", "--dump-dom", url],
            capture_output=True, timeout=90, check=True)
    return saida.stdout.decode("utf-8")


def identificador(nome):
    return re.sub(r"[^a-z0-9]+", "-", normal(nome)).strip("-")


def camisas(cartoes):
    for c in cartoes:
        fotos = [(m["rotulo"], m["src"]) for m in c["miniaturas"]] or [(c["tag"] or "Frente", c["foto"])]
        extras = [(r, c[k]) for r, k in (("Manga longa", "manga"), ("Feminina", "fem")) if c[k]]
        preco = int(re.sub(r"\D", "", c["preco"]))
        if c["variantes"]:
            # Cada cor é uma camisa diferente no estoque; as fotos extras são da primeira cor.
            for i, (cor, src) in enumerate(fotos):
                yield f"{c['nome']} {cor.upper()}", preco, [("Frente", src)] + (extras if i == 0 else [])
        else:
            if len(fotos) == 1:
                fotos = [("Frente", fotos[0][1])]
            yield c["nome"], preco, fotos + extras


def main(url):
    leitor = Catalogo()
    leitor.feed(abrir(url))
    if not leitor.cartoes:
        sys.exit("Nenhuma camisa encontrada nesse endereço.")
    pasta = RAIZ / "fotos"
    pasta.mkdir(exist_ok=True)
    for antiga in pasta.glob("*.jpg"):
        antiga.unlink()
    gravadas, lista = {}, []
    for nome, preco, fotos in camisas(leitor.cartoes):
        ident, saida = identificador(nome), []
        for n, (rotulo, src) in enumerate(fotos, 1):
            if src.startswith("data:"):
                dados = base64.b64decode(src.split(",", 1)[1])
                marca = hashlib.sha256(dados).hexdigest()
                if marca not in gravadas:
                    gravadas[marca] = f"fotos/{ident}-{n}.jpg"
                    (RAIZ / gravadas[marca]).write_bytes(dados)
                src = gravadas[marca]
            else:
                src = "../catalogo/" + src.removeprefix(url)
            saida.append({"rotulo": rotulo, "src": src})
        lista.append({"id": ident, "nome": nome, "categoria": categoria(nome), "preco": preco, "fotos": saida})
    linhas = ",\n".join("  " + json.dumps(c, ensure_ascii=False) for c in lista)
    (RAIZ / "js" / "camisas.js").write_text(
        "// Gerado por ferramentas/gerar_camisas.py. Não edite à mão.\n"
        f"export const CAMISAS = [\n{linhas},\n];\n", encoding="utf-8", newline="\n")
    print(f"{len(lista)} camisas, {len(gravadas)} fotos extraídas")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8000/catalogo/")
