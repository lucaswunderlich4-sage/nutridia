# NutriDia

Diário de calorias e macros, offline, com a tabela TACO. App web instalável (PWA), sem dependências e sem etapa de build.

Endereço: https://lucaswunderlich4-sage.github.io/nutridia/

## Testar no computador

```
npm start      # http://localhost:5173
npm test
```

## Instalar no celular (Android)

1. Publique **o conteúdo da pasta `app/`** em uma hospedagem com HTTPS (GitHub Pages, Cloudflare Pages ou Netlify têm plano gratuito).
2. Abra o endereço no Chrome do celular.
3. Menu ⋮ > **Adicionar à tela inicial** > **Instalar**.

Depois da primeira abertura o app funciona sem internet e sem o computador.

## Dados

Ficam só no aparelho (IndexedDB). Não são enviados para a hospedagem. Use **Ajustes > Salvar backup** regularmente:
limpar os dados do navegador ou trocar de celular apaga o diário. Trocar o endereço do app também começa do zero (restaure o backup).

## Kcal rápida e receitas

- **Kcal rápida** (ao adicionar alimento): informe carboidrato, proteína e gordura e o app calcula as calorias. Dá para digitar as kcal direto.
- **Receitas**: cada receita soma os ingredientes (peso e calorias). O **peso final** é opcional; se vazio, vale a soma dos ingredientes.
  Ao adicionar ao diário, o app usa as calorias por 100 g da receita naquele momento (uma cópia: editar a receita depois não muda dias já lançados).
- O banco passou para a versão 2 (nova tabela de receitas). Backups antigos continuam valendo.

## Leitura de rótulo por foto

Opcional e precisa de internet. Crie uma chave em https://aistudio.google.com/apikey e cole em **Ajustes**.
A chave fica só no aparelho (fora do backup e do repositório). A foto vai direto do celular para a API Gemini.
No plano gratuito o Google pode usar o conteúdo enviado; os termos exigem 18 anos ou mais.

## Publicar uma alteração

Aumente `VERSION` em `app/sw.js` e publique de novo. No celular, feche o app por completo e abra novamente
(pode ser preciso fazer isso duas vezes).

## Atualizar a tabela de alimentos

A TACO 4ª edição não tem API oficial. Para regenerar `app/data/taco.json`:

```
node tools/build-taco.js caminho/para/tabela_alimentos.json
```

Fonte do arquivo: https://github.com/marcelosanto/tabela_taco (MIT). Dados: TACO, NEPA/UNICAMP.
Alimentos cadastrados por você ficam separados e não são afetados.
15 alimentos da TACO têm algum macro sem valor na fonte; o app mostra 0 e marca "dados incompletos".

## Estrutura

| Caminho | Papel |
| --- | --- |
| `app/js/calc.js` | Regras de cálculo, sem tela nem banco |
| `app/js/store.js` | Armazenamento (único ponto a trocar para sincronizar na nuvem) |
| `app/js/screens/` | Diário, Alimentos, Meta, Ajustes |
| `app/sw.js` | Funcionamento offline |

## Antes de ir para a Play Store

- Empacotar como Android (Trusted Web Activity ou Capacitor).
- Conta de desenvolvedor do Google Play (taxa única paga).
- Política de privacidade, nome e ícone definitivos.
- Rever a leitura por foto: para distribuir, a chave deve ficar em um servidor, não no app.
- Confirmar os termos de uso dos dados da TACO para distribuição pública.
- Para várias pessoas ou vários aparelhos: login e sincronização.
