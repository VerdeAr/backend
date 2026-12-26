# Desenvolvimento com agentes de IA (opcional)

Esta pasta guarda a configuração que o grupo do segundo semestre de 2026 usou para desenvolver com agentes de IA (Claude Code, Codex, Gemini, Cursor, GitHub Copilot e similares). **Não é obrigatório usar.** Quem preferir trabalhar sem IA segue o `README.md` e os documentos de `docs/` normalmente. Quem quiser continuar com o mesmo fluxo encontra aqui tudo o que precisa.

---

## 1. O que tem aqui

| Arquivo | Para que serve |
|---|---|
| `../AGENTS.md` e `../CLAUDE.md` | Ponto de entrada. As ferramentas leem um desses arquivos automaticamente ao abrir o repositório (o Claude Code lê o `CLAUDE.md`; Codex, Cursor, Gemini e Copilot leem o `AGENTS.md`). Os dois só mandam o agente ler o guia abaixo e os documentos de `docs/`. |
| `AGENTS.md` | O guia completo: princípios, protocolo de tarefas, execução em subtarefas com pausa para validação humana, padrão de branches e commits, tipagem e as regras de arquitetura deste repositório. |
| `PLAN.md.example` | Modelo do plano de cada tarefa. Copie para `.agents/PLAN.md` (ignorado pelo Git) e preencha antes de alterar código. |
| `README.md` | Este guia de configuração. |

---

## 2. Como o fluxo funciona

1. O desenvolvedor passa a chave da tarefa do Jira (ex.: `VER-130`) ao agente.
2. O agente consulta a tarefa no Jira (pelo conector MCP ou com os dados colados no chat), lê `docs/` e monta o `.agents/PLAN.md` com as subtarefas.
3. O agente apresenta o entendimento e a lista de arquivos e espera a aprovação.
4. Uma subtarefa por vez: o agente implementa, roda `npm run check` e `npm test` (com o banco de testes, ver o `README.md`), mostra o resumo e **para** até o desenvolvedor validar.
5. O agente **não executa escrita no Git**: ele entrega os comandos de branch, commit e push em um bloco, e o desenvolvedor revisa (`git status` e `git diff`) e executa.

Os detalhes estão em [`AGENTS.md`](AGENTS.md).

---

## 3. Conectores MCP recomendados

Os conectores MCP deixam o agente ler as tarefas e a documentação do projeto direto da fonte. Recomendamos três:

| Conector | Endereço (servidor remoto oficial) | Para que serve |
|---|---|---|
| Atlassian (Jira) | `https://mcp.atlassian.com/v2/mcp` | Ler título, descrição, critérios de aceite e status das tarefas |
| GitHub | `https://api.githubcopilot.com/mcp/` | Consultar Pull Requests, issues, checks do CI e branches |
| Notion | `https://mcp.notion.com/mcp` | Ler *Regras de Negócio & Glossário* e *Requisitos do VerdeAr* |

Todos autenticam por **OAuth no navegador**, com a conta de cada pessoa: nenhum token fica no repositório. Cada desenvolvedor só enxerga o que a própria conta tem permissão para ver, então peça acesso ao Jira, ao Notion e à organização `VerdeAr` no GitHub antes de configurar.

> [!IMPORTANT]
> Os arquivos de configuração MCP são **locais** e já estão no `.gitignore` (`.mcp.json` e `mcp_config.json`). Não versione esses arquivos. Se alguma ferramenta pedir um token pessoal (por exemplo, um PAT do GitHub), coloque-o só no arquivo local ou nas configurações da ferramenta.

### Claude Code

Crie um `.mcp.json` na raiz do repositório:

```json
{
	"mcpServers": {
		"atlassian": { "type": "http", "url": "https://mcp.atlassian.com/v2/mcp" },
		"github": { "type": "http", "url": "https://api.githubcopilot.com/mcp/" },
		"notion": { "type": "http", "url": "https://mcp.notion.com/mcp" }
	}
}
```

Ou adicione pelo terminal, por exemplo `claude mcp add --transport http atlassian https://mcp.atlassian.com/v2/mcp`. Depois, dentro do Claude Code, rode `/mcp` para autenticar cada servidor.

### Codex (CLI, IDE ou app)

No `~/.codex/config.toml`:

```toml
[mcp_servers.atlassian]
url = "https://mcp.atlassian.com/v2/mcp"

[mcp_servers.github]
url = "https://api.githubcopilot.com/mcp/"

[mcp_servers.notion]
url = "https://mcp.notion.com/mcp"
```

Autentique cada um com `codex mcp login <nome>`.

### Gemini (Antigravity ou Gemini CLI)

No `mcp_config.json` da ferramenta:

```json
{
	"mcpServers": {
		"atlassian": { "serverUrl": "https://mcp.atlassian.com/v2/mcp" },
		"github": { "serverUrl": "https://api.githubcopilot.com/mcp/" },
		"notion": { "serverUrl": "https://mcp.notion.com/mcp" }
	}
}
```

### VS Code (GitHub Copilot) e Cursor

Use a tela de MCP da própria ferramenta para adicionar os três servidores HTTP acima, ou um arquivo de configuração local (`.vscode/mcp.json` no VS Code, `.cursor/mcp.json` no Cursor) com os mesmos endereços.

> Os nomes e formatos dos arquivos mudam entre versões das ferramentas. Se algo não funcionar, confira a documentação de MCP da ferramenta; os endereços dos servidores continuam os mesmos.

---

## 4. Antes de começar: adapte ao seu grupo

- **Projeto no Jira:** os guias usam a chave `VER`. Se o grupo continuar no mesmo projeto, não precisa mudar nada. Se criar outro, troque a chave em `AGENTS.md`, `PLAN.md.example` e `docs/`.
- **Notion:** se as páginas de regras de negócio mudarem de nome ou de lugar, atualize a seção 2 do `AGENTS.md`.
- **Revisores:** cadastre os responsáveis no `CODEOWNERS` da raiz (hoje vazio, com instruções).
- **Regras do guia:** o `AGENTS.md` é do grupo. Ajustem o que não fizer sentido para a forma de trabalho de vocês, e mantenham o guia e o `docs/` em dia quando a arquitetura mudar.

---

## 5. Sem conectores

O fluxo funciona sem MCP: cole no chat o título, a descrição e os critérios de aceite da tarefa, e o agente segue o mesmo protocolo usando só o repositório e `docs/`.
