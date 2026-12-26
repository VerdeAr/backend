# Andamento do Projeto — Backend

Resumo do que foi entregue na API do VerdeAr e do que fica como próximos passos para o grupo que continuar o projeto.

- **Posição:** 26/12/2026, encerramento do segundo semestre de 2026.
- **Estado do código:** todo o trabalho do semestre está na `main`, e a `prod` tem o mesmo código. Não há branches nem Pull Requests pendentes.
- **Detalhes:** o estado de cada requisito está em [REQUISITOS.md](REQUISITOS.md), e como o sistema está construído, em [ARQUITETURA.md](ARQUITETURA.md).

---

## 1. O que foi feito no semestre

O backend foi extraído do monolito legado (`VerdeAr/Verdear`, hoje arquivado) e virou uma API REST independente em Express 5, TypeORM e PostgreSQL, consumida pela SPA do repositório `VerdeAr/frontend`.

| Área | Entregas |
|---|---|
| Base | Modelagem com TypeORM, migrations e seed; camadas rota, controller, service e repository; validação com Zod; erros padronizados; Swagger em `/docs` |
| Conta e acesso | Cadastro de Cliente e Vendedor, login com JWT em cookie HTTP-Only, perfil, endereço estruturado com CEP, troca e recuperação de senha por e-mail, limites por IP e por e-mail |
| Catálogo | Vitrine pública com busca, filtros e paginação; CRUD de produtos do vendedor; upload de imagens direto para a Cloudflare R2 por URL assinada; perfil público do produtor |
| Compra | Carrinho persistente, frete por distância com OpenRouteService (taxa fixa como reserva), checkout transacional com baixa de estoque |
| Pedidos | Painel do vendedor, máquina de estados (Recebido, Em Preparação, A Caminho, Concluído e Cancelado), histórico de status e ajuste de itens com aprovação do cliente |
| Pós-venda e comunicação | Avaliações de 1 a 5, chat em tempo real com Socket.io e e-mails transacionais com o Resend |
| Qualidade e entrega | Testes de integração (Vitest e Supertest), CI no GitHub Actions, deploy por imagem Docker no GHCR, endpoints `/health` e `/ready` e monitoramento |

---

## 2. Situação dos ambientes

Os ambientes de homologação e produção, as chaves dos serviços externos (OpenRouteService, Resend e Cloudflare R2) e a plataforma de deploy (Coolify) usados no semestre **foram desligados e revogados** no encerramento. O código e os pipelines continuam prontos: para publicar de novo, siga o passo 1 da próxima seção.

---

## 3. Próximos passos

Sugestões para o próximo grupo, da mais urgente para a menos urgente. Nenhuma tem tarefa no Jira ainda.

### 1. Voltar a ter ambientes publicados

- Provisionar o servidor (VPS com Docker, Coolify ou outra plataforma) e um PostgreSQL por ambiente.
- Criar chaves próprias do OpenRouteService, do Resend (com domínio verificado) e da Cloudflare R2, e cadastrá-las nas variáveis do servidor (lista completa no [README](../README.md#variáveis-de-ambiente)).
- Configurar os GitHub Environments `homologacao` e `producao` (variáveis e secrets em [CICD.md](CICD.md)).
- Definir `APP_URL` (sem ela, o link de recuperação de senha não é enviado) e `TRUST_PROXY` com o número real de proxies à frente da API.
- Rodar `npm run seed` uma vez por ambiente novo e reativar o agendamento do `monitoring.yml`.

### 2. Privacidade e segurança

- `GET /produtos` e `GET /produtos/:id` devolvem o `email` e o `phone` do produtor em `seller.user` (`productRepository.findFiltered` e `findByIdWithDetails`). O perfil público (`GET /vendedores/:id`) já não expõe esses dados; a vitrine deveria seguir o mesmo padrão.
- O `image_url` do produto aceita qualquer URL. Restringir às URLs do `R2_PUBLIC_URL`.
- Não há refresh token nem revogação de sessão: o logout e a troca de senha não invalidam um JWT já emitido.
- `DB_*` e `JWT_SECRET` não são validadas na inicialização; valores ausentes só falham em tempo de execução.

### 3. Consistência da API e do banco

- `POST /vendas/checkout` devolve a entidade crua da venda, diferente do `GET /vendas/:id`; o frontend contorna buscando o pedido pelo ID.
- A entidade `CartItem` declara `UNIQUE (cart_id, product_id)`, mas a constraint não existe no banco, e o `migration:generate` sempre a propõe. Criar uma migration própria para ela.
- A entidade `Shipping` (frete por bairro, herdada do monolito) não é usada. Decidir entre removê-la com uma migration ou documentar o uso futuro.
- Vendas feitas antes da VER-124 podem estar sem forma de pagamento; avaliar uma correção dos dados.

### 4. Evoluções de produto

- Mapa da rota de entrega na página de detalhe do pedido do vendedor (RF-54; a API já devolve os dados de frete do pedido).
- Arquivos órfãos no bucket da R2 (envio sem salvar o produto ou foto trocada): criar uma regra de ciclo de vida.
- Upload de fotos de perfil e da propriedade, já que hoje a R2 cobre só as imagens de produtos.
- Pagamento online, se o escopo acadêmico passar a permitir (hoje o sistema só registra a forma escolhida).

---

## 4. Como manter este documento

Ao concluir uma tarefa, registre a entrega na seção 1, tire o item dos próximos passos e atualize `REQUISITOS.md`, `ARQUITETURA.md` e o `README.md` quando o comportamento mudar (ver `.agents/AGENTS.md`, seção 7).

## 5. Documentos relacionados

- [REQUISITOS.md](REQUISITOS.md): o que o sistema deve fazer, com o estado de cada requisito.
- [ARQUITETURA.md](ARQUITETURA.md): como o sistema está estruturado hoje.
- [CICD.md](CICD.md): pipelines de CI, deploy e monitoramento.
- [GITFLOW.md](GITFLOW.md): fluxo de branches e Pull Requests.
- [README.md](../README.md): setup e scripts.
- [`.agents/README.md`](../.agents/README.md): desenvolvimento com agentes de IA (opcional).
