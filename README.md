# WazzimaGiygg Core — Wiki Desktop

Plataforma colaborativa de wiki em formato de sistema operacional desktop (**MediaWiki + Wikidot + Fandom**), construída com **React 19**, **TypeScript**, **Vite**, **Tailwind CSS v4**, **Express** e **Firebase Firestore**.

---

## Principais Recursos

### 1. Experiência Desktop & Wiki Colaborativa
- Interface de área de trabalho com múltiplas janelas redimensionáveis, barra de tarefas, menus de contexto, busca global (`Ctrl+K` / popup de pesquisa) e propriedades de atalhos.
- Editor rico com sintaxe wiki (títulos, infoboxes, tabelas, avisos `[[info]]`, blocos expansíveis `[[spoiler|...]]`, categorias, tags, namespaces `artigo:`, `arquivo:` e `rascunho:`).
- Sistema completo de revisões, comentários, favoritos, lixeira e restauração.
- **Resiliência de conexão com Firestore**: long polling forçado com cache persistente multi-abas (fallback automático para memória), retentativas automáticas em erros transitórios de rede e botão de reconexão na inicialização.

### 2. Explorador Científico (55 Repositórios Abertos Ativos)
Janela integrada que consulta **55 repositórios acadêmicos reais** em paralelo (sem necessidade de chaves de API), com deduplicação automática por DOI/título e importação direta para a wiki como páginas formatadas com infobox, tabela bibliográfica e citações prontas.

#### Opções de Busca e Filtros
- **Grupos / Regiões**:
  - **Principais (14 rápidos)**: Crossref, arXiv, Europe PMC, DOAJ, Zenodo, PLOS, HAL Archives, DataCite, PubMed, OpenAIRE, ERIC, INSPIRE-HEP, NASA NTRS e World Bank.
  - **Todos os repositórios (55)** ou seleção de um **repositório individual**.
  - **Brasil (7)**: BDTD (IBICT), UFMG, UFSCar, UFV Locus, UNILA, UNESP e REDU (Unicamp).
  - **Portugal & Espanha (2)**: ULisboa e RiuNet (UPV).
  - **América Latina (9)**: Brasil (7) + CEPAL (ONU) e CONICET Digital (Argentina).
  - **EUA & Canadá (20)**: arXiv, PubMed, PMC, NCBI Bookshelf, ERIC, NASA NTRS, ClinicalTrials.gov, USGS, OSTI.gov, MedlinePlus, CaltechDATA, NBER, DSpace@MIT, Dryad, Borealis, QDR, ASU, FIU, UDel e UVA LibraData.
  - **Europa (17)**: Europe PMC, DOAJ, Zenodo, HAL, OpenAIRE, INSPIRE-HEP, ChEMBL, BioStudies, eLife, CERN Open Data, ULisboa, UPV, DataverseNL, DataverseNO, heiDATA, AUSSDA e UniMi.
  - **Saúde, Ciência & Dados (21)**: bases biomédicas, clínicas, biodiversidade, química, física e datasets científicos.
  - **Globais, ONU & Livros (13)**: Crossref, Crossref Books, DOAJ, DataCite, World Bank, Open Knowledge (World Bank), UN Digital Library, CiNii Research, OpenAIRE, CEPAL, GBIF, Dryad e NBER.
- **Campo de busca**: `Tudo`, `Título`, `Autor` ou `Resumo` (enviando filtros nativos às APIs compatíveis, como arXiv, Crossref, Europe PMC, DOAJ, PLOS, HAL, PubMed/PMC, ERIC, INSPIRE, NASA e BDTD).
- **Painel de Busca Avançada (operadores acadêmicos)**:
  - Todas as palavras
  - Frase exata (`"termo exato"`)
  - Qualquer uma das palavras (`OR`)
  - Excluir palavras (`-termo`)
  - Onde ocorrem os termos (`qualquer lugar` ou `intitle:`)
  - Autor (`author:nome`)
  - Periódico / veículo (`source:revista`)
- **Filtros combinados**: tipo de documento (`Artigo`, `Preprint`, `Tese / Dissertação`, `Dataset`, `Livro`, `Relatório / Estudo`), idioma (`Todos`, `Português`, `Inglês`, `Espanhol`), intervalo de ano (`De` – `Até`), **Acesso aberto** e **Com PDF**.
- **Ordenação**: `Relevância`, `Mais recentes`, `Mais antigos`, `Título (A–Z)` e `Mais citados`.
- **Citações instantâneas** com cópia rápida em **ABNT**, **APA 7**, **Vancouver**, **MLA 9**, **Chicago 17** e **BibTeX**.
- **Importação em lote** com detecção de duplicatas já existentes na wiki (por código DOI/ID ou título), escolha de namespace (`artigo:`, `arquivo:`, `rascunho:`) e status inicial (`publicado` ou `rascunho`).

### 3. Central de Notícias Recentes (10 Feeds RSS em PT-BR)
Agregador ao vivo com cache de 3 minutos, deduplicação por link/título e importação para a wiki:
- Google Notícias (Principais, Mundo, Economia, Tecnologia e Ciência)
- G1
- Agência Brasil
- BBC Brasil
- CNN Brasil
- Tecnoblog
- Busca personalizada via Google Notícias (PT-BR)

### 4. Editor de Imagens (`wazzima-paint-json/v1`)
- Editor vetorial/bitmap integrado para criação, edição, **redimensionamento de imagem** e exportação/importação em JSON (`wazzima-paint-json/v1`).
- Armazenamento vinculado ao banco de dados para inserção direta em artigos e páginas da wiki.

### 5. Governança, Controle de Acesso e 90 Predefinições
- Autenticação via Google Sign-In com papéis e status de conta (`bureaucrat`, moderação, restrição/bloqueio).
- Catálogo expandido com **90 predefinições** integradas (58 de uso comum + 32 administrativas).
- Gerenciamento de usuários, conformidade de privacidade/cookies e ferramentas administrativas especiais.

---

## Arquitetura do Projeto

```text
├── server.ts                        # Servidor Express + Vite (dev/prod) e rotas /api/*
├── server/
│   └── repoExplorer.ts              # Allowlist e adaptadores dos 55 repositórios + parser de busca
├── src/
│   ├── App.tsx                      # Shell do desktop OS, gerenciamento de janelas e bootstrap
│   ├── components/
│   │   ├── RepoExplorerWindow.tsx   # Explorador Científico + painel de Busca Avançada
│   │   ├── NewsImporterWindow.tsx   # Central de Notícias Recentes
│   │   ├── PaintEditorWindow.tsx    # Editor de Imagens JSON com redimensionamento
│   │   ├── WikiBrowserWindow.tsx    # Leitor e editor de páginas da wiki
│   │   ├── RichWikiEditor.tsx       # Editor rico com atalhos e predefinições
│   │   ├── WikiRenderer.tsx         # Renderizador seguro da sintaxe wiki
│   │   ├── GlobalSearchPopup.tsx    # Busca global do sistema desktop
│   │   ├── UserManagementWindow.tsx # Administração de usuários e papéis
│   │   └── governance/              # Módulos de governança e predefinições
│   ├── lib/
│   │   ├── firebase.ts              # Inicialização resiliente do Firestore (long polling + cache)
│   │   ├── assets.ts                # Ícones e recursos do desktop
│   │   └── validation.ts            # Sanitização, slugs e limites do blueprint
│   ├── services/
│   │   ├── repoExplorerService.ts   # Tipos, operadores, citações e importação científica
│   │   ├── newsService.ts           # Integração com /api/news
│   │   ├── wikiService.ts           # Operações CRUD e seed no Firestore
│   │   ├── governanceService.ts     # 90 predefinições e governança
│   │   └── wikiImagesService.ts     # Persistência de imagens JSON no banco
│   └── types/
│       └── wiki.ts                  # Tipagens centrais da aplicação
├── firestore.rules                  # Regras de segurança do Cloud Firestore
├── firebase-blueprint.json          # Esquema das coleções Firestore
├── index.html
├── package.json
└── vite.config.ts
```

---

## Rotas de API Internas (`/api/*`)

| Rota | Método | Descrição |
| --- | --- | --- |
| `/api/news/sources` | `GET` | Lista as 10 fontes RSS públicas em português |
| `/api/news` | `GET` | Retorna notícias agregadas (`source`, `q`, `limit`, `fresh`) |
| `/api/repos/sources` | `GET` | Lista os 55 repositórios científicos ativos e seus metadados |
| `/api/repos/search` | `GET` | Busca acadêmica paralela (`q`, `group`, `repo`, `field`, `lang`, `docType`, `sort`, `yearFrom`, `yearTo`, `oaOnly`, `pdfOnly`, `limit`, `fresh`) |

---

## Scripts Disponíveis

```bash
# Instalar dependências
npm install

# Executar em desenvolvimento (Express + Vite middlewares na porta 3000)
npm run dev

# Executar servidor Express
npm start

# Gerar build de produção do cliente
npm run build

# Verificar tipagem TypeScript
npm run lint
```

---

## Segurança e Boas Práticas
- **Lista fixa de destinos externos**: tanto os feeds RSS quanto os 55 repositórios acadêmicos são consultados exclusivamente a partir de listas estáticas no servidor, impedindo redirecionamento arbitrário de requisições.
- **Validação rigorosa de entrada**: grupos, campos de busca, idiomas, tipos de documento, ordenação, anos e limites numéricos são validados no servidor antes de executar consultas.
- **Sanitização de texto e links**: todos os metadados externos têm HTML removido e entidades decodificadas com segurança, aceitando apenas URLs nos protocolos `http:` e `https:`.
- **Concorrência controlada e cache em memória**: buscas amplas (como `Todos os repositórios`) usam limite de concorrência, timeout por repositório e cache de 5 minutos para manter resposta estável.
- **Firestore protegido**: todas as gravações de artigos, imagens e governança respeitam `firestore.rules` e o controle de papéis/status da conta autenticada.
