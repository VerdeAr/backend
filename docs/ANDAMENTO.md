# Andamento do Projeto — Backend

Retrato do que já foi entregue, do que está em andamento e do que está planejado para a API do VerdeAr.

- **Fonte:** projeto `VER` no Jira, cruzado com o `main` do repositório.
- **Posição:** 04/11/2026.
- **Atualização:** manual. Ao concluir uma tarefa, mova a linha de seção e ajuste `ARQUITETURA.md` e `README.md` (ver `.agents/AGENTS.md`).

Legenda dos status do Jira: **Feito**, **Revisão** (code review), **Fazendo**, **A fazer**.

---

## 1. Resumo

| Épico | Status | Observação |
|---|---|---|
| VER-46 — Validações Iniciais | Feito | Levantamento de fluxos e validação das funcionalidades básicas. |
| VER-36 — Migração | Feito | Backend migrado do monolito para API REST independente. |
| VER-47 — Funcionalidades Finais e Qualidade | A fazer no Jira | 14 tarefas: 1 concluída (VER-17), 4 em andamento (VER-58, VER-62, VER-74 e VER-78) e 9 por iniciar. Destas, VER-51, VER-66 e VER-90 já têm subtarefas entregues ou em andamento. O bug VER-108 (dados sensíveis no chat) está em revisão. |

---

## 2. Implementado

### Migração do monolito (VER-36, épico concluído)

| Tarefa | Entrega |
|---|---|
| VER-37 | Modelagem TypeORM de todas as entidades, migrations, seeds e interceptores. |
| VER-38 | Login JWT, registro (Cliente e Vendedor), perfil e configuração de frete. |
| VER-39 | Home pública, categorias, busca e CRUD de produtos pelo produtor rural. |
| VER-40 | Carrinho persistente, cálculo de frete e seleção de pagamento. |
| VER-41 | Venda transacional ACID, baixa de estoque e painel de pedidos. |
| VER-44 | Auditoria de type safety, testes integrados, Swagger e arquivamento do legado. |
| VER-45 | Dockerfile e deploy dos servidores de backend e frontend. |

### Já mergeadas no `main` (épico VER-47)

| Subtarefa | Entrega | Tarefa |
|---|---|---|
| VER-67 | `GET /produtos/:id` enriquecido com métricas de avaliação | VER-66 — Páginas de detalhe do produto (PDP) |
| VER-75 | `cookie-parser`, cookie `Set-Cookie` seguro e rota de logout | VER-74 — Cookies HTTP-Only |
| VER-79 | Regras de negócio e endpoints do módulo de avaliações (`/avaliacoes`) | VER-78 — Avaliação pós-venda |
| VER-59 | Servidor Socket.io, handshake com JWT, persistência de mensagens e endpoints REST em `/chats` | VER-58 — Mensagens e chat |

### CI/CD e testes automatizados (VER-17, concluída)

| Subtarefa | Entrega | Repositório |
|---|---|---|
| VER-98 | Endpoints `/health` e `/ready`, saída em falha de banco e `HEALTHCHECK` | Backend |
| VER-99 | Testes de integração do fluxo principal com Vitest e Supertest | Backend |
| VER-100 | Pipeline `ci.yml` e Dependabot | Backend |
| VER-101 | Swagger atualizado e rota única `/docs` | Backend |
| VER-102 | Pipelines `deploy.yml` e `monitoring.yml` e `docs/CICD.md` | Backend |
| VER-103 | Testes unitários e de componentes com Vitest e Testing Library | Frontend |
| VER-104 | Teste E2E do caminho feliz de compra com Playwright | Frontend |
| VER-105 | Workflows de CI, deploy e monitoramento, Dependabot e `docs/CICD.md` | Frontend |
| VER-106 | QA: pipelines, deploy nos dois ambientes, monitoramento e Swagger | Os dois |
| VER-107 | Documentação: README, Arquitetura, Requisitos, Andamento, `.agents` e Notion | Os dois |

Resultado: os ambientes de **homologação** e **produção** estão no ar, com deploy automático depois do CI verde e monitoramento de `/ready` a cada 15 minutos (ver [CICD.md](CICD.md)). O E2E do frontend roda contra a `main` deste repositório, então uma mudança incompatível em uma resposta da API pode quebrá-lo.

---

## 3. Em andamento

| Tarefa | Status | Backend | Frontend | QA |
|---|---|---|---|---|
| VER-58 — Mensagens e chat com WebSocket (Socket.io) | Fazendo | VER-59 Feito (no `main`) | VER-60 Feito | VER-61 **Fazendo** |
| VER-82 — E-mails transacionais com Resend | Feito | VER-83 Feito (no `main`); VER-125 **Revisão** (correção CT-13: `.trim()` em `RESEND_API_KEY`, aviso de chave ausente já no boot em `server.ts`, blindagem do setup de testes e documentação de precedência do `dotenv` / `VITE_API_BASEURL`) | VER-84 Feito (no `main`) | VER-85 Feito |
| VER-62 — Endereços com CEP e autopreenchimento | Fazendo | VER-63 **Revisão** (migration de endereço estruturado e normalização de CEP) | VER-64 **Revisão** | VER-65 A fazer |
| VER-74 — Blindagem de autenticação com cookies HTTP-Only | Fazendo | VER-75 Feito (no `main`) | VER-76 Feito | VER-77 **Fazendo** |
| VER-78 — Avaliação pós-venda | Fazendo | VER-79 Feito (no `main`) | VER-80 Feito | VER-81 A fazer |
| VER-90 — Frete dinâmico com OpenRouteService e Leaflet | A fazer (a tarefa; as subtarefas já começaram) | VER-91 Feito (no `main`: frete por km com OpenRouteService, `POST /frete/calcular-rota`, frete gravado no pedido e testes com a API simulada; endereços atualizados para `api.heigit.org` e busca por CEP via ViaCEP, validados com chave real) | VER-92 **Fazendo** | VER-93 A fazer |
| VER-66 — PDP | A fazer (o Jira não atualizou a tarefa) | VER-67 Feito (no `main`) | VER-68 Feito | VER-69 A fazer |
| VER-115 — Recuperação de senha | A fazer (a tarefa; as subtarefas já começaram) | VER-120 **Revisão** (branch `feat/VER-120-recuperacao-senha`: tabela `password_reset_tokens`, `POST /auth/forgot-password` e `POST /auth/reset-password` com token de uso único de 30 minutos, e-mail de recuperação, limites por IP e testes) | VER-121 **Revisão** (PR #51 do frontend) | — |
| VER-51 — Data loaders do React Router | Fazendo | VER-52 **Revisão** (suporte a aliases de query e sanitização de vazios) | VER-53 Feito | VER-54 A fazer |
| VER-86 — Imagens na Cloudflare R2 | A fazer (a tarefa; o backend já começou) | VER-87 **Fazendo** (branch `feat/VER-87-upload-imagens-r2`: cliente S3 da R2, `POST /upload/presigned-url` com tipo e tamanho assinados, 503 sem configuração e testes sem rede) | VER-88 **Revisão** (PR #42, aguarda o contrato no `main`) | — |
| VER-70 — Perfil público do produtor | A fazer (a tarefa; o backend já começou) | VER-71 **Revisão** (branch `feat/VER-71-perfil-publico-vendedor`: `GET /vendedores/:id` público com fazenda, localização geral, reputação, total de vendas finalizadas e produtos ativos, sem dados pessoais, e testes de integração) | VER-72 A fazer | — |
| VER-94 — Painel do vendedor e workflow de pedidos | A fazer (a tarefa; o backend já começou) | VER-95 **Fazendo** (branch `feat/VER-95-detalhe-pedido-ajuste-consentimento`: detalhe, máquina de estados, histórico, ajuste com consentimento e testes) | VER-96 A fazer | VER-97 A fazer |

---

## 4. Planejado (A fazer)

Itens com trabalho de backend previsto, na ordem do Jira:

Nenhum item com backend previsto e ainda não iniciado.

Itens sem trabalho de backend: VER-48 (subcomponentização do frontend) e VER-55 (`errorElement` e página 404).

---

## 5. Pendências conhecidas

- **VER-108 (bug, Revisão, branch `fix/VER-108-dados-sensiveis-chat`, ainda sem merge):** os endpoints de chat expunham o hash da senha, o CPF, o e-mail e o telefone do outro participante. A correção seleciona só os campos públicos no chat e oculta a senha por padrão em todas as consultas. Depois do merge, retirar este item.
- **VER-124 (bug, pronto para revisão, branch `fix/VER-124-forma-de-pagamento-nao-salva`, ainda sem merge):** a forma de pagamento aparecia como "Não especificado" em Minhas Compras e "não informada" no e-mail. Sem o seed, a tabela `payment_methods` ficava vazia e o checkout gravava a venda sem a forma, em silêncio. Uma migration passa a inserir as formas, e o checkout responde 400 se a forma não existir. As vendas antigas sem forma de pagamento não são corrigidas. Depois do merge, retirar este item.
- **VER-120 (recuperação de senha):** cadastrar `APP_URL` em homologação e produção antes do merge; sem ela, o pedido responde normalmente, mas o link não é enviado. Confirmar com o TL a validade de 30 minutos.
- **VER-126 (bug, branch `fix/VER-126-limite-recuperacao-senha`, ainda sem merge):** na homologação, `POST /auth/forgot-password` nunca chegava ao 429 (27 e-mails para o mesmo endereço). Causa: com Cloudflare e Traefik à frente da API, `TRUST_PROXY=1` fazia os limites contarem o IP da Cloudflare, que muda a cada pedido. A correção acrescenta o limite por e-mail (`FORGOT_PASSWORD_EMAIL_RATE_LIMIT`, padrão 3 por hora) e documenta `TRUST_PROXY=2`. **Falta trocar `TRUST_PROXY` para `2` no Coolify da homologação e da produção** e refazer o CT-12; isso também corrige os limites do cadastro, do frete e do upload. Depois do merge e do reteste, retirar este item.
- **VER-110 (bug, Revisão, branch `fix/VER-110-token-fora-do-corpo-login`, ainda sem merge):** `POST /auth/login` e `POST /auth/register` devolviam o JWT no campo `token` do corpo, além do cookie HttpOnly. A correção responde só `{ user }`; o frontend já não lia esse campo. Depois do merge, retirar este item.
- A entidade `CartItem` declara `UNIQUE (cart_id, product_id)`, mas a constraint não existe no banco; o `migration:generate` sempre a propõe. Corrigir em uma migration própria ainda não tem tarefa.
- **VER-91 e VER-92 (frete por km):** pontos a confirmar com o TL. (1) O PR do frontend da VER-92 chama o OpenRouteService direto do navegador, o que expõe a chave da API, e calcula o frete por conta própria; o esperado é consumir `POST /frete/calcular-rota` e o `shipping_details` do carrinho. (2) O endpoint e as respostas de produto expõem a origem exata do produtor (o RF-17 fala em "localização geral"). (3) O limite de 30 req/min usa `req.ip`; atrás de proxy reverso, é preciso definir `TRUST_PROXY` (criada na VER-83) nos ambientes para não somar todos os visitantes no mesmo IP. Com a Cloudflare na frente, o valor certo é `2` (VER-126).
- **VER-87 (upload R2), pontos a alinhar com o TL:** (1) restringir o `image_url` só a URLs do `R2_PUBLIC_URL` (hoje aceita qualquer URL); (2) arquivos órfãos no bucket (regra de ciclo de vida); (3) URL pública `r2.dev` em homologação ou domínio próprio em produção; (4) fotos de perfil ou de propriedade, já que esta entrega cobre só `products/`. As variáveis `R2_*` precisam ser cadastradas na homologação e na produção.
- `GET /produtos` e `GET /produtos/:id` devolvem o `email` e o `phone` do produtor em `seller.user` (`productRepository.findFiltered` e `findByIdWithDetails`). O perfil público da VER-71 não expõe esses dados; confirmar com o TL se a vitrine deve seguir o mesmo padrão (ainda sem tarefa).
- O `POST /vendas/checkout` devolve a entidade crua da venda (pagamento como objeto e itens sem `product_name`), diferente do `GET /vendas/:id`. O frontend contorna isso buscando o pedido pelo ID. Ajustar para devolver a venda formatada ainda não tem tarefa.

---

## 6. Impacto previsto na arquitetura

Quando as tarefas abaixo forem entregues, revise estas partes de `ARQUITETURA.md`:

| Tarefa | O que muda na documentação |
|---|---|
| VER-90 | O **frete** deixa de ser o valor fixo por produtor e passa a depender da distância. Atualizar as seções de carrinho e checkout, e o `fixed_shipping_rate`. |
| VER-62 | O **endereço** do usuário passa a ser estruturado (CEP e campos separados). Atualizar o modelo de dados e o cadastro. |
| VER-58 | O servidor Socket.io (VER-59) já está no `main`. A VER-108 já documentou os campos públicos do chat em §8. Depois da QA (VER-61), atualizar a visão de sistema, a autenticação e as limitações. |
| VER-86 | Backend documentado na VER-87 (`ARQUITETURA.md` §3, §8 Catálogo e §11; variáveis no `README.md` e no `CICD.md`). Revisar após o frontend (VER-88) e a decisão sobre restringir o `image_url` ao `R2_PUBLIC_URL`. |
| VER-94 | Feito na VER-95 (máquina de estados, histórico e ajustes em `ARQUITETURA.md` §6 e §8). Revisar após a QA da VER-97. |
| VER-74 | A VER-110 tirou o JWT do corpo do login e do cadastro e documentou isso em `ARQUITETURA.md` §7. Concluída a QA (VER-77), remover as ressalvas que restarem sobre o cookie. |
| VER-70 | Backend documentado na VER-71 (`ARQUITETURA.md` §1, §7 e §8 *Perfil público do produtor*). Revisar após a tela (VER-72). |

---

## 7. Documentos relacionados

- [REQUISITOS.md](REQUISITOS.md) — o que o sistema deve fazer, com o estado de cada requisito.
- [ARQUITETURA.md](ARQUITETURA.md) — como o sistema está estruturado hoje.
- [CICD.md](CICD.md) — pipelines de CI, deploy e monitoramento.
- [GITFLOW.md](GITFLOW.md) — fluxo de branches e Pull Requests.
- [README.md](../README.md) — setup e scripts.
