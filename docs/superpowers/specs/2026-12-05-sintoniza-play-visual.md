# Sintoniza Play — sistema visual

- **Paleta**: Abismo `#050B1F` (fundo), Marinho `#0B1A3A` (sólidos), Painel `#16305F`, Ciano `#22D3EE` (acento, só em ao vivo, foco, CTA e progresso), Ciano forte `#5EEBFF` (hover e foco), Gelo `#E6F3FF` (texto), Névoa `#9DB2D3` (texto 2), Vivo `#FF5C7A`. No tema claro: fundo `#EEF3FA`, texto `#071330`, ciano de texto `#0B6A82` (AA sobre branco).
- **Tipografia**: Chakra Petch 600/700 (títulos, números, marca) e Manrope variável (texto). Ambas self-hosted, `font-display: swap`, com preload.
- **Assinatura**: a "sintonia", uma estática com scanlines de 0,55 s na troca de canal, e a luz ciano que segue o cursor nos blocos do EPG. O resto é contido: vidro sutil, grão fixo e luz radial estática.
- **Movimento**: só `transform`/`opacity`/custom properties. `js/movimento.js` liga `:root.anima`; sem essa classe (reduced motion, kids, conforto) nada anima e o conteúdo já aparece.
- **Marca**: os JPGs recebidos não são usados. O ícone foi redesenhado em SVG (TV, antenas, duas órbitas, play) e os PNGs saem do SVG. Do banner, só a ideia de hero com headline e CTA, com texto fiel ao produto: canais do YouTube ao vivo.
