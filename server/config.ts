import fs from "node:fs";
import path from "node:path";

export type AppConfig = {
  jev: {
    baseUrl: string;
    apiKey: string;
    model: string;
  };
};

const configPath = path.join(process.cwd(), "config.json");
const examplePath = path.join(process.cwd(), "config.example.json");

export function readConfig(): AppConfig {
  if (!fs.existsSync(configPath) && fs.existsSync(examplePath)) fs.copyFileSync(examplePath, configPath);
  if (!fs.existsSync(configPath)) return defaultConfig();
  const raw = JSON.parse(fs.readFileSync(configPath, "utf8")) as Partial<AppConfig>;
  return {
    jev: {
      baseUrl: (raw.jev?.baseUrl || "https://api.typesafe.ai").replace(/\/$/, ""),
      apiKey: raw.jev?.apiKey || "",
      model: raw.jev?.model || "jev-latest",
    },
  };
}

function defaultConfig(): AppConfig {
  return {
    jev: { baseUrl: "https://api.typesafe.ai", apiKey: "", model: "jev-latest" },
  };
}

export function writeConfig(next: AppConfig): void {
  const jev = next.jev ?? defaultConfig().jev;
  fs.writeFileSync(configPath, JSON.stringify({
    jev: {
      baseUrl: (jev.baseUrl || "https://api.typesafe.ai").replace(/\/$/, ""),
      apiKey: jev.apiKey || "",
      model: jev.model || "jev-latest",
    },
  }, null, 2));
}

export function jevReady(): boolean {
  const config = readConfig();
  return Boolean(config.jev.apiKey && config.jev.model && config.jev.baseUrl);
}
