import type { AdapterConfigFieldsProps } from "../types";
import {
  Field,
  DraftInput,
} from "../../components/agent-config-primitives";

const inputClass =
  "w-full rounded-md border border-border px-2.5 py-1.5 bg-transparent outline-none text-sm font-mono placeholder:text-muted-foreground/40";

export function HermesLocalConfigFields({
  isCreate,
  values,
  set,
  config,
  eff,
  mark,
  models,
}: AdapterConfigFieldsProps) {
  const currentModel = isCreate
    ? (values?.model ?? "")
    : eff("adapterConfig", "model", String(config.model ?? ""));

  return (
    <>
      <Field label="Model" hint="Select a model from LM Studio. Must be loaded in LM Studio to work.">
        <select
          value={currentModel}
          onChange={(e) =>
            isCreate
              ? set?.({ model: e.target.value })
              : mark("adapterConfig", "model", e.target.value || undefined)
          }
          className={inputClass}
        >
          <option value="">Default (from Hermes config)</option>
          {models.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
      </Field>

      {!isCreate && (
        <>
          <Field label="Hermes Profile" hint="Path to a Hermes profile directory (e.g. ~/.hermes/profiles/ren-ceo). Each profile has its own SOUL.md, memory, and skills.">
            <DraftInput
              value={(() => {
                const env = config.env as Record<string, unknown> | undefined;
                if (!env || typeof env !== "object") return "";
                const raw = env.HERMES_HOME;
                if (typeof raw === "string") return raw;
                if (raw && typeof raw === "object" && "value" in raw) return String((raw as { value: unknown }).value ?? "");
                return "";
              })()}
              onCommit={(v) => {
                const currentEnv = (config.env && typeof config.env === "object" ? config.env : {}) as Record<string, unknown>;
                const nextEnv = { ...currentEnv };
                if (v.trim()) {
                  nextEnv.HERMES_HOME = v.trim();
                } else {
                  delete nextEnv.HERMES_HOME;
                }
                mark("adapterConfig", "env", Object.keys(nextEnv).length > 0 ? nextEnv : undefined);
              }}
              immediate
              className={inputClass}
              placeholder="~/.hermes/profiles/ren-ceo"
            />
          </Field>

          <Field label="Provider" hint="Set to 'auto' to use Hermes CLI's own config.">
            <DraftInput
              value={eff("adapterConfig", "provider", String(config.provider ?? "auto"))}
              onCommit={(v) => mark("adapterConfig", "provider", v || undefined)}
              immediate
              className={inputClass}
              placeholder="auto"
            />
          </Field>

          <Field label="Max turns per run" hint="Maximum tool-calling turns per heartbeat run.">
            <DraftInput
              value={eff("adapterConfig", "maxTurnsPerRun", String(config.maxTurnsPerRun ?? ""))}
              onCommit={(v) => {
                const parsed = Number.parseInt(v.trim(), 10);
                mark("adapterConfig", "maxTurnsPerRun", Number.isFinite(parsed) && parsed > 0 ? parsed : undefined);
              }}
              immediate
              className={inputClass}
              placeholder="50"
            />
          </Field>
        </>
      )}
    </>
  );
}
