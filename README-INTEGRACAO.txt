# ESTOQUE - PLANTÃO 360 | Versão integrada

Esta versão passa a pesquisar materiais no cadastro oficial do Estoque 360 e a enviar a baixa ao endpoint principal após o plantonista confirmar a retirada.

## Arquivos
- `index.html`, `app.js`, `style.css`: interface do GitHub Pages.
- `Code.gs`: backend do projeto Apps Script vinculado à planilha ESTOQUE - PLANTÃO.
- `Code.gs_INTEGRADO.txt`: cópia para abrir/copiar com facilidade.
- Logo, ícones e manifest: preservados do projeto atual.

## Como instalar

1. **Apps Script do PLANTÃO:** abra o projeto que alimenta a planilha `ESTOQUE - PLANTÃO`. Substitua o conteúdo do arquivo `Code.gs` pelo `Code.gs` desta pasta. Não é o projeto principal do estoque; é o backend do Plantão.
2. No editor Apps Script do Plantão, selecione a função `testarIntegracaoEstoque360` e clique em **Executar**. Autorize as permissões solicitadas. O registro de execução deve mostrar `Integração Estoque 360: OK`.
3. Execute também `testarConfiguracao` para confirmar as abas `MOVIMENTACOES` e `COLABORADORES`.
4. Em **Implantar > Gerenciar implantações**, edite a implantação existente do Web App, selecione **Nova versão** e implante. Mantenha a mesma URL do Web App do Plantão, pois ela já está configurada no `app.js`.
5. **GitHub Pages:** substitua `index.html`, `app.js` e `style.css` do repositório pelos arquivos desta pasta. Mantenha `logo-360.png`, os ícones e `manifest.json` existentes.
6. Abra o app no celular, atualize a página e faça um teste controlado com um item de código conhecido e quantidade pequena, verificando o saldo, a aba diária e `HISTÓRICO SAÍDAS APP` na planilha principal.

## Como funciona
- A pesquisa de produtos consulta `action=products` da API principal.
- O app permite até 20 materiais por retirada; cada item é associado a código interno e quantidade.
- O backend do Plantão envia uma operação `baixa_externa` com origem `ESTOQUE - PLANTÃO`, referência e TX vinculadas ao protocolo `PLT-...`.
- O Estoque 360 valida o código, duplicidade e saldo disponível, desconta a coluna I da aba `ESTOQUE`, registra a aba diária e o `HISTÓRICO SAÍDAS APP`.
- A planilha do Plantão mantém `MOVIMENTACOES` e cria automaticamente `ITENS_RETIRADOS`, com os itens, protocolo e status da integração.
- O protocolo é mantido no navegador até a confirmação para que uma repetição da mesma solicitação use a mesma TX e não duplique a baixa já concluída.

## Importante
- O token da integração está apenas no `Code.gs` do servidor do Plantão. Não copiar esse token para `app.js`, `index.html`, GitHub ou outros arquivos públicos.
- Não alterar a constante `EXTERNAL_TOKEN` no `API_APP_360.gs` sem atualizar também `ESTOQUE360_TOKEN` no `Code.gs` do Plantão.
- A implantação principal informada foi configurada como endpoint da API; a implantação do Plantão deve continuar com execução como proprietário e acesso compatível com os usuários do QR Code.
- Se houver mensagem de resultado não confirmado, não registre uma nova retirada com outro protocolo. Confira a aba `TRANSAÇÕES APP` pelo mesmo ID antes de tentar novamente.
- As retiradas antigas de 31/10 e 02/11 não serão processadas nem baixadas por esta atualização.
