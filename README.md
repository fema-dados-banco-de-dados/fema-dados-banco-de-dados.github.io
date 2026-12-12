# FEMA ATLAS — Website do Trabalho Prático de Banco de Dados

Aplicação web **HTML + CSS + JavaScript** com um servidor **Node.js + Express** para ler diretamente os dados do **PostgreSQL `tp_fema` criado pela dupla**.

**IMPORTANTE:** este projeto NÃO baixa nem utiliza os CSVs originais da FEMA, NÃO cria outra base de dados e NÃO insere, apaga ou altera registros. Ele faz somente `SELECT` nas sete tabelas que já existem em `tp_fema`.

## 1. O que é necessário no computador

- PostgreSQL com o banco `tp_fema` **já criado e preenchido** (a amostra de 10.000 registros da Entrega 3).
- Node.js versão 20 ou mais recente (inclui o `npm`). Site oficial: https://nodejs.org/
- Conexão com a internet apenas para `npm install` (e para baixar a fonte opcional do Google Fonts; sem internet, a interface usa uma fonte local substituta).
- Um navegador atualizado, como Chrome, Edge ou Firefox.

**Você não precisa importar os dados novamente!**

## 2. Como executar — Windows (passo a passo)

1. Extraia o ZIP do projeto para uma pasta no seu computador, por exemplo, `Documentos\\fema-atlas-web`.
2. Verifique no pgAdmin se consegue abrir `tp_fema`, em **Schemas → public → Tables**.
3. Abra a pasta extraída e encontre o arquivo **`.env.example`**. Copie e renomeie a cópia para **`.env`** (não remova o arquivo `.example`). No Windows, habilite **Exibir → Extensões de nomes de arquivo** se necessário.
4. Abra o `.env` no Bloco de Notas e preencha sua senha do PostgreSQL:

   ```env
   PGHOST=localhost
   PGPORT=5432
   PGDATABASE=tp_fema
   PGUSER=postgres
   PGPASSWORD=SUA_SENHA_DO_POSTGRESQL
   PORT=3000
   ```

   Se o usuário ou a porta do seu PostgreSQL forem diferentes, ajuste-os. **Não coloque essa senha no HTML nem no JavaScript da pasta `public`.**
5. Na pasta do projeto, clique com o botão direito em um espaço vazio e escolha **Abrir no Terminal** (ou abra o VS Code nessa pasta e use **Terminal → Novo Terminal**).
6. Execute uma vez:

   ```bash
   npm install
   ```

7. Inicie o site:

   ```bash
   npm start
   ```

8. No navegador, acesse **http://localhost:3000**.
9. No rodapé da barra lateral deve aparecer **“PostgreSQL conectado”**. Confira se os totais batem com o banco existente.

Para parar o servidor, pressione `Ctrl + C` no terminal. Para iniciar novamente, basta `npm start`.

### Conferindo se conectou ao banco certo

Abra `http://localhost:3000/api/health` no navegador. Se houver conexão, aparece uma resposta JSON parecida com:

```json
{"ok":true,"database":"tp_fema","schema":"public"}
```

Em seguida, entre em **Visão geral** e confira se o total do banco corresponde à sua amostra. Se não bater, reveja o banco indicado no `.env`.

## 3. O que o site apresenta

| Área | Funcionalidade | Fontes SQL |
| --- | --- | --- |
| Visão geral | Total de desastres, incidentes, localizações e áreas afetadas | Contagem de tabelas |
| Visão geral | Gráfico dos tipos de incidentes e evolução por ano | `desastre` JOIN `incidente` |
| Visão geral | Últimos desastres cadastrados | `desastre` JOIN `incidente` |
| Explorar | Busca por título/número, tipo, estado, categoria e período | `desastre`, `incidente`, `desastre_afetou_lugar` |
| Explorar | Paginação e detalhes de um desastre | JOIN `desastre_afetou_lugar` + `localizacao` |
| Explorar | Exportação dos **10 registros da página atual** para CSV | Resultado da consulta filtrada |
| Relatórios | Ranking dos estados com mais desastres | JOIN + COUNT DISTINCT + GROUP BY |
| Relatórios | Evolução anual de desastres | JOIN + EXTRACT(YEAR) + GROUP BY |
| Relatórios | Assistência individual e pública por tipo | JOIN + FILTER + GROUP BY |
| Sobre | Estrutura das sete tabelas e arquitetura da conexão | Esquema do trabalho |

Os três relatórios do site já são funcionais, mas **podem ser substituídos pelas consultas do colega** quando ele terminar. Para isso, altere somente `reportQueries` no arquivo `server.js` (e, se necessário, os rótulos de colunas em `public/app.js`).

## 4. Como o site acessa o nosso banco (não o original)

```text
NAVEGADOR
  public/index.html + styles.css + app.js
            |
            | GET /api/overview, /api/disasters, ...
            v
NODE.JS + EXPRESS  (server.js)
            |
            | SQL SELECT com parâmetros ($1, $2, ...)
            v
POSTGRESQL   localhost:5432 / tp_fema
            |
            |-- estado                |-- desastre
            |-- condado               |-- desastre_afetou_lugar
            |-- localizacao           |-- incidente_ocorre_local
            `-- incidente
```

**Por que há um servidor Node.js se o site usa HTML, CSS e JS?** O navegador não pode acessar diretamente o PostgreSQL com senha. O Node.js fica entre o site e o banco. A interface continua sendo feita em HTML, CSS e JavaScript, como na disciplina de desenvolvimento web.

## 5. Arquivos do projeto

```text
fema-atlas-web/
├── public/
│   ├── index.html        ← HTML da interface
│   ├── styles.css        ← layout, responsividade, gráficos
│   └── app.js            ← JS, filtros, tabelas, gráficos e interações
├── sql/
│   ├── validar_banco.sql  ← conferência dos registros
│   └── consultas_site.sql ← exemplos das consultas do dashboard
├── tests/
│   └── helpers.test.js    ← testes de validação da API
├── server.js              ← API Express e SQL, conectada ao PostgreSQL
├── package.json           ← dependências do Node.js
├── .env.example           ← modelo da configuração local
├── .gitignore
└── README.md
```

O arquivo `.env` é **local e privado**. O projeto não inclui `.env`, senha ou cópia do banco. Isso é intencional: os dados são lidos do PostgreSQL no computador que executa a aplicação.

## 6. Solução de problemas

- **`npm` não é reconhecido:** instale o Node.js e feche/abra o terminal.
- **`password authentication failed`:** reveja `PGUSER` e `PGPASSWORD` no `.env`.
- **`ECONNREFUSED 127.0.0.1:5432`:** inicie o serviço PostgreSQL; confira `PGHOST` e `PGPORT`.
- **`database "tp_fema" does not exist`:** nome incorreto ou banco criado em outro servidor do pgAdmin.
- **`relation "desastre" does not exist`:** conectou a outro banco ou as sete tabelas não estão no schema `public`.
- **Porta 3000 ocupada:** altere `PORT=3001` no `.env` e acesse `http://localhost:3001`.
- **A tela mostra quantidades diferentes de 10.000:** a aplicação mostra o que existe **atualmente** no seu PostgreSQL. Isso não significa que o website inseriu ou alterou registros.
- **Site não abre usando só dois cliques em `index.html`:** é normal. Abra por `http://localhost:3000`, pois os dados precisam da API Node.js.
- **Site abre, mas os filtros não mostram resultados:** confira se a amostra de 10.000 registros foi carregada corretamente em `tp_fema`.

## 7. Para demonstrar na apresentação

1. Mostre **Visão geral** com os quatro indicadores e dois gráficos.
2. Abra **Explorar desastres** e pesquise `FLOOD` ou selecione um tipo de incidente.
3. Abra um resultado em **Detalhes**, mostrando as localidades e programas HM/PA/IA/IH.
4. Abra **Relatórios SQL**, alterne entre os três relatórios e mostre os rankings.
5. Abra **Sobre o projeto** e explique as cinco entidades, as duas tabelas N:N e a arquitetura HTML/CSS/JS → Node.js → PostgreSQL.
6. Se necessário, exiba `server.js` para mostrar `JOIN`, `GROUP BY`, `LIMIT`, parâmetros `$1` e as tabelas reais do trabalho.

### Segurança

Esta aplicação é indicada para apresentação local. Não publique o serviço diretamente na internet com o usuário administrador `postgres` e não compartilhe o arquivo `.env`. Para hospedagem pública, use autenticação e credenciais de acesso limitado, além de SSL/TLS adequados.
