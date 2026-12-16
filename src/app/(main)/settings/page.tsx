import { getTechnicalOverview } from "@/app/actions/backup";
import { getSettings } from "@/app/actions/settings";
import { SettingsClient } from "./settings-client";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Configurações | Minhas Finanças",
};

export default async function SettingsPage() {
  const [settings, technicalOverview] = await Promise.all([
    getSettings(),
    getTechnicalOverview(),
  ]);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-page-title text-foreground">Ajustes</h1>
        <p className="text-subtitle">
          Personalize sua experiência no aplicativo, consulte os dados técnicos e exporte backups locais.
        </p>
      </div>

      <SettingsClient
        initialClosingDay={settings.closingDay}
        initialTechnicalOverview={technicalOverview}
      />
    </div>
  );
}
