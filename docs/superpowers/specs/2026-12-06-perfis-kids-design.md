# Perfis kids com controle dos pais (item 40) — design aprovado

**Por quê:** pais querem limitar o que e quanto cada criança assiste, sem conta nem servidor, no site, no app e na TV.

## Decisões (aprovadas pelo coordenador, msg_5c21f23809c0)
1. `?modo=kids` com perfis abre **"Quem vai assistir?"** (avatares SVG + nome, D-pad). Sem perfis, o kids funciona como hoje,
   com "Criar perfil" no painel. O perfil escolhido fica até ser trocado; trocar pede o PIN.
2. **PIN dos pais** (4 dígitos), criado ao criar o 1º perfil (digitado 2×), guardado como SHA-256 com sal local
   (`crypto.subtle`). Com PIN, ele SUBSTITUI a conta para sair do kids, "Destravar com PIN" do cadeado, editar e estender.
   Segurar o cadeado 3 s só destrava a trava. Bloqueio progressivo: 5 erros → 1 min, mais 5 → 5 min (contador no
   localStorage); dígitos nunca visíveis. "Esqueci o PIN": aviso claro + conta + segurar 5 s → apaga PIN e perfis.
3. **Faixas etárias** `idades: [mín, máx]` por canal kids (PT e ES), sem campo = `[4, 12]`; o perfil vê canais com faixa
   sobreposta (fallback: só canais de crianças menores). Ver `docs/faixas-etarias.md`. CH± (inclusive com a trava) anda
   só entre os canais do perfil.
4. **Tempo**: só vídeo TOCANDO, por perfil, zera à meia-noite local; 30/60/90/120 min ou sem limite; aviso 5 min antes.
5. **Hora de dormir** + hora de acordar (padrão 07:00) por perfil, ou desligada.
6. **Tela de fim** (tempo/dormir): `player.parar()`, a `.tela-video` é ocultada e uma tela calma ocupa o lugar dela —
   nada sobre o iframe. Sair só com PIN: +15/+30 min hoje, trocar perfil, sair do kids. No app liga a TravaTela.
7. **Armazenamento**: localStorage com try/catch (`sintoniza:perfis`, `:perfil`, `:pin`, `:tempo`, `:pin-tentativas`).

## Peças
- `js/perfis.js` — lógica pura (faixas, Relogio, dormir, estado, PIN, Tentativas, Loja); `tests/perfis.test.mjs`.
- `js/recursos/perfis-kids.js` + `css/recursos/perfis-kids.css` — telas e formulários em linha (não-modais).
- `js/app.js` — filtra `estado.canais` pelo perfil, não toca vídeo com a tela parada, portão de saída usa o PIN.
- `js/recursos/trava-kids.js` — verificador de adulto injetável (`adulto`).
- `tests/ui-perfis-kids.mjs` + job `perfis-kids` (axe AA, CSP 0, player-limpo, capturas celular/TV).

## Não-objetivos
Sincronizar perfis entre aparelhos; recuperar PIN; relatórios de uso.
