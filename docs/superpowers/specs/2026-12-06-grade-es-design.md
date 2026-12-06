# Grade em espanhol (América Latina) — design

**Por quê:** abrir o Sintoniza para o público hispanofalante, com prioridade para Colômbia, Argentina e México
(decisão do dono). Não basta traduzir a interface: os canais precisam falar espanhol.

**Objetivos:** grade própria em ES; seleção automática pelo idioma do navegador; troca manual persistida; links de
compartilhar e prévias em ES; app usa o mesmo mecanismo; servidor gera as duas grades.
**Não objetivos:** grades por país; tradução automática de títulos; moderação separada.
**Antiobjetivos:** misturar canais PT e ES na mesma grade; quebrar links /c/<id>/ já compartilhados.

## Abordagens
- **A (escolhida, aprovada pelo coordenador):** grades separadas. `data/fontes-es.json` → `data/grade-es.json` +
  `data/status-es.json`, mesmas faixas de numeração por categoria, ids com sufixo `-es`, moderação compartilhada.
- B: uma grade só com campo `idioma`, filtrada no cliente. Rejeitada: numeração colide, todo mundo baixa as duas,
  `/c/` fica ambíguo.

## Decisões
- Idioma: `?lang` > `localStorage['sintoniza:idioma']` (gravado ao trocar no seletor) > `navigator.languages` (es-*) > pt-BR.
- `config.grades = { 'pt-BR': 'data/grade.json', es: 'data/grade-es.json' }`; `config.grade` continua como padrão.
- Modo kids ES: mesmo filtro (`kids: true`, 100–199).
- Compartilhar ES: `/es/c/<id>/` (`lang="es"`, `og:locale` `es_419`) → redireciona para `/?lang=es&canal=<id>`;
  `/es/` = prévia da home em ES → `/?lang=es`.
- Servidor: `deploy/publicar.sh` repete o ciclo (adotar/monitorar/copiar/compartilhar) para cada grade, mesmo lock e
  mesmos timers. Coletor de audiência aceita os ids de todas as grades (`SINTONIZA_GRADES`, lista separada por `:`).
- App: `copiar-site` embute as duas grades como reserva e aponta as duas para o servidor.
