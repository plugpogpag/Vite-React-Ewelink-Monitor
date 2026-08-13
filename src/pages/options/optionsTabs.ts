export const OPTIONS_TAB_KEY = 'options_active_tab';

export type OptionsTab = 'connect' | 'billing' | 'energy' | 'history' | 'lan' | 'about';

export function openOptionsTab(tab: OptionsTab) {
  void chrome.storage.local.set({ [OPTIONS_TAB_KEY]: tab });
  chrome.runtime.openOptionsPage();
}
