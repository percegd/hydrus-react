# Deploy — Hydrus React

Frontend: Vercel, atualiza sozinho a cada push na `main` do GitHub
(`percegd/hydrus-react`). Site: https://hydrus-react-blond.vercel.app/

Backend: Cloud Run, imagem Docker da raiz do repositório (`Dockerfile`).
Push no GitHub **não** atualiza o backend; é preciso novo deploy.

## Atualizar o backend

Pré-requisito: `gcloud` instalado e autenticado na conta do projeto
(`gcloud auth login`, `gcloud config set project <PROJETO>`).

Descobrir o serviço e a região (uma vez):

```bash
gcloud run services list
```

Deploy a partir da pasta do projeto, com o código já atualizado:

```bash
cd ~/Documents/Hydrus-react
gcloud run deploy <SERVICO> --source . --region <REGIAO> --allow-unauthenticated
```

O `--source .` builda a imagem do `Dockerfile` da raiz (instala
`packages/hydrus-core` e `backend/requirements.txt`, sobe uvicorn na
porta injetada em `PORT`).

## Conferir

```bash
curl <URL_DO_SERVICO>/health
```

E rodar a simulação padrão no site: os números devem mudar quando o
núcleo físico muda. Se ficarem idênticos até a casa decimal, o backend
antigo ainda está servindo.

## Histórico

- 2026-12-13: correções do benchmark vs HYDRUS-1D pushadas na main
  (commit 22461ff); frontend atualizou, backend aguardando deploy.
