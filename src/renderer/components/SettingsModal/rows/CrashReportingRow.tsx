export function CrashReportingRow({
  crashReportingEnabled,
  crashReportingAvailable,
  setCrashReportingEnabled,
  settingsLoading,
}: {
  crashReportingEnabled: boolean;
  crashReportingAvailable: boolean;
  setCrashReportingEnabled: (enabled: boolean) => Promise<boolean>;
  settingsLoading: boolean;
}) {
  return (
    <div className="bg-app-base rounded-[10px] p-3 border border-border">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[11px] text-text-muted mb-1">
            Send crash reports
          </div>
          <div className="text-[10px] text-text-dim">
            Helps us fix bugs. A report has the error details, the app version and your operating
            system. File names can appear in it, without your user name. Your projects, prompts and
            API keys are not sent.
          </div>
          {!crashReportingAvailable && (
            <div className="text-[10px] text-text-dim mt-1 italic">
              Not available in this version.
            </div>
          )}
        </div>
        <input
          type="checkbox"
          className="w-4 h-4 accent-accent cursor-pointer shrink-0 disabled:cursor-not-allowed"
          aria-label="Send crash reports"
          checked={crashReportingEnabled}
          onChange={(e) => void setCrashReportingEnabled(e.target.checked)}
          disabled={settingsLoading || !crashReportingAvailable}
        />
      </div>
    </div>
  );
}
