# VagaOS

Plataforma multiusuário para busca **exclusiva de vagas remotas** no Brasil, análise ATS com IA, geração de PDF ATS-friendly, gerenciamento de candidaturas e automação assistida segura.

## Stack

- **Web**: React 18 + TypeScript + Vite + Tailwind CSS + TanStack Query + React Router
- **API**: Node.js 22 + TypeScript + Fastify + Prisma + PostgreSQL + Argon2id + JWT + Pino
- **Worker**: Python 3.11 + FastAPI + Pydantic + google-genai + python-jobspy + Jinja2 + WeasyPrint + Playwright
- **Infra**: Docker, Docker Compose, Kubernetes, GitHub Actions

## Funcionalidades principais

### 100% remoto
- Vagas presenciais/híbridas são rejeitadas na ingestão/normalização.
- Filtros: salário mín/máx, moeda (`BRL/USD/EUR`), periodicidade (`MONTHLY/HOURLY/YEARLY`), `includeUndisclosedSalary`, recência/intervalo de datas, ordenação.
- Filtro por plataforma: Indeed, LinkedIn, Glassdoor, Google Jobs, Gupy (e todas).
- Prioridade padrão de listagem: **PHP** primeiro, depois **ReactJS**, depois demais vagas (com recência dentro do grupo).

### Autenticação e conta
- Cadastro com **e-mail + senha** (mínimo 8 caracteres, com ao menos 1 letra e 1 número).
- Login/logout/refresh com JWT access token + refresh token rotativo em cookie `HttpOnly`, `SameSite=Strict`, `Secure` configurável.
- Recuperação de senha por e-mail: resposta genérica (anti-enumeração), token aleatório, hash SHA-256 persistido, expiração 30 min, uso único, cooldown anti-spam e invalidação de tokens anteriores.
- Redefinição de senha invalida tokens de reset e revoga sessões/refresh tokens.
- Usuário logado altera senha informando a senha atual (`/change-password`), com revogação das sessões.
- Rate limit reforçado em rotas sensíveis de autenticação (login/registro/reset/refresh).

### CV e ATS
- Menu **CV** para salvar até **2 currículos**: **Português** e **Inglês**.
- Upload de CV em **PDF** (extração de texto no backend) ou edição manual do texto.
- Cada vaga mostra **aderência ATS 0-100** ao CV, usando o CV mais compatível com o idioma da vaga (PT/EN).
- Análise ATS detalhada + PDF ATS-friendly via worker (`google-genai` + `Pydantic` + `Jinja2/WeasyPrint`), com regra anti-alucinação.
- Download de PDF autenticado e isolado por `userId`.

### Candidaturas
- Status: `NEW, ANALYZED, PDF_READY, QUEUED_APPLY, NEEDS_USER_ACTION, APPLIED, INTERVIEW, OFFER, REJECTED, WITHDRAWN, FAILED`.
- Auditoria por eventos de transição, notas, próxima etapa, métricas básicas.

### UI/UX
- **Dark-first** com toggle claro/escuro (persistido).
- Layout responsivo.
- Menu hambúrguer com: Home, CV, Configs, Vagas Remotas, Candidaturas.
- Card de vaga totalmente clicável (abre a vaga); botão **Analisar ATS + PDF** no canto inferior direito do card.
- Botão **Faça Uma Doação** centralizado no header, abrindo modal responsivo com PIX dinâmico (QR Code + copia e cola), permitindo doação de qualquer valor.

## Estrutura

```text
vagaos/
├── .github/workflows/ci-cd.yml
├── apps/
│   ├── api/      # Fastify + Prisma
│   └── web/      # React + Vite + Tailwind
├── worker/       # FastAPI + ATS/PDF/Playwright
├── k8s/          # base + overlays/prod
├── docker-compose.yml
└── README.md
```

## Desenvolvimento local (Docker Compose)

```bash
docker compose up --build -d
```

Acessos:
- Web: http://localhost:5173
- API: http://localhost:3001/healthz
- Worker: http://localhost:8000/healthz
- Postgres: localhost:5432

> Na primeira execução, aplique as migrations:
> ```bash
> docker compose exec api npx prisma migrate deploy
> ```
> (fallback de desenvolvimento: `npx prisma db push --skip-generate`)

## Variáveis importantes

| Variável | Serviço | Descrição |
|---|---|---|
| `DATABASE_URL` | api | Conexão PostgreSQL |
| `JWT_ACCESS_SECRET` | api | Segredo JWT access (>=32 chars) |
| `JWT_REFRESH_SECRET` | api | Segredo reservado para evolução de refresh |
| `WORKER_INTERNAL_TOKEN` | api/worker | Token interno entre API e worker |
| `GEMINI_API_KEY` | worker | Chave Google Gemini (opcional; fallback dev) |
| `SMTP_*` | api | SMTP para reset de senha (sem SMTP usa console dev) |
| `PDF_OUTPUT_DIR` | worker/api | Diretório de PDFs gerados |

## Endpoints principais

### Auth
- `POST /api/auth/register` - cadastro (email, senha)
- `POST /api/auth/login` - login
- `POST /api/auth/refresh` - rotação de refresh token
- `POST /api/auth/logout` - logout
- `POST /api/auth/forgot-password` - recuperação por e-mail (resposta genérica)
- `POST /api/auth/reset-password` - redefinição por token
- `POST /api/auth/change-password` - alteração de senha (autenticado, sem senha antiga)

### Perfil/CV
- `GET /api/profile` - obter perfil/CVs
- `PUT /api/profile` - salvar `baseResume`, `baseResumeEn`, skills, etc.
- `POST /api/profile/upload-cv?lang=pt|en` - upload de PDF do CV

### Vagas remotas
- `GET /api/jobs/remote` - filtros: `workMode=REMOTE`, `query`, `source`, salário, moeda, periodicidade, `includeUndisclosedSalary`, datas, `sort`, `refresh` (default `false`; use `true` para atualizar/scrapar).
- Resposta inclui `atsScore` e `atsCvLang` quando o usuário tem CV salvo.

### ATS/PDF
- `POST /api/ats/analyze` - análise ATS + geração de PDF
- `GET /api/ats/resumes/:id/download` - download autenticado

### Candidaturas
- `GET /api/applications` - lista + métricas
- `PATCH /api/applications/:id/status` - transição de status com auditoria

## Kubernetes

Manifests em `k8s/base` e overlay em `k8s/overlays/prod`. O worker usa PVC `ReadWriteOnce` para `/data` (PDFs e perfis Playwright); escalar worker requer estratégia de sharding/afinidade por usuário.

## CI/CD

Workflow em `.github/workflows/ci-cd.yml`: lint/typecheck/test, build/push GHCR, validação kustomize/kubectl dry-run, deploy por overlay de produção.

## Segurança

- Não commitar segredos reais; usar `k8s/base/secret.example.yaml` como modelo.
- Em produção: HTTPS, `COOKIE_SECURE=true`, CORS restrito, rate limit reforçado em auth.
- Senhas com Argon2id; reset com token aleatório + hash SHA-256, expiração 30 min, uso único.
- Download de PDF valida ownership e caminho permitido.
- Automação Playwright assistida: perfil isolado por usuário, aprovação explícita antes de submit; captcha/teste/login/campo não mapeado => `NEEDS_USER_ACTION`.
