"""Publicar en X a traves de la API de Buffer (plan gratis).

Comun a Movete-info, Claude_Pincha y webtres: el mismo archivo en los tres repos.
Sin dependencias: solo la libreria estandar de Python.

- BUFFER_API_KEY: secret del repo. Sin clave, o con DRY_RUN=1, no publica:
  muestra el texto y listo.
- Si algo falla, avisa y sigue. Un dia sin post no rompe nada.
"""
import base64
import json
import os
import re
import sys
import unicodedata
import urllib.request
from datetime import datetime, timedelta, timezone

API = "https://api.buffer.com"
SUBIDAS = "https://uploads.buffer.com/uploads"
AR = timezone(timedelta(hours=-3))  # Argentina no tiene horario de verano

MUTACION = """
mutation CrearPost($input: CreatePostInput!) {
  createPost(input: $input) {
    ... on PostActionSuccess { post { id dueAt } }
    ... on MutationError { message }
  }
}
"""

URL_RE = re.compile(r"https?://\S+")


def ahora_ar():
    return datetime.now(AR)


ESTADO = os.environ.get("X_ESTADO", ".x-estado/hechos.json")


def ya_hecho(clave):
    """True si ese post ya se programo en una corrida anterior."""
    try:
        return clave in json.load(open(ESTADO, encoding="utf-8"))
    except Exception:
        return False


def marcar(clave):
    """Anota que el post `clave` ya se programo (guarda solo las ultimas 60)."""
    if os.environ.get("DRY_RUN", "") not in ("", "0", "false"):
        return  # una prueba en seco no cuenta como programado
    try:
        hechos = json.load(open(ESTADO, encoding="utf-8"))
    except Exception:
        hechos = {}
    hechos[clave] = datetime.now(timezone.utc).isoformat()
    hechos = dict(sorted(hechos.items(), key=lambda kv: kv[1])[-60:])
    os.makedirs(os.path.dirname(ESTADO) or ".", exist_ok=True)
    json.dump(hechos, open(ESTADO, "w", encoding="utf-8"), indent=1)


def desmarcar(clave):
    """Olvida un post marcado, para poder programarlo de nuevo."""
    try:
        hechos = json.load(open(ESTADO, encoding="utf-8"))
    except Exception:
        return
    if hechos.pop(clave, None):
        json.dump(hechos, open(ESTADO, "w", encoding="utf-8"), indent=1)


def proxima(hora):
    """Fecha (date) de la proxima vez que toca `hora` ART: hoy si no paso, si no mañana."""
    ahora = ahora_ar()
    if ahora.time() < hora:
        return ahora.date()
    return (ahora + timedelta(days=1)).date()


def largo_x(texto):
    """Largo aproximado como lo cuenta X: links = 23, emojis/CJK = 2."""
    t = URL_RE.sub("x" * 23, texto)
    n = 0
    for c in t:
        if unicodedata.category(c) in ("Mn", "Me") or c in "️‍":
            continue
        n += 2 if ord(c) > 0x10FF else 1
    return n


def ajustar(cabeza, items, pie, limite=280):
    """Arma cabeza + items + pie sacando items del final hasta que entre."""
    items = list(items)
    while True:
        partes = [cabeza]
        if items:
            partes.append("\n".join(items))
        partes.append(pie)
        texto = "\n\n".join(p for p in partes if p)
        if largo_x(texto) <= limite or not items:
            return texto
        items.pop()


def consultar(consulta, variables=None):
    """Hace una consulta GraphQL a Buffer y devuelve `data` (lanza error si falla)."""
    pedido = urllib.request.Request(
        API,
        data=json.dumps({"query": consulta, "variables": variables or {}}).encode(),
        headers={"Content-Type": "application/json", "User-Agent": "movete-redes/1.0",
                 "Authorization": f"Bearer {os.environ['BUFFER_API_KEY'].strip()}"},
    )
    with urllib.request.urlopen(pedido, timeout=30) as r:
        resp = json.load(r)
    if resp.get("errors"):
        raise RuntimeError(resp["errors"])
    return resp["data"]


def organizacion():
    return consultar("query { account { organizations { id } } }")["account"]["organizations"][0]["id"]


def cola(canal):
    """Posts programados en Buffer para el canal: [{id, text, dueAt, assets}]."""
    datos = consultar(
        "query Cola($input: PostsInput!) { posts(first: 50, input: $input)"
        " { edges { node { id text dueAt assets { mimeType } } } } }",
        {"input": {"organizationId": organizacion(),
                   "filter": {"status": ["scheduled"], "channelIds": [canal]}}},
    )
    return [e["node"] for e in datos["posts"]["edges"]]


def borrar(id_post):
    """Saca de la cola de Buffer un post todavía no publicado. Devuelve True si salió bien."""
    datos = consultar(
        "mutation Borrar($input: DeletePostInput!) { deletePost(input: $input)"
        " { __typename ... on DeletePostSuccess { id } ... on MutationError { message } } }",
        {"input": {"id": id_post}},
    )["deletePost"]
    print("Borrado de la cola:", json.dumps(datos, ensure_ascii=False))
    return bool(datos.get("id"))


def subir_imagen(ruta):
    """Sube una imagen a Buffer y devuelve su id. No publica nada."""
    contenido = open(ruta, "rb").read()
    datos = {"filename": os.path.basename(ruta), "organizationId": organizacion()}
    pedido = urllib.request.Request(
        SUBIDAS,
        data=contenido,
        headers={
            "Authorization": f"Bearer {os.environ['BUFFER_API_KEY'].strip()}",
            "User-Agent": "movete-redes/1.0",
            "Tus-Resumable": "1.0.0",
            "Content-Type": "application/offset+octet-stream",
            "Upload-Length": str(len(contenido)),
            "Upload-Metadata": ",".join(f"{k} {base64.b64encode(v.encode()).decode()}" for k, v in datos.items()),
        },
    )
    with urllib.request.urlopen(pedido, timeout=60) as r:
        imagen = json.load(r)
    if imagen.get("status") != "ready":
        raise RuntimeError(f"la imagen no quedo lista: {imagen}")
    return imagen["id"]


def publicar(canal, texto, cuando=None, imagen=None):
    """Programa `texto` en el canal de Buffer para `cuando` (datetime con zona).

    `imagen`: ruta de un archivo local. Si no se puede subir, el post no sale.

    Si `cuando` es None o ya paso, sale ahora. Devuelve True si salio bien.
    """
    clave = os.environ.get("BUFFER_API_KEY", "").strip()
    seco = os.environ.get("DRY_RUN", "") not in ("", "0", "false")
    momento = "ahora"
    entrada = {"channelId": canal, "text": texto, "schedulingType": "automatic"}
    if cuando and cuando > datetime.now(timezone.utc) + timedelta(minutes=2):
        entrada["mode"] = "customScheduled"
        entrada["dueAt"] = cuando.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z")
        momento = cuando.astimezone(AR).strftime("%d/%m %H:%M ART")
    else:
        entrada["mode"] = "shareNow"

    print(f"--- X ({momento}, {largo_x(texto)} caracteres{', imagen ' + imagen if imagen else ''}) ---\n{texto}\n---")
    if seco or not clave:
        print("Sin publicar (prueba en seco o sin BUFFER_API_KEY).")
        return True

    if imagen:
        try:
            entrada["assets"] = [{"image": {"id": subir_imagen(imagen)}}]
        except Exception as e:
            print(f"::warning::No pude subir la imagen, no se publica: {e}")
            return False

    cuerpo = json.dumps({"query": MUTACION, "variables": {"input": entrada}}).encode()
    pedido = urllib.request.Request(
        API,
        data=cuerpo,
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {clave}",
            "User-Agent": "movete-redes/1.0",
        },
    )
    try:
        with urllib.request.urlopen(pedido, timeout=30) as r:
            resp = json.load(r)
    except Exception as e:  # red, 401, 429...
        print(f"::warning::Buffer no respondio bien: {e}")
        return False
    datos = (resp.get("data") or {}).get("createPost") or {}
    if datos.get("post"):
        print(f"Programado en Buffer: {datos['post'].get('id')} para {datos['post'].get('dueAt')}")
        return True
    print(f"::warning::Buffer rechazo el post: {datos.get('message') or resp.get('errors')}")
    return False


def verificar(canal):
    """Prueba la clave leyendo la cuenta de Buffer (no publica nada)."""
    clave = os.environ.get("BUFFER_API_KEY", "").strip()
    if not clave:
        print("Falta BUFFER_API_KEY.")
        return False
    q = {"query": "query { account { organizations { id name } } }"}
    pedido = urllib.request.Request(
        API,
        data=json.dumps(q).encode(),
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {clave}",
                 "User-Agent": "movete-redes/1.0"},
    )
    try:
        with urllib.request.urlopen(pedido, timeout=30) as r:
            print("Buffer:", json.dumps(json.load(r), ensure_ascii=False))
    except Exception as e:
        print(f"::warning::No pude leer la cuenta: {e}")
        return False
    for nombre, prueba in (("Cola", lambda: cola(canal)),
                           ("Imagen de prueba subida", lambda: subir_imagen("img/prueba.png"))):
        try:
            print(f"{nombre}:", json.dumps(prueba(), ensure_ascii=False))
        except Exception as e:
            detalle = e.read().decode()[:500] if hasattr(e, "read") else ""
            print(f"::warning::{nombre}: {e} {detalle}")
    return True


if __name__ == "__main__":
    print(largo_x(sys.argv[1] if len(sys.argv) > 1 else ""))
