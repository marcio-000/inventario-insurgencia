# Conferência visual e funcional

## Banners

O editor usa os componentes reais do login e do cabeçalho em uma prévia sem interação. Comparei as capturas do Playwright com as telas em [login.png](login.png) e [conceito.png](conceito.png), conferindo logotipo, proporção da imagem, título, botões, campos e recorte nas duas orientações. A prévia tem referências de 1440 × 900 e 390 × 844. A nova seção Aparência segue a estrutura de [configuracoes.png](configuracoes.png).

O teste de navegador simula a API para verificar a seleção de arquivo, o descarte, a publicação, a leitura em outra janela, a troca entre computador e celular, a herança do padrão e a restauração. O teste SQL grava dados temporários com permissões de administrador, confere a proteção das imagens internas e reverte a transação.

## Configurações

Comparei o [conceito das configurações](configuracoes.png) com a tela renderizada em 1536 × 1024 e verifiquei os modos de tela em 390 × 844 e 320 × 640. Mantive a faixa ilustrada, o menu lateral, os títulos, a ordem das seções, os botões e a seleção em vermelho. Ajustei a altura dos painéis e o alinhamento do perfil. Usei as regras do inventário de 300% de acréscimo e 20% de reserva no lugar dos dados de exemplo do conceito. Acrescentei instruções curtas sobre o modo escolhido e o armazenamento no dispositivo.

O teste de navegador verifica edição, persistência simulada e remoção da imagem, senhas divergentes, senha atual incorreta, troca bem-sucedida e persistência das opções visuais. O SQL testa o perfil no Supabase com uma transação revertida e confirma que a conta sem autorização não lê nem altera o perfil. A senha do administrador real permanece inalterada.

## Login e painel

Comparei as imagens de referência em [login.png](login.png) e [conceito.png](conceito.png) com capturas do Chromium via Playwright em 1536 × 1024. Também conferi a versão de notebook em 1366 × 768 e a de celular em 390 × 844. O teste em tests/ui.mjs gera as imagens em output/playwright.

| Elemento | Observação e ajuste |
| --- | --- |
| Acesso | Mantida a divisão entre a ilustração à esquerda e o formulário à direita. Ajustei a altura da marca e a posição dos campos. |
| Tipografia | Ajustei a largura dos títulos para aproximar a composição condensada. |
| Navegação | A marca contornada, o destaque vermelho e os cinco destinos seguem a referência. O perfil recebeu o botão Sair. |
| Indicadores | Mantive a ordem, os ícones e as cores de estoque, faturamento, lucro e caixa. |
| Gráfico | No celular, o gráfico com seis colunas exigia rolagem. A apresentação horizontal deixa todas as vendas visíveis. |
| Eventos | Reduzi o espaçamento entre linhas para exibir as cinco vendas recentes em tela grande. Em telas menores, cada linha apresenta os valores com rótulos. |

Os textos dos títulos, campos, ações e menus visíveis na abertura conferem com o conceito. Valores, miniaturas e datas são dinâmicos. A tela real começa sem histórico de vendas e com oito produtos sem custos ou quantidades presumidos. A arte foi recriada com base nas referências públicas e o enquadramento varia conforme a tela.

O teste de navegador usa uma sessão e um catálogo simulados. O teste de banco roda com o papel authenticated em uma transação revertida, incluindo ativação, rejeição do segundo uso do código, cadastro de custo, reposição, vendas, cotação, retirada e recusa de gravação desatualizada. O teste anônimo pela API retornou 401. Os avisos de execução direta de funções privilegiadas foram corrigidos. O relatório de segurança do Supabase permaneceu com o item informativo de RLS sem políticas de acesso direto.
