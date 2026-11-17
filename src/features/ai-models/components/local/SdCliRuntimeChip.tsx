import { useSdCliRuntime } from '../../hooks/useSdCliRuntime';
import { LocalRuntimeChip } from './LocalRuntimeChip';

/**
 * The sd-cli chip the Image and Video strips share: stable-diffusion.cpp is one
 * runtime for both categories, so an install started on either page fills the
 * same bar on the other. State, wording, sizes and the build choice come from
 * the engine status (services/engine-row.ts).
 */
export function SdCliRuntimeChip() {
  const cli = useSdCliRuntime();
  const { row } = cli;
  const choice = row.choice;
  return (
    <LocalRuntimeChip
      id="sd-cli"
      name="sd-cli"
      description={row.description}
      state={row.state}
      detail={row.detail}
      actionLabel={row.actionLabel}
      onAction={() => void cli.installCli()}
      progress={cli.install?.progress ?? null}
      progressLabel={cli.progressLabel}
      error={cli.error}
      alternative={
        choice && {
          label: choice.label,
          hint: choice.hint,
          confirmLabel: choice.confirmLabel,
          onSelect: () => void cli.installCli(choice.build),
        }
      }
    />
  );
}
