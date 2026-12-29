# Phone Connect

Protótipo web de compartilhamento de tela com consentimento explícito, inclusive entre redes diferentes.

## Requisitos
- Node.js 18 ou superior.
- Hospedagem com HTTPS e WebSocket seguro (WSS) para uso fora de `localhost`.
- Navegador com suporte a `navigator.mediaDevices.getDisplayMedia`.

## Executar localmente
```bash
npm install
npm start
```
Abra `http://localhost:3000` em dois dispositivos/navegadores na mesma máquina ou rede para testar. Um cria o código; o outro entra com o código.

## Publicar na internet
Publique o projeto em um servidor Node.js que aceite conexões WebSocket e configure HTTPS. Em produção, use um serviço TURN (por exemplo, coturn ou um provedor TURN) e inclua suas credenciais em `iceServers` no `app.js`. STUN sozinho não garante conexão em todas as redes/NATs.

## Compatibilidade importante
- **Android:** compartilhamento via navegador depende do modelo, versão do Android e navegador. O suporte a `getDisplayMedia` varia.
- **iPhone/iOS:** navegadores móveis geralmente não oferecem captura de tela de todo o dispositivo por um site comum. Para compartilhar a tela inteira de forma confiável, normalmente é necessário um app iOS com ReplayKit/Broadcast Upload Extension.
- O visualizador pode abrir em Android, iPhone, tablet ou computador; a captura depende do dispositivo que transmite.

## Segurança antes de produção
Este é um starter/protótipo, não um serviço pronto para dados sensíveis. Antes de disponibilizar publicamente:
1. Adicione autenticação, códigos de uso único com expiração e limite de tentativas.
2. Use HTTPS/WSS, TURN com credenciais temporárias e proteção contra abuso.
3. Não registre códigos ou conteúdo de sessões em logs.
4. Adicione controles de consentimento, encerramento e auditoria.
5. Considere que o servidor de sinalização atual mantém salas em memória e perde sessões ao reiniciar.
6. Faça testes de segurança e compatibilidade em aparelhos reais.

O servidor de sinalização encaminha apenas mensagens de negociação WebRTC; o vídeo é transmitido diretamente entre os dispositivos quando a rede permite.
