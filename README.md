# Estoque Plantão 360 — arquivos do GitHub Pages

Este pacote contém somente a parte do GitHub Pages. O Google Apps Script já foi configurado e testado separadamente; não substitua o `Code.gs` por este pacote.

## Arquivos
- `index.html`: formulário e botão de aviso pelo WhatsApp após o registro.
- `app.js`: consulta de colaboradores, foto, assinatura e envio para o Apps Script.
- `style.css`: layout responsivo para celular e computador.
- `manifest.json`: configuração de instalação como aplicativo.
- `sw.js`: Service Worker para cache da interface e recursos do aplicativo.
- `logo-360.png`, `icon-192.png`, `icon-512.png`: identidade visual e ícones.

## Como atualizar o GitHub
1. Faça uma cópia dos arquivos atuais do repositório.
2. Extraia o conteúdo desta pasta e envie todos os arquivos para a raiz do repositório `ESTOQUE_PLANTAO`, substituindo os arquivos com o mesmo nome.
3. Confirme que `sw.js` ficou na mesma pasta de `index.html` e `manifest.json`.
4. Aguarde a publicação do GitHub Pages e abra o aplicativo novamente.
5. Para celulares que mantiverem a versão antiga em cache, feche o aplicativo e abra novamente com internet. Se necessário, atualize a página duas vezes para o novo Service Worker assumir.

## Fluxo após a atualização
- O plantonista descreve todos os materiais em um único campo de texto.
- O registro é enviado ao Apps Script, que já está configurado para enviar o e-mail de alerta.
- Após confirmar o registro, aparece o botão para abrir uma conversa individual com o número configurado e a mensagem pronta. A pessoa ainda precisa tocar em **Enviar** no WhatsApp.
- Não existe baixa automática no estoque.

## Observação sobre o modo offline
O Service Worker mantém a interface e os arquivos visuais em cache. Registrar retiradas exige internet, pois o formulário envia dados para o Google Apps Script.
