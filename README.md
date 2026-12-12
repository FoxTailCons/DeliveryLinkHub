# DeliveryLinkHub

O DeliveryLinkHub é um serviço independente de gestão de entregas. Tem base de dados MongoDB própria, com utilizadores, sessões, comércios (tenants), entregadores e pedidos. Não importa nem sincroniza dados de outro PDV: recebe pedidos pela API de integração ou por criação manual.

## Requisitos

- Node.js 20 ou superior
- MongoDB 6 ou superior

## Configuração local

Copia `.env.example` para `.env` e define valores únicos para `MONGODB_URI`, `JWT_SECRET`, `HUB_ADMIN_EMAIL` e `HUB_ADMIN_PASSWORD`. Mantém o `.env` privado: está excluído do Git. Instala as dependências com `npm install`, `npm --prefix back-end install` e `npm --prefix front-end install`.

| Variável | Descrição |
|---|---|
| `PORT` | Porta da API (padrão: 5000) |
| `MONGODB_URI` | Ligação ao MongoDB |
| `JWT_SECRET` | Segredo do JWT, com pelo menos 32 bytes |
| `HUB_ADMIN_EMAIL` | E-mail do administrador da plataforma, criado só no primeiro arranque sem utilizadores |
| `HUB_ADMIN_PASSWORD` | Senha do administrador da plataforma |
| `CORS_ORIGIN` | Origens permitidas, separadas por vírgula |
| `VITE_API_URL` | URL da API usada pelo front-end |

Corre a API e a aplicação web com `npm run dev`. A API escuta em `PORT` e a aplicação Vite na porta 5173. Compila a aplicação web com `npm run build` e corre os testes da API com `npm test`.

No primeiro arranque da API, o serviço cria o administrador da plataforma a partir de `HUB_ADMIN_EMAIL` e `HUB_ADMIN_PASSWORD` só quando não há utilizadores. Alterações posteriores a esses valores não repõem uma conta existente.

## Uso avulso (sem integração)

Para restaurante que vende por telefone ou WhatsApp e lança o pedido à mão, sem PDV:

1. **Entre** com o e-mail e a senha do comércio. Se você é entregador, toque em "Sou entregador" e entre com o telefone cadastrado.
2. **Cadastre os entregadores** em "Entregadores": nome, telefone e uma senha temporária para cada um. O entregador usa esse telefone para entrar e ver as entregas dele.
3. **Confira a taxa padrão** em "Dados do comércio". Ela já vem preenchida em cada pedido novo, e pode ser ajustada pedido a pedido.
4. **Lance o pedido** em "Novo pedido de entrega": nome, telefone e endereço do cliente, um ou mais itens (descrição, quantidade e preço unitário) e a taxa de entrega. O total é calculado automaticamente na tela — itens mais taxa — sem digitar o total à mão.
5. **Despache**: na lista de pedidos, escolha um entregador disponível e toque em "Despachar". Use a busca por cliente/telefone e o filtro por status para achar um pedido, e os botões Anterior/Próxima para navegar.
6. **Envie o link de rastreio ao cliente**: em cada pedido, "Link de rastreio do cliente" abre a página pública de acompanhamento. Copie esse link e mande para o cliente, por exemplo no WhatsApp. Ele vê o andamento (pronto, despachado, a caminho, entregue) sem precisar de login.
7. **O entregador atualiza o andamento** na tela dele: "Saí para entregar" e depois "Confirmar entrega". O cliente acompanha pelo link, que atualiza sozinho.

## Regra do total do pedido

O `total` de um pedido tem de ser igual à soma de `quantity * unitPrice` dos itens mais a `deliveryFee`, com tolerância de R$ 0,01. Um total diferente devolve HTTP 400. Isto vale para pedidos manuais e para pedidos recebidos pela integração.

## API principal

- `POST /api/auth/login` — login de plataforma ou de comércio, com e-mail e senha.
- `POST /api/courier/login` — login de entregador, com telefone e senha.
- `GET|POST /api/platform/tenants` — listar ou criar um comércio e o seu administrador inicial (administrador da plataforma).
- `POST /api/platform/tenants/:tenantId/integration-credentials` — emitir uma chave de API de uso único na exibição; só o resumo SHA-256 fica guardado.
- `DELETE /api/platform/integration-credentials/:id` — revogar uma chave de integração.
- `GET|POST /api/tenant/orders` — listar ou criar pedidos manuais (administrador do comércio). A listagem aceita `page` (padrão 1), `limit` (padrão 25, máximo 100), `status` (um dos estados válidos) e `search` (nome ou telefone do cliente) e devolve `{ orders, page, limit, total, totalPages }`.
- `GET|POST /api/tenant/couriers` — listar ou registar entregadores (administrador do comércio).
- `POST /api/tenant/orders/:id/dispatch` — atribuir um entregador dentro do comércio autenticado.
- `POST /api/tenant/orders/:id/cancel` — cancelar um pedido em estado `pending` ou `ready`.
- `GET /api/courier/orders` e `POST /api/courier/orders/:id/status` — pedidos do entregador e mudança de estado (`on_the_way`, `delivered`).
- `POST /api/integrations/orders` — aceitar um pedido genérico de um PDV externo com `x-hub-api-key`, `externalReference` estável, cliente, morada, itens e valores. Retentativas idênticas devolvem o pedido existente; conteúdos em conflito devolvem HTTP 409. As rotas de integração e de rastreio público têm limite de requisições.
- `GET /api/tracking/:token` — estado público da entrega; devolve só campos seguros para o cliente.

Todas as credenciais de integração pertencem a um único comércio e podem ser revogadas pelo administrador da plataforma. Não envies segredos de clientes nem credenciais do Hub em URLs.

## Deploy no Render

O ficheiro `render.yaml` na raiz define dois serviços no plano gratuito: a API Node (`back-end`, `npm start`, com verificação em `/api/health`) e o site estático (`front-end`, `npm run build`, pasta `dist`).

1. Cria uma base MongoDB (por exemplo, no MongoDB Atlas) e aponta `MONGODB_URI` para ela.
2. No painel do Render, liga o repositório e aplica o Blueprint do `render.yaml`.
3. Define no painel do Render os segredos `MONGODB_URI`, `JWT_SECRET`, `HUB_ADMIN_EMAIL` e `HUB_ADMIN_PASSWORD` — nunca os coloques no `render.yaml` nem no Git.
4. Confere e ajusta `CORS_ORIGIN` (API) e `VITE_API_URL` (web) para os URLs reais dos serviços criados.
5. Testa `GET /api/health` e faz login com o administrador criado no primeiro arranque.

## Limites do MVP

O que o Hub ainda não faz: pagamento online, mapa e localização em tempo real do entregador, notificações automáticas (WhatsApp, SMS ou e-mail), relatórios e aplicação nativa de entregador. Antes de expor em produção, configura cópias de segurança, TLS, o `CORS_ORIGIN` permitido e a rotação de segredos.

## Testes

Os testes da API usam `node --test` e não precisam de MongoDB: `npm --prefix back-end test`. Cobrem o contrato do pedido (incluindo a validação do total), as regras de paginação e busca e os limites de rota.

## Licença

MIT — ver `LICENSE`.
