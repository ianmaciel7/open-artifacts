# CI/CD deste fork

Só este fork tem esta pasta e os arquivos `fork-*.yml`. Nenhum arquivo do projeto original foi alterado, então puxar
as novidades do original não dá conflito.

## Como funciona

| Fluxo | Arquivo | O que faz |
| --- | --- | --- |
| Check, Check (Windows) | `ci.yml`, `ci-windows.yml` (do original) | Testam todo pedido de mudança e todo commit da `main`. |
| Deploy (fork) | `fork-deploy.yml` | Publica o site na Cloudflare depois que o **Check** passou no MESMO commit da `main`. Desligado por padrão. |
| Audit (fork) | `fork-audit.yml` | `npm audit` diário, só do que vai para o site. Não é obrigatório em pedido nenhum. |

## O que deu errado antes, e o que muda

| Problema antigo | Aqui |
| --- | --- |
| A Cloudflare montava no push e esperava o GitHub com prazo de 17,5 min. Fila cheia: não publicava. | A publicação começa quando o Check termina (`workflow_run`). Não há prazo nem dois sistemas. |
| Cada merge gastava de 9 a 18 min de build na Cloudflare e repetia os testes. | A Cloudflare não monta nada. Não ligue o Worker ao repositório (Workers Builds). |
| Merges em rajada: uma publicação derrubava a outra. | Grupo `deploy-production`: uma por vez, e só a ponta da `main` é publicada. |
| `npm audit` dentro do teste obrigatório deixava tudo vermelho sem ninguém mexer no código. | O original não tem isso no Check. O audit fica separado e não trava nada. |
| Script próprio lia a versão logo depois do envio e recebia 404. | `wrangler deploy` envia e ativa numa chamada. |
| Publicação esperava Linux e Windows. | Só espera o Check (Linux). O Windows continua rodando nos pedidos, mas não segura a publicação. |

## Ligar a publicação (só o dono, uma vez)

Nada é publicado enquanto a variável `DEPLOY_ENABLED` não existir.

1. Na Cloudflare, criar o banco: `wrangler d1 create open-artifacts` (guardar o id). Ver `deploy/cloudflare/README.md`,
   passos 1 a 4, para os dois endereços e o registro de DNS.
2. No GitHub, Settings > Environments > criar `production` com o segredo `CLOUDFLARE_API_TOKEN`. Para aprovar cada
   publicação na mão, marcar "Required reviewers" ali.
3. Settings > Variables > `OA_WRANGLER_OVERRIDES`, um JSON posto por cima do `deploy/cloudflare/wrangler.jsonc`:

   ```json
   {
     "account_id": "<id da conta>",
     "d1_databases": [{ "binding": "DB", "database_name": "open-artifacts", "database_id": "<id do banco>" }],
     "workers_dev": true,
     "routes": [{ "pattern": "*.example.com/*", "zone_name": "example.com" }],
     "vars": { "OA_APP_ORIGIN": "https://open-artifacts.<conta>.workers.dev", "OA_CONTENT_ORIGIN": "https://{id}.example.com" }
   }
   ```

4. Settings > Variables > `DEPLOY_ENABLED` = `true`.
5. Depois da primeira publicação, guardar os segredos do Worker (`OA_SIGNING_KEYS`, `OA_OWNER_KEY`) com
   `wrangler secret put`, como no passo 3 do `deploy/cloudflare/README.md`.

Para testar sem publicar: Actions > Deploy (fork) > Run workflow, com "dry_run" marcado. Monta tudo e não envia nada.

## Regras

- Ninguém junta em rajada. Regra da `main` recomendada: exigir a checagem `Node 24` e "branch atualizada".
- Teste que falha às vezes é erro: conserta na hora.
- "Publicado" só depois de ver o Deploy (fork) verde naquele commit.
- Tags `v*` e `desktop-v*` disparam os fluxos de lançamento do original, que falham aqui por falta de segredos. Ao
  puxar novidades, não envie tags para o fork.
