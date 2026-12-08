// Confined bundles: TSX sent through the door may load only its own files (T127).
export { markBundleConfined, confinedBundleId } from './confined-marker';
export { confinedHeaders } from './confined-serve';
export { refusalReportRouter } from './confined-refusals';
export { confinedDownloadGate } from './confined-download-gate';
export { confinedOutcome } from './confined-outcome';
export { guardSameAsAssets } from './remotion-same-as-guard';
