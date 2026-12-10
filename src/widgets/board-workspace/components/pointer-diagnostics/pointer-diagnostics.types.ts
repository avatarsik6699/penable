import type { InputDiagnostics } from "../../model/workspace-model.types";

export namespace PointerDiagnosticsTypes {
  export type Props = {
    subscribe: (listener: () => void) => () => void;
    getSnapshot: () => Readonly<InputDiagnostics>;
  };
}
