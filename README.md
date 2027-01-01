# Itália 2027

Planejador de viagem em português. A Visão geral reúne pendências, reservas prioritárias, conflitos e valores para o casal. A aba ativa fica no endereço da página. Por exemplo, `#passeios` abre a agenda.

## Como funciona

- O Guia e Passeios compartilham a seleção, o dia e o valor estimado. Uma reserva confirmada tem precedência sobre o plano. Em dados antigos, a escolha explícita de Passeios prevalece sobre o Guia. Sem escolha explícita, valem as sugestões iniciais.
- A agenda alimenta o roteiro ativo e a logística. Os roteiros alternativos continuam independentes. Sugestões de horários e deslocamentos precisam ser conferidas antes da compra.
- As tarefas vinculadas usam a confirmação ou compra de origem quando ela existe. Uma ida e volta exige os dois trechos. Tarefas manuais continuam editáveis.
- O orçamento de referência é editável. A projeção soma os pagamentos registrados aos saldos estimados por categoria. Preços desconhecidos ficam fora da soma. A aba de câmbio usa os mesmos saldos e desconta a moeda já adquirida.
- Os hotéis são cotados em reais. O orçamento usa euros com cotação inicial de R$ 6,20. Pagamentos convertidos mantêm a cotação registrada. Desconfirmar a hospedagem preserva o pagamento até a revisão em Orçamento.
- Valores e escolhas são armazenados no navegador. A sincronização com o Supabase exige uma sessão autenticada. Em caso de versões divergentes, a tela pede uma decisão antes de gravar.

## Desenvolvimento

A página estática usa `index.html`, `decisions.js`, `decisions.css` e a configuração pública de conexão já existente. Não há etapa de compilação. Mantenha esses arquivos na mesma pasta.

```sh
python -m http.server 8000
```

Abra [o ambiente local](http://localhost:8000). Para testes manuais isolados use um perfil vazio e sem login. Antes de alterar dados reais, exporte o JSON em Orçamento e gastos. Preserve a chave de armazenamento e a compatibilidade de importação com versões anteriores.

## Testes

```sh
python -m pip install playwright
python -m playwright install chromium
python -m unittest discover -s tests -v
```

Para usar um Chromium já instalado, informe o caminho do executável na variável de ambiente `CHROMIUM`. A suíte usa contextos descartáveis e bloqueia a configuração da conta e as chamadas de rede. O teste de conflito simula uma resposta de versão divergente. Ele não valida o serviço em produção.

## Privacidade

Não envie dados pessoais, recibos, documentos, backups, senhas ou chaves secretas ao Git. Use exemplos fictícios nos testes. O aplicativo registra escolhas de planejamento e pagamentos informados manualmente. Ele não efetua compras.
