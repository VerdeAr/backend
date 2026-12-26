# VerdeAr — Backend

> Do campo à sua mesa — produtos orgânicos e da agricultura familiar, com quem produz de verdade.

API RESTful do **VerdeAr**, um marketplace que conecta produtores familiares e orgânicos diretamente a consumidores conscientes. Este repositório substitui a camada de backend do monolito legado [`VerdeAr/Verdear`](https://github.com/VerdeAr/Verdear). O frontend consumidor é o repositório [`VerdeAr/frontend`](https://github.com/VerdeAr/frontend).

## Funcionalidades

> [!NOTE]
> **Situação em 26/12/2026:** o desenvolvimento do segundo semestre de 2026 foi encerrado, e os ambientes publicados foram desligados. Todo o código está na `main`. O resumo do que foi entregue e os próximos passos para o próximo grupo estão em [docs/ANDAMENTO.md](docs/ANDAMENTO.md).

- **Autenticação e perfis:** cadastro de Cliente ou Vendedor (produtor rural), senhas com bcrypt, sessão via JWT em cookie HTTP-Only, endereço estruturado com CEP e recuperação de senha por e-mail com link de uso único.
- **Catálogo:** produtos, categorias e unidades de medida; busca pública paginada e CRUD restrito ao vendedor, com controle de estoque e status ativo/inativo (produto com vendas é desativado em vez de excluído) e upload de imagens direto para a Cloudflare R2 por URL assinada.
- **Carrinho persistente e frete:** carrinho salvo no banco; frete por distância de condução com o OpenRouteService (taxa base + km, com raio máximo) ou taxa fixa para quem não configurou a origem, somado por produtor na modalidade Entrega.
- **Checkout transacional (ACID):** venda, itens e pagamento em uma transação, com decremento de estoque e estorno no cancelamento.
- **Pedidos do vendedor:** cada vendedor vê e gerencia apenas os pedidos que contêm seus produtos, com página de detalhe, linha do tempo de status e o fluxo Recebido → Em Preparação → A Caminho → Concluído.
- **Ajuste com consentimento:** o vendedor propõe ajuste de quantidade ou pesagem e o cliente aceita ou recusa; não há alteração unilateral.
- **Avaliações:** nota de 1 a 5 e comentário opcional, apenas para pedidos finalizados.
- **Perfil público do produtor:** fazenda, tempo na plataforma, localização geral, reputação, total de vendas e produtos ativos, sem dados pessoais.
- **Chat em tempo real:** conversas entre cliente e vendedor com Socket.io, indicador de digitação e confirmação de leitura.
- **E-mails transacionais:** boas-vindas, confirmação de pedido, novo pedido para o vendedor, atualização de status e recuperação de senha, pelo Resend.
- **Documentação OpenAPI/Swagger** de todos os endpoints.

## Stack

| Camada | Tecnologia |
|---|---|
| Runtime | Node.js 26 + npm |
| Linguagem | TypeScript (strict) |
| Framework HTTP | Express 5 |
| Banco de dados | PostgreSQL |
| ORM | TypeORM (migrations versionadas) |
| Autenticação | JWT + bcrypt (cookie-parser) |
| Validação | Zod (DTOs inferidos com `z.infer`) |
| Documentação | swagger-ui-express (OpenAPI 3.0) |
| Qualidade | Biome |
| Testes | Vitest + Supertest, com PostgreSQL de testes em contêiner |
| Git hooks | Husky + Commitlint (Conventional Commits) |
| Container | Docker multi-stage (Node Alpine) |
| CI/CD | GitHub Actions, imagem no GHCR e Dependabot |

## Pré-requisitos

- Node.js 22 ou superior (o CI e a imagem Docker usam o Node 26)
- PostgreSQL rodando localmente ou em container

## Ambientes

O projeto usa dois ambientes, cada um ligado a uma branch:

| Ambiente | Branch | O que é publicado |
|---|---|---|
| **Homologação** | `main` | A API, com o Swagger em `/docs` e a saúde em `/ready` |
| **Produção** | `prod` | O mesmo, depois de validado na homologação |

> [!IMPORTANT]
> **Ambientes desligados.** Os ambientes do segundo semestre de 2026 (`api-verdear-dev.pedmesa.com.br` e `api-verdear.pedmesa.com.br`) foram desligados no encerramento, e as chaves de OpenRouteService, Resend e Cloudflare R2 usadas neles foram revogadas. Para publicar de novo, o grupo precisa provisionar servidor, banco e chaves próprias e configurar os GitHub Environments, conforme [docs/CICD.md](docs/CICD.md).

Com os ambientes configurados, o GitHub lista cada um em **Deployments**, na lateral da página do repositório, com o endereço e a data do último deploy.

## Como executar

```bash
# 1. Variáveis de ambiente
cp .env.example .env

# 2. Dependências
npm install

# 3. Migrations e dados iniciais
npm run migration:run
npm run seed

# 4. Servidor em modo desenvolvimento (http://localhost:3000)
npm run dev
```

Documentação interativa:

- Swagger UI: `http://localhost:3000/docs`
- OpenAPI JSON: `http://localhost:3000/docs.json`

### Variáveis de ambiente

| Variável | Descrição | Padrão do `.env.example` |
|---|---|---|
| `PORT` | Porta da API | `3000` |
| `DB_HOST` | Host do PostgreSQL | `localhost` |
| `DB_PORT` | Porta do PostgreSQL | `5432` |
| `DB_USER` | Usuário do banco | `postgres` |
| `DB_PASS` | Senha do banco | `postgres` |
| `DB_NAME` | Nome do banco | `verdear` |
| `JWT_SECRET` | Segredo de assinatura dos tokens | `default_secret` |
| `CORS_ORIGIN` | Origens permitidas, separadas por vírgula | `http://localhost:5173` |
| `ORS_API_KEY` | Chave do OpenRouteService para o frete por km (VER-91), criada em https://account.heigit.org. Sem ela, `POST /frete/calcular-rota` responde 503 e os vendedores sem origem seguem na taxa fixa | vazia |
| `ORS_BASE_URL` | Opcional. Troca o domínio do OpenRouteService | `https://api.heigit.org` |
| `ORS_TIMEOUT_MS` | Opcional. Tempo limite da chamada ao OpenRouteService, em ms | `8000` |
| `SHIPPING_ROUTE_RATE_LIMIT` | Opcional. Simulações de frete por minuto por IP em `POST /frete/calcular-rota` | `30` |
| `RESEND_API_KEY` | Chave do Resend para os e-mails transacionais (VER-83, VER-125). Vazia (ou só espaços): nenhum e-mail é enviado, a API exibe aviso na inicialização e segue normal | vazia |
| `EMAIL_FROM` | Remetente dos e-mails; precisa ser de um domínio verificado no Resend | `VerdeAr <onboarding@resend.dev>` |
| `APP_URL` | Endereço do frontend usado nos botões dos e-mails e no link de recuperação de senha (ex.: `https://app.seudominio.com`). Sem ela, os e-mails saem sem botão e **o link de recuperação não é enviado**; obrigatória em homologação e produção | não definida |
| `EMAIL_SEND_INTERVAL_MS` | Opcional. Intervalo mínimo entre e-mails, para respeitar o limite por segundo do Resend | `500` |
| `REGISTER_RATE_LIMIT` | Opcional. Cadastros por hora por IP em `POST /auth/register` | `10` |
| `FORGOT_PASSWORD_RATE_LIMIT` | Opcional. Pedidos de link de recuperação por hora por IP em `POST /auth/forgot-password` | `5` |
| `FORGOT_PASSWORD_EMAIL_RATE_LIMIT` | Opcional. Pedidos de link de recuperação por hora para um mesmo e-mail em `POST /auth/forgot-password` (VER-126) | `3` |
| `RESET_PASSWORD_RATE_LIMIT` | Opcional. Tentativas de troca de senha a cada 15 minutos por IP em `POST /auth/reset-password` | `10` |
| `TRUST_PROXY` | Opcional. Número de proxies reversos à frente da API, para os limites por IP usarem o IP do visitante. Conte todos os proxies do caminho: na hospedagem usada em 2026 eram **`2`** (Cloudflare + Traefik do Coolify); um valor menor que o real faz os limites contarem o IP do proxy, e eles deixam de valer (VER-126). Sem definir no acesso direto local | não definida |
| `R2_ACCOUNT_ID` | ID da conta Cloudflare da R2 (upload de imagens, VER-87) | vazio |
| `R2_ACCESS_KEY_ID` | Access Key ID do token da R2 | vazio |
| `R2_SECRET_ACCESS_KEY` | Secret Access Key do token da R2 (nunca versionar) | vazio |
| `R2_BUCKET` | Nome do bucket de imagens | vazio |
| `R2_PUBLIC_URL` | URL pública do bucket, sem barra no final | vazio |
| `UPLOAD_RATE_LIMIT` | Opcional: pedidos de URL de upload por minuto por IP | `30` |

> Nunca comite o `.env`. Troque `JWT_SECRET` em qualquer ambiente que não seja local.
> Sem as variáveis `R2_*`, só o `POST /upload/presigned-url` fica indisponível (503); o resto da API funciona.
> O `dotenv` não sobrescreve variáveis já definidas no ambiente do sistema/terminal, e o `npm run dev` (`tsx watch`) não observa alterações no `.env` (reinicie o processo manualmente após editá-lo). Ao testar localmente sem envio de e-mail (`RESEND_API_KEY=""`), confira que o aviso `[Resend] RESEND_API_KEY não configurada...` aparece na inicialização e que `VITE_API_BASEURL` do frontend aponta para `http://localhost:3000`.

### Seed

`npm run seed` insere (de forma idempotente) os dados essenciais:

- **Categorias:** Hortifrúti, Laticínios, Grãos, Pães e Massas, Temperos, Bebidas, Doces, Carnes e Ovos
- **Unidades de medida:** kg, g, L, ml, un, dz, pct, cx
- **Formas de pagamento:** Cartão, PIX, Dinheiro, Boleto (também inseridas pelo `migration:run`, porque o checkout depende delas)
- **Bairros:** Centro, Jardim Progresso, Vila Nova, Jardim Primavera, Vila Santa Terezinha e Zona Rural (Cornélio Procópio)

## Scripts

| Script | Descrição |
|---|---|
| `npm run dev` | Servidor com hot reload (`tsx watch`) |
| `npm run build` | Compila TypeScript para `dist/` |
| `npm start` | Executa a build (`node dist/server.js`) |
| `npm run check` | Type check (código e testes) + Biome com `--error-on-warnings` |
| `npm test` | Executa os testes de integração (exige o banco de testes) |
| `npm run test:watch` | Testes em modo observação |
| `npm run lint` | Biome |
| `npm run migration:generate` | Gera migration a partir das entidades |
| `npm run migration:run` | Aplica migrations pendentes |
| `npm run migration:revert` | Reverte a última migration |
| `npm run migration:run:prod` | Aplica migrations sobre `dist/` |
| `npm run seed` | Popula dados essenciais |

## Testes

Os testes são de integração: sobem a API (sem `listen`) e fazem requisições reais com Supertest contra um PostgreSQL de testes. Cobrem o caminho feliz do fluxo principal (cadastro, login, produto, carrinho, checkout, finalização e avaliação), erros importantes (carrinho vazio, estoque, permissões, avaliação duplicada, cancelamento), os endpoints de saúde e a consistência do Swagger com as rotas.

### Pré-requisito

Apenas o **Docker**. O PostgreSQL de testes roda em um contêiner (`docker-compose.test.yml`), então **não é preciso instalar o PostgreSQL** na máquina.

### Passo a passo

```bash
# 1. Variáveis dos testes (arquivo não versionado)
cp .env.test.example .env.test

# 2. Banco de testes descartável (porta 5433, dados em memória)
docker compose -f docker-compose.test.yml up -d --wait

# 3. Testes
npm test

# 4. Ao terminar (opcional)
docker compose -f docker-compose.test.yml down
```

### Como funciona

- Antes da suíte, as migrations e o seed rodam automaticamente no banco de testes.
- **Trava de segurança:** os testes só executam se `DB_NAME` terminar em `_test`. Isso impede rodar por engano contra o banco de homologação ou de produção.
- Cada teste cria usuários e produtos com dados únicos (CPF, CNPJ e e-mail gerados), então a suíte pode rodar várias vezes seguidas sem limpar o banco.
- Os arquivos rodam em sequência, porque compartilham o mesmo banco.
- No CI, as variáveis `DB_*` e `JWT_SECRET` vêm do ambiente do workflow e o `.env.test` não é necessário.

## Docker

```bash
docker build -t verdear-backend .
docker run -p 3000:3000 --env-file .env verdear-backend
```

O `entrypoint.sh` executa as migrations automaticamente antes de iniciar o servidor. O `DB_HOST` precisa ser alcançável de dentro do container. A imagem tem um `HEALTHCHECK` que consulta `/ready`.

## CI/CD

Os workflows ficam em `.github/workflows/`:

| Workflow | O que faz |
|---|---|
| `ci.yml` | Em todo Pull Request para `main` ou `prod`: **Qualidade** (`npm run check` e `npm run build`), **Testes** (integração com PostgreSQL) e **Commits** (Commitlint do PR) |
| `deploy.yml` | Push na `main` (homologação) ou na `prod` (produção): roda o CI, publica a imagem no GHCR, implanta (`webhook` ou `ssh`) e confere `/ready` |
| `monitoring.yml` | Consulta `/ready` de cada ambiente. Hoje roda só manualmente; o agendamento a cada 15 minutos foi desativado junto com os ambientes e pode ser reativado no próprio arquivo |

O Dependabot abre PRs de atualização de npm, GitHub Actions e Docker. A configuração dos Environments, as variáveis, o rollback e os problemas comuns estão em [docs/CICD.md](docs/CICD.md).

## Estrutura do projeto

```
src/
├── config/         # Conexão TypeORM, Swagger e CORS
├── controllers/    # Recebem a requisição, delegam aos services e respondem
├── entities/       # Entidades TypeORM (tabelas PostgreSQL)
├── errors/         # AppError e erros customizados
├── middlewares/    # Auth JWT, guards de papel, validação Zod, logging, errorHandler
├── migrations/     # Migrations do TypeORM
├── repositories/   # Acesso a dados e queries especializadas
├── routes/         # Definição das rotas HTTP
├── schemas/        # Schemas Zod e DTOs
├── seeds/          # Dados iniciais
├── services/       # Regras de negócio e transações
└── types/          # Extensões de tipos globais
```

Fluxo de uma requisição: `Route → Middleware (Auth/Zod) → Controller → Service → Repository → Entities`.

### Diretrizes

- Controllers não têm regra de negócio nem acessam o banco; services concentram as regras; repositories são o único ponto de acesso ao TypeORM.
- Operações que alteram várias tabelas usam `DataSource.transaction`.
- `any` é proibido; tipos de entrada/saída vêm dos schemas Zod.
- Erros de validação retornam 400 com os campos inválidos; erros de negócio usam `AppError` (400, 401, 403, 404, 409); erros inesperados retornam 500 sem stack trace.

## Endpoints (prefixos)

Detalhes de parâmetros e respostas estão no Swagger.

| Prefixo | Recurso | Acesso |
|---|---|---|
| `/auth` | Login, registro, sessão e recuperação de senha (`/auth/me` exige token) | Público / Logado |
| `/pessoa` | Dados do usuário, endereço, senha e configuração de frete | Logado (frete: Vendedor) |
| `/bairros` | Bairros | Público |
| `/produtos` | Vitrine: listagem e detalhe | Público |
| `/categorias` | Categorias | Público |
| `/unidades-medida` | Unidades de medida | Público |
| `/vendedores/:id` | Perfil público do produtor (o `id` é o `sellers.id`) | Público |
| `/vendedor/produtos` | Catálogo do vendedor (CRUD) | Vendedor |
| `/vendedor/pedidos` | Pedidos do vendedor: lista, detalhe, mudança de status e proposta de ajuste | Vendedor |
| `/carrinho` | Carrinho persistente | Logado |
| `/vendas` | Checkout, histórico de compras e resposta ao ajuste | Logado (alterar status: Vendedor) |
| `/avaliacoes` | Avaliações: criação e listagem por produto ou por vendedor | Criar: Logado; listar: Público |
| `/chats` | Conversas e mensagens (o tempo real usa Socket.io) | Logado |
| `/frete/calcular-rota` | Simulação de frete por distância para um vendedor | Público (com limite por IP) |
| `/upload/presigned-url` | URL assinada para enviar a imagem do produto à Cloudflare R2 | Vendedor |
| `/health` | Liveness: confirma que o processo responde, sem consultar o banco | Público |
| `/ready` | Readiness: confere o banco (200 com banco no ar, 503 sem banco) | Público |

Rotas autenticadas leem o token do cookie `token` (HTTP-Only); o cabeçalho `Authorization: Bearer <token>` continua aceito para clientes de API.

## Regras de negócio principais

As regras completas (RN-01 a RN-53) estão no Notion, na página *Regras de Negócio & Glossário*. Resumo:

- CPF e e-mail são únicos; o perfil (Cliente ou Vendedor) não muda após o cadastro.
- Apenas vendedores gerenciam produtos, frete fixo e pedidos, e somente os próprios.
- Estoque nunca é negativo; produtos inativos não aparecem na vitrine nem entram no carrinho.
- O preço é gravado no momento da compra; frete só é cobrado na modalidade **Entrega** (em **Retirada** é R$ 0,00).
- Pedidos nascem como `ABERTA` e só o vendedor os avança: `EM_PREPARACAO`, `A_CAMINHO` (só na Entrega) e `FINALIZADA`, ou `CANCELADA`. `FINALIZADA` e `CANCELADA` são terminais, e cancelar devolve o estoque.
- O vendedor pode propor ajuste de quantidade ou pesagem em pedidos `ABERTA` ou `EM_PREPARACAO`. O pedido fica `AGUARDANDO_APROVACAO_CLIENTE` até o cliente responder: aceitar aplica os novos valores e volta ao status anterior; recusar cancela o pedido.
- Só pedidos finalizados podem ser avaliados, uma vez, com nota de 1 a 5.

## Fluxo de contribuição

- **Branches:** GitLab Flow. Crie `<tipo>/VER-<ID>-<descricao-curta-em-portugues>` a partir de `main` (ex.: `feat/VER-105-validacao-pagamento`), usando o ID da própria tarefa; o código flui de `main` para os ramos de ambiente (ex.: `prod`). Ver [docs/GITFLOW.md](docs/GITFLOW.md).
- **Commits:** Conventional Commits com o ID da subtarefa do Jira, validados pelo Commitlint:
  ```
  feat(modulo): [VER-105] descricao concisa da alteracao
  ```
  Redigidos em português, no imperativo, com no máximo 100 caracteres. Prefixos: `feat`, `fix`, `refactor`, `chore`, `docs`, `test`.
- **Pull Request:** revisado por pares e com o CI verde (Qualidade, Testes e Commits). Rode `npm run check` e `npm test` localmente antes de abrir o PR. O `CODEOWNERS` está vazio desde o encerramento de 2026: cadastre nele os revisores do novo grupo.
- **Agentes de IA (opcional):** o fluxo com agentes usado no projeto (protocolo, plano por tarefa e conectores MCP com Jira, GitHub e Notion) está em [.agents/README.md](.agents/README.md).
- **Segurança:** nunca comite tokens, senhas ou URLs fixas; use o `.env`.
- **Definition of Done:** critérios de aceite do Jira atendidos, commits no padrão, sem credenciais expostas, testes validados pelo QA com evidências, subtarefas concluídas e PR aprovado.

## Documentação adicional

- [docs/ARQUITETURA.md](docs/ARQUITETURA.md) — arquitetura, modelo de dados, regras implementadas e limitações conhecidas
- [docs/REQUISITOS.md](docs/REQUISITOS.md) — requisitos funcionais e não funcionais, com o estado de cada um
- [docs/ANDAMENTO.md](docs/ANDAMENTO.md) — resumo do que foi entregue e próximos passos sugeridos
- [.agents/README.md](.agents/README.md) — desenvolvimento com agentes de IA (opcional)
- [docs/GITFLOW.md](docs/GITFLOW.md) — fluxo de versionamento
- [docs/CICD.md](docs/CICD.md) — pipelines de CI, deploy e monitoramento, e como configurar o GitHub
