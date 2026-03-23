import type { AdapterConfigFieldsProps } from "../types";
import {
  Field,
  ToggleField,
  DraftInput,
  DraftNumberInput,
  DraftTextarea,
  help,
} from "../../components/agent-config-primitives";
import { ChoosePathButton } from "../../components/PathInstructionsModal";

const inputClass =
  "w-full rounded-md border border-border px-2.5 py-1.5 bg-transparent outline-none text-sm font-mono placeholder:text-muted-foreground/40";

const instructionsFileHint =
  "Absolute path to a markdown file (e.g. AGENTS.md) that defines this agent's behavior. Injected into the system prompt at runtime.";

const baseUrlHint =
  "LM Studio API base URL (e.g. http://localhost:1234). The adapter calls /v1/chat/completions directly.";

const modelHint =
  "Model identifier in LM Studio (e.g. qwen3-32b). Must match a loaded model. Run 'lms ps' to see loaded models.";

const cwdHint =
  "Working directory for the agent. File operations (read_file, write_file, run_command) are relative to this path.";

const temperatureHint =
  "Sampling temperature (0.0-2.0). Lower = more deterministic, higher = more creative. Default: 0.7.";

const timeoutHint =
  "Maximum seconds per LM Studio API call before timeout. Default: 120. Set higher for complex tasks.";

const promptTemplateHint =
  "Sent as the user message on every heartbeat. Supports {{ agent.id }}, {{ agent.name }}, {{ agent.role }} template variables.";

export function LmStudioDirectConfigFields({
  mode,
  isCreate,
  adapterType,
  values,
  set,
  config,
  eff,
  mark,
  models,
}: AdapterConfigFieldsProps) {
  return (
    <>
      <Field label="LM Studio URL" hint={baseUrlHint}>
        <DraftInput
          value={
            isCreate
              ? values!.url ?? "http://localhost:1234"
              : eff("adapterConfig", "baseUrl", String(config.baseUrl ?? "http://localhost:1234"))
          }
          onCommit={(v) =>
            isCreate
              ? set!({ url: v })
              : mark("adapterConfig", "baseUrl", v || "http://localhost:1234")
          }
          immediate
          className={inputClass}
          placeholder="http://localhost:1234"
        />
      </Field>
      {!isCreate && (
        <Field label="Model" hint={modelHint}>
          <DraftInput
            value={eff("adapterConfig", "model", String(config.model ?? ""))}
            onCommit={(v) => mark("adapterConfig", "model", v || "")}
            immediate
            className={inputClass}
            placeholder="qwen3-32b"
          />
        </Field>
      )}
      <Field label="Agent instructions file" hint={instructionsFileHint}>
        <div className="flex items-center gap-2">
          <DraftInput
            value={
              isCreate
                ? values!.instructionsFilePath ?? ""
                : eff(
                    "adapterConfig",
                    "instructionsFilePath",
                    String(config.instructionsFilePath ?? ""),
                  )
            }
            onCommit={(v) =>
              isCreate
                ? set!({ instructionsFilePath: v })
                : mark("adapterConfig", "instructionsFilePath", v || undefined)
            }
            immediate
            className={inputClass}
            placeholder="/absolute/path/to/AGENTS.md"
          />
          <ChoosePathButton />
        </div>
      </Field>
      {!isCreate && (
        <Field label="Working directory" hint={cwdHint}>
          <DraftInput
            value={eff("adapterConfig", "cwd", String(config.cwd ?? ""))}
            onCommit={(v) => mark("adapterConfig", "cwd", v || undefined)}
            immediate
            className={inputClass}
            placeholder="/path/to/project"
          />
        </Field>
      )}
      {!isCreate && (
        <Field label="Prompt template" hint={promptTemplateHint}>
          <DraftTextarea
            value={eff(
              "adapterConfig",
              "promptTemplate",
              String(config.promptTemplate ?? ""),
            )}
            onCommit={(v) => mark("adapterConfig", "promptTemplate", v || undefined)}
            immediate
            placeholder="You are agent {{agent.id}} ({{agent.name}}). Continue your Paperclip work."
          />
        </Field>
      )}
      {!isCreate && (
        <Field label="Temperature" hint={temperatureHint}>
          <DraftNumberInput
            value={eff(
              "adapterConfig",
              "temperature",
              Number(config.temperature ?? 0.7),
            )}
            onCommit={(v) => mark("adapterConfig", "temperature", v ?? 0.7)}
            immediate
            className={inputClass}
          />
        </Field>
      )}
      {!isCreate && (
        <Field label="Timeout (seconds)" hint={timeoutHint}>
          <DraftNumberInput
            value={eff(
              "adapterConfig",
              "timeoutSec",
              Number(config.timeoutSec ?? 120),
            )}
            onCommit={(v) => mark("adapterConfig", "timeoutSec", v || 120)}
            immediate
            className={inputClass}
          />
        </Field>
      )}
      <ToggleField
        label="Skip permissions"
        hint={help.dangerouslySkipPermissions}
        checked={
          isCreate
            ? values!.dangerouslySkipPermissions
            : eff(
                "adapterConfig",
                "dangerouslySkipPermissions",
                config.dangerouslySkipPermissions !== false,
              )
        }
        onChange={(v) =>
          isCreate
            ? set!({ dangerouslySkipPermissions: v })
            : mark("adapterConfig", "dangerouslySkipPermissions", v)
        }
      />
      <Field label="Max turns per run" hint={help.maxTurnsPerRun}>
        {isCreate ? (
          <input
            type="number"
            className={inputClass}
            value={values!.maxTurnsPerRun}
            onChange={(e) => set!({ maxTurnsPerRun: Number(e.target.value) })}
          />
        ) : (
          <DraftNumberInput
            value={eff(
              "adapterConfig",
              "maxTurnsPerRun",
              Number(config.maxTurnsPerRun ?? 25),
            )}
            onCommit={(v) => mark("adapterConfig", "maxTurnsPerRun", v || 25)}
            immediate
            className={inputClass}
          />
        )}
      </Field>
    </>
  );
}
