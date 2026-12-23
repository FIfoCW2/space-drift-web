# Space Drift

Arcade de drift em Three.js, feito com o carro, o volante e os quatro kits de pistas originais do Blender. Publicação estática no GitHub Pages, sem servidor ou conta obrigatória para jogar.

## Jogar

Selecione uma pista e clique em **Entrar na órbita**. Você corre com dois adversários, identificados pelas cores laranja e verde, com posição na corrida e marcadores no mapa. Os três carros têm movimento, rodas animadas e colisão entre si.

A **ajuda leve**, ativada por padrão, aplica pequenas correções de direção e estabilidade. Ela não acelera nem freia por você, e a sua direção tem prioridade. Escolha **AJUDA → Desligada** para condução totalmente manual. A faixa verde é uma referência de contraesterço; amarelo indica direção errada e vermelho uma rodada real.

- **W / seta para cima:** acelerar.
- **S / seta para baixo:** frear e dar ré.
- **A e D / setas laterais:** virar / contraesterçar.
- **Espaço:** freio de mão.
- **Mouse/toque:** arrastar o volante; a roda do mouse também ajusta a direção.
- **P / Esc:** pausar. **R:** recolocar manualmente o carro na pista. **C:** alternar câmera.
- **Celular:** arrastar o volante e segurar os pedais.

A seleção das pistas também funciona com as setas ou a roda do mouse sobre os cartões. Cada pista tem aproximadamente 2,2 km e 33 m de largura. As curvas têm cerca de 50% mais curvatura no ápice em relação à versão de 66 m. Os adversários calculam quando frear pela distância até a curva. Nos testes com os três carros, os percursos levam de 61 a 69 segundos. O tempo real depende da pilotagem.

Guard rails com colisão começam até 65 m antes das curvas e seguem até 25 m depois. O contato do carro usa os mesmos triângulos da superfície visível da pista, inclusive nas rampas. Use R ou o botão de reposicionamento para voltar à pista se cair. Os recordes ficam no armazenamento do navegador.

## Visual

Abertura animada com opção de pular, carro com materiais físicos, iluminação por ambiente, faróis, sombras dinâmicas, brilho neon no modo Alto, fumaça, marcas de pneus, água animada e volante 3D independente. O céu noturno tem 5.780 estrelas, cinco planetas e luas adicionais, e o planeta original do Blender ampliado na Órbita Rosa. A opção de movimento reduzido do sistema é respeitada na abertura e no menu. O áudio sintetizado só é ativado por escolha do jogador.

Qualidade **Alto** usa pós-processamento e sombras de 2048 px. **Equilibrado** reduz a resolução e dispensa o pós-processamento. **Leve** desativa sombras. É necessário WebGL 2; o desempenho depende do aparelho e do navegador.

## Rodar localmente

Requer Node.js 20.19+ ou 22.12+.

```sh
npm ci
npm run dev
```

```sh
npm test
npm run build
npm run preview
```

Para os testes de navegador:

```sh
npx playwright install chromium
npm run dev -- --port 5174
# Em outro terminal:
npm run test:browser
```

`TEST_URL` permite testar outra URL. `PLAYWRIGHT_CHROMIUM_EXECUTABLE` é opcional para uma instalação própria do Chromium/Chrome. Os testes de lógica cobrem continuidade das rotas, modo manual, limites da assistência leve, três carros durante corridas completas, colisões entre carros, sentido da direção, frenagem e ré, drift, queda com recuperação manual e checkpoints. Um controlador exclusivo dos testes valida a dirigibilidade e duração dos percursos; ele não é incluído no jogo. Os testes de navegador cobrem a corrida, pausa, reinício, troca de pistas e tela móvel.

## GitHub Pages

Em **Settings → Pages → Build and deployment**, selecione **GitHub Actions**. O workflow `.github/workflows/pages.yml` testa e compila o projeto e publica `dist/` a cada push em `main`. Os caminhos relativos funcionam tanto no domínio raiz quanto em `/space-drift-web/`.

O build reúne Three.js e todos os modelos localmente, sem depender de CDN durante o jogo. Não inclua `node_modules`, arquivos `.blend` ou credenciais no site.

## Estrutura

- `src/physics.js`: simulação do arcade, rotas, combo e estados de drift, independente do renderer.
- `scripts/build-routes.mjs` gera os quatro traçados, mapas e posições dos elementos. Rode `node scripts/build-routes.mjs` após alterar a geometria.
- `src/render.js`: cenas Three.js, materiais, luzes, efeitos e volante.
- `src/road-surface.js`: geometria compartilhada entre o asfalto visível e o contato do carro.
- `src/guardrails.js`: trechos protegidos e colisão física das defensas.
- `src/celestial.js`: estrelas, planetas e anéis do céu.
- `src/rivals.js`: dois adversários, linhas de corrida, posição e colisões entre carros.
- `src/main.js`: telas, entrada, resultados e recordes locais.
- `src/audio.js`: motor e pneus sintetizados.
- `public/assets/`: modelos GLB, layouts, prévias e identidade Space Drift.

Os modelos são criações do projeto. O logo Space Drift foi criado com o gerador de imagens. Three.js, Vite e Playwright mantêm suas licenças próprias. Esta versão não altera o firmware do ES3.
