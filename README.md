# Itália 2027 — Planejador de Viagem 🇮🇹

Planejador pessoal de viagem com roteiro diário, atrações, voos, hotéis, orçamento em EUR/BRL e comparação de hospedagens.

## Estado do projeto
**Migração em andamento.** O aplicativo original foi desenvolvido em um único arquivo HTML. Ele ainda precisa ser enviado para a raiz deste repositório como `index.html`. A versão estável não deve ser substituída por protótipos incompletos.

## Como adicionar a versão atual
1. Baixe do histórico da conversa no ChatGPT o arquivo `planejador_italia_2027_hospedagens_em_reais.html`.
2. Neste repositório, clique em **Add file → Upload files**.
3. Renomeie o arquivo para `index.html` antes de enviar (ou faça isso localmente).
4. Faça o commit na branch `main`.
5. Para publicar: **Settings → Pages → Build and deployment → Deploy from a branch → main / (root)**.

## Roteiro-base (sujeito a ajustes)
- 07/02/2027: saída de Porto Alegre.
- 08–11/02: evento corporativo em Roma.
- 12–13/02: Roma.
- 14–17/02: Florença como base, com passeios a Bolonha (16/02) e Pisa (17/02).
- 18–19/02: Milão.
- 20/02: retorno de trem a Roma.
- 21/02: voo de Roma às 21h50.
- 22/02: chegada prevista em Porto Alegre às 10h.

**Voos são referências de planejamento e não bilhetes emitidos.**

## Regras que devem ser preservadas
- Hotel pesquisado: valor informado e persistido em **BRL**.
- Orçamento planejado: em **EUR**, com conversão visual para BRL; câmbio inicial de **R$ 6,20/€**.
- Permitir comparar hospedagens, salvá-las com links, marcar favoritas e estimar custos.
- Preservar prioridades, filtros, orçamento diário e exportação/importação de backup JSON.
- Não colocar reservas reais, dados pessoais, documentos, tokens ou arquivos de backup no Git.
- Antes de modificar a estrutura de dados, assegurar compatibilidade com os backups e o `localStorage` existentes.

## Próximos passos
Confira as Issues deste repositório. Prioridade 1: corrigir o salvamento de hospedagens e implementar testes de persistência. A separação em CSS/JS vem depois, sem reescrita completa.

## Desenvolvimento local
Depois de adicionar `index.html`, abra-o diretamente no navegador ou sirva a pasta por HTTP:
```bash
python -m http.server 8000
```
Acesse http://localhost:8000. Prefira testar em servidor local, pois pré-visualizadores incorporados podem impor restrições.
