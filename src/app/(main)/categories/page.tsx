import { getCategories } from "@/app/actions/categories";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { isDefaultConsumptionNature } from "@/lib/consumption-types";
import { Tag } from "lucide-react";
import { CategoryTree, type Category } from "./category-tree";
import { AddCategoryDialog } from "./client-components";

export default async function CategoriesPage() {
  const categories = await getCategories();

  const mappedCategories: Category[] = categories.map((c) => ({
    id: c.id,
    name: c.name,
    icon: c.icon,
    type: c.type,
    isPredictable: c.isPredictable ?? false,
    defaultConsumptionNature: isDefaultConsumptionNature(c.defaultConsumptionNature)
      ? c.defaultConsumptionNature
      : null,
    subcategories: c.subcategories.map((s) => ({
      id: s.id,
      name: s.name,
      isPredictable: s.isPredictable ?? false,
      defaultConsumptionNature: isDefaultConsumptionNature(s.defaultConsumptionNature)
        ? s.defaultConsumptionNature
        : null,
    })),
  }));

  const expenseCategories = mappedCategories.filter((c) => c.type === "expense");
  const incomeCategories = mappedCategories.filter((c) => c.type === "income");

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-page-title text-foreground">Categorias</h1>
          <p className="text-subtitle">
            Gerencie suas categorias, subcategorias, previsão e natureza padrão de consumo.
          </p>
        </div>
        <AddCategoryDialog />
      </div>

      <div className="grid gap-6 lg:grid-cols-2 items-start">
        {/* Despesas */}
        <section className="space-y-3.5" aria-labelledby="categories-expense-heading">
          <div className="flex items-center justify-between gap-2">
            <h2
              id="categories-expense-heading"
              className="text-section-title text-foreground flex items-center gap-2"
            >
              <span className="size-2.5 rounded-full bg-expense" aria-hidden="true" />
              Despesas
            </h2>
            <Badge variant="expense" className="tabular-financial">
              {expenseCategories.length}
            </Badge>
          </div>
          {expenseCategories.length === 0 ? (
            <EmptyState
              surface="glass"
              size="sm"
              icon={<Tag className="size-5 text-text-secondary" />}
              title="Nenhuma categoria de despesa"
              description="Crie uma categoria de despesa para organizar seus gastos e projeções."
            />
          ) : (
            <CategoryTree categories={expenseCategories} />
          )}
        </section>

        {/* Receitas */}
        <section className="space-y-3.5" aria-labelledby="categories-income-heading">
          <div className="flex items-center justify-between gap-2">
            <h2
              id="categories-income-heading"
              className="text-section-title text-foreground flex items-center gap-2"
            >
              <span className="size-2.5 rounded-full bg-income" aria-hidden="true" />
              Receitas
            </h2>
            <Badge variant="success" className="tabular-financial">
              {incomeCategories.length}
            </Badge>
          </div>
          {incomeCategories.length === 0 ? (
            <EmptyState
              surface="glass"
              size="sm"
              icon={<Tag className="size-5 text-text-secondary" />}
              title="Nenhuma categoria de receita"
              description="Crie uma categoria de receita para acompanhar suas entradas."
            />
          ) : (
            <CategoryTree categories={incomeCategories} />
          )}
        </section>
      </div>
    </div>
  );
}
