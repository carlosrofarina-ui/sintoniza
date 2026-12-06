"""Login do painel: senha com scrypt (stdlib), sessões em memória, CSRF por sessão, freio de tentativas."""
import base64
import hashlib
import hmac
import json
import os
import secrets
import threading
import time

N, R, P = 2 ** 14, 8, 1


def hash_senha(senha):
    sal = secrets.token_bytes(16)
    d = hashlib.scrypt(senha.encode(), salt=sal, n=N, r=R, p=P, dklen=32)
    b = lambda x: base64.b64encode(x).decode()
    return f"scrypt${N}${R}${P}${b(sal)}${b(d)}"


def verificar_senha(senha, guardado):
    try:
        nome, n, r, p, sal, d = guardado.split("$")
        if nome != "scrypt":
            return False
        calc = hashlib.scrypt(senha.encode(), salt=base64.b64decode(sal), n=int(n), r=int(r), p=int(p), dklen=32)
        return hmac.compare_digest(calc, base64.b64decode(d))
    except (ValueError, TypeError):
        return False


def _gravar_600(caminho, texto):
    os.makedirs(os.path.dirname(caminho) or ".", exist_ok=True)
    fd = os.open(caminho + ".tmp", os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w") as f:
        f.write(texto)
    os.chmod(caminho + ".tmp", 0o600)
    os.replace(caminho + ".tmp", caminho)


def gerar_credenciais(usuario, arquivo_senha, arquivo_hash):
    """Gera senha forte; grava o texto só em `arquivo_senha` (600) e o hash em `arquivo_hash` (600)."""
    senha = secrets.token_urlsafe(24)
    _gravar_600(arquivo_senha, f"usuario: {usuario}\nsenha: {senha}\n")
    _gravar_600(arquivo_hash, json.dumps({"usuario": usuario, "hash": hash_senha(senha)}) + "\n")
    return senha


class Credenciais:
    def __init__(self, usuario, hash_):
        self.usuario, self._hash = usuario, hash_

    @classmethod
    def ler(cls, caminho):
        d = json.load(open(caminho, encoding="utf-8"))
        return cls(d["usuario"], d["hash"])

    def conferir(self, usuario, senha):
        ok_senha = verificar_senha(senha or "", self._hash)  # sempre calcula: tempo igual p/ usuário errado
        return ok_senha and hmac.compare_digest((usuario or "").encode(), self.usuario.encode())


class Sessoes:
    def __init__(self, duracao=12 * 3600):
        self.duracao = duracao
        self._s = {}
        self._trava = threading.Lock()

    def criar(self, usuario, agora=None):
        agora = time.time() if agora is None else agora
        tok = secrets.token_urlsafe(32)
        with self._trava:
            self._s = {k: v for k, v in self._s.items() if v[1] > agora}
            self._s[tok] = (usuario, agora + self.duracao, secrets.token_urlsafe(32))
        return tok

    def _get(self, tok, agora=None):
        agora = time.time() if agora is None else agora
        v = self._s.get(tok) if tok else None
        return v if v and v[1] > agora else None

    def usuario(self, tok, agora=None):
        v = self._get(tok, agora)
        return v[0] if v else None

    def csrf(self, tok):
        v = self._get(tok)
        return v[2] if v else ""

    def conferir_csrf(self, tok, valor):
        esperado = self.csrf(tok)
        return bool(esperado and valor) and hmac.compare_digest(esperado.encode(), valor.encode())

    def encerrar(self, tok):
        with self._trava:
            self._s.pop(tok, None)


class TentativasLogin:
    def __init__(self, maximo=5, janela=900):
        self.maximo, self.janela = maximo, janela
        self._f = {}
        self._trava = threading.Lock()

    def pode(self, cliente, agora=None):
        agora = time.time() if agora is None else agora
        with self._trava:
            lst = [t for t in self._f.get(cliente, []) if t > agora - self.janela]
            if lst: self._f[cliente] = lst
            else: self._f.pop(cliente, None)
            return len(lst) < self.maximo

    def falhou(self, cliente, agora=None):
        agora = time.time() if agora is None else agora
        with self._trava:
            self._f.setdefault(cliente, []).append(agora)
