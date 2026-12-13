/** Settings and the Assets screen open the one library folder dialog (mounted at the app root) through here. */
export const LIBRARY_FOLDER_REQUEST_EVENT = 'vidtsx:library-folder-request';

export interface LibraryFolderRequestDetail {
  /** choose: pick a folder. default: go back to the app's own folder. */
  target: 'choose' | 'default';
}

export function requestLibraryFolder(target: LibraryFolderRequestDetail['target']): void {
  window.dispatchEvent(
    new CustomEvent<LibraryFolderRequestDetail>(LIBRARY_FOLDER_REQUEST_EVENT, { detail: { target } }),
  );
}
