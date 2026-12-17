# Insurgência · Amazon América

[Relatório de entrega de 17/12/2026 com capturas e resultados dos testes](docs/relatorio-insurgencia.html)

Sistema React + Vite com dados persistentes no Supabase. A pasta contém o aplicativo, as migrações SQL, as referências visuais e os testes. As ilustrações são interpretações da [imagem do perfil](https://www.instagram.com/insurgencia.hq/) e de uma [capa divulgada pelo Tocantins Cultural](https://tocantinscultural.com.br/estudantes-tocantinenses-participam-do-festival-internacional-de-quadrinhos-com-obra-propria/).

## Publicar na Netlify

1. Em [Importar um projeto](https://app.netlify.com/start), escolha GitHub e o repositório `marcio-000/inventario-insurgencia`. Selecione a branch `main` e mantenha a raiz do repositório como diretório base.
2. Antes do primeiro deploy, adicione a variável de ambiente **VITE_SUPABASE_KEY** para o build de produção. Copie apenas o valor que começa com `sb_publishable_` do arquivo local `.env.local` ou de [API Keys do Supabase](https://supabase.com/dashboard/project/ccchmiplbngjoahihpyk/settings/api-keys). Nunca use uma chave secreta ou de serviço. Se alterar a variável depois, refaça o deploy.
3. Clique em **Deploy**. O arquivo [netlify.toml](netlify.toml) define a URL do Supabase, Node.js 24, o comando `npm test && npm run build`, a pasta de publicação `dist` e os cabeçalhos HTTP. [Guia do Vite na Netlify](https://docs.netlify.com/build/frameworks/framework-setup-guides/vite/).
4. Em [Authentication → URL Configuration](https://supabase.com/dashboard/project/ccchmiplbngjoahihpyk/auth/url-configuration), inclua a origem HTTPS do site em **Redirect URLs** para confirmação de e-mail e recuperação de senha. Se for o domínio principal, defina também **Site URL**. Preserve os endereços de outros ambientes ainda em uso.
5. Confira o acesso em `/` e o modo de demonstração em `/?demo=1`. A publicação do site não aplica migrações SQL. O ajuste individual funciona com a versão anterior do banco. A contagem em lote depende da migração [inventory_counts](supabase/migrations/20261217160000_inventory_counts.sql).

## Publicar na Vercel

1. Em [Novo projeto na Vercel](https://vercel.com/new), importe `marcio-000/inventario-insurgencia` com a branch `main` e a raiz do repositório. O arquivo [vercel.json](vercel.json) define Vite, instalação com npm, testes, build, saída em `dist` e cabeçalhos HTTP. O projeto usa Node.js 24.x.
2. Antes de clicar em **Deploy**, em **Environment Variables**, importe as duas linhas do arquivo local `.env.local` ou preencha a tabela abaixo. Inclua Production e, se precisar testar prévias, Preview. Alterações posteriores exigem um novo build. [Variáveis de ambiente do Vite na Vercel](https://vercel.com/docs/frameworks/frontend/vite).
3. Após o deploy, em [Authentication → URL Configuration](https://supabase.com/dashboard/project/ccchmiplbngjoahihpyk/auth/url-configuration), configure **Site URL** com a origem HTTPS do domínio definitivo. Inclua essa origem em **Redirect URLs** para a confirmação de e-mail e a recuperação de senha. Mantenha a origem local se ainda usar o servidor local. [Guia de redirecionamentos](https://supabase.com/docs/guides/auth/redirect-urls).
4. Confira o login em `/` e a demonstração em `/?demo=1`. O deploy não executa SQL. A migração [inventory_counts](supabase/migrations/20261217160000_inventory_counts.sql) foi validada localmente e ainda precisa de confirmação no banco remoto para habilitar a contagem em lote. Não reaplique migrações já registradas.

| Variável | Valor |
| --- | --- |
| `VITE_SUPABASE_URL` | `https://ccchmiplbngjoahihpyk.supabase.co` |
| `VITE_SUPABASE_KEY` | Chave publicável `sb_publishable_…` de [API Keys](https://supabase.com/dashboard/project/ccchmiplbngjoahihpyk/settings/api-keys) |

O Vite inclui os valores `VITE_*` no JavaScript do navegador. Nunca use uma chave secreta ou de serviço. O build verifica a URL do projeto e o formato da chave. Para trocar de projeto, atualize também a política de conexão em `vercel.json`, a validação em `vite.config.js` e a referência de sessão em `src/api.js`.

## Abrir localmente

Em um clone novo, copie `.env.example` para `.env.local`, preencha a chave publicável e execute `npm ci` com Node.js 24.

No painel administrativo, ative **Modo demonstração** no topo de **Visão geral** ou **Configurações**. Desative o interruptor ou use **Sair da demonstração** para voltar aos dados reais na mesma sessão. **Reiniciar** restaura apenas os exemplos. A simulação fica em memória e é descartada ao sair ou recarregar. O CSV de demonstração é identificado pelo nome.

Também é possível abrir [Explorar com dados fictícios](http://localhost:3000/?demo=1) pelo login, sem acessar a conta administrativa.

Na pasta do projeto, com Node instalado, execute `npm.cmd run build` e depois `npm.cmd run preview`. Abra http://localhost:3000. Após reinstalar as dependências com `npm.cmd ci`, refaça o build. Para desenvolvimento, use `npm.cmd run dev` com a porta 3000 livre.

O arquivo local `.env.local` contém a URL e a chave publicável. Nunca inclua uma chave secreta ou de serviço no frontend. A versão local só escuta na máquina atual. Uma publicação externa requer HTTPS, os cabeçalhos de segurança de `vite.config.js` e revisão dos endereços de retorno no Supabase Auth.

## Ativar a conta

1. Em **Primeiro acesso**, use um e-mail seu e uma senha exclusiva de pelo menos 12 caracteres. Se a conta já existe, use **Entrar**.
2. Na tela de ativação, cole o código privado de `Insurgencia-ativacao.txt` na pasta pessoal do Windows. Ele funciona uma única vez. Remova o arquivo após usar. Criar uma conta no Supabase Auth por si só não libera o inventário.
3. Em **Configurações**, habilite a verificação em duas etapas com um aplicativo autenticador. Guarde uma cópia segura no autenticador. A recuperação da senha depende da entrega de e-mails pelo Supabase e não remove o segundo fator.
4. O navegador mantém a sessão apenas na aba, com saída após 30 minutos de inatividade. O botão de saída fica junto do perfil. Use a mesma conta nos dispositivos autorizados.

O projeto atual já tem o código provisionado. Em um novo projeto, aplique as migrações em ordem. Gere um segredo aleatório de pelo menos 20 bytes fora do aplicativo e grave somente seu SHA-256 hexadecimal em `insurgencia.settings.activation_hash` antes da ativação. Não execute a criação de outra conta administrativa em um projeto ativo.

## Configurações

- O botão ao lado da marca recolhe ou expande o menu no computador. A preferência fica salva no navegador. O número em **Estoque** indica quantos produtos precisam de reposição. Em telas estreitas, abra o menu no canto superior esquerdo e feche pelo X ou com Esc.

- **Meu perfil** permite trocar o nome de exibição e selecionar ou remover uma foto. Use **Salvar perfil** para sincronizar as alterações com a conta. A imagem deve ser JPG, PNG ou WebP de até 5 MB. O navegador recorta o centro e envia uma miniatura quadrada de até 256 px ao banco privado.
- **Visualização** guarda a preferência neste navegador. **Automático** adapta a interface à largura disponível. **Celular** mantém uma coluna estreita com atalhos inferiores. Toque na foto ou nas iniciais no topo para voltar às configurações. **Texto maior** pode ser usado em ambos os modos.
- **Aparência → Banners do site** permite trocar a arte do login, o padrão das páginas internas ou a faixa de uma página específica. Selecione a página e use **Escolher imagem** para abrir um JPG, PNG ou WebP de até 10 MB. O navegador gera uma cópia otimizada com até 2400 px no lado maior. A imagem original no aparelho permanece intacta.
- Confira a prévia em **Computador** e **Celular**. Cada formato tem seu próprio enquadramento da mesma imagem. Ao preencher a área, o recorte só muda nos eixos em que há sobra de imagem. O escurecimento vale para ambos os formatos. A prévia usa telas de referência, por isso o recorte pode variar com a proporção de outros aparelhos.
- **Salvar banner** envia a imagem ao Supabase. **Descartar** cancela a edição. Para desfazer uma personalização já publicada, use **Restaurar imagem original** ou **Usar padrão das páginas** e salve. As exceções por página têm prioridade sobre o padrão. A arte do login fica disponível antes da autenticação. As artes internas são privadas.
- **Segurança → Alterar senha** verifica a senha atual e pede a nova senha duas vezes. Use pelo menos 12 caracteres. Se o Supabase solicitar uma verificação adicional por e-mail, insira o código recebido. Para recuperar uma senha esquecida, use a opção no login.

O modo celular muda a interface. O servidor local continua restrito ao computador. Para usar em outro aparelho é preciso hospedar o aplicativo em um endereço HTTPS acessível nesse aparelho.

## Operação

- Na **Visão geral**, use os atalhos para abrir o estoque com o filtro escolhido. **A repor** inclui itens esgotados e todos os saldos no mínimo ou abaixo dele. **Sem custo** identifica cadastros sem custo de produção. Esses grupos podem se sobrepor.
- Busque por nome, categoria ou código como **INS-0001**. A busca ignora acentos e maiúsculas. Os contadores dos filtros acompanham a busca e a categoria. Os totais superiores consideram o estoque ativo completo.
- **Conferir saldos** registra uma contagem física sem venda. Informe o motivo e as quantidades, revise as diferenças e confirme. Zero zera o saldo e um campo vazio mantém o anterior. Cada lote aceita até mil alterações, salvas juntas. O botão aparece quando o banco informa suporte à operação e existe pelo menos um produto ativo.

- Em **Estoque**, clique no produto para configurar nome, descrição, imagem, categoria, custo, alerta e regra de venda. Os oito itens iniciais têm custo e quantidade zerados. As imagens de exemplo podem ser substituídas por JPEG, PNG ou WebP de até 5 MB. O sistema grava uma miniatura WebP de até 420 px, não o arquivo original.
- A opção **Acréscimo sobre custo** usa custo × (1 + percentual / 100). **Percentual do custo** usa custo × percentual / 100. Com custo de R$ 10 e 300%, os preços são R$ 40 e R$ 30 respectivamente.
- Em **Movimentar estoque**, registre a primeira contagem, reposições, perdas e brindes. Baixas sem venda não geram receita. Use **Novo produto** para criar novos modelos de pôster ou categorias.
- Use **Ajustar** ao lado do produto para informar o saldo contado, registrar uma entrada ou dar saída sem venda. Também é possível corrigir o **Estoque atual** ao editar o cadastro. A variação e o motivo ficam em **Movimentações**.
- **Excluir** envia o produto para a **Lixeira** após confirmação. O saldo sai dos totais e o item deixa de aparecer em novos eventos e orçamentos. O histórico e o caixa ficam preservados. Em **Lixeira → Restaurar**, confira o nome e o saldo anterior. Se outro produto já usa o nome, informe um novo antes de restaurar.
- Em **Novo evento**, informe as vendas ou conte o saldo total após o evento, inclusive itens que ficaram guardados. Campos em branco preservam o saldo. A diferença vira venda. Revise antes de confirmar. O registro é definitivo e guarda os preços e custos da data da baixa. Se outro dispositivo salvar primeiro, recarregue e confira as quantidades antes de repetir.
- Em **Financeiro**, lucro = faturamento − produção. Caixa = soma de 20% da receita de cada evento − retiradas. O lucro considera somente custos de produção. Custos de viagem, taxas ou impostos não são deduzidos automaticamente. Clique em um evento para abrir seu detalhamento.
- Em **Orçamentos**, escolha produto, gráfica, tiragem e custo total. A prévia compara o lucro mantendo o preço atual com o lucro ao recalcular o preço pela regra do produto. O custo total do lote é preservado no cálculo. Salvar o orçamento não altera o estoque. Se aprovar a tiragem, atualize o custo do produto e registre a entrada quando receber as unidades.

## Banco e testes

A migração **inventory_counts** acrescenta o código estável de produto, o identificador comum das movimentações de uma contagem e a operação administrativa **stock_count**. As visões de produtos e movimentações passam a exibir os campos adicionais. A interface é compatível com a versão anterior da função e mantém a edição individual durante a atualização.

No [Table Editor do projeto Insurgência](https://supabase.com/dashboard/project/ccchmiplbngjoahihpyk/editor), selecione o esquema `insurgencia` para ver as oito tabelas originais. O catálogo fica em [products](https://supabase.com/dashboard/project/ccchmiplbngjoahihpyk/editor/17691?schema=insurgencia). Valores monetários nas tabelas originais são em centavos.

O esquema `public` oferece seis visualizações de leitura para o painel do Supabase, com valores em reais. Procure `insurgencia_produtos`, `insurgencia_movimentacoes`, `insurgencia_eventos`, `insurgencia_orcamentos`, `insurgencia_retiradas` e `insurgencia_financeiro`. Elas refletem as tabelas originais sem duplicar dados. Para alterar o estoque, use o aplicativo, que registra o histórico das movimentações.

A função pública de acesso usa as permissões de quem chama e delega a operação à função privada. A autorização depende do identificador da conta e, se cadastrado, do segundo fator. As tabelas privadas têm RLS sem políticas de leitura direta. As gravações usam revisão de estado e transação com trava para evitar sobreposição. A aplicação lê o histórico completo, adequado à escala de um único catálogo de eventos.

O job `insurgencia-weekly-check` atualiza apenas uma linha de teste em `insurgencia.weekly_check` às segundas, 12h UTC. O [critério de pausa do Supabase](https://supabase.com/docs/guides/platform/free-project-pausing) considera atividade de usuários. Não há garantia contra pausa no plano gratuito.

- `npm.cmd test` verifica os cálculos.
- `node tests/ui.mjs` usa Playwright e respostas simuladas, com o preview em execução. Instale o navegador com `npx.cmd playwright install chromium` ou defina `CHROME_PATH`. As capturas ficam em `output/playwright`.
- `tests/database.sql` testa as funções no SQL Editor com uma transação encerrada por rollback. Os exemplos de eventos da interface pertencem só aos testes.
