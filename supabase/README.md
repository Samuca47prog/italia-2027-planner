# Sincronização privada com Supabase

O site continua hospedado no GitHub Pages. A autenticação e os dados do planejador ficam no Supabase, protegidos por usuário.

## Passos para ativar (uma única vez)

1. Acesse https://supabase.com/dashboard e crie ou selecione um projeto Supabase seu.
2. Em **SQL Editor**, cole e execute o conteúdo de [schema.sql](./schema.sql). A tabela `public.trip_planner_state` guarda um JSON por usuário e possui políticas de Row Level Security (RLS).
3. Em **Project Settings → API / API Keys**, copie a **Project URL** e a **publishable key** (ou antiga `anon` pública). **Nunca coloque `service_role`, `secret` key, senha ou token de acesso no GitHub.**
4. No GitHub, edite [../supabase-config.js](../supabase-config.js), preencha `url` e `publishableKey` e confirme o commit em `main`.
5. No Supabase, em **Authentication → URL Configuration**, cadastre `https://samuca47prog.github.io/italia-2027-planner/` como Site URL e, se necessário, Redirect URL permitido. Em **Authentication → Providers → Email**, deixe e-mail/senha habilitado. Recomenda-se confirmação do endereço de e-mail.
6. Aguarde a publicação do Pages, atualize a página, crie uma conta com e-mail e senha e confirme o e-mail, se solicitado.
7. Na primeira conexão, escolha **Enviar dados deste navegador** para migrar as hospedagens e outras configurações locais. Se já existir algo na nuvem, utilize **Combinar hospedagens** ou faça backup JSON antes de substituir.
8. No celular ou outro navegador, entre **na mesma conta**. A nuvem será carregada automaticamente se não houver dados locais diferentes.

## Modelo de funcionamento

- O navegador continua guardando um cache local (`localStorage`, chave `italia2027-planejador-v1`).
- Após login e reconciliação inicial, cada alteração salva localmente dispara um envio com atraso breve para o Supabase.
- O status no topo mostra `Sincronizado`, `Pendente` ou `Erro`.
- Quando houver dados locais divergentes e dados remotos, o site pede para escolher. A mesclagem conserva registros distintos de hospedagem e despesa pelo ID. **A mesclagem não substitui um sistema completo de resolução de conflitos simultâneos**: atualizações concorrentes ao mesmo item podem exigir revisão manual.
- O armazenamento remoto é **privado por usuário autenticado**, desde que o SQL e as políticas RLS tenham sido aplicados corretamente.
- Nunca insira localizadores, passaportes, senhas, contatos ou dados de cartão no planejador.
- O arquivo público `data/hospedagens.json` criado anteriormente é um legado; não use para armazenar informações pessoais. O aplicativo o oculta quando o Supabase estiver configurado.
- Ainda é recomendado exportar o JSON periodicamente, particularmente antes de importações ou trocas de conta.

## Testes recomendados

1. No navegador A, com a conta conectada, cadastre uma hospedagem e espere `Sincronizado`.
2. No navegador B, entre com a mesma conta e confirme a hospedagem.
3. Altere o preço no navegador B, espere `Sincronizado`, recarregue o navegador A e compare.
4. Desative a internet, altere um campo, verifique se há erro de sincronização e se o dado permanece no localStorage. Reestabeleça internet e clique em `Sincronizar agora`.
5. Faça logout, faça login em uma conta diferente e certifique-se de não enviar dados de uma conta para outra sem intenção.

**Não está ativado** até cadastrar as credenciais públicas e executar o SQL no projeto Supabase escolhido.
