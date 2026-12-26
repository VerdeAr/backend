# Arquitetura do Backend — VerdeAr

Este repositório (`VerdeAr/backend`) contém a API RESTful que substitui a camada de backend do monolito legado [`VerdeAr/Verdear`](https://github.com/VerdeAr/Verdear). O frontend consumidor é o repositório irmão [`VerdeAr/frontend`](https://github.com/VerdeAr/frontend).

O VerdeAr é um marketplace que conecta produtores familiares e orgânicos (**Vendedores**) a consumidores (**Clientes**). O glossário e as regras de negócio completas (RN-01 a RN-53) estão no Notion, na página *Regras de Negócio & Glossário*.

---

## 1. Status da migração do monólito

Escopo migrado e ativo:

| Domínio | O que existe |
|---|---|
| Autenticação e perfis | `User` com papel `CLIENTE` ou `VENDEDOR`; `Seller` como perfil estendido (1:1) com CNPJ, nome da fazenda e descrição. Senha com bcrypt, sessão com JWT. |
| Catálogo | `Product`, `Category` e `MeasurementUnit`. Busca pública paginada e CRUD restrito ao vendedor, com estoque e status ativo/inativo. |
| Carrinho | `Cart` e `CartItem` persistidos no banco (um carrinho por usuário), com frete calculado por produtor. |
| Checkout | `Sale`, `SaleProduct` e `Payment` criados em uma transação, com lock pessimista de estoque. |
| Pedidos do vendedor | Listagem filtrável por status, detalhe com linha do tempo, contador de pendentes, máquina de estados (Recebido, Em Preparação, A Caminho, Concluído) com estorno atômico no cancelamento e ajuste de itens com consentimento do cliente (VER-95). |
| Avaliações | Criação por clientes em vendas finalizadas e listagem pública por vendedor ou produto. |
| Perfil público do produtor | `GET /vendedores/:id` com fazenda, localização geral, reputação, total de vendas e produtos ativos, sem dados pessoais (VER-71). |
| Documentação | OpenAPI 3.0 com interface em `/docs` e especificação em `/docs.json`, cobrindo todas as rotas ativas. |

Modelado, mas **sem endpoints** e fora do cálculo de frete: `Shipping` (frete por bairro, herdado do monolito). O chat (`Chat` e `Message`) funciona com Socket.io e endpoints REST em `/chats` (VER-58/VER-59), o frete por km usa o OpenRouteService (VER-91), o upload de imagens usa a Cloudflare R2 (VER-87) e os e-mails transacionais usam o Resend (VER-83).

---

## 2. Stack tecnológica

| Camada | Tecnologia |
|---|---|
| Runtime | Node.js 26 (imagem Docker `node:26-alpine` e CI) + npm |
| Linguagem | TypeScript em modo `strict` (alias `@/*` para `src/*`) |
| Framework HTTP | Express 5 |
| Banco de dados | PostgreSQL (extensão `uuid-ossp`, chaves primárias UUID) |
| ORM | TypeORM, com `synchronize: false` e migrations versionadas |
| Autenticação | `jsonwebtoken` (JWT, 7 dias) + `bcrypt` (10 rounds) |
| Validação | Zod 4, com DTOs inferidos por `z.infer` e `cpf-cnpj-validator` |
| Documentação | `swagger-ui-express` com especificação em `src/config/swagger.ts` |
| Qualidade | Biome (lint e formatação) |
| Testes | Vitest + Supertest (integração, contra um PostgreSQL de testes) |
| Git hooks | Husky + Commitlint (`@commitlint/config-conventional`) |
| Container | Docker multi-stage (`builder` e `runner`), com `HEALTHCHECK` em `/ready` |
| CI/CD | GitHub Actions, imagem no GHCR e Dependabot. Ver [CICD.md](CICD.md) |
| E-mail | SDK `resend` (e-mails transacionais, VER-83) |
| Configuração | `dotenv` |

---

## 3. Visão de sistema

```mermaid
flowchart LR
    U[Navegador] --> F[Frontend<br/>React SPA + Nginx]
    F -- "HTTP/JSON<br/>cookie HTTP-Only (JWT)" --> A[Backend<br/>Express 5]
    A -- "TypeORM" --> D[(PostgreSQL)]
    A -. "/docs" .-> S[Swagger UI]
    A -. "e-mails transacionais" .-> R[Resend]
    A -. "assina URL de PUT<br/>(sem rede)" .-> B[(Cloudflare R2)]
    U -- "PUT da foto<br/>(URL assinada)" --> B
    U -- "GET da imagem" --> B
```

O backend é um serviço único e sem estado de sessão no servidor. A identidade vem do JWT enviado em cada requisição.

---

## 4. Estrutura de pastas

```
src/
├── app.ts             # Monta o Express: CORS, JSON, cookies, logging, Swagger, rotas, errorHandler
├── server.ts          # Inicializa o DataSource e sobe o servidor na PORT
├── config/            # database.ts (DataSource TypeORM) e swagger.ts (OpenAPI)
├── controllers/       # Recebem a requisição, validam com Zod e delegam aos services
├── emails/            # Layout base, partes de pedido e templates dos e-mails transacionais
├── entities/          # Entidades TypeORM, enums.ts e index.ts
├── errors/            # AppError (mensagem, status HTTP e lista de erros)
├── middlewares/       # auth, validation, logging e error
├── migrations/        # Migrations versionadas
├── repositories/      # Repositórios TypeORM estendidos com queries especializadas
├── routes/            # Uma rota por recurso, agregadas em routes/index.ts
├── schemas/           # Schemas Zod e tipos inferidos
├── seeds/             # initial.seed.ts (dados essenciais, idempotente)
├── services/          # Regras de negócio e transações
└── types/             # express.d.ts (adiciona req.user)
```

Outros arquivos relevantes na raiz: `Dockerfile`, `entrypoint.sh`, `biome.json`, `commitlint.config.mjs`, `.husky/`, `.env.example`.

---

## 5. Camadas e fluxo de uma requisição

```mermaid
flowchart LR
    R[Route] --> M[Middlewares<br/>auth / role / Zod]
    M --> C[Controller]
    C --> S[Service<br/>regras e transações]
    S --> P[Repository]
    P --> E[(Entities / PostgreSQL)]
    C -. "erro" .-> H[errorHandler]
    S -. "AppError" .-> H
```

1. **Route:** define método, caminho e a cadeia de middlewares.
2. **Middlewares:** `ensureAuthenticated` valida o JWT e preenche `req.user`; `ensureRole([...])` confere o papel; `validate(schema)` aplica Zod ao corpo.
3. **Controller:** extrai e valida parâmetros, query e corpo com Zod e chama o service. Não contém regra de negócio nem acessa o banco.
4. **Service:** concentra as regras, os cálculos e as transações (`AppDataSource.transaction`).
5. **Repository:** único ponto de acesso ao TypeORM, com queries especializadas (`findFiltered`, `findByIdWithDetails` etc.).

A ordem dos middlewares globais em `app.ts` é: CORS, `express.json()`, `cookie-parser`, logging, rotas do Swagger, router principal e, por último, `errorHandler`.

---

## 6. Modelo de dados

```mermaid
erDiagram
    NEIGHBORHOOD ||--o{ USER : "mora em"
    USER ||--o| SELLER : "perfil de vendedor"
    USER ||--o| CART : "possui"
    USER ||--o{ PASSWORD_RESET_TOKEN : "recuperação de senha"
    CART ||--o{ CART_ITEM : "contém"
    SELLER ||--o{ PRODUCT : "anuncia"
    CATEGORY ||--o{ PRODUCT : "classifica"
    MEASUREMENT_UNIT ||--o{ PRODUCT : "mede"
    PRODUCT ||--o{ CART_ITEM : "está em"
    USER ||--o{ SALE : "compra (customer)"
    SALE ||--|{ SALE_PRODUCT : "itens"
    PRODUCT ||--o{ SALE_PRODUCT : "vendido em"
    SALE ||--o{ PAYMENT : "pago por"
    PAYMENT_METHOD ||--o{ PAYMENT : "forma"
    SALE ||--o{ SALE_STATUS_HISTORY : "linha do tempo"
    USER ||--o{ SALE_STATUS_HISTORY : "alterou"
    SALE ||--o{ SALE_ADJUSTMENT : "propostas de ajuste"
    SELLER ||--o{ SALE_ADJUSTMENT : "propõe"
    SALE_ADJUSTMENT ||--|{ SALE_ADJUSTMENT_ITEM : "itens"
    SALE_PRODUCT ||--o{ SALE_ADJUSTMENT_ITEM : "ajustado em"
    SALE ||--o| REVIEW : "avaliada por"
    USER ||--o{ REVIEW : "escreve"
    USER ||--o{ CHAT : "cliente"
    SELLER ||--o{ CHAT : "vendedor"
    CHAT ||--o{ MESSAGE : "mensagens"
    SELLER ||--o{ SHIPPING : "frete por bairro"
    NEIGHBORHOOD ||--o{ SHIPPING : "zona"
```

Pontos importantes do modelo:

- **Chaves:** todas as tabelas usam `uuid` e têm `created_at` e `updated_at`.
- **Quantidades e preços:** `stock` e `quantity` são `numeric(10,3)` (aceitam frações, como 0,5 kg); `price`, `unit_price`, `total_amount` e `fixed_shipping_rate` são `numeric(10,2)`.
- **Unicidade:** `users.email`, `users.cpf`, `sellers.user_id`, `carts.user_id`, `categories.name`, `measurement_units.name` e `payment_methods.description`. O CNPJ é verificado como único pelo `AuthService`, não por constraint.
- **Enums no banco:** `users_role_enum` (`CLIENTE`, `VENDEDOR`), `carts_delivery_type_enum` e `sales_delivery_type_enum` (`ENTREGA`, `RETIRADA`), `sales_status_enum` (`ABERTA`, `EM_PREPARACAO`, `A_CAMINHO`, `AGUARDANDO_APROVACAO_CLIENTE`, `FINALIZADA`, `CANCELADA`), `sale_adjustments_status_enum` (`PENDENTE`, `ACEITO`, `RECUSADO`) e `chats_status_enum` (`ATIVO`, `FINALIZADO`). O `sales_status_enum` também é usado por `sale_status_history.status` e `sale_adjustments.previous_status`.
- **Histórico de status:** `sale_status_history` guarda cada mudança do pedido (status, data e `changed_by_id`, que é nulo nos registros migrados de pedidos antigos).
- **Ajustes:** `sale_adjustments` guarda a proposta (motivo, vendedor, status, `previous_status` e `responded_at`) e `sale_adjustment_items` guarda a quantidade e o preço originais e propostos de cada item. O índice único parcial `UQ_sale_adjustments_pending_sale` garante **no máximo uma proposta `PENDENTE` por pedido**.
- **Integridade referencial:** `sales.customer_id` e `sale_products.product_id` usam `ON DELETE RESTRICT`, preservando o histórico de pedidos. As demais relações usam `CASCADE` ou `SET NULL`.
- **Avaliação única por venda:** garantida na camada de service; não há constraint `UNIQUE` em `reviews.sale_id`.
- **Frete fixo:** fica em `users.fixed_shipping_rate` (inicia em R$ 0,00 para vendedores). Desde a VER-91, é a **taxa de reserva** de quem ainda não configurou o frete por km.
- **Frete por km (VER-91):** `sellers` guarda a origem (`latitude` e `longitude`, `numeric(10,7)`, nulas = sem origem), `shipping_base_fee` e `shipping_price_per_km` (`numeric(10,2)`, padrão 0, não negativos) e `max_delivery_radius_km` (nulo = sem limite). Constraints `CHECK` garantem as faixas válidas.
- **Frete no pedido (VER-91):** `sales.shipping_amount` (`numeric(10,2)`, padrão 0) e `sales.shipping_distance_km` (nulo quando nenhum produtor cobra por km) são gravados no checkout e não mudam depois. Pedidos anteriores à migration ficam com frete 0, porque o valor real não era registrado.
- **Endereço estruturado (VER-63):** `users` armazena o endereço estruturado em colunas específicas (`zip_code`, `street`, `number`, `complement`, `neighborhood_name`, `city`, `state`), que são a **fonte de verdade**. O campo legado `address` é **derivado** deles: no cadastro (`POST /auth/register`) e na atualização de perfil (`PUT /pessoa/cadastro`), sempre que algum campo estruturado é enviado, o texto é recomposto por `composeLegacyAddress` (`src/schemas/address.schema.ts`) a partir do endereço final do usuário (limitado a 255 caracteres), e um `address` enviado junto é ignorado. O `address` enviado sozinho segue aceito para clientes antigos. Na leitura, `formatFullAddress` monta o texto a partir dos campos estruturados e usa o `address` apenas como fallback de cadastros legados; consultas com `select` explícito (como `findSellerOrderDetail`) precisam selecionar as colunas estruturadas. Na resposta da API (`UserResponse`), o texto do bairro vem sempre em `neighborhood_name`, preservando o campo `neighborhood` para o objeto do relacionamento TypeORM.
- **Tokens de redefinição de senha (VER-120):** `password_reset_tokens` guarda `user_id` (`ON DELETE CASCADE`, com índice), `token_hash` (SHA-256 em hexadecimal, único), `expires_at`, `used_at` (nulo enquanto o link vale) e `created_at`, com datas `timestamptz`. O token em si nunca é gravado. Não tem `updated_at`: o registro só muda ao ser usado ou invalidado.
- **Migrations:** `InitialSchema1790124561841`, `AddStructuredAddressToUsers1790124600000` (VER-63), `SaleAdjustmentsAndStatusHistory1793827055534` (VER-95: novos status, ajustes, histórico e backfill do histórico dos pedidos existentes), `AddDynamicShippingFields1794441600000` (VER-91: frete por km no vendedor e frete gravado no pedido) e `CreatePasswordResetTokens1796083200000` (VER-120: tokens de redefinição de senha), registradas manualmente em `src/config/database.ts`. Novas migrations precisam ser adicionadas à lista `migrations` do DataSource.

---

## 7. Autenticação e autorização

- **Emissão:** `POST /auth/register` e `POST /auth/login` gravam o JWT em um cookie `token` (`httpOnly`, `sameSite: lax`, `secure` apenas em produção, validade de 7 dias). O frontend depende exclusivamente desse cookie (VER-74): o token não fica acessível a JavaScript, então não está em `localStorage` nem em `document.cookie`. O corpo da resposta traz só `{ user }`; o JWT **nunca** vai no corpo (VER-110), e o `tests/auth-cookie.test.ts` falha se ele voltar a aparecer.
- **Leitura:** `ensureAuthenticated` lê o token do cookie `token`. O cabeçalho `Authorization: Bearer <token>` continua aceito como alternativa para clientes de API. O Swagger declara os dois esquemas (`cookieAuth` e `bearerAuth`); as rotas protegidas aceitam qualquer um.
- **Payload do JWT:** `{ id, role }`, com expiração de 7 dias. Não há refresh token.
- **Resposta de erro:** 401 para token ausente, inválido ou expirado; 403 quando o papel não é permitido.
- **Logout:** `POST /auth/logout` limpa o cookie no servidor. Um token já emitido continua válido até expirar, pois não há revogação.
- **CORS:** origens liberadas por `CORS_ORIGIN` (separadas por vírgula), com `credentials: true`, necessário para o navegador enviar o cookie (`withCredentials` no frontend). Como o cookie é `SameSite=Lax`, frontend e API devem ficar no mesmo site. Sem a variável, o padrão é `localhost:5173`, `localhost:3000` e `127.0.0.1:5173`.

### Matriz de acesso

| Recurso | Público | Cliente | Vendedor |
|---|:-:|:-:|:-:|
| Vitrine (`/produtos`), `/categorias`, `/bairros`, `/unidades-medida` | ✔ | ✔ | ✔ |
| Perfil público do produtor (`GET /vendedores/:id`) | ✔ | ✔ | ✔ |
| `POST /frete/calcular-rota` (simulação de frete, 30 req/min por IP) | ✔ | ✔ | ✔ |
| Listar avaliações por vendedor ou produto | ✔ | ✔ | ✔ |
| Registro, login e logout | ✔ | ✔ | ✔ |
| Recuperação de senha (`POST /auth/forgot-password` e `POST /auth/reset-password`) | ✔ | ✔ | ✔ |
| `/auth/me`, `/pessoa/cadastro`, `/pessoa/senha` | | ✔ | ✔ |
| Carrinho, checkout, histórico de compras | | ✔ | ✔ |
| Criar avaliação | | ✔ | ✔ |
| `/pessoa/frete` | | | ✔ |
| `/vendedor/produtos` (CRUD, ativar/desativar) | | | ✔ |
| `/vendedor/pedidos` (lista, detalhe, mudança de status e proposta de ajuste) | | | ✔ |
| `POST /vendas/:id/responder-ajuste` (só o cliente da compra) | | ✔ | ✔ |

---

## 8. Regras de negócio implementadas

### Cadastro e perfil
- CPF validado e normalizado para 11 dígitos; e-mail, CPF e CNPJ duplicados retornam 409.
- Senha com no mínimo 6 caracteres. O papel é definido no cadastro; o perfil `Seller` é criado automaticamente para vendedores.
- A troca de senha exige a senha atual correta.

### Recuperação de senha (VER-120, RF-18)
Fluxo público em `src/services/password-reset.service.ts`, consumido pelas telas `/esqueci-senha` e `/redefinir-senha` do frontend (VER-121):

1. **`POST /auth/forgot-password { email }`** responde sempre 200 com a mesma mensagem ("Se o e-mail estiver cadastrado, você receberá um link para redefinir a senha."), para não revelar quais e-mails existem. Conta inexistente ou desativada não gera nada.
2. Para conta ativa, em uma transação, os links abertos do usuário são invalidados (`used_at` preenchido) e um novo token é criado: `crypto.randomBytes(32)` em hexadecimal, gravado só como hash SHA-256 e válido por **30 minutos** (`PASSWORD_RESET_VALIDITY_MINUTES`).
3. Depois do commit, o e-mail `recuperacao-senha` (`src/emails/templates/password-reset.ts`) sai pela fila do `emailService.dispatch` com o link `APP_URL/redefinir-senha?token=<token>`, o prazo e o aviso para ignorar caso a pessoa não tenha pedido. **Sem `APP_URL`**, nenhum token é criado nem enviado; o erro vai para o log só com o `userId`, e a resposta não muda.
4. **`POST /auth/reset-password { token, new_password, confirm_password }`** (mesmas regras do `updatePasswordSchema`): o bcrypt (custo 10) é calculado antes, e a transação consome o token com um `UPDATE ... WHERE used_at IS NULL AND expires_at > agora RETURNING user_id`. Assim cada token vale uma única vez, mesmo com pedidos simultâneos. Em seguida grava a senha e invalida os demais links do usuário.
5. Token inexistente, expirado, já usado ou substituído por um pedido mais novo: 400 com a mesma mensagem ("Link inválido ou expirado. Solicite uma nova recuperação."). Senha curta ou confirmação diferente: 400 do Zod, sem gastar o token. Sucesso: 200, sem login automático.

- **Limites por IP:** `FORGOT_PASSWORD_RATE_LIMIT` (padrão 5 por hora) e `RESET_PASSWORD_RATE_LIMIT` (padrão 10 a cada 15 minutos), com 429 e `Retry-After`. Atrás de proxy, dependem de `TRUST_PROXY` com o número certo de proxies (ver *Limites por IP atrás de proxy*).
- **Limite por e-mail (VER-126):** o pedido do link também aceita até `FORGOT_PASSWORD_EMAIL_RATE_LIMIT` pedidos por hora para um mesmo e-mail (padrão 3), contado depois da validação do corpo, com o e-mail sem espaços e em minúsculas. Vale exista a conta ou não, então o 429 ("Muitos pedidos de recuperação para este e-mail...") não revela cadastro, e segura o envio em massa a um endereço mesmo com pedidos vindos de IPs diferentes. Como efeito colateral aceito, quem gastar o limite de um e-mail de terceiro atrasa a recuperação dele por até 1 hora.
- **Sigilo:** o token, o link e a senha nunca vão para log nem para resposta; o token viaja no corpo do `POST`, nunca na URL da API. As datas de comparação vêm do Node, não do relógio do banco.
- **Sessões abertas** continuam válidas após a troca, pois não há revogação de JWT (ver *Limitações conhecidas*).
- **Senha fora das consultas (VER-108):** a coluna `password` tem `select: false` na entidade `User`, então nenhuma consulta ou join devolve o hash por descuido. Só o login (`userRepository.findByEmailWithPassword`) e a troca de senha (`findByIdWithPassword`) pedem a coluna explicitamente.

### Catálogo
- A vitrine pública só lista produtos **ativos e com estoque maior que zero** (`disponivel=true` por padrão).
- Busca por nome ou descrição, sem diferenciar maiúsculas e minúsculas. Paginação com `page` e `limit` (padrão 12) e ordenação por `name`, `price` ou `created_at`.
- O detalhe de produto retorna 404 se estiver inativo ou sem estoque e inclui estatísticas de avaliação.
- O vendedor só edita, ativa ou desativa produtos do próprio perfil (403 caso contrário).
- **Exclusão:** o produto é removido do banco; se houver vendas vinculadas (`RESTRICT`), ele é apenas desativado e a API informa isso na resposta.
- **Upload da foto (VER-87, RF-25 e RNF-05):** a API não recebe o arquivo. O fluxo é:
  1. O front chama `POST /upload/presigned-url` (só VENDEDOR, 30 req/min por IP, `Cache-Control: no-store`) com `contentType` (`image/jpeg`, `image/png` ou `image/webp`), `size` (até 5 MB) e `filename` opcional, só informativo.
  2. `src/services/storage.service.ts` monta o cliente S3 da R2 (`region: "auto"`, endpoint `https://<R2_ACCOUNT_ID>.r2.cloudflarestorage.com`, checksum só `WHEN_REQUIRED`) e assina localmente um `PutObjectCommand` válido por 300 s, com `Content-Type` e `Content-Length` em `signableHeaders`. Assim a R2 recusa um envio com outro tipo ou tamanho.
  3. A chave é `products/<user_id>/<uuid>.<ext>`, gerada no servidor; o nome enviado nunca é usado. A resposta é `{ uploadUrl, fileUrl }`, com `fileUrl = R2_PUBLIC_URL + "/" + chave`.
  4. O navegador faz `PUT` direto na `uploadUrl` e grava a `fileUrl` em `image_url` pelos endpoints de produto que já existem.
  - Sem as variáveis `R2_*`, ou se a assinatura falhar, a rota responde 503 amigável; a API sobe e as demais rotas seguem normais. Nem as credenciais nem a `uploadUrl` (credencial temporária) vão para log ou resposta de erro.
  - O bucket precisa de CORS liberando `PUT` com o cabeçalho `Content-Type` para as origens do frontend, além de leitura pública. Isso é configurado no painel da Cloudflare.

### Carrinho e frete
- Um carrinho por usuário, criado sob demanda. O preço do item é atualizado ao adicionar ou alterar quantidade.
- Não aceita produto inativo, esgotado ou quantidade acima do estoque.
- O **frete é calculado por produtor** (VER-91) e soma o frete de cada vendedor distinto do carrinho, só na modalidade `ENTREGA`. Em `RETIRADA`, o frete é R$ 0,00.
  - **Produtor com origem configurada:** `taxa base + distância de condução em km × preço por km`, arredondado a 2 casas. A distância vem do OpenRouteService (perfil `driving-car`) entre a origem do produtor e o endereço do cliente, convertido em coordenadas pela geocodificação do próprio ORS. O endereço usado segue a regra da RF-40 (`hasDeliveryAddress`, em `src/schemas/address.schema.ts`): o estruturado completo (VER-63) ou, só para cadastros antigos sem nenhum campo estruturado, o texto livre `address`. Endereço parcial não é enviado ao ORS: o carrinho mostra `SEM_ENDERECO` e o checkout responde 400 antes de calcular o frete.
  - **Produtor sem origem:** vale a taxa fixa `fixed_shipping_rate` (reserva), sem chamar o ORS.
  - **Raio:** destino além de `max_delivery_radius_km` não permite Entrega; o sistema sugere a Retirada.
- **Uma única função de cálculo** (`ShippingService`, em `src/services/shipping.service.ts`) atende o carrinho, o checkout e o `POST /frete/calcular-rota`, então os valores não divergem.
- O carrinho **nunca trava por causa do frete**: se o endereço faltar, o destino estiver fora do raio ou o ORS falhar, ele abre com `shipping_status` (`SEM_ENDERECO`, `FORA_DO_RAIO` ou `INDISPONIVEL`) e `shipping_message`. O checkout recusa a Entrega nesses casos.
- **Integração com o OpenRouteService** (`src/services/routing.service.ts`): rota em `api.heigit.org/openrouteservice/v2` e geocodificação em `api.heigit.org/pelias/v1` (o `api.openrouteservice.org` foi desligado), com `ORS_BASE_URL` trocando só o domínio; chave só em `ORS_API_KEY`, enviada no cabeçalho `Authorization` (nunca na URL nem em log); tempo limite de 8 s; falhas (chave inválida, cota, serviço fora, tempo esgotado) viram `AppError` 503 com mensagem amigável, e rota impossível vira 422; cache em memória de 15 min para rotas e 1 h para geocodificação, para respeitar a cota gratuita (RNF-23). Os logs registram só o tipo da falha, sem endereço ou coordenadas. Na simulação por CEP, o ViaCEP informa antes a rua e a cidade, porque a busca do ORS só pelo CEP devolve o país inteiro. O bairro não é enviado na geocodificação, e a rota aceita origem e destino a até 5 km de uma estrada.
- A forma de pagamento preferida é salva no carrinho como texto, sem validação; quem confere se ela existe é o checkout.

### Checkout
Executado em uma única transação (`SaleService.checkout`):

1. Carrega o carrinho e rejeita carrinho vazio.
2. Define entrega (corpo ou carrinho) e pagamento (corpo, carrinho ou `Dinheiro` como padrão). A forma de pagamento é procurada em `payment_methods` pelo ID ou pela descrição; se não existir, responde 400 e a venda não é criada (VER-124). Em `ENTREGA`, exige o endereço completo do cliente (CEP, logradouro, número, cidade e UF); sem ele responde 400. Como o `address` é derivado dos campos estruturados, o texto livre só vale para clientes anteriores à VER-63 que não têm nenhum campo estruturado. Quem tem algum campo estruturado precisa do conjunto completo.
3. Para cada item, aplica `pessimistic_write` no produto, valida existência, status ativo e estoque, e decrementa o estoque.
4. Calcula subtotal, frete por produtor e total. O frete é calculado no servidor **antes** de abrir a transação, para a chamada ao OpenRouteService não segurar os bloqueios de estoque; dentro da transação, se o carrinho tiver mudado de produtores, a operação é recusada com 409. Entrega fora do raio de algum produtor é recusada com 400 antes de qualquer alteração.
5. Cria `Sale` (`ABERTA`, com `shipping_amount` e `shipping_distance_km`), a primeira entrada do histórico de status, `SaleProduct` com o preço unitário congelado e `Payment`.
6. Esvazia o carrinho. Qualquer falha desfaz tudo.
7. Depois do commit, dispara os e-mails de confirmação ao comprador e de novo pedido a cada produtor (ver *E-mails transacionais*).

### Pedidos
- O vendedor vê apenas pedidos que contêm produtos seus, com o subtotal da sua parte e o total do pedido. A lista indica `has_pending_adjustment`.
- O detalhe (`GET /vendedor/pedidos/:id`) traz só os itens do vendedor, os dados de contato e entrega do cliente (campos selecionados explicitamente, sem senha nem CPF), a forma de pagamento, a linha do tempo e a proposta pendente.
- O contador de pendentes conta os pedidos que pedem ação do vendedor: `ABERTA` e `EM_PREPARACAO`.

#### Máquina de estados

As regras ficam em `services/sale-status.ts`. Só vendedor com produto no pedido altera o status.

```mermaid
stateDiagram-v2
    [*] --> ABERTA: checkout
    ABERTA --> EM_PREPARACAO
    ABERTA --> FINALIZADA: compatibilidade
    EM_PREPARACAO --> A_CAMINHO: só Entrega
    EM_PREPARACAO --> FINALIZADA: só Retirada
    A_CAMINHO --> FINALIZADA
    ABERTA --> AGUARDANDO_APROVACAO_CLIENTE: proposta de ajuste
    EM_PREPARACAO --> AGUARDANDO_APROVACAO_CLIENTE: proposta de ajuste
    AGUARDANDO_APROVACAO_CLIENTE --> ABERTA: cliente aceita (status anterior)
    AGUARDANDO_APROVACAO_CLIENTE --> EM_PREPARACAO: cliente aceita (status anterior)
    AGUARDANDO_APROVACAO_CLIENTE --> CANCELADA: cliente recusa ou vendedor cancela
    ABERTA --> CANCELADA
    EM_PREPARACAO --> CANCELADA
    FINALIZADA --> [*]
    CANCELADA --> [*]
```

- Enviar o status atual não altera nada. Transição fora do diagrama devolve 400.
- `AGUARDANDO_APROVACAO_CLIENTE` só é alcançado pela proposta e só sai pela resposta do cliente ou pelo cancelamento do vendedor (que encerra a proposta como `RECUSADO`).
- Toda mudança grava uma entrada em `sale_status_history` com quem a fez.

#### Concorrência e estoque
- Mudança de status, proposta e resposta bloqueiam a linha do pedido (`pessimistic_write`) antes de ler o status. O lock é feito sem joins, porque o PostgreSQL não aceita `FOR UPDATE` no lado anulável de um `LEFT JOIN`; os itens são carregados depois.
- Isso serializa operações concorrentes no mesmo pedido: o estoque é devolvido **uma única vez** mesmo com cancelamentos simultâneos, e de duas respostas ao ajuste só a primeira vale (a outra recebe 409).
- Os produtos são bloqueados em ordem de ID para evitar deadlock.

#### Ajuste com consentimento (RF-56)
- **Proposta** (`POST /vendedor/pedidos/:id/propor-ajuste`): só em `ABERTA` ou `EM_PREPARACAO` e só nos itens do vendedor. Muda apenas a quantidade (o preço unitário da compra é mantido, RNF-08), sem remover item. Um aumento precisa caber no estoque. O pedido vai a `AGUARDANDO_APROVACAO_CLIENTE` e guarda o `previous_status`; total, pagamento e estoque **não mudam**.
- **Aceite** (`POST /vendas/:id/responder-ajuste` com `aceitar: true`): em uma transação, aplica as quantidades, acerta o estoque pela diferença (falta de estoque devolve 409), recalcula o `total_amount` mantendo o frete, atualiza o `Payment` e volta ao `previous_status`.
- **Recusa** (`aceitar: false`): cancela o **pedido inteiro**, inclusive em pedido com mais de um vendedor, e devolve o estoque de todos os itens.
- O cliente vê a proposta pendente em `pending_adjustment` no histórico de compras e no detalhe da compra. Pedido de outro cliente devolve 404, sem revelar que existe.
- Não há prazo para o cliente responder.

### E-mails transacionais

Enviados pelo SDK do Resend a partir de `src/services/email.service.ts` (VER-83), com os templates em `src/emails/`:

| Evento | Destinatário | Onde dispara |
|---|---|---|
| Boas-vindas | Novo usuário | `AuthService.register` |
| Recuperação de senha (link de uso único, válido por 30 minutos) | Usuário que pediu a recuperação | `PasswordResetService.requestReset` |
| Confirmação de pedido (itens, valores, pagamento e instruções de entrega ou retirada) | Comprador | `SaleService.checkout` |
| Novo pedido, só com os itens do produtor e o subtotal dele | Cada produtor do pedido | `SaleService.checkout` |
| Atualização de status | Comprador | `SaleService.updateSaleStatus`, só quando o status muda, e `SaleService.proposeAdjustment` ("Aguardando sua aprovação") |

- **Efeito colateral, nunca bloqueante:** o envio ocorre depois do commit da transação e sem esperar o Resend. O `send` não lança erro; falhas da API ou de rede vão para o log como `[Resend] Falha ao enviar o e-mail "<evento>" (saleId=...)`, com os IDs e sem o endereço do destinatário. O cadastro, o checkout e a mudança de status respondem normalmente.
- **Fila de envio:** `dispatch` coloca os e-mails em uma fila única do processo, que envia um por vez com `EMAIL_SEND_INTERVAL_MS` (padrão 500 ms, até 2 por segundo) entre eles. Assim um checkout com vários produtores, ou vários checkouts ao mesmo tempo, não estouram o limite por segundo do Resend. Uma falha não trava a fila.
- **Sem `RESEND_API_KEY`** (vazia, ausente ou apenas espaços, em desenvolvimento, testes e CI), nada é enviado; a API registra o aviso `[Resend] RESEND_API_KEY não configurada...` uma única vez, já na inicialização do servidor (`server.ts`, VER-125), facilitando diagnosticar chaves herdadas do ambiente (`dotenv` não sobrescreve variáveis já definidas no processo). Isso também preserva a cota gratuita (RNF-23).
- Os dados do usuário são escapados no HTML (`escapeHtml`). Cada e-mail tem versão HTML (tabelas e CSS inline, até 600 px) e texto puro.
- Na Retirada, o comprador recebe o nome da fazenda e o telefone de cada produtor, sem o endereço de origem. O e-mail do produtor é buscado à parte (`userRepository.findEmailContactsByIds`) e não entra na resposta do checkout.
- `EMAIL_FROM` define o remetente (domínio verificado no Resend) e `APP_URL`, opcional, os links dos botões. A resposta do próprio cliente à proposta de ajuste (`respondAdjustment`) não gera e-mail: só as mudanças feitas pelo vendedor avisam o cliente.
- **Limite no cadastro:** `POST /auth/register` aceita até `REGISTER_RATE_LIMIT` cadastros por hora por IP (padrão 10) e responde 429 acima disso, para que o cadastro não sirva para disparar boas-vindas a e-mails de terceiros. Atrás de proxy reverso, depende de `TRUST_PROXY` (ver *Limites por IP atrás de proxy*).

### Limites por IP atrás de proxy (VER-126)
- O `rateLimit` (`src/middlewares/rate-limit.middleware.ts`) conta por `req.ip` em janela fixa e em memória; a opção `keyGenerator` troca a chave (o pedido do link de recuperação também conta por e-mail).
- Homologação e produção passam por **Cloudflare → Traefik (Coolify) → API**. Cada proxy acrescenta ao `X-Forwarded-For` o IP de quem se conectou a ele, e o Express só pula os `TRUST_PROXY` últimos endereços. Por isso esses ambientes usam **`TRUST_PROXY=2`**.
- Com `TRUST_PROXY=1`, o `req.ip` vira o IP da borda da Cloudflare, que muda entre os pedidos: cada pedido abre um contador novo e nenhum limite por IP é alcançado (foi o bug da VER-126, com dezenas de e-mails de recuperação para o mesmo endereço). Sem `TRUST_PROXY`, todos os acessos contam no IP do Traefik.
- `TRUST_PROXY=2` só é seguro enquanto a API for acessada **apenas** pela Cloudflare: se a origem aceitar conexões diretas, um visitante consegue forjar o primeiro endereço do `X-Forwarded-For`. O `tests/rate-limit.test.ts` fixa esse comportamento.

### Chat
- As respostas de `/chats` e as mensagens trazem os participantes só com os campos públicos (VER-108): `customer` e `seller.user` com `id` e `name`, `seller` com `id`, `user_id` e `farm_name`, e `sender` com `id` e `name`. E-mail, CPF, telefone, CNPJ e senha nunca são enviados ao outro participante.
- A seleção fica centralizada em `chatRepository.withParticipants()` e `messageRepository.withSender()`, no mesmo padrão de `addSelect` do `product.repository`. Não use `relations: { customer: true }`, `relations: { sender: true }` nem `leftJoinAndSelect` nos usuários do chat. O `tests/chat-privacy.test.ts` falha se alguma dessas chaves voltar a aparecer.

### Avaliações
- Só o cliente dono da venda avalia, apenas vendas `FINALIZADA` e uma vez por venda.

### Perfil público do produtor (VER-71, RF-17)
- `GET /vendedores/:id` é público. O `:id` é o `sellers.id` (o mesmo de `product.seller.id` e de `GET /avaliacoes/vendedor/:sellerId`), não o `user_id`. O plural `/vendedores` é público; o singular `/vendedor/...` segue reservado ao painel autenticado.
- Resposta: `id`, `name`, `farm_name`, `description`, `member_since` (`sellers.created_at`), `location` (`neighborhood`, `city` e `state`), `rating` (`average` de 1 a 5 com uma casa decimal e `count`), `total_sales` e `products`.
- **Localização geral:** vem do endereço estruturado do usuário (`neighborhood_name`, `city` e `state`, VER-63); em cadastros legados, o bairro e a cidade caem para o `Neighborhood` vinculado. Logradouro, número, CEP, complemento e a origem do frete (latitude e longitude) não saem.
- **Reputação:** média e quantidade das avaliações das vendas que contêm produtos do vendedor, a mesma base de `GET /avaliacoes/vendedor/:sellerId` (`reviewRepository.getSellerRatingStats`). Sem avaliações, `{ average: 0, count: 0 }`.
- **Total de vendas:** vendas `FINALIZADA` distintas com algum produto do vendedor (`saleRepository.countFinalizedBySellerId`).
- **Produtos:** lista completa, sem paginação, só ativos e com estoque (mesma regra da vitrine), ordenada do mais novo para o mais antigo, com `average_rating` e `review_count` e sem `seller.user`. Para paginar, o frontend pode usar `GET /produtos?vendedorId=`.
- **Privacidade:** `sellerRepository.findPublicProfile` seleciona só os campos públicos com `addSelect`, no padrão da VER-108. Não use `relations: { user: true }` nem `leftJoinAndSelect` no usuário nessa consulta. O `tests/seller-public.test.ts` falha se e-mail, CPF, telefone, CNPJ, senha ou partes do endereço completo aparecerem.
- Vendedor inexistente ou com a conta desativada (`users.is_active = false`) responde 404 "Vendedor não encontrado."; `:id` que não seja UUID responde 400.

---

## 9. Tratamento de erros e observabilidade

| Situação | Resposta |
|---|---|
| `AppError` (regra de negócio) | Status do erro (400, 401, 403, 404, 409) com `{ success: false, message, errors? }` |
| `ZodError` (validação) | 400 com `message` e `errors: [{ field, message }]` |
| Erro inesperado | 500 com mensagem genérica; o stack trace vai apenas para o log |

- A validação roda em dois estilos: o middleware `validate(schema)` (auth e pessoa) e `schema.parse` dentro dos controllers (produtos, carrinho, vendas, avaliações). Em ambos, o `ZodError` cai no `errorHandler`.
- `loggingMiddleware` registra cada requisição como `[HTTP] MÉTODO URL STATUS - Nms`, com cor por faixa de status.

### Saúde e monitoramento

| Rota | Uso | Resposta |
|---|---|---|
| `GET /health` | Liveness: o processo está de pé. Não consulta o banco. | `200` com `{ status: "ok", uptime }` |
| `GET /ready` | Readiness: a API consegue atender, o que inclui o banco. | `200` com `{ status: "ready", database: "up" }`, ou `503` com `{ status: "unavailable", database: "down" }` |

O `HEALTHCHECK` do `Dockerfile` consulta `/ready`, e o `monitoring.yml` faz o mesmo em cada ambiente; se a API ou o banco ficarem fora do ar, o workflow falha e o GitHub notifica os responsáveis. O agendamento a cada 15 minutos está desativado desde o encerramento de 12/2026 (ambientes desligados) e pode ser reativado no próprio workflow.

---

## 10. Diretrizes arquiteturais

1. **Separação de responsabilidades:** controllers sem regra de negócio nem queries; services com as regras; repositories como único acesso ao TypeORM.
2. **Transações:** operações que alteram várias tabelas ou o estoque usam `DataSource.transaction` com lock pessimista.
3. **Type safety:** `any` é vetado; DTOs vêm dos schemas Zod.
4. **Idioma:** domínio e rotas em português (`/produtos`, `/carrinho`); código e mensagens de erro em português do Brasil.
5. **Segredos:** nada de credenciais no código; tudo via `.env`.
6. **Qualidade:** `npm run check` (`tsc --noEmit` + Biome com `--error-on-warnings`) e `npm test` (testes de integração) devem passar antes de abrir PR; o CI repete as duas verificações e bloqueia o merge se falharem. O hook `pre-commit` roda o Biome em `src/` e o `commit-msg` valida o padrão de commits.
7. **Swagger sempre em dia:** todo endpoint novo ou alterado é documentado em `src/config/swagger.ts`. O teste `tests/swagger.test.ts` valida o documento OpenAPI, confere que `/docs` e `/docs.json` respondem (e que `/api-docs` não existe) e **falha se alguma rota existente ficar sem documentação** ou se o Swagger citar uma rota que não existe mais.

---

## 11. Limitações conhecidas

- **Sem refresh token** e sem revogação de token no logout. Pelo mesmo motivo, redefinir a senha (VER-120) não encerra as sessões já abertas.
- **Frete por bairro** está modelado, mas sem API.
- **Upload de imagens (VER-87):** a R2 não confere o conteúdo real dos bytes, só o tipo declarado e assinado. O `image_url` do produto ainda aceita qualquer URL, e arquivos órfãos (envio sem salvar o produto, ou foto trocada) ficam no bucket; uma regra de ciclo de vida fica para depois. O limite por minuto usa `req.ip`, então atrás do Coolify depende de `TRUST_PROXY` definida no ambiente (VER-83).
- **`cart_items`:** a entidade `CartItem` declara `UNIQUE (cart_id, product_id)`, mas a constraint não existe no banco (a `InitialSchema` não a cria). O `migration:generate` sempre a propõe; ela não entrou na migration da VER-95 por estar fora do escopo.
- **`DB_*` e `JWT_SECRET`** usam `process.env` sem validação de presença na inicialização; valores ausentes só falham em tempo de execução. Em `server.ts`, uma falha ao conectar no banco apenas registra o erro, sem encerrar o processo.

---

## 12. Setup local e execução

### Pré-requisitos
- Node.js 22 ou superior (o CI e a imagem Docker usam o Node 26)
- PostgreSQL local ou em container

### Passos
```bash
cp .env.example .env     # ajuste DB_*, JWT_SECRET e CORS_ORIGIN
npm install
npm run migration:run
npm run seed
npm run dev              # http://localhost:3000
```

Documentação interativa: `http://localhost:3000/docs` (especificação OpenAPI em `http://localhost:3000/docs.json`).

### Produção com Docker
O `Dockerfile` compila o TypeScript no estágio `builder` e copia apenas `dist/` e as dependências de produção para o estágio `runner`. O `entrypoint.sh` executa `migration:run` antes de iniciar `node dist/server.js`. O seed **não** roda automaticamente: execute `npm run seed` uma vez em cada ambiente novo. As formas de pagamento são a exceção: a migration `SeedPaymentMethods` já as insere (VER-124).

### Ambientes

| Ambiente | Branch | API | Documentação (Swagger) | Saúde |
|---|---|---|---|---|
| Homologação | `main` | `API_BASE_URL` do Environment `homologacao` | `/docs` | `/ready` |
| Produção | `prod` | `API_BASE_URL` do Environment `producao` | `/docs` | `/ready` |

O merge na `main` publica e implanta a homologação; o merge na `prod` faz o mesmo na produção. Os dois só ocorrem com o CI verde. A imagem não carrega configuração de ambiente: banco, segredos e CORS vêm das variáveis do servidor de cada ambiente. Os detalhes estão em [CICD.md](CICD.md).

> Os ambientes do segundo semestre de 2026 (`api-verdear-dev.pedmesa.com.br` e `api-verdear.pedmesa.com.br`) foram desligados no encerramento, e as chaves dos serviços externos usadas neles foram revogadas.

---

## 13. Fluxo de trabalho

Branches seguem o GitLab Flow (`main` como fonte única; ramos de ambiente recebem código somente a partir do `main`), descrito em [GITFLOW.md](GITFLOW.md), e cada branch usa o ID da própria tarefa (`<tipo>/VER-<ID>-<descricao-curta-em-portugues>`). Commits seguem Conventional Commits, em português, com o mesmo ID e até 100 caracteres (`feat(modulo): [VER-105] cria validacao de pagamento`). O fluxo opcional de trabalho com agentes de IA está em `.agents/README.md` (configuração) e `.agents/AGENTS.md` (protocolo). O Pull Request precisa de revisão por pares (os responsáveis ficam no arquivo `CODEOWNERS`, vazio desde o encerramento de 2026 até o novo grupo cadastrar os seus) e do CI verde (Qualidade, Testes e Commits, descritos em [CICD.md](CICD.md)). O andamento das tarefas está em [ANDAMENTO.md](ANDAMENTO.md).
