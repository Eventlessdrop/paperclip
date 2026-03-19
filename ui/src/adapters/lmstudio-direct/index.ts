import type { UIAdapterModule } from "../types";
import { parseLmStudioStdoutLine } from "@paperclipai/adapter-lmstudio-direct/ui";
import { LmStudioDirectConfigFields } from "./config-fields";
import { buildLmStudioDirectConfig } from "@paperclipai/adapter-lmstudio-direct/ui";

export const lmStudioDirectUIAdapter: UIAdapterModule = {
  type: "lmstudio_direct",
  label: "LM Studio (direct)",
  parseStdoutLine: parseLmStudioStdoutLine,
  ConfigFields: LmStudioDirectConfigFields,
  buildAdapterConfig: buildLmStudioDirectConfig,
};
