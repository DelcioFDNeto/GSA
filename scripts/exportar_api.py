"""Exporta a documentação da API para docs/api/: a especificação OpenAPI e uma coleção do Postman.

- docs/api/openapi.json: a mesma especificação servida em /openapi.json;
- docs/api/GSA.postman_collection.json: coleção (formato v2.1) com todas as operações, agrupadas
  pela tag do Swagger, e uma pasta "Cenários de teste" com o fluxo principal e os erros esperados.

A coleção usa as variáveis baseUrl, token e chaveApi. O pedido "Login" guarda o token sozinho.
Uso: python -m scripts.exportar_api
"""

import json
from pathlib import Path

from app.main import app

RAIZ = Path(__file__).resolve().parents[1]
DESTINO = RAIZ / "docs" / "api"
METODOS = ("get", "post", "put", "delete", "patch")


def _resolver(schema: dict, componentes: dict) -> dict:
    while "$ref" in schema:
        schema = componentes[schema["$ref"].split("/")[-1]]
    return schema


def exemplo(schema: dict, componentes: dict, profundidade: int = 0):
    """Monta um corpo de exemplo a partir do schema (usa os `examples` declarados, se houver)."""
    schema = _resolver(schema, componentes)
    if "examples" in schema and schema["examples"]:
        return schema["examples"][0]
    if "default" in schema and schema["default"] is not None:
        return schema["default"]
    if "anyOf" in schema:
        opcoes = [s for s in schema["anyOf"] if s.get("type") != "null"]
        return exemplo(opcoes[0], componentes, profundidade) if opcoes else None
    if "enum" in schema:
        return schema["enum"][0]
    tipo = schema.get("type")
    if tipo == "object" or "properties" in schema:
        if profundidade > 4:
            return {}
        return {
            nome: exemplo(prop, componentes, profundidade + 1)
            for nome, prop in schema.get("properties", {}).items()
        }
    if tipo == "array":
        return [exemplo(schema.get("items", {}), componentes, profundidade + 1)]
    return {"integer": 1, "number": 1.0, "boolean": True, "string": "texto"}.get(tipo)


def _url(caminho: str, consulta: list[dict] | None = None) -> dict:
    partes = [p for p in caminho.strip("/").split("/") if p]
    partes = [f":{p[1:-1]}" if p.startswith("{") else p for p in partes]
    url = {
        "raw": "{{baseUrl}}/" + "/".join(partes),
        "host": ["{{baseUrl}}"],
        "path": partes,
    }
    variaveis = [{"key": p[1:], "value": "1"} for p in partes if p.startswith(":")]
    if variaveis:
        url["variable"] = variaveis
    if consulta:
        url["query"] = consulta
        url["raw"] += "?" + "&".join(f"{q['key']}={q['value']}" for q in consulta)
    return url


def _autenticacao(operacao: dict) -> dict | None:
    esquemas = {nome for item in operacao.get("security", []) for nome in item}
    if "APIKeyHeader" in esquemas:
        return {
            "type": "apikey",
            "apikey": [
                {"key": "key", "value": "X-API-Key", "type": "string"},
                {"key": "value", "value": "{{chaveApi}}", "type": "string"},
                {"key": "in", "value": "header", "type": "string"},
            ],
        }
    if "OAuth2PasswordBearer" in esquemas:
        return {"type": "bearer", "bearer": [{"key": "token", "value": "{{token}}"}]}
    return None


def _teste_status(*codigos: int) -> list[dict]:
    lista = ", ".join(str(c) for c in codigos)
    return [
        {
            "listen": "test",
            "script": {
                "type": "text/javascript",
                "exec": [
                    f'pm.test("status esperado ({lista})", function () {{',
                    f"  pm.expect(pm.response.code).to.be.oneOf([{lista}]);",
                    "});",
                ],
            },
        }
    ]


def _pedido(nome, metodo, caminho, corpo=None, auth=None, consulta=None, eventos=None, desc=""):
    pedido = {"method": metodo.upper(), "header": [], "url": _url(caminho, consulta)}
    if desc:
        pedido["description"] = desc
    if corpo is not None:
        pedido["header"].append({"key": "Content-Type", "value": "application/json"})
        pedido["body"] = {"mode": "raw", "raw": json.dumps(corpo, ensure_ascii=False, indent=2)}
    if auth:
        pedido["auth"] = auth
    item = {"name": nome, "request": pedido}
    if eventos:
        item["event"] = eventos
    return item


def _login() -> dict:
    item = _pedido(
        "Login (guarda o token)",
        "post",
        "/auth/login",
        desc="OAuth2 password flow: e-mail no campo username.",
        eventos=[
            {
                "listen": "test",
                "script": {
                    "type": "text/javascript",
                    "exec": [
                        'pm.test("login aceito (200)", function () {',
                        "  pm.response.to.have.status(200);",
                        "});",
                        'pm.collectionVariables.set("token", pm.response.json().access_token);',
                    ],
                },
            }
        ],
    )
    item["request"]["body"] = {
        "mode": "urlencoded",
        "urlencoded": [
            {"key": "username", "value": "{{email}}"},
            {"key": "password", "value": "{{senha}}"},
        ],
    }
    return item


def colecao(especificacao: dict) -> dict:
    componentes = especificacao["components"]["schemas"]
    pastas: dict[str, list] = {}
    for caminho, operacoes in especificacao["paths"].items():
        for metodo in METODOS:
            if metodo not in operacoes:
                continue
            operacao = operacoes[metodo]
            corpo = None
            conteudo = operacao.get("requestBody", {}).get("content", {})
            if "application/json" in conteudo:
                corpo = exemplo(conteudo["application/json"]["schema"], componentes)
            if caminho == "/auth/login":
                item = _login()
            else:
                item = _pedido(
                    operacao.get("summary", f"{metodo.upper()} {caminho}"),
                    metodo,
                    caminho,
                    corpo,
                    _autenticacao(operacao),
                    desc=(operacao.get("description") or "").strip(),
                )
            tag = (operacao.get("tags") or ["Outros"])[0]
            pastas.setdefault(tag, []).append(item)

    lote_exemplo = {
        "cruzamentoId": 1,
        "leituras": [
            {"viaId": 1, "quantidadeVeiculos": 30},
            {"viaId": 2, "quantidadeVeiculos": 10},
        ],
    }
    chave = _autenticacao({"security": [{"APIKeyHeader": []}]})
    cenarios = [
        _login(),
        _pedido(
            "1. Lote do exemplo do documento (201, verdes 60 s e 20 s)",
            "post",
            "/cruzamentos/:cruzamento_id/leituras",
            lote_exemplo,
            chave,
            eventos=_teste_status(201),
        ),
        _pedido(
            "2. Situação atual do cruzamento (200)",
            "get",
            "/cruzamentos/:cruzamento_id/situacao",
            eventos=_teste_status(200),
        ),
        _pedido(
            "3. Histórico de ciclos (200)",
            "get",
            "/cruzamentos/:cruzamento_id/ciclos",
            consulta=[{"key": "limite", "value": "5"}],
            eventos=_teste_status(200),
        ),
        _pedido(
            "4. Lote sem chave nem token (401)",
            "post",
            "/cruzamentos/:cruzamento_id/leituras",
            lote_exemplo,
            {"type": "noauth"},
            eventos=_teste_status(401),
        ),
        _pedido(
            "5. Lote com quantidade negativa (400)",
            "post",
            "/cruzamentos/:cruzamento_id/leituras",
            {"cruzamentoId": 1, "leituras": [{"viaId": 1, "quantidadeVeiculos": -3}]},
            chave,
            eventos=_teste_status(400),
        ),
        _pedido(
            "6. Cruzamento inexistente (404)",
            "get",
            "/cruzamentos/9999/situacao",
            eventos=_teste_status(404),
        ),
        _pedido(
            "7. Alterar parâmetros sem ser administrador (401)",
            "put",
            "/parametros",
            {"duracaoCiclo": 90},
            {"type": "noauth"},
            eventos=_teste_status(401),
        ),
    ]
    for item in cenarios:
        variaveis = item["request"]["url"].get("variable", [])
        for variavel in variaveis:
            variavel["value"] = "1"

    return {
        "info": {
            "name": "GSA — Gestão Semafórica Adaptativa",
            "description": (
                "Gerada por scripts/exportar_api.py a partir da especificação OpenAPI da API "
                f"(versão {especificacao['info']['version']}). Com o banco do scripts.seed, "
                "rode a pasta 'Cenários de teste' em ordem."
            ),
            "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
        },
        "variable": [
            {"key": "baseUrl", "value": "http://127.0.0.1:8000"},
            {"key": "email", "value": "admin@gsa.local"},
            {"key": "senha", "value": "admin123"},
            {"key": "chaveApi", "value": "defina-a-mesma-GSA_CHAVE_API_DETECCAO"},
            {"key": "token", "value": ""},
        ],
        "item": [{"name": "Cenários de teste", "item": cenarios}]
        + [{"name": tag, "item": itens} for tag, itens in pastas.items()],
    }


def main() -> None:
    especificacao = app.openapi()
    DESTINO.mkdir(parents=True, exist_ok=True)
    (DESTINO / "openapi.json").write_text(
        json.dumps(especificacao, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    (DESTINO / "GSA.postman_collection.json").write_text(
        json.dumps(colecao(especificacao), ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    total = sum(1 for ops in especificacao["paths"].values() for m in METODOS if m in ops)
    print(f"{total} operações exportadas para {DESTINO.relative_to(RAIZ)}/")


if __name__ == "__main__":
    main()
