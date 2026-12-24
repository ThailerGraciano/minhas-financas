import { MARKET_ITEM_CATEGORIES, TRANSACTION_TYPES } from "./schemas";

interface OpenApiDocument {
  openapi: "3.1.0";
  info: {
    title: string;
    version: string;
    description: string;
  };
  servers: Array<{ url: string; description: string }>;
  security: Array<Record<string, string[]>>;
  tags: Array<{ name: string; description: string }>;
  paths: Record<string, Record<string, unknown>>;
  components: {
    securitySchemes: Record<string, unknown>;
    schemas: Record<string, unknown>;
    responses: Record<string, unknown>;
  };
}

export function buildMuseOpenApiSpec(baseUrl: string): OpenApiDocument {
  const normalizedBaseUrl = baseUrl.replace(/\/+$/, "");

  return {
    openapi: "3.1.0",
    info: {
      title: "Minhas Finanças — Meta Muse API",
      version: "1.0.0",
      description: [
        "API REST autenticada para integração com o Meta Muse (Custom Connector / agente financeiro).",
        "",
        "Fluxo recomendado para cadastrar cupom fiscal (notinha de mercado):",
        "1. Consulte GET /api/muse/transactions (ex.: filtrando por data/valor/loja) e verifique o campo `hasMarketReceipt`.",
        "2. Se a despesa já existir, envie POST /api/muse/market/receipts com `receipt` + `transactionIds`.",
        "3. Se a despesa ainda não existir, consulte GET /api/muse/accounts, GET /api/muse/credit-cards e GET /api/muse/categories para obter IDs válidos, depois envie POST /api/muse/market/receipts com `receipt` + `transaction`.",
        "",
        "Categorias permitidas para itens do cupom:",
        MARKET_ITEM_CATEGORIES.join(", "),
        "",
        "Regras de valores por item:",
        "- `original_price = unit_price * quantity`",
        "- `discount_amount`: desconto aplicado no item (0 se não houver)",
        "- `net_price = original_price - discount_amount`",
      ].join("\n"),
    },
    servers: [
      {
        url: normalizedBaseUrl,
        description: "Servidor atual",
      },
    ],
    security: [{ bearerAuth: [] }, { apiKeyAuth: [] }],
    tags: [
      { name: "Contas e Cartões", description: "Consulta de saldos, cartões, faturas e limites (somente leitura)." },
      { name: "Categorias", description: "Consulta de categorias e subcategorias disponíveis (somente leitura)." },
      { name: "Resumo", description: "Resumo financeiro por mês de competência (somente leitura)." },
      { name: "Transações", description: "Consulta, criação, edição e exclusão de lançamentos financeiros." },
      { name: "Mercado", description: "Consulta, cadastro e exclusão de cupons fiscais e vínculo com despesas." },
    ],
    paths: {
      "/api/muse/accounts": {
        get: {
          tags: ["Contas e Cartões"],
          operationId: "listAccounts",
          summary: "Listar contas e saldos",
          description: "[LEITURA] Retorna todas as contas, carteiras e reservas do usuário com saldo atual e saldo total.",
          responses: {
            "200": {
              description: "Lista de contas e saldo total.",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      accounts: { type: "array", items: { $ref: "#/components/schemas/Account" } },
                      totalBalance: { type: "number" },
                    },
                    required: ["accounts", "totalBalance"],
                  },
                },
              },
            },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "503": { $ref: "#/components/responses/ServiceUnavailable" },
            "500": { $ref: "#/components/responses/InternalError" },
          },
        },
      },
      "/api/muse/credit-cards": {
        get: {
          tags: ["Contas e Cartões"],
          operationId: "listCreditCards",
          summary: "Listar cartões de crédito",
          description:
            "[LEITURA] Retorna os cartões cadastrados com limite total, limite usado/disponível e resumo da fatura alvo.",
          parameters: [
            {
              name: "month",
              in: "query",
              required: false,
              description: "Mês de competência global no formato YYYY-MM.",
              schema: { type: "string", pattern: "^\\d{4}-\\d{2}$" },
            },
          ],
          responses: {
            "200": {
              description: "Cartões de crédito e resumo de fatura.",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      competencyMonth: { type: "string" },
                      closingDay: { type: "integer" },
                      creditCards: { type: "array", items: { $ref: "#/components/schemas/CreditCard" } },
                    },
                    required: ["competencyMonth", "closingDay", "creditCards"],
                  },
                },
              },
            },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "422": { $ref: "#/components/responses/ValidationError" },
            "503": { $ref: "#/components/responses/ServiceUnavailable" },
            "500": { $ref: "#/components/responses/InternalError" },
          },
        },
      },
      "/api/muse/categories": {
        get: {
          tags: ["Categorias"],
          operationId: "listCategories",
          summary: "Listar categorias e subcategorias",
          description: "[LEITURA] Use para descobrir categoryId e subcategoryId válidos antes de criar transações.",
          parameters: [
            {
              name: "type",
              in: "query",
              required: false,
              schema: { type: "string", enum: ["income", "expense", "transfer"] },
            },
          ],
          responses: {
            "200": {
              description: "Lista de categorias com suas subcategorias.",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      categories: { type: "array", items: { $ref: "#/components/schemas/Category" } },
                    },
                    required: ["categories"],
                  },
                },
              },
            },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "422": { $ref: "#/components/responses/ValidationError" },
            "503": { $ref: "#/components/responses/ServiceUnavailable" },
            "500": { $ref: "#/components/responses/InternalError" },
          },
        },
      },
      "/api/muse/summary": {
        get: {
          tags: ["Resumo"],
          operationId: "getFinancialSummary",
          summary: "Obter resumo do mês de competência",
          description: "[LEITURA] Retorna receitas, despesas (pagas/pendentes/fixas/variáveis/parceladas), saldo e faturas.",
          parameters: [
            {
              name: "month",
              in: "query",
              required: false,
              description: "Mês de competência (YYYY-MM). Padrão: competência atual pelo closingDay.",
              schema: { type: "string", pattern: "^\\d{4}-\\d{2}$" },
            },
            {
              name: "dateMode",
              in: "query",
              required: false,
              schema: { type: "string", enum: ["due_date", "launch_date"], default: "due_date" },
            },
          ],
          responses: {
            "200": {
              description: "Resumo financeiro do período.",
              content: { "application/json": { schema: { $ref: "#/components/schemas/Summary" } } },
            },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "422": { $ref: "#/components/responses/ValidationError" },
            "503": { $ref: "#/components/responses/ServiceUnavailable" },
            "500": { $ref: "#/components/responses/InternalError" },
          },
        },
      },
      "/api/muse/transactions": {
        get: {
          tags: ["Transações"],
          operationId: "listTransactions",
          summary: "Consultar transações",
          description:
            "[LEITURA] Lista transações filtráveis por mês, intervalo de datas, tipo, status, conta, cartão, categoria ou texto. Inclui `marketReceiptIds` e `hasMarketReceipt`.",
          parameters: [
            { name: "month", in: "query", schema: { type: "string", pattern: "^\\d{4}-\\d{2}$" } },
            { name: "dateMode", in: "query", schema: { type: "string", enum: ["due_date", "launch_date"], default: "due_date" } },
            { name: "from", in: "query", schema: { type: "string", format: "date" } },
            { name: "to", in: "query", schema: { type: "string", format: "date" } },
            { name: "type", in: "query", schema: { type: "string", enum: [...TRANSACTION_TYPES] } },
            { name: "status", in: "query", schema: { type: "string", enum: ["pending", "paid", "ignored"] } },
            { name: "accountId", in: "query", schema: { type: "integer", minimum: 1 } },
            { name: "creditCardId", in: "query", schema: { type: "integer", minimum: 1 } },
            { name: "categoryId", in: "query", schema: { type: "integer", minimum: 1 } },
            { name: "query", in: "query", schema: { type: "string" } },
            { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 100, default: 50 } },
            { name: "offset", in: "query", schema: { type: "integer", minimum: 0, default: 0 } },
          ],
          responses: {
            "200": {
              description: "Lista de transações.",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      transactions: { type: "array", items: { $ref: "#/components/schemas/Transaction" } },
                      count: { type: "integer" },
                      limit: { type: "integer" },
                      offset: { type: "integer" },
                    },
                    required: ["transactions", "count", "limit", "offset"],
                  },
                },
              },
            },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "422": { $ref: "#/components/responses/ValidationError" },
            "503": { $ref: "#/components/responses/ServiceUnavailable" },
            "500": { $ref: "#/components/responses/InternalError" },
          },
        },
        post: {
          tags: ["Transações"],
          operationId: "createTransaction",
          summary: "Criar transação",
          description:
            "[ESCRITA] Cria receita, despesa em conta, transferência entre contas ou despesa no cartão (única ou parcelada). Suporta `idempotencyKey` para evitar duplicações em reenvios.",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/CreateTransactionRequest" },
              },
            },
          },
          responses: {
            "201": { description: "Transação criada." },
            "200": { description: "Replay idempotente (transação já existente para a mesma idempotencyKey)." },
            "400": { $ref: "#/components/responses/BadRequest" },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "404": { $ref: "#/components/responses/NotFound" },
            "422": { $ref: "#/components/responses/ValidationError" },
            "503": { $ref: "#/components/responses/ServiceUnavailable" },
            "500": { $ref: "#/components/responses/InternalError" },
          },
        },
      },
      "/api/muse/transactions/{id}": {
        get: {
          tags: ["Transações"],
          operationId: "getTransaction",
          summary: "Obter transação por ID",
          description: "[LEITURA] Retorna detalhes completos de uma transação.",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer", minimum: 1 } }],
          responses: {
            "200": {
              description: "Transação encontrada.",
              content: { "application/json": { schema: { $ref: "#/components/schemas/Transaction" } } },
            },
            "400": { $ref: "#/components/responses/BadRequest" },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "404": { $ref: "#/components/responses/NotFound" },
            "503": { $ref: "#/components/responses/ServiceUnavailable" },
            "500": { $ref: "#/components/responses/InternalError" },
          },
        },
        patch: {
          tags: ["Transações"],
          operationId: "updateTransaction",
          summary: "Atualizar transação ou dar baixa",
          description: "[ESCRITA] Atualiza campos da transação (ex.: status: 'paid' ou 'pending') recalculando saldos atomicamente.",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer", minimum: 1 } }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/UpdateTransactionRequest" },
              },
            },
          },
          responses: {
            "200": {
              description: "Transação atualizada.",
              content: { "application/json": { schema: { $ref: "#/components/schemas/Transaction" } } },
            },
            "400": { $ref: "#/components/responses/BadRequest" },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "404": { $ref: "#/components/responses/NotFound" },
            "422": { $ref: "#/components/responses/ValidationError" },
            "503": { $ref: "#/components/responses/ServiceUnavailable" },
            "500": { $ref: "#/components/responses/InternalError" },
          },
        },
        delete: {
          tags: ["Transações"],
          operationId: "deleteTransaction",
          summary: "Excluir transação",
          description:
            "[ESCRITA/SENSÍVEL] Remove a transação (ou ela e parcelas futuras quando mode=future), revertendo saldos e desvinculando cupons de mercado associados.",
          parameters: [
            { name: "id", in: "path", required: true, schema: { type: "integer", minimum: 1 } },
            { name: "mode", in: "query", schema: { type: "string", enum: ["single", "future"], default: "single" } },
          ],
          responses: {
            "200": {
              description: "Transação excluída.",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: { deletedIds: { type: "array", items: { type: "integer" } } },
                    required: ["deletedIds"],
                  },
                },
              },
            },
            "400": { $ref: "#/components/responses/BadRequest" },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "404": { $ref: "#/components/responses/NotFound" },
            "422": { $ref: "#/components/responses/ValidationError" },
            "503": { $ref: "#/components/responses/ServiceUnavailable" },
            "500": { $ref: "#/components/responses/InternalError" },
          },
        },
      },
      "/api/muse/market/receipts": {
        get: {
          tags: ["Mercado"],
          operationId: "listMarketReceipts",
          summary: "Listar cupons de mercado",
          description: "[LEITURA] Lista cupons fiscais filtrando por mês de competência, datas ou nome do estabelecimento.",
          parameters: [
            { name: "month", in: "query", schema: { type: "string", pattern: "^\\d{4}-\\d{2}$" } },
            { name: "from", in: "query", schema: { type: "string", format: "date" } },
            { name: "to", in: "query", schema: { type: "string", format: "date" } },
            { name: "storeName", in: "query", schema: { type: "string" } },
            { name: "includeItems", in: "query", schema: { type: "string", enum: ["true", "false"], default: "false" } },
            { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 100, default: 30 } },
          ],
          responses: {
            "200": { description: "Lista de cupons de mercado e total gasto." },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "422": { $ref: "#/components/responses/ValidationError" },
            "503": { $ref: "#/components/responses/ServiceUnavailable" },
            "500": { $ref: "#/components/responses/InternalError" },
          },
        },
        post: {
          tags: ["Mercado"],
          operationId: "createMarketReceipt",
          summary: "Cadastrar cupom de mercado e vincular ou criar despesa",
          description: [
            "[ESCRITA] Operação atômica que salva o cupom fiscal e seus itens no módulo de Mercado.",
            "- Envie `transactionIds` (ou `transactionId`) para vincular a despesas já existentes.",
            "- OU envie `transaction` para criar uma nova despesa (`expense` ou `credit_card_expense`) e vinculá-la automaticamente.",
            "- OU envie `allowUnlinked: true` para salvar o cupom sem transação vinculada.",
            "- Se `transaction.amount` for omitido, usa a soma de `net_price` dos itens.",
            "- Suporta `transaction.idempotencyKey` para evitar duplicação do cupom e da despesa.",
          ].join("\n"),
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/CreateMarketReceiptRequest" },
                examples: {
                  linkExisting: {
                    summary: "Vincular a uma despesa existente",
                    value: {
                      receipt: {
                        storeName: "Supermercado Exemplo",
                        date: "2026-12-24",
                        items: [
                          {
                            description: "Arroz Tipo 1 5kg",
                            quantity: 1,
                            unit_measure: "UN",
                            category: "Mercearia",
                            unit_price: 29.9,
                            original_price: 29.9,
                            discount_amount: 0,
                            net_price: 29.9,
                          },
                        ],
                      },
                      transactionIds: [123],
                    },
                  },
                  createAndLink: {
                    summary: "Criar nova despesa e vincular automaticamente",
                    value: {
                      receipt: {
                        storeName: "Supermercado Exemplo",
                        date: "2026-12-24",
                        items: [
                          {
                            description: "Arroz Tipo 1 5kg",
                            quantity: 1,
                            unit_measure: "UN",
                            category: "Mercearia",
                            unit_price: 29.9,
                            original_price: 29.9,
                            discount_amount: 2.0,
                            net_price: 27.9,
                          },
                        ],
                      },
                      transaction: {
                        type: "expense",
                        description: "Compra - Supermercado Exemplo",
                        accountId: 1,
                        categoryId: 5,
                        subcategoryId: 12,
                        status: "paid",
                        idempotencyKey: "nfce-2026-12-24-supermercado-exemplo-2790",
                      },
                    },
                  },
                },
              },
            },
          },
          responses: {
            "201": {
              description: "Cupom cadastrado (e transação criada/vinculada).",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/CreateMarketReceiptResponse" },
                },
              },
            },
            "200": {
              description: "Replay idempotente (cupom e transação já cadastrados para a idempotencyKey informada).",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/CreateMarketReceiptResponse" },
                },
              },
            },
            "400": { $ref: "#/components/responses/BadRequest" },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "404": { $ref: "#/components/responses/NotFound" },
            "422": { $ref: "#/components/responses/ValidationError" },
            "503": { $ref: "#/components/responses/ServiceUnavailable" },
            "500": { $ref: "#/components/responses/InternalError" },
          },
        },
      },
      "/api/muse/market/receipts/{id}": {
        get: {
          tags: ["Mercado"],
          operationId: "getMarketReceipt",
          summary: "Obter detalhes de um cupom de mercado",
          description: "[LEITURA] Retorna cabeçalho, todos os itens e transações vinculadas ao cupom.",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
          responses: {
            "200": { description: "Detalhes do cupom de mercado." },
            "400": { $ref: "#/components/responses/BadRequest" },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "404": { $ref: "#/components/responses/NotFound" },
            "503": { $ref: "#/components/responses/ServiceUnavailable" },
            "500": { $ref: "#/components/responses/InternalError" },
          },
        },
        delete: {
          tags: ["Mercado"],
          operationId: "deleteMarketReceipt",
          summary: "Excluir cupom de mercado",
          description: "[ESCRITA/SENSÍVEL] Exclui o cupom, seus itens e vínculos (não exclui a transação financeira vinculada).",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
          responses: {
            "200": {
              description: "Cupom excluído.",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      deletedReceiptId: { type: "string", format: "uuid" },
                      unlinkedTransactionIds: { type: "array", items: { type: "integer" } },
                    },
                    required: ["deletedReceiptId", "unlinkedTransactionIds"],
                  },
                },
              },
            },
            "400": { $ref: "#/components/responses/BadRequest" },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "404": { $ref: "#/components/responses/NotFound" },
            "503": { $ref: "#/components/responses/ServiceUnavailable" },
            "500": { $ref: "#/components/responses/InternalError" },
          },
        },
      },
    },
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          description: "Envie `Authorization: Bearer <MUSE_API_KEY>`.",
        },
        apiKeyAuth: {
          type: "apiKey",
          in: "header",
          name: "X-API-Key",
          description: "Alternativa ao Bearer: envie `X-API-Key: <MUSE_API_KEY>`.",
        },
      },
      responses: {
        BadRequest: { description: "Requisição malformada (JSON inválido ou parâmetro inválido)." },
        Unauthorized: { description: "API key ausente ou inválida." },
        NotFound: { description: "Recurso não encontrado ou não pertence ao usuário configurado." },
        ValidationError: { description: "Erro de validação nos parâmetros ou corpo JSON." },
        ServiceUnavailable: { description: "Variáveis MUSE_API_KEY ou MUSE_USER_ID não configuradas no servidor." },
        InternalError: { description: "Erro interno no servidor." },
      },
      schemas: {
        Account: {
          type: "object",
          properties: {
            id: { type: "integer" },
            name: { type: "string" },
            type: { type: "string" },
            currentBalance: { type: "number" },
            targetAmount: { type: ["number", "null"] },
          },
          required: ["id", "name", "type", "currentBalance"],
        },
        CreditCard: {
          type: "object",
          properties: {
            id: { type: "integer" },
            name: { type: "string" },
            creditLimit: { type: "number" },
            closingDay: { type: "integer" },
            dueDay: { type: "integer" },
            invoiceMonth: { type: "string" },
            invoiceTotal: { type: "number" },
            invoicePaid: { type: "number" },
            invoicePending: { type: "number" },
            usedLimit: { type: "number" },
            availableLimit: { type: "number" },
          },
          required: ["id", "name", "creditLimit", "closingDay", "dueDay", "invoiceMonth", "availableLimit"],
        },
        Category: {
          type: "object",
          properties: {
            id: { type: "integer" },
            name: { type: "string" },
            type: { type: "string" },
            icon: { type: "string" },
            subcategories: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  id: { type: "integer" },
                  name: { type: "string" },
                },
                required: ["id", "name"],
              },
            },
          },
          required: ["id", "name", "type", "subcategories"],
        },
        Summary: {
          type: "object",
          properties: {
            competencyMonth: { type: "string" },
            dateMode: { type: "string", enum: ["due_date", "launch_date"] },
            closingDay: { type: "integer" },
            totalBalance: { type: "number" },
            totalIncome: { type: "number" },
            paidIncome: { type: "number" },
            pendingIncome: { type: "number" },
            totalExpense: { type: "number" },
            paidExpense: { type: "number" },
            pendingExpense: { type: "number" },
            fixedExpense: { type: "number" },
            variableExpense: { type: "number" },
            installmentExpense: { type: "number" },
            netBalance: { type: "number" },
            transactionCount: { type: "integer" },
            cardInvoices: { type: "array", items: { type: "object" } },
          },
        },
        Transaction: {
          type: "object",
          properties: {
            id: { type: "integer" },
            type: { type: "string", enum: [...TRANSACTION_TYPES] },
            description: { type: "string" },
            amount: { type: "number" },
            status: { type: "string" },
            launchDate: { type: "string", format: "date" },
            dueDate: { type: "string", format: "date" },
            competencyMonth: { type: "string" },
            invoiceMonth: { type: ["string", "null"] },
            accountId: { type: ["integer", "null"] },
            accountName: { type: ["string", "null"] },
            creditCardId: { type: ["integer", "null"] },
            creditCardName: { type: ["string", "null"] },
            categoryId: { type: "integer" },
            categoryName: { type: ["string", "null"] },
            subcategoryId: { type: ["integer", "null"] },
            subcategoryName: { type: ["string", "null"] },
            installmentCurrent: { type: ["integer", "null"] },
            installmentTotal: { type: ["integer", "null"] },
            observations: { type: ["string", "null"] },
            marketReceiptIds: { type: "array", items: { type: "string", format: "uuid" } },
            hasMarketReceipt: { type: "boolean" },
          },
        },
        CreateTransactionRequest: {
          type: "object",
          required: ["type", "description", "amount"],
          properties: {
            type: { type: "string", enum: [...TRANSACTION_TYPES] },
            description: { type: "string", maxLength: 255 },
            amount: { type: "number", exclusiveMinimum: 0 },
            accountId: { type: ["integer", "null"] },
            destinationAccountId: { type: ["integer", "null"] },
            creditCardId: { type: ["integer", "null"] },
            categoryId: { type: ["integer", "null"] },
            subcategoryId: { type: ["integer", "null"] },
            launchDate: { type: "string", format: "date" },
            dueDate: { type: "string", format: "date" },
            invoiceMonth: { type: ["string", "null"], pattern: "^\\d{4}-\\d{2}$" },
            status: { type: "string", enum: ["pending", "paid"] },
            observations: { type: ["string", "null"], maxLength: 500 },
            installmentTotal: { type: "integer", minimum: 1, maximum: 120 },
            currentInstallment: { type: "integer", minimum: 1, default: 1 },
            isTotalAmount: { type: "boolean", default: false },
            idempotencyKey: { type: "string", maxLength: 200 },
          },
        },
        UpdateTransactionRequest: {
          type: "object",
          properties: {
            description: { type: "string", maxLength: 255 },
            amount: { type: "number", exclusiveMinimum: 0 },
            status: { type: "string", enum: ["pending", "paid"] },
            launchDate: { type: "string", format: "date" },
            dueDate: { type: "string", format: "date" },
            invoiceMonth: { type: ["string", "null"], pattern: "^\\d{4}-\\d{2}$" },
            categoryId: { type: "integer", minimum: 1 },
            subcategoryId: { type: ["integer", "null"], minimum: 1 },
            accountId: { type: ["integer", "null"], minimum: 1 },
            destinationAccountId: { type: ["integer", "null"], minimum: 1 },
            creditCardId: { type: ["integer", "null"], minimum: 1 },
            observations: { type: ["string", "null"], maxLength: 500 },
          },
        },
        MarketReceiptItem: {
          type: "object",
          required: ["description", "quantity", "unit_measure", "category", "unit_price", "original_price", "net_price"],
          properties: {
            description: { type: "string", maxLength: 255 },
            quantity: { type: "number", exclusiveMinimum: 0 },
            unit_measure: { type: "string", maxLength: 10 },
            category: { type: "string", enum: [...MARKET_ITEM_CATEGORIES] },
            unit_price: { type: "number", minimum: 0 },
            original_price: { type: "number", minimum: 0 },
            discount_amount: { type: "number", minimum: 0, default: 0 },
            net_price: { type: "number", minimum: 0 },
          },
        },
        CreateMarketReceiptRequest: {
          type: "object",
          required: ["receipt"],
          properties: {
            receipt: {
              type: "object",
              required: ["storeName", "date", "items"],
              properties: {
                storeName: { type: "string", maxLength: 255 },
                date: { type: "string", description: "YYYY-MM-DD ou ISO 8601." },
                items: {
                  type: "array",
                  minItems: 1,
                  items: { $ref: "#/components/schemas/MarketReceiptItem" },
                },
              },
            },
            transactionId: { type: "integer", minimum: 1 },
            transactionIds: { type: "array", minItems: 1, items: { type: "integer", minimum: 1 } },
            allowUnlinked: { type: "boolean", default: false },
            transaction: {
              type: "object",
              required: ["type", "categoryId"],
              properties: {
                type: { type: "string", enum: ["expense", "credit_card_expense"] },
                description: { type: "string", maxLength: 255 },
                amount: { type: "number", exclusiveMinimum: 0 },
                accountId: { type: ["integer", "null"] },
                creditCardId: { type: ["integer", "null"] },
                categoryId: { type: "integer", minimum: 1 },
                subcategoryId: { type: ["integer", "null"], minimum: 1 },
                launchDate: { type: "string", format: "date" },
                dueDate: { type: "string", format: "date" },
                invoiceMonth: { type: ["string", "null"], pattern: "^\\d{4}-\\d{2}$" },
                status: { type: "string", enum: ["pending", "paid"] },
                observations: { type: ["string", "null"], maxLength: 500 },
                installmentTotal: { type: "integer", minimum: 1, maximum: 120 },
                isTotalAmount: { type: "boolean", default: true },
                idempotencyKey: { type: "string", maxLength: 200 },
              },
            },
          },
        },
        CreateMarketReceiptResponse: {
          type: "object",
          required: [
            "idempotentReplay",
            "receiptId",
            "storeName",
            "date",
            "totalAmount",
            "itemsCount",
            "linkedTransactionIds",
            "createdTransactionId",
            "createdTransactionIds",
          ],
          properties: {
            idempotentReplay: { type: "boolean" },
            receiptId: { type: "string", format: "uuid" },
            storeName: { type: "string" },
            date: { type: "string", format: "date" },
            totalAmount: { type: "number" },
            itemsCount: { type: "integer" },
            linkedTransactionIds: { type: "array", items: { type: "integer" } },
            createdTransactionId: { type: ["integer", "null"] },
            createdTransactionIds: { type: "array", items: { type: "integer" } },
          },
        },
      },
    },
  };
}
